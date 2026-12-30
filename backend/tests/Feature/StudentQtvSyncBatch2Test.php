<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\DB;
use PDO;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * Kiểm chứng đồng bộ chéo Đợt 2 (`Học sinh` ↔ `qtv`):
 * - [BUG-04, BUG-14]: QTV sửa giá/số ngày gói PRE không làm mất mảng chuỗi `quyen_loi` gốc;
 *   cập nhật quyền lợi cả dạng mảng chuỗi lẫn object `{ features, limits }` đồng bộ ra `GET /api/pre/plans`.
 * - [BUG-07, BUG-08]: `createSimulationTransaction()` gắn cứng `la_demo = true, loai_giao_dich = 'demo'`
 *   ngay lúc INSERT (tuyệt đối không lọt vào bảng giao dịch thật QTV); `GET /api/pre/transactions` trả đủ
 *   cả giao dịch QR Demo (`pre_demo`) kèm `duration_days`, `client_reference`, `is_demo`; cấp/thu hồi VIP
 *   thủ công cập nhật tức thì hạn mức luyện tập & AI.
 * - [BUG-05]: `GET /api/auth/config` công khai (không 401 cho Guest) phản ánh `registration_enabled` và
 *   `minimum_password_length` động; thông báo lỗi mật khẩu ngắn ghi rõ số ký tự tối thiểu;
 *   `POST /api/profile/change-password` xác thực mật khẩu cũ, áp dụng `minimum_password_length` động,
 *   khóa bằng `profile.self`, thu hồi phiên thiết bị khác, ghi `audit_logs`, và giữ nguyên hành vi
 *   không cắt phiên ngay khi QTV gửi link reset.
 */
final class StudentQtvSyncBatch2Test extends TestCaseHelper
{
    private PDO $pdo;
    private array $qtv;
    private array $student;

    /** @var string[] */
    private array $createdPlanIds = [];
    /** @var string[] */
    private array $originalStudentPermissions = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->qtv = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'QTV Sync Batch 2']);
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Student Sync Batch 2']);

        $this->originalStudentPermissions = DB::connection('pgsql')
            ->table('role_permissions')
            ->where('role_id', 'student')
            ->pluck('permission_id')
            ->map(static fn ($c): string => (string) $c)
            ->all();
    }

    protected function tearDown(): void
    {
        if ($this->originalStudentPermissions !== []) {
            DB::connection('pgsql')->table('role_permissions')->where('role_id', 'student')->delete();
            foreach ($this->originalStudentPermissions as $perm) {
                DB::connection('pgsql')->table('role_permissions')->insertOrIgnore([
                    'role_id' => 'student',
                    'permission_id' => $perm,
                ]);
            }
        }

        $this->pdo->prepare('UPDATE system_settings SET updated_by = NULL WHERE updated_by = CAST(:q AS uuid)')
            ->execute([':q' => $this->qtv['accountId']]);
        $this->pdo->prepare('DELETE FROM giao_dich WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);
        $this->pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);
        $this->pdo->prepare('DELETE FROM audit_logs WHERE actor_id IN (CAST(:s AS uuid), CAST(:q AS uuid))')
            ->execute([':s' => $this->student['accountId'], ':q' => $this->qtv['accountId']]);

        foreach ($this->createdPlanIds as $planId) {
            $this->pdo->prepare('DELETE FROM goi_pre WHERE id = CAST(:id AS uuid)')
                ->execute([':id' => $planId]);
        }

        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($this->qtv['accountId']);
        parent::tearDown();
    }

    public function testBug04PlanPriceEditPreservesStringBenefitsAndSupportsBothBenefitFormats(): void
    {
        $suffix = strtoupper(bin2hex(random_bytes(3)));
        $initialBenefits = [
            'Mở khóa toàn bộ đề thi thử VIP',
            'Trợ lý AI Cosmos 50 lượt/ngày',
            'Lộ trình ôn thi cá nhân hóa',
        ];

        $createRes = $this->request('POST', '/api/admin/management/vip/plans', [], [
            'name' => "Gói B2 {$suffix}",
            'durationDays' => 45,
            'priceVnd' => 129000,
            'description' => 'Gói kiểm thử Đợt 2',
            'benefits' => $initialBenefits,
        ], [], $this->qtv['cookies']);
        self::assertContains($createRes['status'], [200, 201], $createRes['rawBody']);
        $planId = (string) ($createRes['body']['id'] ?? $createRes['body']['plan']['id'] ?? '');
        self::assertNotEmpty($planId);
        $this->createdPlanIds[] = $planId;

        // 1. QTV chỉ sửa giá & số ngày (KHÔNG gọi updatePlanBenefits) -> mảng chuỗi `quyen_loi` gốc giữ nguyên 100%
        $patchRes = $this->request('PATCH', "/api/admin/management/vip/plans/{$planId}", [], [
            'name' => "Gói B2 {$suffix} Updated",
            'durationDays' => 60,
            'priceVnd' => 159000,
            'description' => 'Cập nhật giá và số ngày',
        ], [], $this->qtv['cookies']);
        self::assertSame(200, $patchRes['status'], $patchRes['rawBody']);

        $publicPlans = $this->request('GET', '/api/pre/plans');
        self::assertSame(200, $publicPlans['status']);
        $found = null;
        foreach ($publicPlans['body']['items'] ?? [] as $row) {
            if (($row['id'] ?? '') === $planId) {
                $found = $row;
                break;
            }
        }
        self::assertNotNull($found);
        self::assertSame(60, (int) $found['duration_days']);
        self::assertSame(159000, (int) $found['price_vnd']);
        self::assertSame($initialBenefits, $found['benefits']);

        // 2. QTV cập nhật quyền lợi dạng object `{ features, limits }` với key chuẩn `aiQuestionsPerDay`
        $structRes = $this->request('PUT', "/api/admin/management/vip/plans/{$planId}/benefits", [], [
            'benefits' => [
                'unlimitedPractice' => true,
                'fullMockExams' => true,
                'ai' => true,
                'personalizedRoadmap' => true,
                'scoreDistribution' => false,
            ],
            'limits' => [
                'aiQuestionsPerDay' => 75,
            ],
        ], [], $this->qtv['cookies']);
        self::assertSame(200, $structRes['status'], $structRes['rawBody']);

        $afterStruct = $this->request('GET', '/api/pre/plans');
        $foundStruct = null;
        foreach ($afterStruct['body']['items'] ?? [] as $row) {
            if (($row['id'] ?? '') === $planId) {
                $foundStruct = $row;
                break;
            }
        }
        self::assertNotNull($foundStruct);
        self::assertSame(75, $foundStruct['benefits']['limits']['aiQuestionsPerDay'] ?? null);
        self::assertFalse((bool) ($foundStruct['benefits']['features']['scoreDistribution'] ?? true));

        // 3. QTV cập nhật quyền lợi lại dạng danh sách chuỗi (`string[]`)
        $listRes = $this->request('PUT', "/api/admin/management/vip/plans/{$planId}/benefits", [], [
            'benefits' => ['Đặc quyền mới A', 'Đặc quyền mới B'],
        ], [], $this->qtv['cookies']);
        self::assertSame(200, $listRes['status'], $listRes['rawBody']);
        self::assertSame(['Đặc quyền mới A', 'Đặc quyền mới B'], $listRes['body']['benefits'] ?? null);
    }

    public function testBug07AndBug08DemoTransactionIsolationMyHistoryPersistenceAndInstantVipQuota(): void
    {
        $db = DB::connection('pgsql');
        $prevSim = config('services.payment.simulation_enabled');
        config(['services.payment.simulation_enabled' => true]);

        try {
            $planRow = $db->table('goi_pre')
                ->where('dang_ban', true)
                ->where('gia_vnd', '>', 0)
                ->orderBy('so_ngay')
                ->first();
            self::assertNotNull($planRow);

            // 1. Tạo giao dịch mô phỏng qua `POST /api/pre/transactions` -> phải gắn cứng `la_demo = true, loai_giao_dich = 'demo'` ngay lúc pending
            $simCreate = $this->request('POST', '/api/pre/transactions', [], [
                'planId' => (string) $planRow->id,
            ], [], $this->student['cookies']);
            self::assertSame(201, $simCreate['status'], $simCreate['rawBody']);
            $simTxId = (string) ($simCreate['body']['transaction']['id'] ?? '');
            self::assertNotEmpty($simTxId);

            $dbSimRow = $db->table('giao_dich')->where('id', $simTxId)->first();
            self::assertNotNull($dbSimRow);
            self::assertTrue((bool) $dbSimRow->la_demo, 'Giao dịch scholyx_demo phải gắn la_demo = true ngay khi INSERT');
            self::assertSame('demo', (string) $dbSimRow->loai_giao_dich, 'Giao dịch scholyx_demo phải gắn loai_giao_dich = demo ngay khi INSERT');

            // Xác minh giao dịch pending scholyx_demo TUYỆT ĐỐI KHÔNG lọt vào bảng giao dịch tiền thật QTV
            $qtvRealTx = $this->request('GET', '/api/admin/management/vip/transactions', [], null, [], $this->qtv['cookies']);
            self::assertSame(200, $qtvRealTx['status']);
            $realIds = array_column($qtvRealTx['body']['items'] ?? [], 'id');
            self::assertNotContains($simTxId, $realIds, 'Giao dịch Demo pending không được lọt vào giao dịch tiền thật QTV');

            // 2. Tạo & hoàn tất giao dịch QR Demo (`pre_demo`) -> `GET /api/pre/transactions` phải trả ĐẦY ĐỦ sau F5
            $ref = sprintf('TXN-%06d', random_int(100000, 999999));
            $demoCreate = $this->request('POST', '/api/pre/demo-transactions', [], [
                'clientReference' => $ref,
                'planCode' => (string) $planRow->ma_goi,
                'method' => 'vietqr',
            ], [], $this->student['cookies']);
            self::assertSame(201, $demoCreate['status'], $demoCreate['rawBody']);

            $demoComplete = $this->request('POST', "/api/pre/demo-transactions/{$ref}/complete", [], [], [], $this->student['cookies']);
            self::assertSame(200, $demoComplete['status'], $demoComplete['rawBody']);

            $myTx = $this->request('GET', '/api/pre/transactions', [], null, [], $this->student['cookies']);
            self::assertSame(200, $myTx['status']);
            $myItems = $myTx['body']['items'] ?? [];
            self::assertGreaterThanOrEqual(2, count($myItems), 'GET /api/pre/transactions phải trả cả pre_demo và scholyx_demo');

            $qrItem = null;
            foreach ($myItems as $item) {
                if (($item['client_reference'] ?? '') === $ref) {
                    $qrItem = $item;
                    break;
                }
            }
            self::assertNotNull($qrItem, 'Giao dịch QR Demo vừa hoàn tất phải tồn tại trong GET /api/pre/transactions');
            self::assertSame('simulated', $qrItem['status'] ?? null);
            self::assertSame((int) $planRow->so_ngay, (int) ($qrItem['duration_days'] ?? 0));
            self::assertTrue((bool) ($qrItem['is_demo'] ?? false));

            // Giao dịch QR Demo cũng tuyệt đối không lọt vào giao dịch thật QTV, mà hiển thị trong demo-transactions QTV
            $qtvRealTx2 = $this->request('GET', '/api/admin/management/vip/transactions', [], null, [], $this->qtv['cookies']);
            $realRefs = array_column($qtvRealTx2['body']['items'] ?? [], 'ma_tham_chieu_client');
            self::assertNotContains($ref, $realRefs);

            $qtvDemoTx = $this->request('GET', '/api/admin/management/vip/demo-transactions', [], null, [], $this->qtv['cookies']);
            self::assertSame(200, $qtvDemoTx['status']);
            $demoRefs = array_column($qtvDemoTx['body']['items'] ?? [], 'client_reference');
            self::assertContains($ref, $demoRefs);

            // 3. Kiểm chứng hạng VIP & hạn mức cập nhật tức thì khi QTV thu hồi và cấp tay VIP
            $subId = (string) ($demoComplete['body']['subscription']['ma_dang_ky'] ?? '');
            self::assertNotEmpty($subId);

            $revokeRes = $this->request('POST', "/api/admin/management/vip/subscriptions/{$subId}/revoke", [], [
                'reason' => 'Kiểm thử thu hồi VIP Đợt 2',
            ], [], $this->qtv['cookies']);
            self::assertSame(200, $revokeRes['status'], $revokeRes['rawBody']);

            $meFree = $this->request('GET', '/api/auth/me', [], null, [], $this->student['cookies']);
            self::assertSame('free', $meFree['body']['user']['vipTier'] ?? null);
            $pracFree = $this->request('GET', '/api/practice/quota', [], null, [], $this->student['cookies']);
            self::assertFalse((bool) ($pracFree['body']['isVip'] ?? true));
            $aiFree = $this->request('GET', '/api/ai/status', [], null, [], $this->student['cookies']);
            self::assertFalse((bool) ($aiFree['body']['quota']['isVip'] ?? true));

            $grantRes = $this->request('POST', '/api/admin/management/vip/subscriptions/manual-grant', [], [
                'accountId' => $this->student['accountId'],
                'planCode' => (string) $planRow->ma_goi,
                'durationDays' => 30,
                'reason' => 'Kiểm thử cấp tay VIP Đợt 2',
            ], [], $this->qtv['cookies']);
            self::assertContains($grantRes['status'], [200, 201], $grantRes['rawBody']);

            $meVip = $this->request('GET', '/api/auth/me', [], null, [], $this->student['cookies']);
            self::assertSame('vip', $meVip['body']['user']['vipTier'] ?? null);
            $pracVip = $this->request('GET', '/api/practice/quota', [], null, [], $this->student['cookies']);
            self::assertTrue((bool) ($pracVip['body']['isVip'] ?? false));
            $aiVip = $this->request('GET', '/api/ai/status', [], null, [], $this->student['cookies']);
            self::assertTrue((bool) ($aiVip['body']['quota']['isVip'] ?? false));
        } finally {
            config(['services.payment.simulation_enabled' => $prevSim]);
        }
    }

    public function testBug05PublicAuthConfigDynamicPasswordLengthClosedRegistrationAndChangePassword(): void
    {
        $db = DB::connection('pgsql');
        $prevReg = $db->table('system_settings')->where('key', 'registration_enabled')->first();
        $prevMinPwd = $db->table('system_settings')->where('key', 'minimum_password_length')->first();
        $cookieName = (string) config('scholyx.session_cookie');

        try {
            // 1. Guest gọi `GET /api/auth/config` -> 200 OK (không 401)
            $cfgGuest = $this->request('GET', '/api/auth/config');
            self::assertSame(200, $cfgGuest['status']);
            self::assertArrayHasKey('registrationEnabled', $cfgGuest['body']);
            self::assertArrayHasKey('minPasswordLength', $cfgGuest['body']);
            self::assertArrayHasKey('sessionIdleMinutes', $cfgGuest['body']);

            // 2. QTV tắt registration_enabled & tăng minimum_password_length lên 12
            self::assertSame(
                200,
                $this->request('PUT', '/api/admin/management/settings/registration_enabled', [], ['value' => false], [], $this->qtv['cookies'])['status']
            );
            self::assertSame(
                200,
                $this->request('PUT', '/api/admin/management/settings/minimum_password_length', [], ['value' => 12], [], $this->qtv['cookies'])['status']
            );

            $cfgUpdated = $this->request('GET', '/api/auth/config');
            self::assertSame(200, $cfgUpdated['status']);
            self::assertFalse((bool) ($cfgUpdated['body']['registrationEnabled'] ?? true));
            self::assertSame(12, $cfgUpdated['body']['minPasswordLength'] ?? null);

            // Đóng đăng ký -> POST /api/auth/register trả 403 tiếng Việt rõ ràng
            $closedReg = $this->request('POST', '/api/auth/register', [], [
                'fullName' => 'Học Sinh Mới',
                'email' => 'closed_' . bin2hex(random_bytes(4)) . '@example.test',
                'grade' => 12,
                'password' => 'VeryStrongPass!1234',
                'agreeTerms' => true,
                'agreePrivacy' => true,
                'termsVersion' => '2026-01',
                'privacyVersion' => '2026-01',
            ]);
            self::assertSame(403, $closedReg['status']);
            self::assertSame('REGISTRATION_DISABLED', $closedReg['body']['code'] ?? null);

            // Mở lại đăng ký nhưng giữ minimum_password_length = 12 -> mật khẩu 10 ký tự báo rõ "tối thiểu 12 ký tự"
            self::assertSame(
                200,
                $this->request('PUT', '/api/admin/management/settings/registration_enabled', [], ['value' => true], [], $this->qtv['cookies'])['status']
            );
            $shortReg = $this->request('POST', '/api/auth/register', [], [
                'fullName' => 'Học Sinh Mới',
                'email' => 'short_' . bin2hex(random_bytes(4)) . '@example.test',
                'grade' => 12,
                'password' => 'Short12345',
                'agreeTerms' => true,
                'agreePrivacy' => true,
                'termsVersion' => '2026-01',
                'privacyVersion' => '2026-01',
            ]);
            self::assertSame(400, $shortReg['status']);
            self::assertStringContainsString('12 ký tự', (string) ($shortReg['body']['error'] ?? ''));

            // Reset password với mật khẩu 10 ký tự cũng báo rõ "tối thiểu 12 ký tự"
            $shortReset = $this->request('POST', '/api/auth/reset-password', [], [
                'email' => $this->student['email'],
                'code' => '123456',
                'newPassword' => 'Short12345',
            ]);
            self::assertSame(400, $shortReset['status']);
            self::assertStringContainsString('12 ký tự', (string) ($shortReset['body']['error'] ?? ''));

            // 3. Đổi mật khẩu trong Hồ sơ (`POST /api/profile/change-password`)
            // Tạo phiên thứ 2 cho cùng Học sinh để kiểm tra thu hồi các phiên thiết bị khác
            $login2 = $this->request('POST', '/api/auth/login', [], [
                'identifier' => $this->student['email'],
                'password' => 'StrongPass!2026',
            ]);
            self::assertSame(200, $login2['status']);
            $secondCookies = [$cookieName => $login2['cookies'][0]['value']];

            // Mật khẩu mới < 12 ký tự -> 400
            $shortChg = $this->request('POST', '/api/profile/change-password', [], [
                'currentPassword' => 'StrongPass!2026',
                'newPassword' => 'Short12345',
            ], [], $this->student['cookies']);
            self::assertSame(400, $shortChg['status']);
            self::assertStringContainsString('12 ký tự', (string) ($shortChg['body']['error'] ?? ''));

            // Sai mật khẩu hiện tại -> 400 INVALID_CURRENT_PASSWORD (KHÔNG trả 401 để tránh đá phiên) & ghi audit
            $wrongChg = $this->request('POST', '/api/profile/change-password', [], [
                'currentPassword' => 'WrongPass!999999',
                'newPassword' => 'NewStrongPass!2026',
            ], [], $this->student['cookies']);
            self::assertSame(400, $wrongChg['status']);
            self::assertSame('INVALID_CURRENT_PASSWORD', $wrongChg['body']['code'] ?? null);

            // Đổi mật khẩu thành công -> giữ phiên hiện tại, thu hồi phiên thiết bị thứ 2, ghi PASSWORD_CHANGE_SUCCESS
            $okChg = $this->request('POST', '/api/profile/change-password', [], [
                'currentPassword' => 'StrongPass!2026',
                'newPassword' => 'NewStrongPass!2026',
            ], [], $this->student['cookies']);
            self::assertSame(200, $okChg['status'], $okChg['rawBody']);
            self::assertTrue((bool) ($okChg['body']['ok'] ?? false));
            self::assertGreaterThanOrEqual(1, (int) ($okChg['body']['revokedOtherSessions'] ?? 0));

            self::assertSame(200, $this->request('GET', '/api/auth/me', [], null, [], $this->student['cookies'])['status']);
            self::assertSame(401, $this->request('GET', '/api/auth/me', [], null, [], $secondCookies)['status']);

            // Mật khẩu cũ không đăng nhập được nữa, mật khẩu mới đăng nhập OK
            self::assertSame(401, $this->request('POST', '/api/auth/login', [], [
                'identifier' => $this->student['email'],
                'password' => 'StrongPass!2026',
            ])['status']);
            self::assertSame(200, $this->request('POST', '/api/auth/login', [], [
                'identifier' => $this->student['email'],
                'password' => 'NewStrongPass!2026',
            ])['status']);

            $auditActions = $db->table('audit_logs')
                ->where('actor_id', $this->student['accountId'])
                ->pluck('action')
                ->all();
            self::assertContains('PASSWORD_CHANGE_FAILED', $auditActions);
            self::assertContains('PASSWORD_CHANGE_SUCCESS', $auditActions);

            // 4. Hành vi gửi link reset bởi QTV giữ nguyên: KHÔNG thu hồi phiên đang hoạt động của Học sinh
            $resetLinkRes = $this->request('POST', "/api/admin/accounts/{$this->student['accountId']}/reset-link", [], [], [], $this->qtv['cookies']);
            self::assertSame(200, $resetLinkRes['status']);
            self::assertSame(200, $this->request('GET', '/api/auth/me', [], null, [], $this->student['cookies'])['status']);

            // 5. Tắt quyền `profile.self` của `student` -> chặn 403 trên `/api/profile/change-password`
            $withoutProfile = array_values(array_diff($this->originalStudentPermissions, ['profile.self']));
            $rbacRes = $this->request('PUT', '/api/admin/rbac/roles/student/permissions', [], [
                'permissions' => $withoutProfile,
            ], [], $this->qtv['cookies']);
            self::assertSame(200, $rbacRes['status']);

            $blockedChg = $this->request('POST', '/api/profile/change-password', [], [
                'currentPassword' => 'NewStrongPass!2026',
                'newPassword' => 'AnotherStrong!2026',
            ], [], $this->student['cookies']);
            self::assertSame(403, $blockedChg['status']);
        } finally {
            foreach (['registration_enabled' => $prevReg, 'minimum_password_length' => $prevMinPwd] as $k => $row) {
                if ($row === null) {
                    $db->table('system_settings')->where('key', $k)->delete();
                } else {
                    $db->table('system_settings')->where('key', $k)->update([
                        'value' => $row->value,
                        'updated_by' => $row->updated_by,
                    ]);
                }
            }
        }
    }
}
