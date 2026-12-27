<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class SecurityAndConcurrencyAuditTest extends TestCaseHelper
{
    private array $studentA;
    private array $studentB;
    private array $qtndUser;
    private array $qtvUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->studentA = $this->createAuthenticatedUser(['student']);
        $this->studentB = $this->createAuthenticatedUser(['student']);
        $this->qtndUser = $this->createAuthenticatedUser(['qtnd']);
        $this->qtvUser = $this->createAuthenticatedUser(['qtv']);
    }

    protected function tearDown(): void
    {
        $this->cleanupTestAccount($this->studentA['accountId']);
        $this->cleanupTestAccount($this->studentB['accountId']);
        $this->cleanupTestAccount($this->qtndUser['accountId']);
        $this->cleanupTestAccount($this->qtvUser['accountId']);
        parent::tearDown();
    }

    public function testIdorProtectionAcrossPracticeExamRoadmapTasksAndMistakeBook(): void
    {
        // 1. Student A creates a practice session
        $startRes = $this->request(
            'POST',
            '/api/practice/sessions',
            [],
            ['subjectId' => 'toan', 'questionCount' => 2],
            [],
            $this->studentA['cookies']
        );
        $this->assertContains($startRes['status'], [200, 201]);
        $attemptId = (string)$startRes['body']['attemptId'];
        $questionId = (string)$startRes['body']['questions'][0]['ma_cau_hoi'];

        // 2. Student B tries to view Student A's attempt detail -> 403 FORBIDDEN
        $detailByB = $this->request('GET', "/api/attempts/{$attemptId}", [], null, [], $this->studentB['cookies']);
        $this->assertSame(403, $detailByB['status']);
        $this->assertSame('FORBIDDEN', $detailByB['body']['code']);

        // 3. Student B tries to autosave answers into Student A's attempt -> 403 FORBIDDEN
        $saveByB = $this->request(
            'PATCH',
            "/api/practice/sessions/{$attemptId}/answers",
            [],
            ['answers' => [$questionId => ['selectedOptionIndex' => 0]]],
            [],
            $this->studentB['cookies']
        );
        $this->assertSame(403, $saveByB['status']);

        // 4. Student B tries to submit Student A's practice session -> 403 FORBIDDEN
        $submitByB = $this->request(
            'POST',
            "/api/practice/sessions/{$attemptId}/submit",
            [],
            ['answers' => []],
            [],
            $this->studentB['cookies']
        );
        $this->assertSame(403, $submitByB['status']);

        // 5. Grant active VIP (`dang_ky_pre`) to both students so VIP gating passes and IDOR ownership isolation is verified
        $pdo = DatabaseConnection::getInstance();
        $planCode = (string) ($pdo->query('SELECT ma_goi FROM goi_pre ORDER BY thu_tu ASC LIMIT 1')->fetchColumn() ?: 'PRE_30');
        $insVip = $pdo->prepare(
            "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat)
             VALUES (:id, CAST(:acc AS uuid), :goi, NOW() - INTERVAL '1 hour', NOW() + INTERVAL '30 days', 'active', 'cap_tay')"
        );
        $insVip->execute([':id' => 'SUB_IDOR_A_' . bin2hex(random_bytes(4)), ':acc' => $this->studentA['accountId'], ':goi' => $planCode]);
        $insVip->execute([':id' => 'SUB_IDOR_B_' . bin2hex(random_bytes(4)), ':acc' => $this->studentB['accountId'], ':goi' => $planCode]);

        // Student A generates a personalized roadmap
        $roadmapRes = $this->request(
            'POST',
            '/api/personalized-learning/roadmap',
            [],
            ['dailyMinutes' => 90, 'examDate' => '2026-06-11'],
            [],
            $this->studentA['cookies']
        );
        $this->assertContains($roadmapRes['status'], [200, 201]);
        $taskId = (string)$roadmapRes['body']['tasks'][0]['ma_nhiem_vu'];

        // 6. Student B tries to update Student A's roadmap task -> 404 NOT_FOUND (task ownership isolated by account_id)
        $taskByB = $this->request(
            'PATCH',
            "/api/personalized-learning/tasks/{$taskId}",
            [],
            ['status' => 'hoan_thanh'],
            [],
            $this->studentB['cookies']
        );
        $this->assertSame(404, $taskByB['status']);
        $this->assertSame('NOT_FOUND', $taskByB['body']['code']);
    }

    public function testSqlInjectionPayloadsAreNeutralizedByPreparedStatementsAndValidators(): void
    {
        // 1. SQLi in /api/courses/topics
        $topicsRes = $this->request('GET', '/api/courses/topics', [
            'subjectId' => "TOAN' OR 1=1--",
            'grade' => "12; DROP TABLE accounts;--",
        ]);
        $this->assertSame(400, $topicsRes['status']);

        // 2. SQLi in /api/exams search query (safe parameterized ILIKE)
        $examsRes = $this->request('GET', '/api/exams', [
            'search' => "' OR '1'='1' UNION SELECT null--",
        ], null, [], $this->studentA['cookies']);
        $this->assertSame(200, $examsRes['status']);
        $this->assertIsArray($examsRes['body']['items']);

        // 3. SQLi in /api/admin/accounts search
        $adminSearch = $this->request('GET', '/api/admin/accounts', [
            'q' => "admin' OR 1=1;--",
        ], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $adminSearch['status']);
        $this->assertIsArray($adminSearch['body']['items']);

        // Verify accounts table is completely intact
        $pdo = DatabaseConnection::getInstance();
        $count = (int)$pdo->query('SELECT count(*) FROM accounts')->fetchColumn();
        $this->assertGreaterThanOrEqual(4, $count);
    }

    public function testMassAssignmentAndClientScoreTamperingAreIgnored(): void
    {
        // 1. Attempt to inject role, status, or isVip via PATCH /api/profile
        $patchRes = $this->request(
            'PATCH',
            '/api/profile',
            [],
            [
                'fullName' => 'Học sinh An Toàn',
                'roles' => ['qtv', 'qtnd'],
                'status' => 'locked',
                'isVip' => true,
            ],
            [],
            $this->studentA['cookies']
        );
        $this->assertSame(200, $patchRes['status']);

        // Verify studentA still only has 'student' role and active status
        $meRes = $this->request('GET', '/api/auth/me', [], null, [], $this->studentA['cookies']);
        $this->assertSame(200, $meRes['status']);
        $this->assertSame('student', $meRes['body']['user']['role']);
        $this->assertSame('active', $meRes['body']['user']['status']);

        // 2. Client score tampering on submit: send score=10 with empty answers
        $startRes = $this->request(
            'POST',
            '/api/practice/sessions',
            [],
            ['subjectId' => 'toan', 'questionCount' => 2, 'forceNew' => true],
            [],
            $this->studentA['cookies']
        );
        $attemptId = (string)$startRes['body']['attemptId'];

        $submitRes = $this->request(
            'POST',
            "/api/practice/sessions/{$attemptId}/submit",
            [],
            [
                'score' => 10.0,
                'totalScore' => 10.0,
                'correctCount' => 2,
                'answers' => [],
            ],
            [],
            $this->studentA['cookies']
        );
        $this->assertSame(200, $submitRes['status']);
        $this->assertSame(0.0, (float)$submitRes['body']['score']);
        $this->assertSame(0, $submitRes['body']['correctCount']);

        // 3. Re-submitting an already submitted practice session is rejected (400)
        $resubmitPractice = $this->request(
            'POST',
            "/api/practice/sessions/{$attemptId}/submit",
            [],
            ['answers' => []],
            [],
            $this->studentA['cookies']
        );
        $this->assertSame(400, $resubmitPractice['status']);

        // 4. Autosaving after submission is rejected (400)
        $autosaveAfterSubmit = $this->request(
            'PATCH',
            "/api/practice/sessions/{$attemptId}/answers",
            [],
            ['answers' => []],
            [],
            $this->studentA['cookies']
        );
        $this->assertSame(400, $autosaveAfterSubmit['status']);
    }

    public function testSessionRevocationExpiredSessionAndLockedAccount(): void
    {
        $pdo = DatabaseConnection::getInstance();

        // 1. Create a second user and expire their session in DB
        $tempUser = $this->createAuthenticatedUser(['student']);
        $pdo->prepare("UPDATE sessions SET expires_at = NOW() - INTERVAL '1 hour' WHERE account_id = :id")
            ->execute([':id' => $tempUser['accountId']]);

        $expiredRes = $this->request('GET', '/api/auth/me', [], null, [], $tempUser['cookies']);
        $this->assertSame(401, $expiredRes['status']);

        // 2. Restore expiry but lock the account via QTV action
        $pdo->prepare("UPDATE sessions SET expires_at = NOW() + INTERVAL '1 day' WHERE account_id = :id")
            ->execute([':id' => $tempUser['accountId']]);

        $lockRes = $this->request(
            'POST',
            '/api/admin/accounts/' . $tempUser['accountId'] . '/lock',
            [],
            ['reason' => 'Khóa tài khoản kiểm thử bảo mật'],
            [],
            $this->qtvUser['cookies']
        );
        $this->assertSame(200, $lockRes['status']);
        $this->assertTrue($lockRes['body']['ok']);
        $this->assertSame('locked', $lockRes['body']['status']);

        // Locked account session is automatically revoked and rejected with 401
        $lockedMeRes = $this->request('GET', '/api/auth/me', [], null, [], $tempUser['cookies']);
        $this->assertSame(401, $lockedMeRes['status']);

        $this->cleanupTestAccount($tempUser['accountId']);
    }

    public function testCmsPreBillingAndAdminEndpointsContract(): void
    {
        // 1. QTND can list, upsert, and delete CMS lesson documents
        $cmsId = 'CMS_TEST_' . bin2hex(random_bytes(3));
        $putCms = $this->request(
            'PUT',
            "/api/cms/lessons/{$cmsId}",
            [],
            [
                'id' => $cmsId,
                'title' => 'Bài giảng Kiểm thử CMS PHP',
                'content' => 'Nội dung bài giảng kiểm thử đồng bộ bảng bai_giang',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'published',
                'accessTier' => 'free',
            ],
            [],
            $this->qtndUser['cookies']
        );
        $this->assertSame(200, $putCms['status']);
        $this->assertTrue($putCms['body']['ok']);

        $listCms = $this->request('GET', '/api/cms/lessons', [], null, [], $this->qtndUser['cookies']);
        $this->assertSame(200, $listCms['status']);
        $this->assertArrayHasKey('items', $listCms['body']);
        $foundCms = array_filter($listCms['body']['items'], static fn($item) => ($item['id'] ?? '') === $cmsId);
        $this->assertNotEmpty($foundCms);

        $delCms = $this->request('DELETE', "/api/cms/lessons/{$cmsId}", [], null, [], $this->qtndUser['cookies']);
        $this->assertSame(200, $delCms['status']);
        $this->assertSame(1, $delCms['body']['deleted']);

        // Clean up synced bai_giang & RAG lesson_sync rows created during CMS test
        $ragSyncId = 'TL_BG_' . $cmsId;
        DatabaseConnection::getInstance()
            ->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id')
            ->execute([':id' => $ragSyncId]);
        DatabaseConnection::getInstance()
            ->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')
            ->execute([':id' => $ragSyncId]);
        DatabaseConnection::getInstance()
            ->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')
            ->execute([':id' => $cmsId]);

        // 2. Student PRE demo transaction & entitlement flow
        $ref = sprintf('TXN-%06d', random_int(100000, 999999));
        $createDemo = $this->request(
            'POST',
            '/api/pre/demo-transactions',
            [],
            [
                'clientReference' => $ref,
                'planCode' => 'plan-comet',
                'method' => 'vietqr',
            ],
            [],
            $this->studentA['cookies']
        );
        $this->assertSame(201, $createDemo['status']);
        $this->assertTrue($createDemo['body']['simulation']);
        $this->assertSame('pending', $createDemo['body']['transaction']['status']);

        $completeDemo = $this->request(
            'POST',
            "/api/pre/demo-transactions/{$ref}/complete",
            [],
            [],
            [],
            $this->studentA['cookies']
        );
        $this->assertSame(200, $completeDemo['status']);
        $this->assertSame('simulated', $completeDemo['body']['transaction']['status']);

        $entitlement = $this->request('GET', '/api/pre/demo-entitlement', [], null, [], $this->studentA['cookies']);
        $this->assertSame(200, $entitlement['status']);
        $this->assertTrue($entitlement['body']['active']);
        $this->assertSame($ref, $entitlement['body']['clientReference']);

        // 3. QTV RBAC, Audit & VIP overview endpoints
        $rbacRes = $this->request('GET', '/api/admin/rbac', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $rbacRes['status']);
        $this->assertArrayHasKey('roles', $rbacRes['body']);
        $this->assertArrayHasKey('permissions', $rbacRes['body']);
        $this->assertArrayHasKey('assignments', $rbacRes['body']);

        $sysAudit = $this->request('GET', '/api/admin/sys/audit', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $sysAudit['status']);
        $this->assertArrayHasKey('items', $sysAudit['body']);
        $this->assertArrayHasKey('total', $sysAudit['body']);

        $vipOverview = $this->request('GET', '/api/admin/management/vip/overview', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $vipOverview['status']);
        $this->assertArrayHasKey('plans', $vipOverview['body']);
        $this->assertArrayHasKey('transactions', $vipOverview['body']);
        $this->assertArrayHasKey('monthlyRevenue', $vipOverview['body']);
    }
}
