<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * Student Phase 1 — Kiểm chứng hợp nhất vòng đời VIP (`dang_ky_pre`),
 * cờ `PAYMENT_SIMULATION_ENABLED`, đóng open-relay `/api/auth/send-otp-mail`,
 * và luồng Auth/OTP thật trên PostgreSQL.
 */
final class StudentPhase1VipLifecycleAndAuthTest extends TestCaseHelper
{
    private array $student;
    private array $qtnd;
    private array $qtv;
    /** @var string[] */
    private array $extraAccountIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Học sinh VIP Phase 1']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Phase 1']);
        $this->qtv = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'QTV Phase 1']);
    }

    protected function tearDown(): void
    {
        foreach ($this->extraAccountIds as $accId) {
            $this->cleanupTestAccount($accId);
        }
        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($this->qtnd['accountId']);
        $this->cleanupTestAccount($this->qtv['accountId']);
        parent::tearDown();
    }

    public function testDemoPaymentUnifiesDangKyPreRenewsCleanlyAndRespectsExpiryRevocationAndToggle(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $prevSim = config('services.payment.simulation_enabled');
        config(['services.payment.simulation_enabled' => true]);

        try {
            // 0. Ban đầu tài khoản là Free -> /api/auth/me và /api/profile đều trả vipTier='free', vipExpiresAt=null
            $meBefore = $this->request('GET', '/api/auth/me', [], null, [], $this->student['cookies']);
            self::assertSame(200, $meBefore['status']);
            self::assertSame('free', $meBefore['body']['user']['vipTier']);
            self::assertNull($meBefore['body']['user']['vipExpiresAt']);

            $profBefore = $this->request('GET', '/api/profile', [], null, [], $this->student['cookies']);
            self::assertSame(200, $profBefore['status']);
            self::assertSame('free', $profBefore['body']['user']['vipTier']);
            self::assertNull($profBefore['body']['user']['vipExpiresAt']);

            // Guest bị chặn 401 khi gọi /api/pre/demo-transactions
            $guestDemo = $this->request('POST', '/api/pre/demo-transactions', [], [
                'clientReference' => 'TXN-112233',
                'planCode' => 'plan-comet',
                'method' => 'vietqr',
            ]);
            self::assertSame(401, $guestDemo['status']);

            // 1. Mua gói Demo 365 ngày (`plan-cosmos` -> `PRE_365`)
            $ref1 = sprintf('TXN-%06d', random_int(100000, 999999));
            $c1 = $this->request('POST', '/api/pre/demo-transactions', [], [
                'clientReference' => $ref1,
                'planCode' => 'plan-cosmos',
                'method' => 'vietqr',
            ], [], $this->student['cookies']);
            self::assertSame(201, $c1['status'], $c1['rawBody']);

            $ok1 = $this->request('POST', "/api/pre/demo-transactions/{$ref1}/complete", [], [], [], $this->student['cookies']);
            self::assertSame(200, $ok1['status'], $ok1['rawBody']);
            self::assertSame('simulated', $ok1['body']['transaction']['status']);
            self::assertSame('PRE_365', $ok1['body']['subscription']['ma_goi'] ?? null);
            self::assertFalse((bool) ($ok1['body']['subscription']['isRenewal'] ?? true));
            $firstExpiryTs = strtotime((string) $ok1['body']['subscription']['expiresAt']);
            self::assertGreaterThan(time() + 360 * 86400, $firstExpiryTs);

            // Kiểm tra đồng nhất 100% giữa /api/auth/me, /api/profile, /api/practice/quota và /api/ai/status (50 lượt/ngày)
            $meVip = $this->request('GET', '/api/auth/me', [], null, [], $this->student['cookies']);
            self::assertSame('vip', $meVip['body']['user']['vipTier']);
            self::assertSame($ok1['body']['subscription']['expiresAt'], $meVip['body']['user']['vipExpiresAt']);

            $profVip = $this->request('GET', '/api/profile', [], null, [], $this->student['cookies']);
            self::assertSame('vip', $profVip['body']['user']['vipTier']);
            self::assertSame($ok1['body']['subscription']['expiresAt'], $profVip['body']['user']['vipExpiresAt']);

            $pracQuota = $this->request('GET', '/api/practice/quota', [], null, [], $this->student['cookies']);
            self::assertTrue($pracQuota['body']['isVip']);
            self::assertNull($pracQuota['body']['dailyLimit']);

            $aiStatus = $this->request('GET', '/api/ai/status', [], null, [], $this->student['cookies']);
            self::assertSame(50, $aiStatus['body']['quota']['dailyLimit']);

            // 2. Gia hạn thêm gói 30 ngày (`plan-comet` -> `PRE_30`): cộng dồn hạn & CHỈ có 1 dòng active trong `dang_ky_pre`
            $ref2 = sprintf('TXN-%06d', random_int(100000, 999999));
            while ($ref2 === $ref1) {
                $ref2 = sprintf('TXN-%06d', random_int(100000, 999999));
            }
            $c2 = $this->request('POST', '/api/pre/demo-transactions', [], [
                'clientReference' => $ref2,
                'planCode' => 'plan-comet',
                'method' => 'momo',
            ], [], $this->student['cookies']);
            self::assertSame(201, $c2['status']);

            $ok2 = $this->request('POST', "/api/pre/demo-transactions/{$ref2}/complete", [], [], [], $this->student['cookies']);
            self::assertSame(200, $ok2['status'], $ok2['rawBody']);
            self::assertTrue((bool) ($ok2['body']['subscription']['isRenewal'] ?? false));
            $secondExpiryTs = strtotime((string) $ok2['body']['subscription']['expiresAt']);
            self::assertGreaterThanOrEqual($firstExpiryTs + 29 * 86400, $secondExpiryTs);

            $activeCountStmt = $pdo->prepare(
                "SELECT COUNT(*)::int FROM dang_ky_pre WHERE ma_tai_khoan = CAST(:acc AS uuid) AND trang_thai = 'active'"
            );
            $activeCountStmt->execute([':acc' => $this->student['accountId']]);
            self::assertSame(1, (int) $activeCountStmt->fetchColumn(), 'Gia hạn phải giữ đúng 1 bản ghi active duy nhất trong dang_ky_pre');

            // Ghi sẵn 1 lỗi sai vào sổ câu sai để đảm bảo hạ cấp không làm mất dữ liệu học tập cũ
            $sampleQ = (string) $pdo->query("SELECT ma_cau_hoi FROM cau_hoi WHERE trang_thai = 'published' LIMIT 1")->fetchColumn();
            $pdo->prepare(
                "INSERT INTO so_cau_sai (ma_tai_khoan, ma_cau_hoi, so_lan_sai, da_khac_phuc, lan_sai_cuoi)
                 VALUES (CAST(:acc AS uuid), :qid, 1, false, NOW())
                 ON CONFLICT DO NOTHING"
            )->execute([':acc' => $this->student['accountId'], ':qid' => $sampleQ]);

            // 3. Thu hồi gói VIP trong `dang_ky_pre` (`trang_thai = 'revoked'`) -> mọi phân hệ lập tức hạ về Free, sổ câu sai vẫn nguyên vẹn
            $pdo->prepare(
                "UPDATE dang_ky_pre SET trang_thai = 'revoked', huy_luc = NOW() WHERE ma_tai_khoan = CAST(:acc AS uuid)"
            )->execute([':acc' => $this->student['accountId']]);

            $meRevoked = $this->request('GET', '/api/auth/me', [], null, [], $this->student['cookies']);
            self::assertSame('free', $meRevoked['body']['user']['vipTier']);
            self::assertNull($meRevoked['body']['user']['vipExpiresAt']);

            $pracAfterRevoke = $this->request('GET', '/api/practice/quota', [], null, [], $this->student['cookies']);
            self::assertFalse($pracAfterRevoke['body']['isVip']);
            self::assertSame(30, $pracAfterRevoke['body']['dailyLimit']);

            $aiAfterRevoke = $this->request('GET', '/api/ai/status', [], null, [], $this->student['cookies']);
            self::assertSame(10, $aiAfterRevoke['body']['quota']['dailyLimit']);

            $entRevoked = $this->request('GET', '/api/pre/demo-entitlement', [], null, [], $this->student['cookies']);
            self::assertFalse($entRevoked['body']['active']);

            $mistakesRes = $this->request('GET', '/api/practice/mistakes', [], null, [], $this->student['cookies']);
            self::assertSame(200, $mistakesRes['status']);
            self::assertGreaterThanOrEqual(1, count($mistakesRes['body']['items'] ?? []));

            // 4. Khi tắt PAYMENT_SIMULATION_ENABLED=false -> chặn 403 PAYMENT_SIMULATION_DISABLED
            config(['services.payment.simulation_enabled' => false]);
            $blockedDemo = $this->request('POST', '/api/pre/demo-transactions', [], [
                'clientReference' => sprintf('TXN-%06d', random_int(100000, 999999)),
                'planCode' => 'plan-comet',
                'method' => 'vietqr',
            ], [], $this->student['cookies']);
            self::assertSame(403, $blockedDemo['status']);
            self::assertSame('PAYMENT_SIMULATION_DISABLED', $blockedDemo['body']['code'] ?? null);
        } finally {
            config(['services.payment.simulation_enabled' => $prevSim]);
        }
    }

    public function testOpenRelaySendOtpMailRemovedAndRealPostgresAuthLifecycleWorks(): void
    {
        // 1. Endpoint open-relay `/api/auth/send-otp-mail` phải bị gỡ (404)
        $relayRes = $this->request('POST', '/api/auth/send-otp-mail', [], [
            'email' => 'victim@example.com',
            'fullName' => 'Victim',
            'otpCode' => '999999',
        ]);
        self::assertSame(404, $relayRes['status']);

        // 2. Đăng ký thật -> kích hoạt OTP thật -> đăng nhập nhận cookie -> đổi mật khẩu thật trên PostgreSQL
        $email = 'p1_real_auth_' . bin2hex(random_bytes(5)) . '@example.test';
        $pdo = DatabaseConnection::getInstance();

        $regRes = $this->request('POST', '/api/auth/register', [], [
            'fullName' => 'Nguyễn Văn Thật',
            'email' => $email,
            'grade' => 12,
            'password' => 'InitialPass!2026',
            'agreeTerms' => true,
            'agreePrivacy' => true,
            'termsVersion' => '2026-01',
            'privacyVersion' => '2026-01',
        ]);
        self::assertSame(201, $regRes['status'], $regRes['rawBody']);
        self::assertSame('pending', $regRes['body']['status']);
        self::assertArrayHasKey('deliveryMode', $regRes['body']);

        $accStmt = $pdo->prepare('SELECT id FROM accounts WHERE email = :email LIMIT 1');
        $accStmt->execute([':email' => $email]);
        $accId = (string) $accStmt->fetchColumn();
        self::assertNotSame('', $accId);
        $this->extraAccountIds[] = $accId;

        // Xác thực OTP: nếu môi trường test có devOtp thì dùng luôn, ngược lại tạo mã hợp lệ qua repo
        $otpCode = isset($regRes['body']['devOtp']) && preg_match('/^\d{6}$/', (string) $regRes['body']['devOtp'])
            ? (string) $regRes['body']['devOtp']
            : '654321';
        if (!isset($regRes['body']['devOtp'])) {
            (new \Scholyx\Modules\Auth\Repositories\OneTimeCodeRepository($pdo))->issue(
                $accId,
                'activate',
                \Scholyx\Shared\Security\Hash::hmacSha256($otpCode)
            );
        }

        // Chưa kích hoạt thì login bị từ chối 403
        $loginBeforeAct = $this->request('POST', '/api/auth/login', [], [
            'identifier' => $email,
            'password' => 'InitialPass!2026',
        ]);
        self::assertSame(403, $loginBeforeAct['status']);

        // Kích hoạt OTP thành công
        $actRes = $this->request('POST', '/api/auth/activate', [], [
            'email' => $email,
            'code' => $otpCode,
        ]);
        self::assertSame(200, $actRes['status'], $actRes['rawBody']);
        self::assertSame('active', $actRes['body']['status']);

        // Đăng nhập thành công nhận cookie + vipTier='free'
        $loginRes = $this->request('POST', '/api/auth/login', [], [
            'identifier' => $email,
            'password' => 'InitialPass!2026',
        ]);
        self::assertSame(200, $loginRes['status'], $loginRes['rawBody']);
        self::assertSame('student', $loginRes['body']['user']['role']);
        self::assertSame('free', $loginRes['body']['user']['vipTier']);
        self::assertNotEmpty($loginRes['cookies']);

        // Quên mật khẩu & Đặt lại mật khẩu thật
        $forgotRes = $this->request('POST', '/api/auth/forgot-password', [], ['email' => $email]);
        self::assertSame(200, $forgotRes['status'], $forgotRes['rawBody']);
        $resetOtp = isset($forgotRes['body']['devOtp']) && preg_match('/^\d{6}$/', (string) $forgotRes['body']['devOtp'])
            ? (string) $forgotRes['body']['devOtp']
            : '778899';
        if (!isset($forgotRes['body']['devOtp'])) {
            (new \Scholyx\Modules\Auth\Repositories\OneTimeCodeRepository($pdo))->issue(
                $accId,
                'reset',
                \Scholyx\Shared\Security\Hash::hmacSha256($resetOtp)
            );
        }

        $resetRes = $this->request('POST', '/api/auth/reset-password', [], [
            'email' => $email,
            'code' => $resetOtp,
            'newPassword' => 'NewSecurePass!2026',
        ]);
        self::assertSame(200, $resetRes['status'], $resetRes['rawBody']);

        // Mật khẩu cũ không đăng nhập được nữa, mật khẩu mới đăng nhập OK
        $oldLogin = $this->request('POST', '/api/auth/login', [], [
            'identifier' => $email,
            'password' => 'InitialPass!2026',
        ]);
        self::assertSame(401, $oldLogin['status']);

        $newLogin = $this->request('POST', '/api/auth/login', [], [
            'identifier' => $email,
            'password' => 'NewSecurePass!2026',
        ]);
        self::assertSame(200, $newLogin['status']);

        // QTND & QTV vẫn đăng nhập & truy cập /api/auth/me bình thường với vipTier='free'
        $qtndMe = $this->request('GET', '/api/auth/me', [], null, [], $this->qtnd['cookies']);
        self::assertSame(200, $qtndMe['status']);
        self::assertSame('qtnd', $qtndMe['body']['user']['role']);
        self::assertSame('free', $qtndMe['body']['user']['vipTier']);

        $qtvMe = $this->request('GET', '/api/auth/me', [], null, [], $this->qtv['cookies']);
        self::assertSame(200, $qtvMe['status']);
        self::assertSame('qtv', $qtvMe['body']['user']['role']);
        self::assertSame('free', $qtvMe['body']['user']['vipTier']);
    }
}
