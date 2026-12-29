<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PDO;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * Phase 3 (QTV <-> QTND):
 * 1. Strict separation of real transactions vs demo transactions (`la_demo = true` never leaks into real lists;
 *    `demoTransactions()` returns all `la_demo = true` rows even when `ma_tham_chieu_client IS NULL`).
 * 2. `BillingAdminRepository::conversion()` uses `dang_ky_pre` as the sole Single Source of Truth (revoked/refunded never counted).
 * 3. QTV manual VIP grant/extend (`POST /api/admin/management/vip/subscriptions/manual-grant`) and revoke
 *    (`POST /api/admin/management/vip/subscriptions/{id}/revoke`) gated by `vip.transactions`, keeping single active row,
 *    logging `VIP_MANUAL_GRANT` / `VIP_SUBSCRIPTION_REVOKED`, and preserving student study/mistake history on downgrade.
 * 4. Expanded QTV Dashboard `#27` (`GET /api/admin/sys/overview`): read-only `contentHealth` (with DISTINCT lesson counting across
 *    `bai_giang` + `cms_lesson_revisions`) & `ragAndFeedbackHealth` (`tai_lieu_tri_thuc`, `phan_hoi`, `tin_nhan_ai`).
 */
final class Phase3QtvVipManualControlAndDashboardTest extends TestCaseHelper
{
    private PDO $pdo;

    /** @var array<string, mixed> */
    private array $qtv = [];
    /** @var array<string, mixed> */
    private array $qtnd = [];
    /** @var array<string, mixed> */
    private array $student = [];
    /** @var string[] */
    private array $extraAccountIds = [];
    /** @var string[] */
    private array $createdRoles = [];
    /** @var string[] */
    private array $createdTxIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->qtv = $this->createPureRoleUser('qtv', 'QTV Phase 3');
        $this->qtnd = $this->createPureRoleUser('qtnd', 'QTND Phase 3');
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Học Sinh Phase 3']);
    }

    protected function tearDown(): void
    {
        foreach ($this->createdTxIds as $txId) {
            try {
                $this->pdo->prepare('DELETE FROM giao_dich WHERE id = CAST(:id AS uuid)')->execute([':id' => $txId]);
            } catch (\Throwable) {
            }
        }

        $allAccounts = array_values(array_unique(array_filter([
            $this->qtv['accountId'] ?? null,
            $this->qtnd['accountId'] ?? null,
            $this->student['accountId'] ?? null,
            ...$this->extraAccountIds,
        ])));
        foreach ($allAccounts as $accId) {
            try {
                $this->pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('DELETE FROM giao_dich WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('DELETE FROM so_cau_sai WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('DELETE FROM phan_hoi WHERE ma_tai_khoan = CAST(:id AS uuid)')->execute([':id' => $accId]);
                $this->pdo->prepare('DELETE FROM audit_logs WHERE actor_id = CAST(:id AS uuid)')->execute([':id' => $accId]);
            } catch (\Throwable) {
            }
            $this->cleanupTestAccount((string)$accId);
        }

        foreach ($this->createdRoles as $roleId) {
            try {
                $this->pdo->prepare('DELETE FROM account_roles WHERE role_id = :r')->execute([':r' => $roleId]);
                $this->pdo->prepare('DELETE FROM role_permissions WHERE role_id = :r')->execute([':r' => $roleId]);
                $this->pdo->prepare('DELETE FROM roles WHERE id = :r')->execute([':r' => $roleId]);
            } catch (\Throwable) {
            }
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

    /**
     * @param string[] $permissions
     * @return array<string, mixed>
     */
    private function createCustomRoleUser(string $rolePrefix, array $permissions): array
    {
        $roleId = strtolower($rolePrefix . '_' . bin2hex(random_bytes(3)));
        $this->createdRoles[] = $roleId;
        $this->pdo->prepare('INSERT INTO roles(id, description) VALUES (:id, :desc)')
            ->execute([':id' => $roleId, ':desc' => 'Phase 3 test role ' . $roleId]);
        foreach ($permissions as $perm) {
            $this->pdo->prepare('INSERT INTO role_permissions(role_id, permission_id) VALUES (:r, :p) ON CONFLICT DO NOTHING')
                ->execute([':r' => $roleId, ':p' => $perm]);
        }

        $user = $this->createAuthenticatedUser(['student'], ['fullName' => 'Staff ' . $roleId]);
        $this->extraAccountIds[] = $user['accountId'];
        $this->pdo->prepare('DELETE FROM account_roles WHERE account_id = CAST(:acc AS uuid)')
            ->execute([':acc' => $user['accountId']]);
        $this->pdo->prepare('INSERT INTO account_roles(account_id, role_id) VALUES (CAST(:acc AS uuid), :r)')
            ->execute([':acc' => $user['accountId'], ':r' => $roleId]);
        return $user;
    }

    public function testRealTransactionsExcludeDemoAndDemoTransactionsIncludeAllDemoRows(): void
    {
        $planId = (string)$this->pdo->query("SELECT id::text FROM goi_pre WHERE ma_goi = 'PRE_30' LIMIT 1")->fetchColumn();
        self::assertNotSame('', $planId);
        $sfx = strtoupper(bin2hex(random_bytes(3)));

        // 1. Giao dịch thật (la_demo = false, ma_tham_chieu_client = NULL)
        $realStmt = $this->pdo->prepare(
            "INSERT INTO giao_dich (ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi, so_tien_vnd, trang_thai, la_demo, paid_at, created_at)
             VALUES (:code, CAST(:acc AS uuid), CAST(:gid AS uuid), 'PRE_30', 'Gói PRE 30 ngày', 79000, 'paid', false, NOW(), NOW())
             RETURNING id::text"
        );
        $realStmt->execute([':code' => "P3_REAL_{$sfx}", ':acc' => $this->student['accountId'], ':gid' => $planId]);
        $realId = (string)$realStmt->fetchColumn();
        $this->createdTxIds[] = $realId;

        // 2. Giao dịch demo KHÔNG có ma_tham_chieu_client (trước đây bị lọt sang transactions() và thiếu ở demoTransactions())
        $demoNullStmt = $this->pdo->prepare(
            "INSERT INTO giao_dich (ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, so_tien_vnd, trang_thai, la_demo, paid_at, created_at)
             VALUES (:code, CAST(:acc AS uuid), CAST(:gid AS uuid), 'PRE_30', 99000, 'paid', true, NOW(), NOW())
             RETURNING id::text"
        );
        $demoNullStmt->execute([':code' => "P3_DEMONULL_{$sfx}", ':acc' => $this->student['accountId'], ':gid' => $planId]);
        $demoNullId = (string)$demoNullStmt->fetchColumn();
        $this->createdTxIds[] = $demoNullId;

        // 3. Giao dịch demo CÓ ma_tham_chieu_client
        $demoRef = 'TXN-' . random_int(100000, 999999);
        $demoRefStmt = $this->pdo->prepare(
            "INSERT INTO giao_dich (ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi, ma_tham_chieu_client, phuong_thuc, so_tien_vnd, trang_thai, la_demo, completed_at, created_at)
             VALUES (:code, CAST(:acc AS uuid), CAST(:gid AS uuid), 'PRE_30', 'Gói PRE 30 ngày', :ref, 'vietqr', 79000, 'simulated', true, NOW(), NOW())
             RETURNING id::text"
        );
        $demoRefStmt->execute([
            ':code' => "P3_DEMOREF_{$sfx}",
            ':acc' => $this->student['accountId'],
            ':gid' => $planId,
            ':ref' => $demoRef,
        ]);
        $demoRefId = (string)$demoRefStmt->fetchColumn();
        $this->createdTxIds[] = $demoRefId;

        // GET /vip/transactions & /vip/overview CHỈ chứa giao dịch thật
        $realTxRes = $this->request('GET', '/api/admin/management/vip/transactions', cookies: $this->qtv['cookies']);
        self::assertSame(200, $realTxRes['status'], $realTxRes['rawBody']);
        $realIds = array_column($realTxRes['body']['items'] ?? [], 'id');
        self::assertContains($realId, $realIds);
        self::assertNotContains($demoNullId, $realIds);
        self::assertNotContains($demoRefId, $realIds);

        $overviewRes = $this->request('GET', '/api/admin/management/vip/overview', cookies: $this->qtv['cookies']);
        self::assertSame(200, $overviewRes['status'], $overviewRes['rawBody']);
        $ovIds = array_column($overviewRes['body']['transactions'] ?? [], 'id');
        self::assertContains($realId, $ovIds);
        self::assertNotContains($demoNullId, $ovIds);
        self::assertNotContains($demoRefId, $ovIds);

        // GET /vip/demo-transactions lấy ĐẦY ĐỦ cả 2 bản ghi la_demo=true (kể cả ma_tham_chieu_client IS NULL) và không chứa giao dịch thật
        $demoRes = $this->request('GET', '/api/admin/management/vip/demo-transactions', cookies: $this->qtv['cookies']);
        self::assertSame(200, $demoRes['status'], $demoRes['rawBody']);
        $demoItems = $demoRes['body']['items'] ?? [];
        $demoIds = array_column($demoItems, 'id');
        self::assertContains($demoNullId, $demoIds);
        self::assertContains($demoRefId, $demoIds);
        self::assertNotContains($realId, $demoIds);

        $nullRow = array_values(array_filter($demoItems, static fn(array $r): bool => ($r['id'] ?? '') === $demoNullId))[0] ?? null;
        self::assertNotNull($nullRow);
        self::assertSame("P3_DEMONULL_{$sfx}", $nullRow['client_reference'] ?? null);
        self::assertNotEmpty($nullRow['plan_name'] ?? '');
    }

    public function testConversionMatchesDangKyPreSingleSourceOfTruthWhenSubscriptionRevoked(): void
    {
        $planId = (string)$this->pdo->query("SELECT id::text FROM goi_pre WHERE ma_goi = 'PRE_30' LIMIT 1")->fetchColumn();

        $baseReport = $this->request('GET', '/api/admin/management/vip/reports', ['days' => '90'], cookies: $this->qtv['cookies']);
        $baseOverview = $this->request('GET', '/api/admin/sys/overview', cookies: $this->qtv['cookies']);
        self::assertSame(200, $baseReport['status']);
        self::assertSame(200, $baseOverview['status']);
        $baseActivePre = (int)$baseReport['body']['conversion']['active_pre'];
        self::assertSame($baseActivePre, (int)$baseOverview['body']['conversion']['active_pre']);

        // Chèn giao dịch paid thật gần đây + 1 bản ghi dang_ky_pre đã REVOKED -> tuyệt đối không đếm là active_pre
        $txStmt = $this->pdo->prepare(
            "INSERT INTO giao_dich (ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, so_tien_vnd, trang_thai, la_demo, paid_at, created_at)
             VALUES (:code, CAST(:acc AS uuid), CAST(:gid AS uuid), 'PRE_30', 79000, 'paid', false, NOW(), NOW())
             RETURNING id::text"
        );
        $txStmt->execute([':code' => 'P3_CONV_' . strtoupper(bin2hex(random_bytes(3))), ':acc' => $this->student['accountId'], ':gid' => $planId]);
        $this->createdTxIds[] = (string)$txStmt->fetchColumn();

        $this->pdo->prepare(
            "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat, huy_luc)
             VALUES (:dk, CAST(:acc AS uuid), 'PRE_30', NOW() - INTERVAL '2 days', NOW() + INTERVAL '28 days', 'revoked', 'thanh_toan', NOW())"
        )->execute([
            ':dk' => 'DK_REV_P3_' . strtoupper(bin2hex(random_bytes(3))),
            ':acc' => $this->student['accountId'],
        ]);

        $afterRevokedReport = $this->request('GET', '/api/admin/management/vip/reports', ['days' => '90'], cookies: $this->qtv['cookies']);
        $afterRevokedOverview = $this->request('GET', '/api/admin/sys/overview', cookies: $this->qtv['cookies']);
        self::assertSame($baseActivePre, (int)$afterRevokedReport['body']['conversion']['active_pre']);
        self::assertSame($baseActivePre, (int)$afterRevokedOverview['body']['conversion']['active_pre']);

        // Khi QTV cấp VIP hoạt động -> cả /reports và /sys/overview tăng khớp đúng +1
        $grant = $this->request('POST', '/api/admin/management/vip/subscriptions/manual-grant', body: [
            'accountId' => $this->student['accountId'],
            'planCode' => 'PRE_30',
            'reason' => 'Kiểm thử đồng bộ tỷ lệ chuyển đổi PRE',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $grant['status'], $grant['rawBody']);

        $afterGrantReport = $this->request('GET', '/api/admin/management/vip/reports', ['days' => '90'], cookies: $this->qtv['cookies']);
        $afterGrantOverview = $this->request('GET', '/api/admin/sys/overview', cookies: $this->qtv['cookies']);
        self::assertSame($baseActivePre + 1, (int)$afterGrantReport['body']['conversion']['active_pre']);
        self::assertSame($baseActivePre + 1, (int)$afterGrantOverview['body']['conversion']['active_pre']);
    }

    public function testManualVipGrantAndExtendRbacGuardsAndSingleActiveSubscription(): void
    {
        $plansOnlyStaff = $this->createCustomRoleUser('vip_plans_only', ['vip.plans']);
        $txOnlyStaff = $this->createCustomRoleUser('vip_tx_only', ['vip.transactions']);

        // 1. RBAC guards: qtnd, student, và role chỉ có vip.plans bị chặn 403
        foreach ([$this->qtnd['cookies'], $this->student['cookies'], $plansOnlyStaff['cookies']] as $cookies) {
            $denied = $this->request('POST', '/api/admin/management/vip/subscriptions/manual-grant', body: [
                'email' => $this->student['email'],
                'planCode' => 'PRE_30',
                'reason' => 'Không được phép cấp VIP',
            ], cookies: $cookies);
            self::assertSame(403, $denied['status'], $denied['rawBody']);
        }

        // Validation guards: lý do ngắn, số ngày sai, cấp cho QTND (không phải student) -> 400
        self::assertSame(400, $this->request('POST', '/api/admin/management/vip/subscriptions/manual-grant', body: [
            'email' => $this->student['email'],
            'planCode' => 'PRE_30',
            'reason' => 'ngắn',
        ], cookies: $this->qtv['cookies'])['status']);

        self::assertSame(400, $this->request('POST', '/api/admin/management/vip/subscriptions/manual-grant', body: [
            'email' => $this->student['email'],
            'planCode' => 'PRE_30',
            'durationDays' => 0,
            'reason' => 'Số ngày không hợp lệ',
        ], cookies: $this->qtv['cookies'])['status']);

        self::assertSame(400, $this->request('POST', '/api/admin/management/vip/subscriptions/manual-grant', body: [
            'accountId' => $this->qtnd['accountId'],
            'planCode' => 'PRE_30',
            'reason' => 'Không được cấp VIP cho QTND',
        ], cookies: $this->qtv['cookies'])['status']);

        self::assertSame(404, $this->request('POST', '/api/admin/management/vip/subscriptions/manual-grant', body: [
            'email' => 'khongtontai_p3@astrapeidia.local',
            'planCode' => 'PRE_30',
            'reason' => 'Kiểm thử tài khoản không tồn tại',
        ], cookies: $this->qtv['cookies'])['status']);

        // 2. Role chỉ có `vip.transactions` (không có `admin.accounts`) vẫn xem được subscriptions và cấp VIP bằng email trực tiếp
        $subsForTxStaff = $this->request('GET', '/api/admin/management/vip/subscriptions', cookies: $txOnlyStaff['cookies']);
        self::assertSame(200, $subsForTxStaff['status'], $subsForTxStaff['rawBody']);

        $grant1 = $this->request('POST', '/api/admin/management/vip/subscriptions/manual-grant', body: [
            'email' => $this->student['email'],
            'planCode' => 'PRE_30',
            'reason' => 'Học bổng học sinh xuất sắc đợt 1',
        ], cookies: $txOnlyStaff['cookies']);
        self::assertSame(200, $grant1['status'], $grant1['rawBody']);
        self::assertTrue($grant1['body']['ok'] ?? false);
        self::assertFalse($grant1['body']['subscription']['isRenewal'] ?? true);
        self::assertSame('cap_tay', $grant1['body']['subscription']['nguon_kich_hoat'] ?? null);
        $subId = (string)$grant1['body']['subscription']['ma_dang_ky'];
        $firstExpTs = strtotime((string)$grant1['body']['subscription']['expiresAt']);
        self::assertGreaterThan(time() + 29 * 86400, $firstExpTs);

        // Kiểm tra cột ma_cap_tay & audit_logs VIP_MANUAL_GRANT
        $stampedActor = (string)$this->pdo->query("SELECT ma_cap_tay::text FROM dang_ky_pre WHERE ma_dang_ky = '{$subId}'")->fetchColumn();
        self::assertSame($txOnlyStaff['accountId'], $stampedActor);

        $auditCnt1 = (int)$this->pdo->query(
            "SELECT COUNT(*) FROM audit_logs WHERE action = 'VIP_MANUAL_GRANT' AND target_id = '{$subId}'"
        )->fetchColumn();
        self::assertSame(1, $auditCnt1);

        // Học sinh nhận quyền VIP ngay lập tức trên mọi endpoint
        $meVip = $this->request('GET', '/api/auth/me', cookies: $this->student['cookies']);
        self::assertSame('vip', $meVip['body']['user']['vipTier'] ?? null);
        $quotaVip = $this->request('GET', '/api/practice/quota', cookies: $this->student['cookies']);
        self::assertTrue($quotaVip['body']['isVip'] ?? false);
        self::assertNull($quotaVip['body']['dailyLimit']);
        $aiVip = $this->request('GET', '/api/ai/status', cookies: $this->student['cookies']);
        self::assertSame(50, $aiVip['body']['quota']['dailyLimit'] ?? null);

        // 3. QTV gia hạn thêm 15 ngày bằng UUID -> cộng dồn hạn & giữ đúng 1 bản ghi active duy nhất
        $grant2 = $this->request('POST', '/api/admin/management/vip/subscriptions/manual-grant', body: [
            'accountId' => $this->student['accountId'],
            'planCode' => 'PRE_30',
            'durationDays' => 15,
            'reason' => 'Gia hạn bù bảo trì hệ thống 15 ngày',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $grant2['status'], $grant2['rawBody']);
        self::assertTrue($grant2['body']['subscription']['isRenewal'] ?? false);
        self::assertSame($subId, $grant2['body']['subscription']['ma_dang_ky'] ?? null);
        $secondExpTs = strtotime((string)$grant2['body']['subscription']['expiresAt']);
        self::assertGreaterThanOrEqual($firstExpTs + 14 * 86400, $secondExpTs);

        $activeRows = (int)$this->pdo->query(
            "SELECT COUNT(*) FROM dang_ky_pre WHERE ma_tai_khoan = '{$this->student['accountId']}' AND trang_thai = 'active'"
        )->fetchColumn();
        self::assertSame(1, $activeRows);
    }

    public function testManualVipRevokeDowngradesImmediatelyPreservesStudyHistoryAndAudits(): void
    {
        // Cấp VIP cho học sinh và chèn sẵn 1 lỗi sai vào so_cau_sai
        $grant = $this->request('POST', '/api/admin/management/vip/subscriptions/manual-grant', body: [
            'accountId' => $this->student['accountId'],
            'planCode' => 'PRE_30',
            'reason' => 'Cấp VIP trước khi kiểm thử thu hồi',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $grant['status'], $grant['rawBody']);
        $subId = (string)$grant['body']['subscription']['ma_dang_ky'];

        $sampleQ = (string)$this->pdo->query("SELECT ma_cau_hoi FROM cau_hoi WHERE trang_thai = 'published' LIMIT 1")->fetchColumn();
        self::assertNotSame('', $sampleQ);
        $this->pdo->prepare(
            "INSERT INTO so_cau_sai (ma_tai_khoan, ma_cau_hoi, so_lan_sai, da_khac_phuc, lan_sai_cuoi)
             VALUES (CAST(:acc AS uuid), :qid, 2, false, NOW())
             ON CONFLICT DO NOTHING"
        )->execute([':acc' => $this->student['accountId'], ':qid' => $sampleQ]);

        // RBAC & Validation checks
        self::assertSame(403, $this->request('POST', "/api/admin/management/vip/subscriptions/{$subId}/revoke", body: [
            'reason' => 'QTND không được thu hồi VIP',
        ], cookies: $this->qtnd['cookies'])['status']);

        self::assertSame(400, $this->request('POST', "/api/admin/management/vip/subscriptions/{$subId}/revoke", body: [
            'reason' => 'ngắn',
        ], cookies: $this->qtv['cookies'])['status']);

        self::assertSame(404, $this->request('POST', '/api/admin/management/vip/subscriptions/SUB_NON_EXISTENT_P3/revoke', body: [
            'reason' => 'Kiểm thử mã không tồn tại',
        ], cookies: $this->qtv['cookies'])['status']);

        // QTV thu hồi thuê bao
        $revokeRes = $this->request('POST', "/api/admin/management/vip/subscriptions/{$subId}/revoke", body: [
            'reason' => 'Thu hồi theo yêu cầu kết thúc chương trình dùng thử',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(200, $revokeRes['status'], $revokeRes['rawBody']);
        self::assertSame('revoked', $revokeRes['body']['subscription']['status'] ?? null);
        self::assertNotEmpty($revokeRes['body']['subscription']['huy_luc'] ?? null);

        // Ghi Audit Log VIP_SUBSCRIPTION_REVOKED
        $auditCnt = (int)$this->pdo->query(
            "SELECT COUNT(*) FROM audit_logs WHERE action = 'VIP_SUBSCRIPTION_REVOKED' AND target_id = '{$subId}'"
        )->fetchColumn();
        self::assertSame(1, $auditCnt);

        // Thu hồi lặp lại bị chặn 409
        $doubleRevoke = $this->request('POST', "/api/admin/management/vip/subscriptions/{$subId}/revoke", body: [
            'reason' => 'Thử thu hồi lần hai',
        ], cookies: $this->qtv['cookies']);
        self::assertSame(409, $doubleRevoke['status'], $doubleRevoke['rawBody']);

        // Học sinh hạ về Free ngay lập tức nhưng Sổ câu sai cũ vẫn nguyên vẹn 100%
        $meFree = $this->request('GET', '/api/auth/me', cookies: $this->student['cookies']);
        self::assertSame('free', $meFree['body']['user']['vipTier'] ?? null);
        self::assertNull($meFree['body']['user']['vipExpiresAt']);

        $quotaFree = $this->request('GET', '/api/practice/quota', cookies: $this->student['cookies']);
        self::assertFalse($quotaFree['body']['isVip'] ?? true);
        self::assertSame(30, $quotaFree['body']['dailyLimit'] ?? null);

        $aiFree = $this->request('GET', '/api/ai/status', cookies: $this->student['cookies']);
        self::assertSame(10, $aiFree['body']['quota']['dailyLimit'] ?? null);

        $mistakes = $this->request('GET', '/api/practice/mistakes', cookies: $this->student['cookies']);
        self::assertSame(200, $mistakes['status'], $mistakes['rawBody']);
        self::assertGreaterThanOrEqual(1, count($mistakes['body']['items'] ?? []));
    }

    public function testDashboardOverviewContentRagFeedbackHealthAndDistinctLessonCounting(): void
    {
        $sfx = strtoupper(bin2hex(random_bytes(3)));
        $schedLessonId = "BG_P3_SCHED_{$sfx}";
        $pubLessonId = "BG_P3_PUB_{$sfx}";
        $ragBrokenId = "TL_RAG_P3_BROKEN_{$sfx}";
        $sessionId = 'AI_P3_' . $sfx;
        $revId1 = (string)Str::uuid();
        $revId2 = (string)Str::uuid();
        $fbId = null;
        $msgId = null;

        try {
            $base = $this->request('GET', '/api/admin/sys/overview', cookies: $this->qtv['cookies']);
            self::assertSame(200, $base['status'], $base['rawBody']);
            self::assertArrayHasKey('contentHealth', $base['body']);
            self::assertArrayHasKey('ragAndFeedbackHealth', $base['body']);

            $bLessons = $base['body']['contentHealth']['lessons'];
            $bRag = $base['body']['ragAndFeedbackHealth']['rag'];
            $bFb = $base['body']['ragAndFeedbackHealth']['feedback'];

            // 1. Tạo bài giảng có bai_giang.trang_thai = 'scheduled' VÀ đồng thời có revision mở state = 'scheduled'
            //    -> `lessons.scheduled` CHỈ được tăng +1 (không đếm trùng!)
            $this->pdo->prepare(
                "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, scheduled_publish_at, phien_ban)
                 VALUES (:id, 'TOAN_KSHS', :title, 'Nội dung P3', 'scheduled', 'free', NOW() + INTERVAL '2 hours', 1)"
            )->execute([':id' => $schedLessonId, ':title' => "Bài giảng P3 Sched {$sfx}"]);

            $this->pdo->prepare(
                "INSERT INTO cms_lesson_revisions (id, lesson_id, state, base_version, version, scheduled_publish_at, snapshot)
                 VALUES (CAST(:rid AS uuid), :lid, 'scheduled', 1, 1, NOW() + INTERVAL '2 hours', '{}'::jsonb)"
            )->execute([':rid' => $revId1, ':lid' => $schedLessonId]);

            // 2. Tạo bài giảng published có 1 revision mở state = 'in_review' -> published +1, inReview +1
            $this->pdo->prepare(
                "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, phien_ban)
                 VALUES (:id, 'TOAN_KSHS', :title, 'Nội dung xuất bản P3', 'published', 'free', 1)"
            )->execute([':id' => $pubLessonId, ':title' => "Bài giảng P3 Pub {$sfx}"]);

            $this->pdo->prepare(
                "INSERT INTO cms_lesson_revisions (id, lesson_id, state, base_version, version, snapshot)
                 VALUES (CAST(:rid AS uuid), :lid, 'in_review', 1, 1, '{}'::jsonb)"
            )->execute([':rid' => $revId2, ':lid' => $pubLessonId]);

            // 3. Tạo tài liệu RAG đã duyệt nhưng lỗi index (so_doan = 0, rag_job_state = 'failed')
            $this->pdo->prepare(
                "INSERT INTO tai_lieu_tri_thuc (ma_tai_lieu, ten_tai_lieu, noi_dung, ma_mon, khoi_lop, trang_thai, da_duyet, muc_truy_cap, so_doan, rag_job_state)
                 VALUES (:id, :title, 'Nội dung RAG lỗi', 'TOAN', 12, 'approved', true, 'free', 0, 'failed')"
            )->execute([':id' => $ragBrokenId, ':title' => "RAG lỗi P3 {$sfx}"]);

            // 4. Tạo 1 phản hồi học liệu trạng thái 'moi' + 1 tin nhắn AI bị báo cáo sai ('open')
            $fbStmt = $this->pdo->prepare(
                "INSERT INTO phan_hoi (ma_tai_khoan, loai, doi_tuong, mo_ta, trang_thai)
                 VALUES (CAST(:acc AS uuid), 'loi_bai_giang', :target, 'Báo lỗi kiểm thử P3', 'moi')
                 RETURNING ma_phan_hoi"
            );
            $fbStmt->execute([':acc' => $this->student['accountId'], ':target' => $pubLessonId]);
            $fbId = (int)$fbStmt->fetchColumn();

            $this->pdo->prepare(
                "INSERT INTO phien_hoi_thoai (ma_phien, ma_tai_khoan, tieu_de)
                 VALUES (:sid, CAST(:acc AS uuid), 'Phiên AI P3')"
            )->execute([':sid' => $sessionId, ':acc' => $this->student['accountId']]);

            $msgStmt = $this->pdo->prepare(
                "INSERT INTO tin_nhan_ai (ma_phien, ben_gui, noi_dung, bao_cao_sai, bao_cao_luc, xu_ly_trang_thai)
                 VALUES (:sid, 'ai', 'Câu trả lời thử nghiệm P3', 'Sai công thức đạo hàm', NOW(), 'open')
                 RETURNING ma_tin_nhan"
            );
            $msgStmt->execute([':sid' => $sessionId]);
            $msgId = (int)$msgStmt->fetchColumn();

            // Gọi GET /api/admin/sys/overview và xác nhận chỉ đọc (không ghi audit_logs) + delta chính xác tuyệt đối
            $auditBefore = (int)$this->pdo->query('SELECT count(*) FROM audit_logs')->fetchColumn();
            $after = $this->request('GET', '/api/admin/sys/overview', cookies: $this->qtv['cookies']);
            $auditAfter = (int)$this->pdo->query('SELECT count(*) FROM audit_logs')->fetchColumn();

            self::assertSame(200, $after['status'], $after['rawBody']);
            self::assertSame($auditBefore, $auditAfter);

            $aLessons = $after['body']['contentHealth']['lessons'];
            self::assertSame($bLessons['total'] + 2, $aLessons['total']);
            self::assertSame($bLessons['published'] + 1, $aLessons['published']);
            self::assertSame($bLessons['scheduled'] + 1, $aLessons['scheduled'], 'Không được đếm trùng bài giảng vừa scheduled trên bai_giang vừa trên cms_lesson_revisions');
            self::assertSame($bLessons['inReview'] + 1, $aLessons['inReview']);

            $aRag = $after['body']['ragAndFeedbackHealth']['rag'];
            self::assertSame($bRag['total'] + 1, $aRag['total']);
            self::assertSame($bRag['approved'] + 1, $aRag['approved']);
            self::assertSame($bRag['indexIssues'] + 1, $aRag['indexIssues']);

            $aFb = $after['body']['ragAndFeedbackHealth']['feedback'];
            self::assertSame($bFb['contentPending'] + 1, $aFb['contentPending']);
            self::assertSame($bFb['aiPending'] + 1, $aFb['aiPending']);
        } finally {
            if ($msgId !== null) {
                $this->pdo->prepare('DELETE FROM tin_nhan_ai WHERE ma_tin_nhan = :id')->execute([':id' => $msgId]);
            }
            $this->pdo->prepare('DELETE FROM phien_hoi_thoai WHERE ma_phien = :sid')->execute([':sid' => $sessionId]);
            if ($fbId !== null) {
                $this->pdo->prepare('DELETE FROM phan_hoi WHERE ma_phan_hoi = :id')->execute([':id' => $fbId]);
            }
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')->execute([':id' => $ragBrokenId]);
            $this->pdo->prepare('DELETE FROM cms_lesson_revisions WHERE id IN (CAST(:a AS uuid), CAST(:b AS uuid))')->execute([':a' => $revId1, ':b' => $revId2]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang IN (:a, :b)')->execute([':a' => $schedLessonId, ':b' => $pubLessonId]);
        }
    }
}
