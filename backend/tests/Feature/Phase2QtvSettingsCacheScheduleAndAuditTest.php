<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Http\Client\Factory as HttpClientFactory;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use PDO;
use Scholyx\Modules\Admin\Repositories\AccountLinkRepository;
use Scholyx\Modules\AI\Services\LessonRagSyncService;
use Scholyx\Modules\Billing\Services\VipEntitlementService;
use Scholyx\Modules\Cms\Services\ScheduledPublishService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Security\Hash;
use Scholyx\Tests\TestCaseHelper;

/**
 * Phase 2 (QTV <-> QTND):
 * 1. Dynamic `system_settings` enforcement: `vip_sales_enabled` (403 VIP_SALES_DISABLED) + public `GET /api/pre/plans` metadata.
 * 2. Dynamic quotas (`free_practice_daily_limit`, `free_mistake_book_limit`, `free_ai_daily_limit`, `vip_ai_daily_limit`)
 *    synced across `PracticeRepository`, `AIRepository`, `quyen_loi_cap`, `GET /api/ai/status` and `GET /api/pre/plans` (zero 401 for Guest).
 * 3. `InvitationService`: out-of-transaction mail delivery (Resend -> SMTP -> safe `local_preview`), no token/link leak,
 *    and dynamic `minimum_password_length` in `consumeLink()`.
 * 4. Python AI RAM cache invalidation (`POST /index/cache/clear` scope=`doc_ids` with `X-Internal-Key` + `X-Internal-Service-Key`)
 *    on RAG revoke, tier change, and `LessonRagSyncService` revoke — strictly fail-safe when `ai_service` is unreachable.
 * 5. `ScheduledPublishService`: pauses due lesson revision, standalone lesson, and exam when actor is locked (`status !== 'active'`),
 *    logs `CMS_SCHEDULED_PUBLISH_PAUSED_ACTOR_LOCKED`, and allows another active `qtnd` to take over (`updated_by`) and publish cleanly.
 * 6. `actor_name` in all QTV audit endpoints, settings history, VIP plan history, and backward-compatible CSV header.
 */
final class Phase2QtvSettingsCacheScheduleAndAuditTest extends TestCaseHelper
{
    private const TRACKED_SETTINGS = [
        'registration_enabled',
        'minimum_password_length',
        'ai_enabled',
        'vip_sales_enabled',
        'session_idle_minutes',
        'free_practice_daily_limit',
        'free_mistake_book_limit',
        'free_ai_daily_limit',
        'vip_ai_daily_limit',
    ];

    private PDO $pdo;

    /** @var array<string, mixed> */
    private array $qtv = [];
    /** @var array<string, mixed> */
    private array $qtnd1 = [];
    /** @var array<string, mixed> */
    private array $qtnd2 = [];
    /** @var array<string, mixed> */
    private array $studentFree = [];
    /** @var array<string, mixed> */
    private array $studentVip = [];

    /** @var string[] */
    private array $extraAccountIds = [];
    /** @var array<string, array{value: string, updated_by: ?string}> */
    private array $savedSettings = [];
    /** @var array<string, mixed>|null */
    private ?array $savedFreeQuyenLoi = null;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();

        foreach (self::TRACKED_SETTINGS as $key) {
            $stmt = $this->pdo->prepare('SELECT value::text AS val, updated_by::text AS ub FROM system_settings WHERE key = :k');
            $stmt->execute([':k' => $key]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($row !== false) {
                $this->savedSettings[$key] = [
                    'value' => (string)$row['val'],
                    'updated_by' => $row['ub'] !== null ? (string)$row['ub'] : null,
                ];
            }
        }
        $qlStmt = $this->pdo->query(
            "SELECT khoa_quyen, gia_tri::text AS val
             FROM quyen_loi_cap
             WHERE cap = 'mien_phi' AND khoa_quyen IN ('luyen_tap_cau_ngay', 'so_cau_sai_toi_da')"
        );
        if ($qlStmt) {
            $map = [];
            foreach ($qlStmt->fetchAll(PDO::FETCH_ASSOC) as $r) {
                $map[(string)$r['khoa_quyen']] = (string)$r['val'];
            }
            if ($map !== []) {
                $this->savedFreeQuyenLoi = $map;
            }
        }

        $this->qtv = $this->createPureRoleUser('qtv', 'Nguyễn Quản Trị P2');
        $this->qtnd1 = $this->createPureRoleUser('qtnd', 'Trần Biên Tập Một P2');
        $this->qtnd2 = $this->createPureRoleUser('qtnd', 'Lê Biên Tập Hai P2');
        $this->studentFree = $this->createAuthenticatedUser(['student'], ['fullName' => 'Học Sinh Free P2']);
        $this->studentVip = $this->createAuthenticatedUser(['student'], ['fullName' => 'Học Sinh VIP P2']);

        UnitOfWork::withTransaction(function (PDO $txPdo): void {
            VipEntitlementService::activateOrExtendSubscription(
                $txPdo,
                $this->studentVip['accountId'],
                'PRE_30',
                30,
                'dung_thu',
                null
            );
        });
    }

    protected function tearDown(): void
    {
        try {
            foreach ($this->savedSettings as $key => $meta) {
                $this->pdo->prepare(
                    'UPDATE system_settings SET value = CAST(:v AS jsonb), updated_by = CAST(:ub AS uuid) WHERE key = :k'
                )->execute([
                    ':k' => $key,
                    ':v' => $meta['value'],
                    ':ub' => $meta['updated_by'],
                ]);
            }
            if ($this->savedFreeQuyenLoi !== null) {
                foreach ($this->savedFreeQuyenLoi as $k => $v) {
                    $this->pdo->prepare(
                        "UPDATE quyen_loi_cap
                         SET gia_tri = CAST(:v AS jsonb)
                         WHERE cap = 'mien_phi' AND khoa_quyen = :k"
                    )->execute([':k' => $k, ':v' => $v]);
                }
            }
        } catch (\Throwable) {
        }

        $allAccountIds = array_values(array_unique(array_filter([
            $this->qtv['accountId'] ?? null,
            $this->qtnd1['accountId'] ?? null,
            $this->qtnd2['accountId'] ?? null,
            $this->studentFree['accountId'] ?? null,
            $this->studentVip['accountId'] ?? null,
            ...$this->extraAccountIds,
        ])));

        foreach ($allAccountIds as $accId) {
            try {
                $this->pdo->prepare('UPDATE system_settings SET updated_by = NULL WHERE updated_by = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('UPDATE quyen_loi_cap SET updated_by = NULL WHERE updated_by = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('DELETE FROM admin_account_links WHERE created_by = CAST(:id AS uuid) OR account_id = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('UPDATE tai_lieu_tri_thuc SET nguoi_duyet = NULL WHERE nguoi_duyet = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('UPDATE bai_giang SET updated_by = NULL WHERE updated_by = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('UPDATE bai_giang SET created_by = NULL WHERE created_by = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('UPDATE de_thi SET updated_by = NULL WHERE updated_by = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('UPDATE de_thi SET created_by = NULL WHERE created_by = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('DELETE FROM giao_dich WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $accId]);
            } catch (\Throwable) {
            }
            $this->cleanupTestAccount((string)$accId);
        }

        parent::tearDown();
    }

    /**
     * @return array<string, mixed>
     */
    private function createPureRoleUser(string $role, string $fullName): array
    {
        $user = $this->createAuthenticatedUser([$role], ['fullName' => $fullName]);
        if ($role !== 'student') {
            DB::connection('pgsql')->table('account_roles')
                ->where('account_id', $user['accountId'])
                ->where('role_id', 'student')
                ->delete();
        }
        return $user;
    }

    public function testVipSalesEnabledEnforcementAndPublicPlansMetadata(): void
    {
        $origSim = config('scholyx.legacy.PAYMENT_SIMULATION_ENABLED');
        config(['scholyx.legacy.PAYMENT_SIMULATION_ENABLED' => 'true']);

        try {
            // 1. QTV tắt mở bán gói VIP
            $disable = $this->request(
                'PUT',
                '/api/admin/management/settings/vip_sales_enabled',
                body: ['value' => false],
                cookies: $this->qtv['cookies']
            );
            self::assertSame(200, $disable['status'], $disable['rawBody']);

            // 2. Guest (không cookie) gọi GET /api/pre/plans -> 200 (không 401), salesEnabled=false, kèm limits
            $guestPlans = $this->request('GET', '/api/pre/plans');
            self::assertSame(200, $guestPlans['status'], $guestPlans['rawBody']);
            self::assertFalse($guestPlans['body']['salesEnabled'] ?? true);
            self::assertIsArray($guestPlans['body']['limits'] ?? null);
            self::assertGreaterThanOrEqual(1, (int)($guestPlans['body']['limits']['freePracticeDailyLimit'] ?? 0));

            // 3. Toàn bộ endpoint mua / mô phỏng / hoàn tất VIP đều trả 403 VIP_SALES_DISABLED
            $ref = 'TXN-' . random_int(100000, 499999);
            $r1 = $this->request('POST', '/api/pre/transactions', body: ['planCode' => 'PRE_30'], cookies: $this->studentFree['cookies']);
            self::assertSame(403, $r1['status'], $r1['rawBody']);
            self::assertSame('VIP_SALES_DISABLED', $r1['body']['code'] ?? null);

            $r2 = $this->request('POST', '/api/pre/demo-transactions', body: [
                'clientReference' => $ref,
                'planCode' => 'PRE_30',
                'method' => 'vietqr',
            ], cookies: $this->studentFree['cookies']);
            self::assertSame(403, $r2['status'], $r2['rawBody']);
            self::assertSame('VIP_SALES_DISABLED', $r2['body']['code'] ?? null);

            $r3 = $this->request('POST', "/api/pre/demo-transactions/{$ref}/complete", cookies: $this->studentFree['cookies']);
            self::assertSame(403, $r3['status'], $r3['rawBody']);
            self::assertSame('VIP_SALES_DISABLED', $r3['body']['code'] ?? null);

            // 4. Các endpoint chỉ đọc giao dịch / quyền lợi vẫn hoạt động bình thường
            $readTx = $this->request('GET', '/api/pre/transactions', cookies: $this->studentFree['cookies']);
            self::assertSame(200, $readTx['status'], $readTx['rawBody']);
            $readEnt = $this->request('GET', '/api/pre/demo-entitlement', cookies: $this->studentVip['cookies']);
            self::assertSame(200, $readEnt['status'], $readEnt['rawBody']);

            // 5. QTV bật lại vip_sales_enabled = true -> mua demo hoạt động trở lại
            $enable = $this->request(
                'PUT',
                '/api/admin/management/settings/vip_sales_enabled',
                body: ['value' => true],
                cookies: $this->qtv['cookies']
            );
            self::assertSame(200, $enable['status'], $enable['rawBody']);

            $plansOn = $this->request('GET', '/api/pre/plans');
            self::assertTrue($plansOn['body']['salesEnabled'] ?? false);

            $refOk = 'TXN-' . random_int(500000, 999999);
            $rOk = $this->request('POST', '/api/pre/demo-transactions', body: [
                'clientReference' => $refOk,
                'planCode' => 'PRE_30',
                'method' => 'vietqr',
            ], cookies: $this->studentFree['cookies']);
            self::assertSame(201, $rOk['status'], $rOk['rawBody']);
        } finally {
            config(['scholyx.legacy.PAYMENT_SIMULATION_ENABLED' => $origSim]);
        }
    }

    public function testDynamicQuotasSyncPracticeAiAndQuyenLoiCapWithoutGuest401(): void
    {
        // QTV cập nhật 4 tham số hạn mức động
        $updates = [
            'free_practice_daily_limit' => 7,
            'free_mistake_book_limit' => 11,
            'free_ai_daily_limit' => 4,
            'vip_ai_daily_limit' => 25,
        ];
        foreach ($updates as $key => $val) {
            $res = $this->request(
                'PUT',
                "/api/admin/management/settings/{$key}",
                body: ['value' => $val],
                cookies: $this->qtv['cookies']
            );
            self::assertSame(200, $res['status'], "Failed updating {$key}: " . $res['rawBody']);
        }

        // 1. Kiểm tra đồng bộ ngược vào bảng quyen_loi_cap (mien_phi)
        $qlRows = $this->pdo->query(
            "SELECT khoa_quyen, gia_tri::text AS val
             FROM quyen_loi_cap
             WHERE cap = 'mien_phi' AND khoa_quyen IN ('luyen_tap_cau_ngay', 'so_cau_sai_toi_da')"
        )->fetchAll(PDO::FETCH_KEY_PAIR);
        self::assertSame(7, (int)json_decode((string)($qlRows['luyen_tap_cau_ngay'] ?? '0'), true));
        self::assertSame(11, (int)json_decode((string)($qlRows['so_cau_sai_toi_da'] ?? '0'), true));

        // 2. Practice quota của Free đọc hạn mức động; VIP giữ nguyên không giới hạn (null)
        $freeQuota = $this->request('GET', '/api/practice/quota', cookies: $this->studentFree['cookies']);
        self::assertSame(200, $freeQuota['status'], $freeQuota['rawBody']);
        self::assertSame(7, $freeQuota['body']['dailyLimit']);
        self::assertSame(11, $freeQuota['body']['mistakeBookLimit']);

        $vipQuota = $this->request('GET', '/api/practice/quota', cookies: $this->studentVip['cookies']);
        self::assertSame(200, $vipQuota['status'], $vipQuota['rawBody']);
        self::assertNull($vipQuota['body']['dailyLimit']);
        self::assertNull($vipQuota['body']['mistakeBookLimit']);

        // 3. AI status của Free & VIP dùng đúng hạn mức động
        $aiFree = $this->request('GET', '/api/ai/status', cookies: $this->studentFree['cookies']);
        self::assertSame(200, $aiFree['status'], $aiFree['rawBody']);
        self::assertSame(4, $aiFree['body']['quota']['dailyLimit'] ?? null);
        self::assertSame(7, $aiFree['body']['limits']['freePracticeDailyLimit'] ?? null);
        self::assertSame(11, $aiFree['body']['limits']['freeMistakeBookLimit'] ?? null);

        $aiVip = $this->request('GET', '/api/ai/status', cookies: $this->studentVip['cookies']);
        self::assertSame(200, $aiVip['status'], $aiVip['rawBody']);
        self::assertSame(25, $aiVip['body']['quota']['dailyLimit'] ?? null);

        // 4. Guest (không cookie) đọc GET /api/pre/plans và GET /api/ai/status đều 200 (zero 401!) và nhận đủ `limits`
        $guestPlans = $this->request('GET', '/api/pre/plans');
        self::assertSame(200, $guestPlans['status'], $guestPlans['rawBody']);
        self::assertSame([
            'freePracticeDailyLimit' => 7,
            'freeMistakeBookLimit' => 11,
            'freeAiDailyLimit' => 4,
            'vipAiDailyLimit' => 25,
        ], $guestPlans['body']['limits'] ?? null);

        $guestAi = $this->request('GET', '/api/ai/status');
        self::assertSame(200, $guestAi['status'], $guestAi['rawBody']);
        self::assertNull($guestAi['body']['quota']);
        self::assertSame(4, $guestAi['body']['limits']['freeAiDailyLimit'] ?? null);
    }

    public function testInvitationServiceDynamicPasswordLengthOutOfTxMailAndLocalPreview(): void
    {
        $origResendKey = config('services.resend.key');
        $origMailDefault = config('mail.default');
        $sfx = strtolower(bin2hex(random_bytes(4)));
        $inviteEmail1 = "invite_p2_local_{$sfx}@test.astrapeidia.local";
        $inviteEmail2 = "invite_p2_resend_{$sfx}@test.astrapeidia.local";

        try {
            // 1. Khi chưa cấu hình Resend và mailer=log -> rơi về local_preview an toàn, không trả token/link ra response
            config(['services.resend.key' => '', 'mail.default' => 'log']);
            $inv1 = $this->request('POST', '/api/admin/internal-invite', body: [
                'fullName' => 'Biên Tập Mới P2',
                'email' => $inviteEmail1,
                'role' => 'qtnd',
            ], cookies: $this->qtv['cookies']);
            self::assertSame(200, $inv1['status'], $inv1['rawBody']);
            self::assertSame('local_preview', $inv1['body']['deliveryMode'] ?? null);
            self::assertArrayNotHasKey('link', $inv1['body']);
            self::assertArrayNotHasKey('token', $inv1['body']);
            self::assertStringNotContainsString('admin-password.html', $inv1['rawBody']);

            $invitedId = (string)$inv1['body']['id'];
            $this->extraAccountIds[] = $invitedId;

            // Reset-link trên tài khoản active cũng hoạt động với local_preview và không lộ token
            $resetRes = $this->request('POST', "/api/admin/accounts/{$this->qtnd1['accountId']}/reset-link", cookies: $this->qtv['cookies']);
            self::assertSame(200, $resetRes['status'], $resetRes['rawBody']);
            self::assertSame('local_preview', $resetRes['body']['deliveryMode'] ?? null);
            self::assertStringNotContainsString('admin-password.html', $resetRes['rawBody']);

            // 2. QTV nâng minimum_password_length = 12 -> consumeLink() phải từ chối mật khẩu 9 ký tự và chấp nhận 12 ký tự
            $setMin = $this->request('PUT', '/api/admin/management/settings/minimum_password_length', body: [
                'value' => 12,
            ], cookies: $this->qtv['cookies']);
            self::assertSame(200, $setMin['status'], $setMin['rawBody']);

            $knownToken = bin2hex(random_bytes(32));
            (new AccountLinkRepository($this->pdo))->issue($invitedId, 'invite', Hash::sha256($knownToken), $this->qtv['accountId']);

            $tooShort = $this->request('POST', '/api/auth/admin-password-link', body: [
                'token' => $knownToken,
                'purpose' => 'invite',
                'password' => 'Short!123', // 9 chars < 12
                'agreeTerms' => true,
                'agreePrivacy' => true,
            ]);
            self::assertSame(400, $tooShort['status'], $tooShort['rawBody']);
            self::assertStringContainsString('12', (string)($tooShort['body']['error'] ?? $tooShort['rawBody']));

            $strongEnough = $this->request('POST', '/api/auth/admin-password-link', body: [
                'token' => $knownToken,
                'purpose' => 'invite',
                'password' => 'StrongPass!12', // 13 chars >= 12
                'agreeTerms' => true,
                'agreePrivacy' => true,
            ]);
            self::assertSame(200, $strongEnough['status'], $strongEnough['rawBody']);

            $accStatus = (string)$this->pdo->query("SELECT status FROM accounts WHERE id = '{$invitedId}'")->fetchColumn();
            self::assertSame('active', $accStatus);

            // 3. Khi Resend được cấu hình -> gửi mail qua Http NGOÀI transaction (Resend trả 200 -> resend_sent)
            config(['services.resend.key' => 're_test_p2_key', 'mail.default' => 'log']);
            Http::swap(new HttpClientFactory());
            Http::fake([
                'https://api.resend.com/emails' => Http::response(['id' => 're_msg_p2'], 200),
            ]);
            $inv2 = $this->request('POST', '/api/admin/internal-invite', body: [
                'fullName' => 'Biên Tập Resend P2',
                'email' => $inviteEmail2,
                'role' => 'qtnd',
            ], cookies: $this->qtv['cookies']);
            self::assertSame(200, $inv2['status'], $inv2['rawBody']);
            self::assertSame('resend_sent', $inv2['body']['deliveryMode'] ?? null);
            $this->extraAccountIds[] = (string)$inv2['body']['id'];

            Http::assertSent(static function (HttpClientRequest $req) use ($inviteEmail2): bool {
                return $req->url() === 'https://api.resend.com/emails'
                    && in_array($inviteEmail2, (array)($req['to'] ?? []), true);
            });
        } finally {
            Http::swap(new HttpClientFactory());
            config([
                'services.resend.key' => $origResendKey,
                'mail.default' => $origMailDefault,
            ]);
        }
    }

    public function testRagRevokeTierChangeAndLessonSyncInvalidatePythonCacheFailSafe(): void
    {
        $origAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        $origInternalKey = config('scholyx.legacy.AI_INTERNAL_KEY');
        $origQueue = config('queue.default');
        $sfx = strtoupper(bin2hex(random_bytes(3)));
        $docId = "TL_RAG_P2_{$sfx}";
        $lessonId = "BG_P2_RAGSYNC_{$sfx}";
        $lessonRagId = 'TL_BG_' . $lessonId;

        config([
            'scholyx.legacy.AI_SERVICE_URL' => '',
            'scholyx.legacy.AI_INTERNAL_KEY' => 'p2-secret-key',
            'queue.default' => 'sync',
        ]);

        try {
            // 1. Tạo & lập chỉ mục tài liệu RAG ở mức free (local PG index để `so_doan > 0` và `rag_job_state = ready`)
            $save1 = $this->request('POST', '/api/ai/rag/documents', body: [
                'id' => $docId,
                'title' => "Tài liệu P2 {$sfx}",
                'content' => "Định lý hàm số đồng biến nghịch biến P2 {$sfx} dùng để kiểm tra cache RAM Python.",
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'status' => 'approved',
                'accessTier' => 'free',
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $save1['status'], $save1['rawBody']);

            // Tạo trước bài giảng xuất bản (sync local) để kiểm tra luồng LessonRagSyncService revoke ở bước 4
            $createLesson = $this->request('PUT', "/api/cms/lessons/{$lessonId}", body: [
                'id' => $lessonId,
                'title' => "Bài giảng RAG Sync P2 {$sfx}",
                'content' => "Nội dung đạo hàm và cực trị P2 {$sfx}.",
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'published',
                'accessTier' => 'free',
                'displayOrder' => 1,
                'expectedVersion' => 0,
                'assetLinks' => [],
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $createLesson['status'], $createLesson['rawBody']);

            // Bật AI_SERVICE_URL giả lập và fake HTTP cho mọi lệnh xóa cache Python RAM
            config(['scholyx.legacy.AI_SERVICE_URL' => 'http://127.0.0.1:18001']);
            $capturedClearCalls = [];
            Http::swap(new HttpClientFactory());
            Http::fake(function (HttpClientRequest $req) use (&$capturedClearCalls) {
                if (str_ends_with($req->url(), '/index/cache/clear')) {
                    $capturedClearCalls[] = [
                        'url' => $req->url(),
                        'scope' => $req['scope'] ?? null,
                        'doc_ids' => $req['doc_ids'] ?? null,
                        'x_internal_key' => $req->header('X-Internal-Key')[0] ?? null,
                        'x_internal_service_key' => $req->header('X-Internal-Service-Key')[0] ?? null,
                    ];
                    return Http::response(['ok' => true, 'deleted' => 1], 200);
                }
                return Http::response(['ok' => true, 'indexed_chunks' => 1], 200);
            });

            // 2. Đổi muc_truy_cap free -> vip phải gọi /index/cache/clear với scope=doc_ids + headers chuẩn
            $capturedClearCalls = [];
            $saveTier = $this->request('POST', '/api/ai/rag/documents', body: [
                'id' => $docId,
                'title' => "Tài liệu P2 {$sfx}",
                'content' => "Định lý hàm số đồng biến nghịch biến P2 {$sfx} dùng để kiểm tra cache RAM Python.",
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'status' => 'approved',
                'accessTier' => 'vip',
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $saveTier['status'], $saveTier['rawBody']);
            self::assertCount(1, $capturedClearCalls);
            self::assertSame('doc_ids', $capturedClearCalls[0]['scope']);
            self::assertSame([$docId], $capturedClearCalls[0]['doc_ids']);
            self::assertSame('p2-secret-key', $capturedClearCalls[0]['x_internal_key']);
            self::assertSame('p2-secret-key', $capturedClearCalls[0]['x_internal_service_key']);

            // 3. Thu hồi tài liệu (revoked) -> gọi /index/cache/clear với scope=doc_ids
            $capturedClearCalls = [];
            $revoke = $this->request('PATCH', "/api/ai/rag/documents/{$docId}/status", body: [
                'status' => 'revoked',
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $revoke['status'], $revoke['rawBody']);
            self::assertCount(1, $capturedClearCalls);
            self::assertSame([$docId], $capturedClearCalls[0]['doc_ids']);

            // 4. LessonRagSyncService khi bài giảng chuyển sang archived (revoked) -> gọi /index/cache/clear cho TL_BG_*
            $capturedClearCalls = [];
            $archiveLesson = $this->request('DELETE', "/api/cms/lessons/{$lessonId}", cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $archiveLesson['status'], $archiveLesson['rawBody']);
            $syncedIds = array_merge(...array_map(static fn(array $c): array => (array)$c['doc_ids'], $capturedClearCalls));
            self::assertContains($lessonRagId, $syncedIds);

            // 5. Fail-safe: nếu ai_service /index/cache/clear trả 503 / mất kết nối -> thao tác QTND vẫn thành công 200
            Http::fake([
                'http://127.0.0.1:18001/index/cache/clear' => Http::response(['detail' => 'Service down'], 503),
                'http://127.0.0.1:18001/*' => Http::response(['ok' => true, 'indexed_chunks' => 1], 200),
            ]);
            $reDraft = $this->request('PATCH', "/api/ai/rag/documents/{$docId}/status", body: [
                'status' => 'draft',
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $reDraft['status'], $reDraft['rawBody']);
            self::assertSame('draft', $reDraft['body']['document']['trang_thai'] ?? null);

            Http::swap(new HttpClientFactory());
            Http::fake(static function (): never {
                throw new \Illuminate\Http\Client\ConnectionException('Simulated Python AI Service offline');
            });
            $reRevoke = $this->request('PATCH', "/api/ai/rag/documents/{$docId}/status", body: [
                'status' => 'revoked',
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $reRevoke['status'], $reRevoke['rawBody']);
            self::assertSame('revoked', $reRevoke['body']['document']['trang_thai'] ?? null);
        } finally {
            Http::swap(new HttpClientFactory());
            config([
                'scholyx.legacy.AI_SERVICE_URL' => $origAiUrl,
                'scholyx.legacy.AI_INTERNAL_KEY' => $origInternalKey,
                'queue.default' => $origQueue,
            ]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu IN (:a, :b)')->execute([':a' => $docId, ':b' => $lessonRagId]);
            $this->pdo->prepare('DELETE FROM cms_documents WHERE content_id = :id')->execute([':id' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lessonId]);
        }
    }

    public function testScheduledPublishPausesWhenActorLockedAndAllowsActiveQtndTakeover(): void
    {
        $origAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        $origQueue = config('queue.default');
        config(['scholyx.legacy.AI_SERVICE_URL' => '', 'queue.default' => 'sync']);

        $sfx = strtoupper(bin2hex(random_bytes(3)));
        $revLessonId = "BG_P2_REV_{$sfx}";
        $standaloneLessonId = "BG_P2_SOLO_{$sfx}";
        $examId = "DE_P2_LOCK_{$sfx}";
        $bankId = null;
        $questionId = null;

        try {
            // A. Tạo bài giảng có revision hẹn giờ bởi qtnd1
            $rCreate = $this->request('PUT', "/api/cms/lessons/{$revLessonId}", body: [
                'id' => $revLessonId,
                'title' => "Bài giảng Rev P2 {$sfx}",
                'content' => 'Nội dung gốc.',
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'draft',
                'accessTier' => 'free',
                'displayOrder' => 1,
                'expectedVersion' => 0,
                'assetLinks' => [],
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $rCreate['status'], $rCreate['rawBody']);

            $openRev = $this->request('POST', "/api/cms/lessons/{$revLessonId}/revisions/draft", body: [
                'expectedVersion' => 1,
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $openRev['status'], $openRev['rawBody']);
            $draft = $openRev['body']['draft'];

            $schedRev = $this->request('POST', "/api/cms/lessons/{$revLessonId}/revisions/schedule", body: [
                'draftId' => $draft['id'],
                'expectedVersion' => (int)$draft['version'],
                'scheduledPublishAt' => gmdate('c', time() + 3600),
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $schedRev['status'], $schedRev['rawBody']);
            $revId = (string)$schedRev['body']['draft']['id'];

            // B. Tạo bài giảng độc lập hẹn giờ bởi qtnd1
            $sCreate = $this->request('PUT', "/api/cms/lessons/{$standaloneLessonId}", body: [
                'id' => $standaloneLessonId,
                'title' => "Bài giảng Solo P2 {$sfx}",
                'content' => 'Nội dung độc lập hẹn giờ P2.',
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'scheduled',
                'scheduledPublishAt' => gmdate('c', time() + 3600),
                'accessTier' => 'free',
                'displayOrder' => 2,
                'expectedVersion' => 0,
                'assetLinks' => [],
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $sCreate['status'], $sCreate['rawBody']);

            // C. Tạo đề thi hợp lệ hẹn giờ bởi qtnd1
            $bankRes = $this->request('POST', '/api/cms/qtnd/banks', body: [
                'title' => "Kho P2 {$sfx}",
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'status' => 'active',
                'tier' => 'free',
            ], cookies: $this->qtnd1['cookies']);
            $bankId = (string)$bankRes['body']['item']['ma_ngan_hang'];

            $qRes = $this->request('POST', '/api/cms/qtnd/questions', body: [
                'bankId' => $bankId,
                'topicId' => 'TOAN_KSHS',
                'content' => "Câu hỏi P2 {$sfx}",
                'format' => 'nhieu_lua_chon',
                'level' => 'biet',
                'tier' => 'free',
                'status' => 'published',
                'options' => ['A', 'B', 'C', 'D'],
                'answer' => 0,
                'explanation' => 'Lời giải P2.',
            ], cookies: $this->qtnd1['cookies']);
            $questionId = (string)$qRes['body']['item']['ma_cau_hoi'];

            $this->pdo->prepare(
                "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, ten_de, loai_de, thoi_gian_phut, trang_thai, muc_truy_cap, thang_diem, nguong_dat, phien_ban, created_by, updated_by)
                 VALUES (:id, 'TOAN', :title, :title, 'luyen_de', 30, 'draft', 'free', 10.00, 5.00, 1, CAST(:actor AS uuid), CAST(:actor AS uuid))"
            )->execute([':id' => $examId, ':title' => "Đề hẹn giờ P2 {$sfx}", ':actor' => $this->qtnd1['accountId']]);
            $this->pdo->prepare(
                "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da, phien_ban_cau_hoi)
                 VALUES (:de, :q, 'phan_I', 1, 10.00, 1)"
            )->execute([':de' => $examId, ':q' => $questionId]);

            $schedExam = $this->request('PATCH', "/api/cms/qtnd/exams/{$examId}/status", body: [
                'status' => 'scheduled',
                'scheduledPublishAt' => gmdate('c', time() + 3600),
                'expectedVersion' => 1,
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $schedExam['status'], $schedExam['rawBody']);

            // QTV khóa tài khoản qtnd1
            $lockRes = $this->request('POST', "/api/admin/accounts/{$this->qtnd1['accountId']}/lock", body: [
                'reason' => 'Kiểm thử khóa tài khoản P2',
            ], cookies: $this->qtv['cookies']);
            self::assertSame(200, $lockRes['status'], $lockRes['rawBody']);

            // Đưa cả 3 bản ghi đến thời điểm quá hạn xuất bản
            $this->pdo->prepare("UPDATE cms_lesson_revisions SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE id = CAST(:id AS uuid)")
                ->execute([':id' => $revId]);
            $this->pdo->prepare("UPDATE bai_giang SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE ma_bai_giang = :id")
                ->execute([':id' => $standaloneLessonId]);
            $this->pdo->prepare("UPDATE de_thi SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE ma_de = :id")
                ->execute([':id' => $examId]);

            // Chạy ScheduledPublishService: cả 3 KHÔNG được xuất bản mà chuyển về in_review + ghi audit log
            $pausedSummary = (new ScheduledPublishService())->publishDue(false);
            self::assertNotContains($revLessonId, $pausedSummary['publishedLessonRevisions']);
            self::assertNotContains($standaloneLessonId, $pausedSummary['publishedStandaloneLessons']);
            self::assertNotContains($examId, $pausedSummary['publishedExams']);
            $pausedIds = array_column($pausedSummary['pausedActorLocked'], 'id');
            self::assertContains($revLessonId, $pausedIds);
            self::assertContains($standaloneLessonId, $pausedIds);
            self::assertContains($examId, $pausedIds);

            self::assertSame('in_review', $this->pdo->query("SELECT state FROM cms_lesson_revisions WHERE id = '{$revId}'")->fetchColumn());
            self::assertSame('in_review', $this->pdo->query("SELECT trang_thai FROM bai_giang WHERE ma_bai_giang = '{$standaloneLessonId}'")->fetchColumn());
            self::assertSame('in_review', $this->pdo->query("SELECT trang_thai FROM de_thi WHERE ma_de = '{$examId}'")->fetchColumn());

            $auditCnt = (int)$this->pdo->query(
                "SELECT COUNT(*) FROM audit_logs
                 WHERE action = 'CMS_SCHEDULED_PUBLISH_PAUSED_ACTOR_LOCKED'
                   AND target_id IN ('{$revLessonId}', '{$standaloneLessonId}', '{$examId}')"
            )->fetchColumn();
            self::assertSame(3, $auditCnt);

            // Tiếp quản (Takeover): qtnd2 (đang active) nhận lại và hẹn giờ lại cả 3 bản ghi -> updated_by đổi sang qtnd2
            $revRow = $this->pdo->query("SELECT version FROM cms_lesson_revisions WHERE id = '{$revId}'")->fetch(PDO::FETCH_ASSOC);
            $reSchedRev = $this->request('POST', "/api/cms/lessons/{$revLessonId}/revisions/schedule", body: [
                'draftId' => $revId,
                'expectedVersion' => (int)$revRow['version'],
                'scheduledPublishAt' => gmdate('c', time() + 3600),
            ], cookies: $this->qtnd2['cookies']);
            self::assertSame(200, $reSchedRev['status'], $reSchedRev['rawBody']);

            $soloVer = (int)$this->pdo->query("SELECT phien_ban FROM bai_giang WHERE ma_bai_giang = '{$standaloneLessonId}'")->fetchColumn();
            $reSchedSolo = $this->request('PUT', "/api/cms/lessons/{$standaloneLessonId}", body: [
                'id' => $standaloneLessonId,
                'title' => "Bài giảng Solo P2 {$sfx}",
                'content' => 'Nội dung độc lập được qtnd2 tiếp quản.',
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'scheduled',
                'scheduledPublishAt' => gmdate('c', time() + 3600),
                'accessTier' => 'free',
                'displayOrder' => 2,
                'expectedVersion' => $soloVer,
                'assetLinks' => [],
            ], cookies: $this->qtnd2['cookies']);
            self::assertSame(200, $reSchedSolo['status'], $reSchedSolo['rawBody']);

            $examVer = (int)$this->pdo->query("SELECT phien_ban FROM de_thi WHERE ma_de = '{$examId}'")->fetchColumn();
            $reSchedExam = $this->request('PATCH', "/api/cms/qtnd/exams/{$examId}/status", body: [
                'status' => 'scheduled',
                'scheduledPublishAt' => gmdate('c', time() + 3600),
                'expectedVersion' => $examVer,
            ], cookies: $this->qtnd2['cookies']);
            self::assertSame(200, $reSchedExam['status'], $reSchedExam['rawBody']);

            // Verify updated_by đã sang qtnd2 cho cả 3
            self::assertSame($this->qtnd2['accountId'], $this->pdo->query("SELECT updated_by::text FROM cms_lesson_revisions WHERE id = '{$revId}'")->fetchColumn());
            self::assertSame($this->qtnd2['accountId'], $this->pdo->query("SELECT updated_by::text FROM bai_giang WHERE ma_bai_giang = '{$standaloneLessonId}'")->fetchColumn());
            self::assertSame($this->qtnd2['accountId'], $this->pdo->query("SELECT updated_by::text FROM de_thi WHERE ma_de = '{$examId}'")->fetchColumn());

            // Đến giờ lần 2 -> publishDue() xuất bản trơn tru cả 3 bản ghi!
            $this->pdo->prepare("UPDATE cms_lesson_revisions SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE id = CAST(:id AS uuid)")
                ->execute([':id' => $revId]);
            $this->pdo->prepare("UPDATE bai_giang SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE ma_bai_giang = :id")
                ->execute([':id' => $standaloneLessonId]);
            $this->pdo->prepare("UPDATE de_thi SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE ma_de = :id")
                ->execute([':id' => $examId]);

            $pubSummary = (new ScheduledPublishService())->publishDue(false);
            self::assertContains($revLessonId, $pubSummary['publishedLessonRevisions']);
            self::assertContains($standaloneLessonId, $pubSummary['publishedStandaloneLessons']);
            self::assertContains($examId, $pubSummary['publishedExams']);
            self::assertSame('published', $this->pdo->query("SELECT trang_thai FROM bai_giang WHERE ma_bai_giang = '{$revLessonId}'")->fetchColumn());
            self::assertSame('published', $this->pdo->query("SELECT trang_thai FROM bai_giang WHERE ma_bai_giang = '{$standaloneLessonId}'")->fetchColumn());
            self::assertSame('published', $this->pdo->query("SELECT trang_thai FROM de_thi WHERE ma_de = '{$examId}'")->fetchColumn());
        } finally {
            Http::swap(new HttpClientFactory());
            config([
                'scholyx.legacy.AI_SERVICE_URL' => $origAiUrl,
                'queue.default' => $origQueue,
            ]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu IN (:a, :b)')
                ->execute([':a' => 'TL_BG_' . $revLessonId, ':b' => 'TL_BG_' . $standaloneLessonId]);
            $this->pdo->prepare('DELETE FROM cms_lesson_revisions WHERE lesson_id IN (:a, :b)')
                ->execute([':a' => $revLessonId, ':b' => $standaloneLessonId]);
            $this->pdo->prepare('DELETE FROM cms_documents WHERE content_id IN (:a, :b)')
                ->execute([':a' => $revLessonId, ':b' => $standaloneLessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang IN (:a, :b)')
                ->execute([':a' => $revLessonId, ':b' => $standaloneLessonId]);
            $this->pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de = :id')->execute([':id' => $examId]);
            $this->pdo->prepare('DELETE FROM de_thi WHERE ma_de = :id')->execute([':id' => $examId]);
            if ($questionId !== null) {
                $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $questionId]);
            }
            if ($bankId !== null) {
                $this->pdo->prepare('DELETE FROM ngan_hang_cau_hoi WHERE ma_ngan_hang = :id')->execute([':id' => $bankId]);
            }
        }
    }

    public function testAuditLogsAndCsvIncludeActorNameWithCompatibleHeader(): void
    {
        // Trigger a real setting update by QTV so audit_logs & settings history contain our QTV's actor_name
        $upd = $this->request('PUT', '/api/admin/management/settings/free_ai_daily_limit', body: [
            'value' => 9,
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $upd['status'], $upd['rawBody']);

        // 1. GET /api/admin/sys/audit
        $sysAudit = $this->request('GET', '/api/admin/sys/audit', query: [
            'action' => 'SYSTEM_SETTING_UPDATE',
            'target' => 'free_ai_daily_limit',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $sysAudit['status'], $sysAudit['rawBody']);
        self::assertNotEmpty($sysAudit['body']['items']);
        self::assertSame('Nguyễn Quản Trị P2', $sysAudit['body']['items'][0]['actor_name'] ?? null);

        // 2. GET /api/admin/sys/audit.csv — tương thích ngược tiền tố header và có cột actor_name ở cuối
        $csv = $this->request('GET', '/api/admin/sys/audit.csv', query: [
            'action' => 'SYSTEM_SETTING_UPDATE',
            'target' => 'free_ai_daily_limit',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $csv['status'], $csv['rawBody']);
        self::assertStringStartsWith(
            "\xEF\xBB\xBFid,actor_email,action,target_id,details,created_at,actor_name",
            $csv['rawBody']
        );
        self::assertStringContainsString('Nguyễn Quản Trị P2', $csv['rawBody']);

        // 3. GET /api/admin/audit (recentAudit)
        $recent = $this->request('GET', '/api/admin/audit', cookies: $this->qtv['cookies']);
        self::assertSame(200, $recent['status'], $recent['rawBody']);
        $foundRecent = array_values(array_filter(
            $recent['body']['items'] ?? [],
            static fn(array $row): bool => ($row['action'] ?? '') === 'SYSTEM_SETTING_UPDATE'
                && ($row['target_id'] ?? '') === 'free_ai_daily_limit'
        ));
        self::assertNotEmpty($foundRecent);
        self::assertSame('Nguyễn Quản Trị P2', $foundRecent[0]['actor_name'] ?? null);

        // 4. GET /api/admin/management/settings (settings history)
        $settingsRes = $this->request('GET', '/api/admin/management/settings', cookies: $this->qtv['cookies']);
        self::assertSame(200, $settingsRes['status'], $settingsRes['rawBody']);
        self::assertNotEmpty($settingsRes['body']['history']);
        self::assertSame('Nguyễn Quản Trị P2', $settingsRes['body']['history'][0]['actor_name'] ?? null);
    }
}
