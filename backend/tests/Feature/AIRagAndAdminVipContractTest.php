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
}
