<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Scholyx\Tests\TestCaseHelper;

final class AIRagAndAdminVipContractTest extends TestCaseHelper
{
    private array $student;
    private array $qtnd;
    private array $qtv;

    protected function setUp(): void
    {
        parent::setUp();
        $this->student = $this->createAuthenticatedUser(['student']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd']);
        $this->qtv = $this->createAuthenticatedUser(['qtv']);
    }

    protected function tearDown(): void
    {
        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($this->qtnd['accountId']);
        $this->cleanupTestAccount($this->qtv['accountId']);
        parent::tearDown();
    }

    public function testAiStatusRagChatHistoryAndFeedback(): void
    {
        // 1. Check AI Status
        $statusRes = $this->request('GET', '/api/ai/status', [], null, [], $this->student['cookies']);
        $this->assertSame(200, $statusRes['status']);
        $this->assertArrayHasKey('enabled', $statusRes['body']);
        $this->assertArrayHasKey('providerConfigured', $statusRes['body']);
        $this->assertArrayHasKey('mode', $statusRes['body']);
        $this->assertArrayHasKey('quota', $statusRes['body']);
        $this->assertSame(10, $statusRes['body']['quota']['dailyLimit']);

        // 2. QTND uploads & approves a RAG document via CMS
        $ragId = 'RAG_PHP_TEST_' . bin2hex(random_bytes(3));
        $putRag = $this->request(
            'PUT',
            "/api/cms/rag/{$ragId}",
            [],
            [
                'id' => $ragId,
                'title' => 'Tài liệu Chuẩn Đạo Hàm Hàm Phân Thức 2026',
                'subjectId' => 'toan',
                'source' => 'SGK Toán 12 THPT',
                'license' => 'THPT-2026',
                'status' => 'approved',
                'contentSnippet' => 'Hàm phân thức bậc nhất trên bậc nhất y = (ax+b)/(cx+d) luôn đơn điệu trên từng khoảng xác định.',
            ],
            [],
            $this->qtnd['cookies']
        );
        $this->assertSame(200, $putRag['status']);

        // 3. Student asks AI about derivative of rational function
        $chatRes = $this->request(
            'POST',
            '/api/ai/chat',
            [],
            [
                'message' => 'Cho mình hỏi về đạo hàm hàm phân thức bậc nhất trên bậc nhất môn Toán 12?',
                'subjectId' => 'toan',
            ],
            [],
            $this->student['cookies']
        );
        $this->assertSame(200, $chatRes['status'], 'AI chat failed: ' . $chatRes['rawBody']);
        $this->assertNotEmpty($chatRes['body']['reply']);
        $this->assertIsArray($chatRes['body']['sources']);
        $this->assertNotEmpty($chatRes['body']['sources']);
        $this->assertIsArray($chatRes['body']['citations']);
        $this->assertContains($ragId, array_column($chatRes['body']['citations'], 'ma'));
        $this->assertSame(1, $chatRes['body']['quota']['usedToday']);

        // 4. Student rates AI message helpful
        $aiMessageId = (int)$chatRes['body']['aiMessageId'];
        $fbRes = $this->request(
            'POST',
            "/api/ai/messages/{$aiMessageId}/feedback",
            [],
            ['helpful' => true],
            [],
            $this->student['cookies']
        );
        $this->assertSame(200, $fbRes['status']);
        $this->assertTrue($fbRes['body']['ok']);

        // 5. Student retrieves AI chat history
        $histRes = $this->request('GET', '/api/ai/history', [], null, [], $this->student['cookies']);
        $this->assertSame(200, $histRes['status']);
        $this->assertGreaterThanOrEqual(2, count($histRes['body']['items']));

        // Cleanup test RAG document
        $this->request('DELETE', "/api/cms/rag/{$ragId}", [], null, [], $this->qtnd['cookies']);
        \Scholyx\Shared\Database\DatabaseConnection::getInstance()
            ->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')
            ->execute([':id' => $ragId]);
    }

    public function testSubdirectoryPathNormalizationAndAdminFrontendContract(): void
    {
        // 1. Test XAMPP / Laragon subdirectory URI normalization (/scholyx/backend/public/api/health)
        $subHealth = $this->request('GET', '/scholyx/backend/public/api/health');
        $this->assertSame(200, $subHealth['status']);
        $this->assertSame('healthy', $subHealth['body']['status']);

        // 2. Test QTV VIP endpoints called by frontend SYSVipReal.tsx
        $plansRes = $this->request('GET', '/api/admin/management/vip/plans', [], null, [], $this->qtv['cookies']);
        $this->assertSame(200, $plansRes['status']);
        $this->assertArrayHasKey('items', $plansRes['body']);

        $txDetailed = $this->request('GET', '/api/admin/management/vip/transactions-detailed', [], null, [], $this->qtv['cookies']);
        $this->assertSame(200, $txDetailed['status']);
        $this->assertArrayHasKey('items', $txDetailed['body']);
        $this->assertArrayHasKey('providerConfigured', $txDetailed['body']);

        $reconcile = $this->request('GET', '/api/admin/management/vip/reconciliation', [], null, [], $this->qtv['cookies']);
        $this->assertSame(200, $reconcile['status']);
        $this->assertArrayHasKey('items', $reconcile['body']);
        $this->assertTrue($reconcile['body']['requiresProviderConnection']);

        $report = $this->request('GET', '/api/admin/management/vip/report', [], null, [], $this->qtv['cookies']);
        $this->assertSame(200, $report['status']);
        $this->assertArrayHasKey('monthly', $report['body']);

        $reportFull = $this->request('GET', '/api/admin/management/vip/report-full', [], null, [], $this->qtv['cookies']);
        $this->assertSame(200, $reportFull['status']);
        $this->assertArrayHasKey('daily', $reportFull['body']);
        $this->assertArrayHasKey('monthly', $reportFull['body']);
        $this->assertArrayHasKey('conversion', $reportFull['body']);

        // 3. Test RBAC effective permissions & role assignment route from RBACAdminReal.tsx
        $effRes = $this->request(
            'GET',
            '/api/admin/rbac/accounts/' . $this->student['accountId'] . '/effective',
            [],
            null,
            [],
            $this->qtv['cookies']
        );
        $this->assertSame(200, $effRes['status']);
        $this->assertSame($this->student['accountId'], $effRes['body']['accountId']);
        $this->assertContains('study.practice', $effRes['body']['permissions']);

        $grantRes = $this->request(
            'POST',
            '/api/admin/rbac/accounts/' . $this->student['accountId'] . '/role',
            [],
            ['role' => 'qtnd', 'mode' => 'grant'],
            [],
            $this->qtv['cookies']
        );
        $this->assertSame(200, $grantRes['status']);
        $this->assertTrue($grantRes['body']['ok']);

        $revokeRes = $this->request(
            'POST',
            '/api/admin/rbac/accounts/' . $this->student['accountId'] . '/role',
            [],
            ['role' => 'qtnd', 'mode' => 'revoke'],
            [],
            $this->qtv['cookies']
        );
        $this->assertSame(200, $revokeRes['status']);
        $this->assertTrue($revokeRes['body']['ok']);

        // 4. Test Audit CSV export (verifying AUDIT-010 fix)
        $csvRes = $this->request('GET', '/api/admin/sys/audit.csv', [], null, [], $this->qtv['cookies']);
        $this->assertSame(200, $csvRes['status']);
        $this->assertStringContainsString('id,actor_email,action,target_id,details,created_at', $csvRes['rawBody']);
        $this->assertStringContainsString('text/csv', $csvRes['headers']['Content-Type'] ?? '');
    }

    public function testPrompt4AdminVipPlansHistoryManualSubscriptionsTransactionsAndRbac(): void
    {
        $pdo = \Scholyx\Shared\Database\DatabaseConnection::getInstance();
        $createdPlanId = null;
        $createdSubCodes = [];
        $plansRole = 'vip_plans_' . bin2hex(random_bytes(3));
        $txRole = 'vip_tx_' . bin2hex(random_bytes(3));
        $plansUser = null;
        $txUser = null;
        $pureQtnd = null;
        $lockedStudent = null;

        try {
            $pdo->prepare('INSERT INTO roles(id, description, is_system) VALUES (:id, :d, false)')
                ->execute([':id' => $plansRole, ':d' => 'Temp VIP plans role']);
            $pdo->prepare("INSERT INTO role_permissions(role_id, permission_id) VALUES (:r, 'vip.plans')")
                ->execute([':r' => $plansRole]);

            $pdo->prepare('INSERT INTO roles(id, description, is_system) VALUES (:id, :d, false)')
                ->execute([':id' => $txRole, ':d' => 'Temp VIP tx role']);
            $pdo->prepare("INSERT INTO role_permissions(role_id, permission_id) VALUES (:r, 'vip.transactions')")
                ->execute([':r' => $txRole]);

            $plansUser = $this->createAuthenticatedUser([$plansRole]);
            $txUser = $this->createAuthenticatedUser([$txRole]);
            $pureQtnd = $this->createAuthenticatedUser(['qtnd']);
            $pdo->prepare("DELETE FROM account_roles WHERE account_id = CAST(:id AS uuid) AND role_id = 'student'")
                ->execute([':id' => $pureQtnd['accountId']]);
            $lockedStudent = $this->createAuthenticatedUser(['student']);
            $pdo->prepare("UPDATE accounts SET status = 'locked', lock_reason = 'Locked for Prompt 4 test' WHERE id = CAST(:id AS uuid)")
                ->execute([':id' => $lockedStudent['accountId']]);

            // 1. Create, update, toggle plan & inspect history
            $createPlan = $this->request('POST', '/api/admin/management/vip/plans', [], [
                'name' => 'Gói Kiểm Thử Prompt 4',
                'durationDays' => 45,
                'priceVnd' => 149000,
                'description' => 'Mô tả ban đầu',
                'benefits' => ['ai' => true],
            ], [], $this->qtv['cookies']);
            $this->assertSame(201, $createPlan['status']);
            $createdPlanId = (string)$createPlan['body']['id'];

            $updPlan = $this->request('PATCH', "/api/admin/management/vip/plans/{$createdPlanId}", [], [
                'priceVnd' => 159000,
                'active' => false,
            ], [], $this->qtv['cookies']);
            $this->assertSame(200, $updPlan['status']);
            $this->assertFalse($updPlan['body']['active']);

            $updBen = $this->request('PUT', "/api/admin/management/vip/plans/{$createdPlanId}/benefits", [], [
                'benefits' => ['aiTutorVip' => true],
                'limits' => ['aiQuestionsPerDay' => 50],
            ], [], $this->qtv['cookies']);
            $this->assertSame(200, $updBen['status']);

            $histRes = $this->request('GET', "/api/admin/management/vip/plans/{$createdPlanId}/history", [], null, [], $this->qtv['cookies']);
            $this->assertSame(200, $histRes['status']);
            $histActions = array_column($histRes['body']['items'], 'action');
            $this->assertContains('VIP_PLAN_CREATE', $histActions);
            $this->assertContains('VIP_PLAN_UPDATE', $histActions);
            $this->assertContains('PRE_PLAN_BENEFITS_UPDATE', $histActions);

            // 2. RBAC enforcement on new VIP endpoints
            foreach ([
                ['GET', "/api/admin/management/vip/plans/{$createdPlanId}/history", null],
                ['GET', '/api/admin/management/vip/subscriptions', null],
                ['POST', '/api/admin/management/vip/subscriptions/grant', ['accountId' => $this->student['accountId'], 'planId' => $createdPlanId, 'reason' => 'Lý do hợp lệ 123']],
            ] as [$m, $u, $b]) {
                $this->assertSame(403, $this->request($m, $u, [], $b, [], $this->student['cookies'])['status']);
                $this->assertSame(403, $this->request($m, $u, [], $b, [], $this->qtnd['cookies'])['status']);
            }
            $this->assertSame(200, $this->request('GET', "/api/admin/management/vip/plans/{$createdPlanId}/history", [], null, [], $plansUser['cookies'])['status']);
            $this->assertSame(403, $this->request('GET', '/api/admin/management/vip/subscriptions', [], null, [], $plansUser['cookies'])['status']);
            $this->assertSame(200, $this->request('GET', '/api/admin/management/vip/subscriptions', [], null, [], $txUser['cookies'])['status']);
            $this->assertSame(403, $this->request('GET', "/api/admin/management/vip/plans/{$createdPlanId}/history", [], null, [], $txUser['cookies'])['status']);

            // 3. Manual PRE grant/extend/revoke validations & flow
            // Reject invalid reason, durationDays, non-student
            $this->assertSame(400, $this->request('POST', '/api/admin/management/vip/subscriptions/grant', [], [
                'accountId' => $this->student['accountId'],
                'planId' => $createdPlanId,
                'reason' => '1234',
            ], [], $this->qtv['cookies'])['status']);
            $this->assertSame(400, $this->request('POST', '/api/admin/management/vip/subscriptions/grant', [], [
                'accountId' => $this->student['accountId'],
                'planId' => $createdPlanId,
                'durationDays' => 3651,
                'reason' => 'Quá giới hạn ngày',
            ], [], $this->qtv['cookies'])['status']);
            $this->assertSame(400, $this->request('POST', '/api/admin/management/vip/subscriptions/grant', [], [
                'accountId' => $pureQtnd['accountId'],
                'planId' => $createdPlanId,
                'reason' => 'Không phải tài khoản học sinh',
            ], [], $this->qtv['cookies'])['status']);
            $this->assertSame(400, $this->request('POST', '/api/admin/management/vip/subscriptions/grant', [], [
                'accountId' => $lockedStudent['accountId'],
                'planId' => $createdPlanId,
                'reason' => 'Tài khoản học sinh đang bị khóa',
            ], [], $this->qtv['cookies'])['status']);

            // Valid manual grant & verify report-full revenue unchanged while active_pre_manual increases
            $repBeforeGrant = $this->request('GET', '/api/admin/management/vip/report-full', [], null, [], $this->qtv['cookies']);
            $this->assertSame(200, $repBeforeGrant['status']);

            $txCountBefore = (int)$pdo->query('SELECT count(*) FROM giao_dich WHERE ma_tai_khoan = \'' . $this->student['accountId'] . '\'')->fetchColumn();
            $grant1 = $this->request('POST', '/api/admin/management/vip/subscriptions/grant', [], [
                'accountId' => $this->student['accountId'],
                'planId' => $createdPlanId,
                'durationDays' => 30,
                'reason' => 'Hỗ trợ học sinh đạt giải thử nghiệm',
            ], ['X-Request-Id' => 'prompt4-grant-1'], $this->qtv['cookies']);
            $this->assertSame(201, $grant1['status'], $grant1['rawBody']);
            $this->assertSame('VIP_MANUAL_GRANT', $grant1['body']['action']);
            $subCode1 = (string)$grant1['body']['subscription']['ma_dang_ky'];
            $createdSubCodes[] = $subCode1;
            $this->assertSame('cap_tay', $grant1['body']['subscription']['nguon_kich_hoat']);
            $this->assertSame($this->qtv['accountId'], $grant1['body']['subscription']['ma_cap_tay']);

            // No giao_dich row created for manual grant & netRevenueVnd/paidRevenueVnd unchanged while active_pre_manual increments
            $txCountAfter = (int)$pdo->query('SELECT count(*) FROM giao_dich WHERE ma_tai_khoan = \'' . $this->student['accountId'] . '\'')->fetchColumn();
            $this->assertSame($txCountBefore, $txCountAfter);

            $repAfterGrant = $this->request('GET', '/api/admin/management/vip/report-full', [], null, [], $this->qtv['cookies']);
            $this->assertSame(200, $repAfterGrant['status']);
            $this->assertSame($repBeforeGrant['body']['summary']['netRevenueVnd'], $repAfterGrant['body']['summary']['netRevenueVnd']);
            $this->assertSame($repBeforeGrant['body']['summary']['paidRevenueVnd'], $repAfterGrant['body']['summary']['paidRevenueVnd']);
            $this->assertSame(
                $repBeforeGrant['body']['conversion']['active_pre_manual'] + 1,
                $repAfterGrant['body']['conversion']['active_pre_manual']
            );

            // Student immediately becomes VIP on Practice & AI
            $this->assertTrue($this->request('GET', '/api/practice/quota', [], null, [], $this->student['cookies'])['body']['isVip']);
            $this->assertTrue($this->request('GET', '/api/ai/status', [], null, [], $this->student['cookies'])['body']['quota']['isVip']);

            // Extend manual PRE: stacks from oldExpiry
            $grant2 = $this->request('POST', '/api/admin/management/vip/subscriptions/grant', [], [
                'accountId' => $this->student['accountId'],
                'planId' => $createdPlanId,
                'durationDays' => 15,
                'mode' => 'extend',
                'reason' => 'Gia hạn thêm 15 ngày hỗ trợ',
            ], ['X-Request-Id' => 'prompt4-grant-2'], $this->qtv['cookies']);
            $this->assertSame(201, $grant2['status'], $grant2['rawBody']);
            $this->assertSame('VIP_MANUAL_EXTEND', $grant2['body']['action']);
            $subCode2 = (string)$grant2['body']['subscription']['ma_dang_ky'];
            $createdSubCodes[] = $subCode2;
            $this->assertSame($grant1['body']['newExpiry'], $grant2['body']['oldExpiry']);
            $this->assertGreaterThan(strtotime((string)$grant1['body']['newExpiry']), strtotime((string)$grant2['body']['newExpiry']));

            // Check conversion report includes active_pre_manual and formula
            $repRes = $this->request('GET', '/api/admin/management/vip/report-full', [], null, [], $this->qtv['cookies']);
            $this->assertSame(200, $repRes['status']);
            $this->assertGreaterThanOrEqual(1, $repRes['body']['conversion']['active_pre_manual']);
            $this->assertNotEmpty($repRes['body']['conversionFormula']);

            // Revoke by individual subscription code
            $this->assertSame(400, $this->request('POST', "/api/admin/management/vip/subscriptions/{$subCode1}/revoke", [], ['reason' => '123'], [], $this->qtv['cookies'])['status']);
            $rev1 = $this->request('POST', "/api/admin/management/vip/subscriptions/{$subCode1}/revoke", [], ['reason' => 'Thu hồi kỳ đầu theo yêu cầu kiểm thử'], ['X-Request-Id' => 'prompt4-rev-1'], $this->qtv['cookies']);
            $this->assertSame(200, $rev1['status']);
            $this->assertSame('revoked', $rev1['body']['subscription']['trang_thai']);
            $this->assertNotNull($rev1['body']['subscription']['huy_luc']);

            // Cannot revoke already revoked subscription
            $this->assertSame(400, $this->request('POST', "/api/admin/management/vip/subscriptions/{$subCode1}/revoke", [], ['reason' => 'Thử thu hồi lần hai'], [], $this->qtv['cookies'])['status']);

            // Revoke remaining active subscription -> student loses VIP immediately
            $rev2 = $this->request('POST', "/api/admin/management/vip/subscriptions/{$subCode2}/revoke", [], ['reason' => 'Thu hồi kỳ gia hạn kiểm thử'], [], $this->qtv['cookies']);
            $this->assertSame(200, $rev2['status']);
            $this->assertFalse($this->request('GET', '/api/practice/quota', [], null, [], $this->student['cookies'])['body']['isVip']);
            $this->assertFalse($this->request('GET', '/api/ai/status', [], null, [], $this->student['cookies'])['body']['quota']['isVip']);

            // 4. Transactions search & detail validation
            $this->assertSame(400, $this->request('GET', '/api/admin/management/vip/transactions-detailed', ['start' => '2026-02-29'], null, [], $this->qtv['cookies'])['status']);
            $this->assertSame(404, $this->request('GET', '/api/admin/management/vip/transactions/00000000-0000-4000-8000-000000000099', [], null, [], $this->qtv['cookies'])['status']);
        } finally {
            if (count($createdSubCodes) > 0) {
                $ph = implode(',', array_fill(0, count($createdSubCodes), '?'));
                $pdo->prepare("DELETE FROM audit_logs WHERE target_id IN ({$ph})")->execute($createdSubCodes);
                $pdo->prepare("DELETE FROM dang_ky_pre WHERE ma_dang_ky IN ({$ph})")->execute($createdSubCodes);
            }
            if ($createdPlanId !== null) {
                $pdo->prepare('DELETE FROM audit_logs WHERE target_id IN (SELECT ma_dang_ky FROM dang_ky_pre WHERE ma_goi = (SELECT ma_goi FROM goi_pre WHERE id = CAST(:pid AS uuid)))')->execute([':pid' => $createdPlanId]);
                $pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_goi = (SELECT ma_goi FROM goi_pre WHERE id = CAST(:pid AS uuid))')->execute([':pid' => $createdPlanId]);
                $pdo->prepare('DELETE FROM audit_logs WHERE target_id = :pid')->execute([':pid' => $createdPlanId]);
                $pdo->prepare('DELETE FROM goi_pre WHERE id = CAST(:pid AS uuid)')->execute([':pid' => $createdPlanId]);
            }
            $pdo->prepare("DELETE FROM audit_logs WHERE target_id IN (SELECT id::text FROM goi_pre WHERE ten_goi = 'Gói Kiểm Thử Prompt 4')")->execute();
            $pdo->prepare("DELETE FROM goi_pre WHERE ten_goi = 'Gói Kiểm Thử Prompt 4' AND NOT EXISTS (SELECT 1 FROM dang_ky_pre d WHERE d.ma_goi = goi_pre.ma_goi)")->execute();
            if ($plansUser !== null) {
                $this->cleanupTestAccount($plansUser['accountId']);
            }
            if ($txUser !== null) {
                $this->cleanupTestAccount($txUser['accountId']);
            }
            if ($pureQtnd !== null) {
                $this->cleanupTestAccount($pureQtnd['accountId']);
            }
            if ($lockedStudent !== null) {
                $this->cleanupTestAccount($lockedStudent['accountId']);
            }
            $pdo->prepare('DELETE FROM role_permissions WHERE role_id IN (?, ?)')->execute([$plansRole, $txRole]);
            $pdo->prepare('DELETE FROM roles WHERE id IN (?, ?)')->execute([$plansRole, $txRole]);
        }
    }

    public function testPrompt7Grade12TwentyOneQuestionsAndVipIsolation(): void
    {
        $migrationPath = dirname(__DIR__, 3) . '/database/migrations/023_grade12_curriculum_and_rag_content.sql';
        if (!is_file($migrationPath)) {
            $this->fail('Thiếu file migration 023: ' . $migrationPath);
        }

        $rawSql = (string)file_get_contents($migrationPath);
        $innerSql = preg_replace('/^\s*(?:BEGIN|COMMIT)\s*;\s*$/mi', '', $rawSql) ?? $rawSql;

        $db = \Illuminate\Support\Facades\DB::connection('pgsql');
        $pdo = \Scholyx\Shared\Database\DatabaseConnection::getInstance();
        $prevGeminiKey = config('scholyx.legacy.GEMINI_API_KEY');
        config(['scholyx.legacy.GEMINI_API_KEY' => '']);

        $vipStudent = null;
        $db->beginTransaction();

        try {
            // Load 023 data strictly inside this rollbackable transaction (never persisted to scholyx_test)
            $pdo->exec($innerSql);

            $chapCount = (int)$pdo->query('SELECT count(*) FROM chu_de WHERE khoi_lop = 12')->fetchColumn();
            $lessonCount = (int)$pdo->query("SELECT count(*) FROM bai_giang WHERE trang_thai = 'published'")->fetchColumn();
            $ragCount = (int)$pdo->query("SELECT count(*) FROM tai_lieu_tri_thuc WHERE da_duyet = true AND trang_thai = 'approved'")->fetchColumn();
            $this->assertGreaterThanOrEqual(43, $chapCount, 'Dữ liệu chu_de lớp 12 từ 023 chưa đủ 43');
            $this->assertGreaterThanOrEqual(169, $lessonCount, 'Dữ liệu bai_giang published từ 023 chưa đủ 169');
            $this->assertGreaterThanOrEqual(14, $ragCount, 'Dữ liệu tai_lieu_tri_thuc từ 023 chưa đủ 14');

            // 1. Create a temporary VIP lesson to verify PRE isolation (Free student must not see VIP content)
            $vipLessonId = 'BG_VIP_TEST_' . bin2hex(random_bytes(3));
            $vipMarker = 'TichPhanSieuVipBiMat7788';
            $pdo->prepare(
                "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, tep_dinh_kem, thoi_luong_phut, thu_tu, phien_ban)
                 VALUES (:id, 'TOAN_NT', :title, :body, 'published', 'vip', '[]'::jsonb, 20, 99, 1)"
            )->execute([
                ':id' => $vipLessonId,
                ':title' => "Bài chuyên sâu VIP: {$vipMarker}",
                ':body' => "Nội dung mật {$vipMarker} chỉ dành cho học sinh sở hữu gói PRE.",
            ]);

            $vipStudent = $this->createAuthenticatedUser(['student']);
            $pdo->prepare(
                "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, trang_thai, ngay_bat_dau, ngay_het_han, nguon_kich_hoat)
                 VALUES (:code, CAST(:acc AS uuid), 'PRE_30', 'active', NOW() - INTERVAL '1 day', NOW() + INTERVAL '29 days', 'cap_tay')"
            )->execute([
                ':code' => 'DK_TEST_VIP_' . bin2hex(random_bytes(3)),
                ':acc' => $vipStudent['accountId'],
            ]);

            // Free student asks about the secret VIP marker
            $freeVipProbe = $this->request('POST', '/api/ai/chat', [], [
                'message' => "Giải thích kiến thức {$vipMarker} trong Toán 12?",
                'subjectId' => 'toan',
            ], [], $this->student['cookies']);
            $this->assertSame(200, $freeVipProbe['status']);
            $this->assertNotContains($vipLessonId, array_column($freeVipProbe['body']['citations'], 'ma'));
            $this->assertStringNotContainsString($vipMarker, (string)$freeVipProbe['body']['reply']);
            foreach ($freeVipProbe['body']['sources'] as $srcLine) {
                $this->assertStringNotContainsString($vipMarker, (string)$srcLine);
            }

            // PRE student asks the exact same query -> sees the VIP lesson in citations, sources, and reply context
            $preVipProbe = $this->request('POST', '/api/ai/chat', [], [
                'message' => "Giải thích kiến thức {$vipMarker} trong Toán 12?",
                'subjectId' => 'toan',
            ], [], $vipStudent['cookies']);
            $this->assertSame(200, $preVipProbe['status']);
            $this->assertContains($vipLessonId, array_column($preVipProbe['body']['citations'], 'ma'));
            $this->assertStringContainsString($vipMarker, (string)$preVipProbe['body']['reply']);
            $this->assertStringContainsString($vipMarker, implode(' | ', $preVipProbe['body']['sources']));

            // 2. Verify all 21 approved single-topic questions (7 subjects x 3 questions) in local no-key mode
            $cases = [
                ['TOAN', 'Điều kiện cần theo định lí Fermat và quy tắc đổi dấu đạo hàm cấp 1 để tìm điểm cực trị của hàm số là gì?', 'BG_TOAN_KSHS_01'],
                ['TOAN', 'Cách xác định đường tiệm cận xiên của đồ thị hàm bậc 2 trên bậc 1 bằng phép chia đa thức?', 'BG_TOAN_KSHS_03'],
                ['TOAN', 'Định nghĩa xác suất có điều kiện P(A|B) và cách dùng sơ đồ hình cây tính xác suất?', 'BG_TOAN_XS_01'],
                ['VAT_LI', 'Nội năng của một vật là gì và phụ thuộc vào những đại lượng nào trong nhiệt động lực học?', 'BG_LI_NH_03'],
                ['VAT_LI', 'Công thức tính nhiệt nóng chảy riêng lambda của chất rắn?', 'BG_LI_NH_06'],
                ['VAT_LI', 'Công thức lực từ tác dụng lên đoạn dây dẫn thẳng mang dòng điện đặt trong từ trường đều?', 'BG_LI_TT_03'],
                ['HOA_HOC', 'Cấu tạo đầu ưa nước và đuôi kị nước của phân tử xà phòng và chất giặt rửa tổng hợp?', 'BG_HOA_02'],
                ['HOA_HOC', 'Vì sao dung dịch nước bromine giúp phân biệt Glucose và Fructose trong khi cả hai đều tráng bạc?', 'TL_RAG_HOA12_HUUCO'],
                ['HOA_HOC', 'Trong pin Galvani, cực âm anode và cực dương cathode xảy ra quá trình oxi hóa hay khử và công thức tính suất điện động chuẩn?', 'BG_HOA_15'],
                ['SINH_HOC', 'Vai trò của protein ức chế LacI và vùng vận hành O trong cơ chế điều hòa Operon Lac khi không có lactose?', 'BG_SINH_PT_03'],
                ['SINH_HOC', 'Vì sao gene nằm trên đoạn không tương đồng của NST X biểu hiện di truyền chéo như bệnh mù màu đỏ-lục?', 'BG_SINH_DT_04'],
                ['SINH_HOC', 'Cấu trúc di truyền quần thể ngẫu phối đạt trạng thái cân bằng Hardy-Weinberg được biểu diễn như thế nào?', 'TL_RAG_SINH12_DITRUYEN'],
                ['LICH_SU', 'Bối cảnh thành lập Liên hợp quốc qua Hội nghị Tê-hê-ran 1943 và Hội nghị I-an-ta 2/1945?', 'BG_SU_01'],
                ['LICH_SU', 'Ý tưởng Tầm nhìn ASEAN 2020 và Tuyên bố Ba-li II dẫn đến sự hình thành Cộng đồng ASEAN như thế nào?', 'BG_SU_05'],
                ['LICH_SU', 'Phương châm vừa đánh vừa đàm trong hoạt động đối ngoại Việt Nam thời kì kháng chiến chống Pháp – Mỹ (1945–1975)?', 'BG_SU_13'],
                ['DIA_LI', 'Ảnh hưởng của gió mùa Đông Bắc từ tháng 11 đến tháng 4 đối với khí hậu miền Bắc và từ dãy Bạch Mã trở vào Nam?', 'BG_DIA_02'],
                ['DIA_LI', 'Thế mạnh liên hoàn Nông – Lâm – Ngư và hành lang kinh tế Đông–Tây ở vùng Bắc Trung Bộ?', 'BG_DIA_16'],
                ['DIA_LI', 'Bốn vùng kinh tế trọng điểm của Việt Nam gồm những vùng nào và tỉ trọng đóng góp GDP của vùng kinh tế trọng điểm phía Nam?', 'TL_RAG_DIA12_KT_VUNG'],
                ['TIENG_ANH', 'Cách phân biệt thì Quá khứ đơn và Quá khứ tiếp diễn trong Unit 1 khi có một hành động đang diễn ra và hành động khác xen vào?', 'BG_ANH_U1_02'],
                ['TIENG_ANH', 'Những từ vựng trọng tâm về đô thị hóa như colonial, migrant, fluctuate, upgrade trong Unit 4 là gì?', 'BG_ANH_U4_02'],
                ['TIENG_ANH', 'Cấu trúc câu truyền khiến chủ động và bị động với have và get trong ngữ pháp Unit 6 Tiếng Anh 12?', 'TL_RAG_ANH12_GRAM'],
            ];

            $mismatches = [];
            foreach ($cases as $idx => [$subj, $prompt, $expectedCode]) {
                $res = $this->request('POST', '/api/ai/chat', [], [
                    'message' => $prompt,
                ], [], $vipStudent['cookies']);
                $this->assertSame(200, $res['status'], 'Q' . ($idx + 1) . ' HTTP failed: ' . $res['rawBody']);
                $this->assertFalse($res['body']['providerConfigured']);
                $this->assertSame('rag_local_demo', $res['body']['mode']);
                $this->assertIsArray($res['body']['sources']);
                $this->assertNotEmpty($res['body']['sources']);
                $this->assertIsArray($res['body']['citations']);
                $this->assertLessThanOrEqual(3, count($res['body']['citations']));

                $actualCodes = array_column($res['body']['citations'], 'ma');
                if (!in_array($expectedCode, $actualCodes, true)) {
                    $mismatches[] = sprintf(
                        'Q%02d [%s]: expected=%s | actual=[%s]',
                        $idx + 1,
                        $subj,
                        $expectedCode,
                        implode(', ', $actualCodes)
                    );
                }
            }

            $this->assertSame([], $mismatches, "Các câu bị LỆCH khỏi top 3:\n" . implode("\n", $mismatches));
        } finally {
            config(['scholyx.legacy.GEMINI_API_KEY' => $prevGeminiKey]);
            if ($db->transactionLevel() > 0) {
                $db->rollBack();
            }
        }
    }
}
