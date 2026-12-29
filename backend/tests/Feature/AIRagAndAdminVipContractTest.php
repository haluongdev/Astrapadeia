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
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        if (
            \Scholyx\Modules\AI\Services\AIService::isPythonAiConfigured()
            && (!\Scholyx\Modules\AI\Services\AIService::checkPythonHealth() || !\Scholyx\Modules\AI\Services\AIService::isGeminiConfigured())
        ) {
            config(['scholyx.legacy.AI_SERVICE_URL' => '']);
        }
        try {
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
                'source' => 'SGK Toán 12 GDPT 2018',
                'license' => 'GDPT-2018',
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

        // 6. QTND triggers RAG indexing & lists documents via /api/ai/rag/*
        $idxRes = $this->request('POST', "/api/ai/rag/index/{$ragId}", [], [], [], $this->qtnd['cookies']);
        $this->assertSame(200, $idxRes['status']);
        $this->assertGreaterThanOrEqual(1, (int)$idxRes['body']['so_doan']);

        $docsRes = $this->request('GET', '/api/ai/rag/documents', [], null, [], $this->qtnd['cookies']);
        $this->assertSame(200, $docsRes['status']);
        $this->assertArrayHasKey('items', $docsRes['body']);

        // 7. Student cannot access QTND draft queue (RBAC check)
        $draftForbid = $this->request('GET', '/api/ai/quiz/drafts', [], null, [], $this->student['cookies']);
        $this->assertSame(403, $draftForbid['status']);

        // 8. QTV can read AI config & student cannot access AI config
        $cfgForbid = $this->request('GET', '/api/ai/config', [], null, [], $this->student['cookies']);
        $this->assertSame(403, $cfgForbid['status']);
        $cfgRes = $this->request('GET', '/api/ai/config', [], null, [], $this->qtv['cookies']);
        $this->assertSame(200, $cfgRes['status']);
        $this->assertArrayHasKey('provider', $cfgRes['body']);
        $this->assertArrayHasKey('configured', $cfgRes['body']);

        // 9. Public fast-chat endpoint must be removed (404) & /api/ai/chat requires auth (401)
        $fastChatGone = $this->request('POST', '/api/ai/fast-chat', [], ['message' => 'test']);
        $this->assertSame(404, $fastChatGone['status']);
        $unauthChat = $this->request('POST', '/api/ai/chat', [], ['message' => 'test']);
        $this->assertSame(401, $unauthChat['status']);

        // 10. Student can also submit reportReason feedback on real numeric aiMessageId
        $reportRes = $this->request(
            'POST',
            "/api/ai/messages/{$aiMessageId}/feedback",
            [],
            ['reportReason' => 'Cần bổ sung ví dụ minh họa rõ hơn'],
            [],
            $this->student['cookies']
        );
        $this->assertSame(200, $reportRes['status']);
        $this->assertTrue($reportRes['body']['ok']);

        // Cleanup test RAG document
        $this->request('DELETE', "/api/cms/rag/{$ragId}", [], null, [], $this->qtnd['cookies']);
        \Scholyx\Shared\Database\DatabaseConnection::getInstance()
            ->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')
            ->execute([':id' => $ragId]);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }

    public function testPhpFallbackDoesNotReturnUnrelatedDocsAndOrphanChunksAreCleaned(): void
    {
        $pdo = \Scholyx\Shared\Database\DatabaseConnection::getInstance();
        $repo = new \Scholyx\Modules\AI\Repositories\AIRepository($pdo);
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => '']);

        // 1. countApprovedKnowledgeDocs trả về số lượng chính xác (> 0 vì có seed)
        $this->assertGreaterThan(0, $repo->countApprovedKnowledgeDocs());

        // 2. Truy vấn không khớp bất kỳ từ khóa nào KHÔNG được trả tài liệu rác (score = 0 -> [])
        $emptyRes = $repo->retrieveApprovedKnowledgeDocs('xyzzy_nonexistent_token_99118822', null, 4);
        $this->assertSame([], $emptyRes);

        // 3. Tạo tài liệu -> index -> cập nhật rag_job_state='ready' KHÔNG xóa chunk -> thu hồi XÓA SẠCH chunk
        $ragId = 'RAG_ORPHAN_' . strtoupper(bin2hex(random_bytes(3)));
        try {
            $saveRes = $this->request(
                'POST',
                '/api/ai/rag/documents',
                [],
                [
                    'id' => $ragId,
                    'title' => 'Tài liệu kiểm thử dọn chunk mồ côi',
                    'subjectId' => 'toan',
                    'status' => 'approved',
                    'content' => 'Định lý Lagrange về giá trị trung bình cho hàm liên tục trên đoạn đóng.',
                ],
                [],
                $this->qtnd['cookies']
            );
            $this->assertSame(200, $saveRes['status'], $saveRes['rawBody']);

            $cntBefore = (int) $pdo->query("SELECT COUNT(*) FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = '{$ragId}'")->fetchColumn();
            $this->assertGreaterThanOrEqual(1, $cntBefore);

            // Kiểm tra PHP FTS fallback tìm thấy đúng tài liệu vừa lập chỉ mục
            $matched = $repo->retrieveApprovedKnowledgeDocs('Lagrange giá trị trung bình', 'TOAN', 4);
            $this->assertNotEmpty($matched);
            $this->assertSame($ragId, $matched[0]['ma_tai_lieu']);

            // Kiểm tra multi-turn chat & isExamMode sau khi tách DB transaction (Pha 1 -> Pha 2 -> Pha 3)
            $turn1 = $this->request(
                'POST',
                '/api/ai/chat',
                [],
                ['message' => 'Định lý Lagrange nói gì?', 'subjectId' => 'toan', 'isExamMode' => true],
                [],
                $this->student['cookies']
            );
            $this->assertSame(200, $turn1['status'], $turn1['rawBody']);
            $this->assertTrue((bool) ($turn1['body']['isExamMode'] ?? false));
            $sid = (string) $turn1['body']['sessionId'];
            $histBeforeTurn2 = $repo->getRecentSessionHistory($sid, 6);
            $this->assertCount(2, $histBeforeTurn2); // 1 user + 1 assistant, không lặp

            // Cập nhật trạng thái job như indexer.py ('ready', so_doan, rag_checksum) -> KHÔNG xóa chunk
            $pdo->prepare("UPDATE tai_lieu_tri_thuc SET rag_job_state = 'ready', so_doan = :n, rag_checksum = 'abc123' WHERE ma_tai_lieu = :id")
                ->execute([':n' => $cntBefore, ':id' => $ragId]);
            $cntAfterIndexerUpdate = (int) $pdo->query("SELECT COUNT(*) FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = '{$ragId}'")->fetchColumn();
            $this->assertSame($cntBefore, $cntAfterIndexerUpdate);

            // Thu hồi tài liệu -> trigger AFTER UPDATE & repository phải xóa sạch mọi chunk mồ côi
            $revRes = $this->request(
                'PATCH',
                "/api/ai/rag/documents/{$ragId}/status",
                [],
                ['status' => 'revoked'],
                [],
                $this->qtnd['cookies']
            );
            $this->assertSame(200, $revRes['status'], $revRes['rawBody']);
            $cntAfterRevoke = (int) $pdo->query("SELECT COUNT(*) FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = '{$ragId}'")->fetchColumn();
            $this->assertSame(0, $cntAfterRevoke);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
            $pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
        }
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

        // SoD: stacking a conflicting system role via `grant` must be rejected (409)
        $stackRes = $this->request(
            'POST',
            '/api/admin/rbac/accounts/' . $this->student['accountId'] . '/role',
            [],
            ['role' => 'qtnd', 'mode' => 'grant'],
            [],
            $this->qtv['cookies']
        );
        $this->assertSame(409, $stackRes['status']);
        $this->assertSame('SOD_SYSTEM_ROLE_CONFLICT', $stackRes['body']['code'] ?? null);

        // Atomic system role transition (`replace`): student -> qtnd -> student
        $replaceToQtnd = $this->request(
            'POST',
            '/api/admin/rbac/accounts/' . $this->student['accountId'] . '/role',
            [],
            ['role' => 'qtnd', 'mode' => 'replace'],
            [],
            $this->qtv['cookies']
        );
        $this->assertSame(200, $replaceToQtnd['status']);
        $this->assertTrue($replaceToQtnd['body']['ok']);
        $this->assertSame(['qtnd'], $replaceToQtnd['body']['roles']);

        $replaceBackToStudent = $this->request(
            'POST',
            '/api/admin/rbac/accounts/' . $this->student['accountId'] . '/role',
            [],
            ['role' => 'student', 'mode' => 'replace'],
            [],
            $this->qtv['cookies']
        );
        $this->assertSame(200, $replaceBackToStudent['status']);
        $this->assertTrue($replaceBackToStudent['body']['ok']);
        $this->assertSame(['student'], $replaceBackToStudent['body']['roles']);

        // 4. Test Audit CSV export (verifying AUDIT-010 fix)
        $csvRes = $this->request('GET', '/api/admin/sys/audit.csv', [], null, [], $this->qtv['cookies']);
        $this->assertSame(200, $csvRes['status']);
        $this->assertStringContainsString('id,actor_email,action,target_id,details,created_at', $csvRes['rawBody']);
        $this->assertStringContainsString('text/csv', $csvRes['headers']['Content-Type'] ?? '');
    }

    public function testPhase2Step1UnaccentFtsAccessTierAndCitationMetadata(): void
    {
        $pdo = \Scholyx\Shared\Database\DatabaseConnection::getInstance();
        $repo = new \Scholyx\Modules\AI\Repositories\AIRepository($pdo);
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => '']);

        $freeDocId = 'RAG_P2S1_FREE_' . strtoupper(bin2hex(random_bytes(3)));
        $vipDocId = 'RAG_P2S1_VIP_' . strtoupper(bin2hex(random_bytes(3)));
        $vipSubId = 'PRE_P2S1_' . strtoupper(bin2hex(random_bytes(4)));

        try {
            // 1. Tạo tài liệu FREE có dấu tiếng Việt + metadata phân cấp (page_start, page_end, section_heading)
            $saveFree = $this->request(
                'POST',
                '/api/ai/rag/documents',
                [],
                [
                    'id' => $freeDocId,
                    'title' => 'Tài liệu Dao động Điều hòa Sóng cơ',
                    'subjectId' => 'VAT_LI',
                    'status' => 'approved',
                    'accessTier' => 'free',
                    'content' => 'Dao động điều hòa con lắc lò xo có chu kỳ T = 2pi sqrt(m/k) rất đặc trưng.',
                ],
                [],
                $this->qtnd['cookies']
            );
            $this->assertSame(200, $saveFree['status'], $saveFree['rawBody']);
            $this->assertSame('free', $saveFree['body']['document']['muc_truy_cap'] ?? null);

            // Gắn metadata phân cấp cho chunk vừa lập chỉ mục
            $pdo->prepare(
                "UPDATE tai_lieu_tri_thuc_doan
                 SET page_start = 5, page_end = 6, section_heading = 'Chương 1: Dao động cơ học'
                 WHERE ma_tai_lieu = :id"
            )->execute([':id' => $freeDocId]);

            // Truy vấn KHÔNG DẤU phải khớp nội dung CÓ DẤU qua unaccent FTS và trả về đủ metadata
            $unaccentHits = $repo->retrieveApprovedKnowledgeDocs('dao dong dieu hoa con lac lo xo', 'VAT_LI', 4, ['public', 'free']);
            $foundFree = null;
            foreach ($unaccentHits as $h) {
                if (($h['ma_tai_lieu'] ?? '') === $freeDocId) {
                    $foundFree = $h;
                    break;
                }
            }
            $this->assertNotNull($foundFree, 'Truy vấn không dấu phải khớp tài liệu có dấu qua scholyx_unaccent');
            $this->assertSame(5, (int) ($foundFree['page_start'] ?? 0));
            $this->assertSame(6, (int) ($foundFree['page_end'] ?? 0));
            $this->assertSame('Chương 1: Dao động cơ học', $foundFree['section_heading'] ?? null);

            // 2. Tạo tài liệu VIP có từ khóa đặc thù
            $saveVip = $this->request(
                'POST',
                '/api/ai/rag/documents',
                [],
                [
                    'id' => $vipDocId,
                    'title' => 'Tuyệt chiêu Tích phân Bất đẳng thức VIP Độc quyền',
                    'subjectId' => 'toan',
                    'status' => 'approved',
                    'accessTier' => 'vip',
                    'content' => 'Kỹ thuật tích phân từng phần mở rộng zyxvip9988 dành riêng cho hội viên VIP.',
                ],
                [],
                $this->qtnd['cookies']
            );
            $this->assertSame(200, $saveVip['status'], $saveVip['rawBody']);
            $this->assertSame('vip', $saveVip['body']['document']['muc_truy_cap'] ?? null);

            $pdo->prepare(
                "UPDATE tai_lieu_tri_thuc_doan
                 SET page_start = 21, page_end = 22, section_heading = 'Chuyên đề VIP: Tích phân nâng cao'
                 WHERE ma_tai_lieu = :id"
            )->execute([':id' => $vipDocId]);

            // Học sinh FREE gọi POST /api/ai/chat -> TUYỆT ĐỐI KHÔNG thấy tài liệu VIP
            $freeChat = $this->request(
                'POST',
                '/api/ai/chat',
                [],
                ['message' => 'Cho mình xem ky thuat tich phan zyxvip9988', 'subjectId' => 'toan'],
                [],
                $this->student['cookies']
            );
            $this->assertSame(200, $freeChat['status'], $freeChat['rawBody']);
            $freeCitIds = array_column($freeChat['body']['citations'] ?? [], 'ma_tai_lieu');
            $this->assertNotContains($vipDocId, $freeCitIds, 'Học sinh Free không được đọc tài liệu RAG gói VIP');
            $this->assertStringNotContainsString('zyxvip9988', (string) ($freeChat['body']['reply'] ?? ''));

            // Nâng cấp học sinh lên VIP (dang_ky_pre active) -> ĐỌC ĐƯỢC tài liệu VIP kèm page_start & section_heading
            $planCode = (string) ($pdo->query('SELECT ma_goi FROM goi_pre ORDER BY thu_tu ASC LIMIT 1')->fetchColumn() ?: 'PRE_1M');
            $pdo->prepare(
                "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, trang_thai, ngay_bat_dau, ngay_het_han)
                 VALUES (:id, :acc, :goi, 'active', NOW() - INTERVAL '1 day', NOW() + INTERVAL '30 days')"
            )->execute([':id' => $vipSubId, ':acc' => $this->student['accountId'], ':goi' => $planCode]);

            $vipChat = $this->request(
                'POST',
                '/api/ai/chat',
                [],
                ['message' => 'Cho mình xem ky thuat tich phan zyxvip9988', 'subjectId' => 'toan'],
                [],
                $this->student['cookies']
            );
            $this->assertSame(200, $vipChat['status'], $vipChat['rawBody']);
            $vipCitations = $vipChat['body']['citations'] ?? [];
            $vipHit = null;
            foreach ($vipCitations as $c) {
                if (($c['ma_tai_lieu'] ?? '') === $vipDocId) {
                    $vipHit = $c;
                    break;
                }
            }
            $this->assertNotNull($vipHit, 'Học sinh VIP phải truy xuất được tài liệu RAG gói VIP');
            $this->assertSame(21, (int) ($vipHit['page_start'] ?? 0));
            $this->assertSame(22, (int) ($vipHit['page_end'] ?? 0));
            $this->assertSame('Chuyên đề VIP: Tích phân nâng cao', $vipHit['section_heading'] ?? null);

            // 3. Đổi muc_truy_cap từ free -> vip phải đẩy updated_at mà KHÔNG làm tăng rag_version hay xóa chunk
            $beforeFlip = $pdo->query("SELECT rag_version, updated_at, (SELECT COUNT(*) FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = '{$freeDocId}') AS cnt FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = '{$freeDocId}'")->fetch(\PDO::FETCH_ASSOC);
            $pdo->prepare("UPDATE tai_lieu_tri_thuc SET muc_truy_cap = 'vip' WHERE ma_tai_lieu = :id")->execute([':id' => $freeDocId]);
            $afterFlip = $pdo->query("SELECT rag_version, updated_at, (SELECT COUNT(*) FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = '{$freeDocId}') AS cnt FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = '{$freeDocId}'")->fetch(\PDO::FETCH_ASSOC);

            $this->assertSame((int) $beforeFlip['rag_version'], (int) $afterFlip['rag_version']);
            $this->assertSame((int) $beforeFlip['cnt'], (int) $afterFlip['cnt']);
            $this->assertNotSame($beforeFlip['updated_at'], $afterFlip['updated_at']);
            $afterFreeHits = $repo->retrieveApprovedKnowledgeDocs('dao dong dieu hoa con lac lo xo', 'VAT_LI', 10, ['public', 'free']);
            $this->assertNotContains($freeDocId, array_column($afterFreeHits, 'ma_tai_lieu'));
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
            $pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_dang_ky = :id')->execute([':id' => $vipSubId]);
            $pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu IN (:a, :b)')->execute([':a' => $freeDocId, ':b' => $vipDocId]);
        }
    }
}
