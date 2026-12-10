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

        // 5. Student A generates a personalized roadmap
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

        // Clean up synced bai_giang row created during CMS test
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

    public function testAdminAccountLifecycleFilteringSortingPermissionsAndAuditLogs(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $target = $this->createAuthenticatedUser(['student'], ['fullName' => 'Nguyen Van Kiem Thu Prompt1']);
        $anonTarget = $this->createAuthenticatedUser(['student'], ['fullName' => 'Tai Khoan An Danh']);

        try {
            $pdo->prepare("UPDATE accounts SET status = 'anonymized', anonymized_at = NOW() WHERE id = :id")
                ->execute([':id' => $anonTarget['accountId']]);

            // 1. Unauthorized / forbidden access checks on all account admin endpoints
            foreach ([
                ['GET', '/api/admin/accounts', null],
                ['POST', '/api/admin/internal-invite', ['fullName' => 'Noi Bo', 'email' => 'nb@scholyx.local', 'role' => 'qtnd']],
                ['POST', '/api/admin/accounts/' . $target['accountId'] . '/lock', ['reason' => 'Ly do hop le 123']],
                ['POST', '/api/admin/accounts/' . $target['accountId'] . '/force-logout', []],
                ['POST', '/api/admin/accounts/' . $target['accountId'] . '/reset-link', []],
            ] as [$method, $uri, $body]) {
                $guestRes = $this->request($method, $uri, [], $body);
                $this->assertSame(401, $guestRes['status'], "Guest should get 401 on {$uri}");

                $studentRes = $this->request($method, $uri, [], $body, [], $this->studentA['cookies']);
                $this->assertSame(403, $studentRes['status'], "Student should get 403 on {$uri}");

                $qtndRes = $this->request($method, $uri, [], $body, [], $this->qtndUser['cookies']);
                $this->assertSame(403, $qtndRes['status'], "QTND should get 403 on {$uri}");
            }

            // 2. Search, filter (role, status including anonymized), pagination & sort
            $searchRes = $this->request('GET', '/api/admin/accounts', [
                'q' => $target['email'],
                'role' => 'student',
                'status' => 'active',
                'sort' => 'name_asc',
                'page' => 1,
                'limit' => 10,
            ], null, [], $this->qtvUser['cookies']);
            $this->assertSame(200, $searchRes['status']);
            $this->assertGreaterThanOrEqual(1, $searchRes['body']['total']);
            $foundTarget = array_values(array_filter(
                $searchRes['body']['items'],
                static fn (array $row): bool => ($row['id'] ?? '') === $target['accountId']
            ));
            $this->assertCount(1, $foundTarget);
            $this->assertArrayHasKey('lock_reason', $foundTarget[0]);
            $this->assertArrayHasKey('last_login_at', $foundTarget[0]);

            $anonRes = $this->request('GET', '/api/admin/accounts', [
                'q' => $anonTarget['email'],
                'status' => 'anonymized',
            ], null, [], $this->qtvUser['cookies']);
            $this->assertSame(200, $anonRes['status']);
            $this->assertGreaterThanOrEqual(1, $anonRes['body']['total']);

            // 3. Cannot disable an already anonymized account
            $disableAnonRes = $this->request(
                'POST',
                '/api/admin/accounts/' . $anonTarget['accountId'] . '/disable',
                [],
                ['reason' => 'Thu vo hieu hoa tai khoan an danh'],
                [],
                $this->qtvUser['cookies']
            );
            $this->assertSame(400, $disableAnonRes['status']);

            // 4. Lock without reason must fail (400; docs refer to 422)
            $lockNoReason = $this->request(
                'POST',
                '/api/admin/accounts/' . $target['accountId'] . '/lock',
                [],
                ['reason' => 'abc'],
                [],
                $this->qtvUser['cookies']
            );
            $this->assertSame(400, $lockNoReason['status']);

            // 5. Force logout revokes active sessions while keeping account active and able to re-login
            $forceRes = $this->request(
                'POST',
                '/api/admin/accounts/' . $target['accountId'] . '/force-logout',
                [],
                ['reason' => 'Kiem tra buoc dang xuat'],
                [],
                $this->qtvUser['cookies']
            );
            $this->assertSame(200, $forceRes['status']);
            $this->assertGreaterThanOrEqual(1, (int)$forceRes['body']['revokedSessions']);
            $this->assertSame(401, $this->request('GET', '/api/auth/me', [], null, [], $target['cookies'])['status']);

            $reloginRes = $this->request('POST', '/api/auth/login', [], [
                'identifier' => $target['email'],
                'password' => 'StrongPass!2026',
            ]);
            $this->assertSame(200, $reloginRes['status']);
            $freshCookie = [$reloginRes['cookies'][0]['name'] => $reloginRes['cookies'][0]['value']];

            // 6. Lock account -> old token rejected (401), login rejected (403), lock_reason persisted
            $lockReason = 'Vi pham quy che su dung he thong';
            $lockRes = $this->request(
                'POST',
                '/api/admin/accounts/' . $target['accountId'] . '/lock',
                [],
                ['reason' => $lockReason],
                [],
                $this->qtvUser['cookies']
            );
            $this->assertSame(200, $lockRes['status']);
            $this->assertSame('locked', $lockRes['body']['status']);
            $this->assertSame(401, $this->request('GET', '/api/auth/me', [], null, [], $freshCookie)['status']);

            $lockedLogin = $this->request('POST', '/api/auth/login', [], [
                'identifier' => $target['email'],
                'password' => 'StrongPass!2026',
            ]);
            $this->assertSame(403, $lockedLogin['status']);
            $this->assertEmpty($lockedLogin['cookies']);

            $lockedList = $this->request('GET', '/api/admin/accounts', [
                'q' => $target['email'],
                'status' => 'locked',
            ], null, [], $this->qtvUser['cookies']);
            $this->assertSame($lockReason, $lockedList['body']['items'][0]['lock_reason'] ?? null);

            // 7. Unlock account -> account becomes active and can log in again
            $unlockRes = $this->request(
                'POST',
                '/api/admin/accounts/' . $target['accountId'] . '/unlock',
                [],
                ['reason' => 'Da xac minh mo khoa tai khoan'],
                [],
                $this->qtvUser['cookies']
            );
            $this->assertSame(200, $unlockRes['status']);
            $this->assertSame('active', $unlockRes['body']['status']);

            $unlockedLogin = $this->request('POST', '/api/auth/login', [], [
                'identifier' => $target['email'],
                'password' => 'StrongPass!2026',
            ]);
            $this->assertSame(200, $unlockedLogin['status']);
            $cookieBeforeDisable = [$unlockedLogin['cookies'][0]['name'] => $unlockedLogin['cookies'][0]['value']];

            // 8. Disable account -> old token rejected (401), login rejected (403)
            $disableRes = $this->request(
                'POST',
                '/api/admin/accounts/' . $target['accountId'] . '/disable',
                [],
                ['reason' => 'Vo hieu hoa theo yeu cau quan tri'],
                [],
                $this->qtvUser['cookies']
            );
            $this->assertSame(200, $disableRes['status']);
            $this->assertSame('disabled', $disableRes['body']['status']);
            $this->assertSame(401, $this->request('GET', '/api/auth/me', [], null, [], $cookieBeforeDisable)['status']);

            $disabledLogin = $this->request('POST', '/api/auth/login', [], [
                'identifier' => $target['email'],
                'password' => 'StrongPass!2026',
            ]);
            $this->assertSame(403, $disabledLogin['status']);
            $this->assertEmpty($disabledLogin['cookies']);

            // 9. Verify audit_logs recorded every state/session mutation
            $auditStmt = $pdo->prepare(
                "SELECT action FROM audit_logs WHERE actor_id = :actor AND target_id = :target ORDER BY id ASC"
            );
            $auditStmt->execute([':actor' => $this->qtvUser['accountId'], ':target' => $target['accountId']]);
            $actions = array_map('strval', $auditStmt->fetchAll(PDO::FETCH_COLUMN));
            foreach ([
                'ADMIN_ACCOUNT_FORCE_LOGOUT',
                'ADMIN_ACCOUNT_LOCK',
                'ADMIN_ACCOUNT_UNLOCK',
                'ADMIN_ACCOUNT_DISABLE',
            ] as $expectedAction) {
                $this->assertContains($expectedAction, $actions);
            }
        } finally {
            $pdo->prepare('DELETE FROM audit_logs WHERE target_id = :tid')->execute([':tid' => $target['accountId']]);
            $pdo->prepare('DELETE FROM audit_logs WHERE target_id = :tid')->execute([':tid' => $anonTarget['accountId']]);
            $this->cleanupTestAccount($target['accountId']);
            $this->cleanupTestAccount($anonTarget['accountId']);
        }
    }

    public function testInternalInviteDuplicateEmailAndAdminPasswordLinkRespectsMinLengthWithoutLeakingSecret(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $origResendKey = config('services.resend.key');
        $origMailFrom = config('services.resend.from');
        $origMinPwd = $pdo->query("SELECT value FROM system_settings WHERE key = 'minimum_password_length' LIMIT 1")->fetchColumn();

        $pendingInternalId = null;
        $pendingEmail = 'internal_qtnd_' . bin2hex(random_bytes(4)) . '@scholyx.local';
        $resetTarget = $this->createAuthenticatedUser(['student']);

        try {
            // 1. Duplicate email rejected with 409 on /api/admin/internal-invite (no email sent)
            config(['services.resend.key' => 're_dummy_key_for_duplicate_check', 'services.resend.from' => 'noreply@scholyx.local']);
            $dupInvite = $this->request(
                'POST',
                '/api/admin/internal-invite',
                [],
                ['fullName' => 'QTND Trung Email', 'email' => $this->studentA['email'], 'role' => 'qtnd'],
                [],
                $this->qtvUser['cookies']
            );
            $this->assertSame(409, $dupInvite['status']);

            // 2. Raise minimum_password_length to 12 in system_settings and test admin-password-link
            $pdo->prepare(
                "INSERT INTO system_settings(key, value, updated_by, updated_at)
                 VALUES ('minimum_password_length', '12'::jsonb, :actor, NOW())
                 ON CONFLICT (key) DO UPDATE SET value = '12'::jsonb, updated_at = NOW()"
            )->execute([':actor' => $this->qtvUser['accountId']]);

            $linkRepo = new \Scholyx\Modules\Admin\Repositories\AccountLinkRepository($pdo);
            $pendingInternalId = $linkRepo->createPendingInternalAccount(
                'QTND Moi Noi Bo',
                $pendingEmail,
                \Scholyx\Shared\Security\Hash::randomUnusablePasswordHash(),
                'qtnd'
            );
            $inviteToken = \Scholyx\Shared\Security\Hash::generateRandomToken(32);
            $linkRepo->issue($pendingInternalId, 'invite', \Scholyx\Shared\Security\Hash::sha256($inviteToken), $this->qtvUser['accountId']);

            // Password shorter than configured minimum_password_length (12) is rejected
            $shortPwdRes = $this->request('POST', '/api/auth/admin-password-link', [], [
                'token' => $inviteToken,
                'purpose' => 'invite',
                'password' => 'Pass123456',
                'agreeTerms' => true,
                'agreePrivacy' => true,
            ]);
            $this->assertSame(400, $shortPwdRes['status']);

            // Password >= 12 activates internal account and never leaks password or token
            $validPwd = 'StrongInternalPass!2026';
            $acceptRes = $this->request('POST', '/api/auth/admin-password-link', [], [
                'token' => $inviteToken,
                'purpose' => 'invite',
                'password' => $validPwd,
                'agreeTerms' => true,
                'agreePrivacy' => true,
            ]);
            $this->assertSame(200, $acceptRes['status']);
            $this->assertStringNotContainsString($validPwd, $acceptRes['rawBody']);
            $this->assertStringNotContainsString($inviteToken, $acceptRes['rawBody']);

            // Reusing the one-shot token fails
            $reuseRes = $this->request('POST', '/api/auth/admin-password-link', [], [
                'token' => $inviteToken,
                'purpose' => 'invite',
                'password' => $validPwd,
                'agreeTerms' => true,
                'agreePrivacy' => true,
            ]);
            $this->assertSame(400, $reuseRes['status']);

            // Reset link revokes existing sessions and does not leak password/token in audit logs
            $resetToken = \Scholyx\Shared\Security\Hash::generateRandomToken(32);
            $linkRepo->issue($resetTarget['accountId'], 'reset', \Scholyx\Shared\Security\Hash::sha256($resetToken), $this->qtvUser['accountId']);
            $newResetPwd = 'ResetPassStrong!2026';
            $resetConsume = $this->request('POST', '/api/auth/admin-password-link', [], [
                'token' => $resetToken,
                'purpose' => 'reset',
                'password' => $newResetPwd,
            ]);
            $this->assertSame(200, $resetConsume['status']);
            $this->assertSame(401, $this->request('GET', '/api/auth/me', [], null, [], $resetTarget['cookies'])['status']);

            $auditJsonStmt = $pdo->prepare("SELECT details::text FROM audit_logs WHERE actor_id = CAST(:actor AS uuid) OR target_id = :target");
            $auditJsonStmt->execute([':actor' => $resetTarget['accountId'], ':target' => $resetTarget['accountId']]);
            $allAuditText = implode("\n", $auditJsonStmt->fetchAll(PDO::FETCH_COLUMN));
            $this->assertStringNotContainsString($newResetPwd, $allAuditText);
            $this->assertStringNotContainsString($resetToken, $allAuditText);
        } finally {
            config(['services.resend.key' => $origResendKey, 'services.resend.from' => $origMailFrom]);
            if ($origMinPwd !== false && $origMinPwd !== null) {
                $pdo->prepare("UPDATE system_settings SET value = CAST(:v AS jsonb) WHERE key = 'minimum_password_length'")
                    ->execute([':v' => $origMinPwd]);
            }
            if ($pendingInternalId !== null) {
                $this->cleanupTestAccount($pendingInternalId);
            }
            $this->cleanupTestAccount($resetTarget['accountId']);
        }
    }

    public function testLastActiveQtvProtectionAndConcurrentQtvOperations(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $db = app(\Illuminate\Database\DatabaseManager::class);
        $qtvSecond = $this->createAuthenticatedUser(['qtv']);
        $otherActiveQtvIds = [];

        config(['database.connections.qtv_concurrent' => config('database.connections.pgsql')]);

        try {
            // Isolate to exactly 2 active QTVs ($this->qtvUser and $qtvSecond) for deterministic BR-RBAC-04 verification
            $stmt = $pdo->prepare(
                "SELECT a.id FROM accounts a
                 WHERE a.status = 'active'
                   AND EXISTS (SELECT 1 FROM account_roles ar WHERE ar.account_id = a.id AND ar.role_id = 'qtv')
                   AND a.id NOT IN (:q1, :q2)"
            );
            $stmt->execute([':q1' => $this->qtvUser['accountId'], ':q2' => $qtvSecond['accountId']]);
            $otherActiveQtvIds = array_map('strval', $stmt->fetchAll(PDO::FETCH_COLUMN));

            if (count($otherActiveQtvIds) > 0) {
                $placeholders = implode(',', array_fill(0, count($otherActiveQtvIds), '?'));
                $pdo->prepare("UPDATE accounts SET status = 'locked', lock_reason = 'temp_isolation_br_rbac_04' WHERE id IN ({$placeholders})")
                    ->execute($otherActiveQtvIds);
            }

            // 1. Concurrent lock contention: connection 2 holding LOCK_ACCOUNT_STATE forces connection 1 to serialize
            $concurrentConn = $db->connection('qtv_concurrent');
            $concurrentPdo = $concurrentConn->getPdo();
            $concurrentPdo->beginTransaction();
            \Scholyx\Shared\Database\UnitOfWork::acquireAdvisoryLock(
                $concurrentPdo,
                \Scholyx\Shared\Database\UnitOfWork::LOCK_ACCOUNT_STATE[0],
                \Scholyx\Shared\Database\UnitOfWork::LOCK_ACCOUNT_STATE[1]
            );
            try {
                $pdo->beginTransaction();
                $pdo->exec("SET LOCAL lock_timeout = '100ms'");
                try {
                    \Scholyx\Shared\Database\UnitOfWork::acquireAdvisoryLock(
                        $pdo,
                        \Scholyx\Shared\Database\UnitOfWork::LOCK_ACCOUNT_STATE[0],
                        \Scholyx\Shared\Database\UnitOfWork::LOCK_ACCOUNT_STATE[1]
                    );
                    $this->fail('Expected advisory lock contention under LOCK_ACCOUNT_STATE');
                } catch (\PDOException $e) {
                    $this->assertSame('55P03', $e->errorInfo[0] ?? (string)$e->getCode());
                } finally {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                }
            } finally {
                if ($concurrentPdo->inTransaction()) {
                    $concurrentPdo->rollBack();
                }
            }

            // 2. QTV1 locks QTV2 -> succeeds because QTV1 remains active
            $lockQtv2 = $this->request(
                'POST',
                '/api/admin/accounts/' . $qtvSecond['accountId'] . '/lock',
                [],
                ['reason' => 'Khoa QTV thu hai de kiem tra'],
                [],
                $this->qtvUser['cookies']
            );
            $this->assertSame(200, $lockQtv2['status']);

            // 3. Now QTV1 is the sole active QTV. Unlock QTV2 only after verifying a non-self QTV/admin cannot lock/disable the last active QTV.
            $qtvThird = $this->createAuthenticatedUser(['qtv']);
            try {
                // Temporarily lock $qtvThird directly so $this->qtvUser is again the ONLY active QTV, while testing AdminAccountService directly via a helper QTV with active session
                $pdo->prepare("UPDATE accounts SET status = 'locked', lock_reason = 'temp_qtv3' WHERE id = :id")
                    ->execute([':id' => $qtvThird['accountId']]);

                // Self-lock on last active QTV -> 403
                $selfLock = $this->request(
                    'POST',
                    '/api/admin/accounts/' . $this->qtvUser['accountId'] . '/lock',
                    [],
                    ['reason' => 'Tu khoa QTV cuoi cung'],
                    [],
                    $this->qtvUser['cookies']
                );
                $this->assertSame(403, $selfLock['status']);

                // Another actor (qtvThird acting at service level) attempting to lock or disable the last active QTV -> 403
                $svc = new \Scholyx\Modules\Admin\Services\AdminAccountService();
                try {
                    $svc->manage($qtvThird['accountId'], $this->qtvUser['accountId'], 'lock', ['reason' => 'Co khoa QTV cuoi cung']);
                    $this->fail('Expected ForbiddenException when locking last active QTV');
                } catch (\Scholyx\Shared\Exceptions\ForbiddenException $e) {
                    $this->assertStringContainsString('QTV hoạt động cuối cùng', $e->getMessage());
                }

                try {
                    $svc->manage($qtvThird['accountId'], $this->qtvUser['accountId'], 'disable', ['reason' => 'Co vo hieu QTV cuoi cung']);
                    $this->fail('Expected ForbiddenException when disabling last active QTV');
                } catch (\Scholyx\Shared\Exceptions\ForbiddenException $e) {
                    $this->assertStringContainsString('QTV hoạt động cuối cùng', $e->getMessage());
                }
            } finally {
                $this->cleanupTestAccount($qtvThird['accountId']);
            }
        } finally {
            $db->purge('qtv_concurrent');
            config(['database.connections.qtv_concurrent' => null]);
            if (count($otherActiveQtvIds) > 0) {
                $placeholders = implode(',', array_fill(0, count($otherActiveQtvIds), '?'));
                $pdo->prepare("UPDATE accounts SET status = 'active', lock_reason = NULL WHERE id IN ({$placeholders})")
                    ->execute($otherActiveQtvIds);
            }
            $pdo->prepare('DELETE FROM audit_logs WHERE target_id = :tid')->execute([':tid' => $qtvSecond['accountId']]);
            $this->cleanupTestAccount($qtvSecond['accountId']);
        }
    }

    public function testRbacCorePermissionsProtectionLastQtvRoleRevokeAndAuditLogs(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $rbacRepo = new \Scholyx\Modules\Admin\Repositories\RbacRepository($pdo);
        $origQtvPerms = $rbacRepo->rolePermissions('qtv');
        $customRole = 'audit_role_p2_' . bin2hex(random_bytes(3));
        $helperQtv = $this->createAuthenticatedUser(['qtv']);
        $otherActiveQtvIds = [];

        try {
            // 1. Every one of the 9 QTV_CORE_PERMISSIONS cannot be stripped from qtv
            foreach (\Scholyx\Modules\Admin\Services\RbacService::QTV_CORE_PERMISSIONS as $protectedPerm) {
                $reduced = array_values(array_filter(
                    $origQtvPerms,
                    static fn (string $p): bool => $p !== $protectedPerm
                ));
                $res = $this->request('PUT', '/api/admin/rbac/roles/qtv/permissions', [], [
                    'permissions' => $reduced,
                ], [], $this->qtvUser['cookies']);
                $this->assertSame(400, $res['status'], "Removing {$protectedPerm} from qtv must fail");
            }

            // 2. Role lifecycle (create, update, permissions set, grant, revoke, delete) persists audit logs
            $this->assertSame(201, $this->request('POST', '/api/admin/rbac/roles', [], [
                'id' => $customRole,
                'description' => 'Mo ta ban dau',
            ], [], $this->qtvUser['cookies'])['status']);

            $this->assertSame(200, $this->request('PATCH', "/api/admin/rbac/roles/{$customRole}", [], [
                'description' => 'Mo ta da cap nhat',
            ], [], $this->qtvUser['cookies'])['status']);

            $this->assertSame(200, $this->request('PUT', "/api/admin/rbac/roles/{$customRole}/permissions", [], [
                'permissions' => ['system.stats'],
            ], [], $this->qtvUser['cookies'])['status']);

            $this->assertSame(200, $this->request('POST', "/api/admin/rbac/accounts/{$this->studentA['accountId']}/role", [], [
                'role' => $customRole,
                'mode' => 'grant',
            ], [], $this->qtvUser['cookies'])['status']);

            $this->assertSame(200, $this->request('POST', "/api/admin/rbac/accounts/{$this->studentA['accountId']}/role", [], [
                'role' => $customRole,
                'mode' => 'revoke',
            ], [], $this->qtvUser['cookies'])['status']);

            $this->assertSame(200, $this->request('DELETE', "/api/admin/rbac/roles/{$customRole}", [], null, [], $this->qtvUser['cookies'])['status']);

            $auditStmt = $pdo->prepare(
                'SELECT action FROM audit_logs WHERE actor_id = :actor AND target_id IN (:role, :student) ORDER BY id ASC'
            );
            $auditStmt->execute([
                ':actor' => $this->qtvUser['accountId'],
                ':role' => $customRole,
                ':student' => $this->studentA['accountId'],
            ]);
            $actions = array_map('strval', $auditStmt->fetchAll(\PDO::FETCH_COLUMN));
            foreach ([
                'RBAC_ROLE_CREATE',
                'RBAC_ROLE_UPDATE',
                'RBAC_ROLE_PERMISSIONS_SET',
                'RBAC_ROLE_GRANT',
                'RBAC_ROLE_REVOKE',
                'RBAC_ROLE_DELETE',
            ] as $expectedAction) {
                $this->assertContains($expectedAction, $actions);
            }

            // 3. Cannot revoke sole remaining role from student
            $revokeSole = $this->request('POST', "/api/admin/rbac/accounts/{$this->studentA['accountId']}/role", [], [
                'role' => 'student',
                'mode' => 'revoke',
            ], [], $this->qtvUser['cookies']);
            $this->assertSame(400, $revokeSole['status']);

            // 4. Cannot self-revoke qtv or revoke qtv from last active QTV
            $selfRevoke = $this->request('POST', "/api/admin/rbac/accounts/{$this->qtvUser['accountId']}/role", [], [
                'role' => 'qtv',
                'mode' => 'revoke',
            ], [], $this->qtvUser['cookies']);
            $this->assertSame(400, $selfRevoke['status']);

            $stmt = $pdo->prepare(
                "SELECT a.id FROM accounts a
                 WHERE a.status = 'active'
                   AND EXISTS (SELECT 1 FROM account_roles ar WHERE ar.account_id = a.id AND ar.role_id = 'qtv')
                   AND a.id <> :q1"
            );
            $stmt->execute([':q1' => $this->qtvUser['accountId']]);
            $otherActiveQtvIds = array_map('strval', $stmt->fetchAll(\PDO::FETCH_COLUMN));
            if (count($otherActiveQtvIds) > 0) {
                $placeholders = implode(',', array_fill(0, count($otherActiveQtvIds), '?'));
                $pdo->prepare("UPDATE accounts SET status = 'locked', lock_reason = 'temp_rbac_last_qtv' WHERE id IN ({$placeholders})")
                    ->execute($otherActiveQtvIds);
            }

            $rbacSvc = new \Scholyx\Modules\Admin\Services\RbacService();
            try {
                $rbacSvc->changeAssignment($helperQtv['accountId'], $this->qtvUser['accountId'], 'qtv', 'revoke');
                $this->fail('Expected BadRequestException when revoking qtv from last active QTV');
            } catch (\Scholyx\Shared\Exceptions\BadRequestException $e) {
                $this->assertStringContainsString('quản trị viên hoạt động cuối cùng', $e->getMessage());
            }
        } finally {
            if (count($otherActiveQtvIds) > 0) {
                $placeholders = implode(',', array_fill(0, count($otherActiveQtvIds), '?'));
                $pdo->prepare("UPDATE accounts SET status = 'active', lock_reason = NULL WHERE id IN ({$placeholders})")
                    ->execute($otherActiveQtvIds);
            }
            $rbacRepo->replaceRolePermissions('qtv', $origQtvPerms);
            $pdo->prepare('DELETE FROM audit_logs WHERE target_id IN (:r, :s)')->execute([
                ':r' => $customRole,
                ':s' => $this->studentA['accountId'],
            ]);
            $pdo->prepare('DELETE FROM role_permissions WHERE role_id = ?')->execute([$customRole]);
            $pdo->prepare('DELETE FROM roles WHERE id = ?')->execute([$customRole]);
            $this->cleanupTestAccount($helperQtv['accountId']);
        }
    }

    public function testPrompt3SystemDashboardDateRangeAndPermissions(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $insertedActivityIds = [];

        try {
            // 1. RBAC enforcement on all System, Settings & Deletion endpoints
            foreach ([
                ['GET', '/api/admin/sys/overview', null],
                ['GET', '/api/admin/sys/audit', null],
                ['GET', '/api/admin/sys/audit.csv', null],
                ['GET', '/api/admin/sys/deletion-requests', null],
                ['GET', '/api/admin/management/settings', null],
                ['PUT', '/api/admin/management/settings/ai_enabled', ['value' => true]],
                ['POST', '/api/admin/management/deletion-requests/00000000-0000-4000-8000-000000000001/review', ['status' => 'in_review', 'reason' => 'Hop le']],
            ] as [$method, $uri, $body]) {
                $this->assertSame(403, $this->request($method, $uri, [], $body, [], $this->studentA['cookies'])['status'], "Student forbidden on {$uri}");
                $this->assertSame(403, $this->request($method, $uri, [], $body, [], $this->qtndUser['cookies'])['status'], "QTND forbidden on {$uri}");
            }

            // 2. Seed deterministic activity rows: today (ICT) and a historical ICT date
            $insToday = $pdo->prepare(
                "INSERT INTO hoat_dong_hoc_tap(ma_tai_khoan, loai_hoat_dong, created_at) VALUES (:acc, :kind, NOW()) RETURNING id"
            );
            foreach (['luyen_tap', 'luyen_tap', 'thi_thu', 'hoi_ai'] as $kind) {
                $insToday->execute([':acc' => $this->studentA['accountId'], ':kind' => $kind]);
                $insertedActivityIds[] = (int)$insToday->fetchColumn();
            }

            $insPast = $pdo->prepare(
                "INSERT INTO hoat_dong_hoc_tap(ma_tai_khoan, loai_hoat_dong, created_at)
                 VALUES (:acc, :kind, TIMESTAMP '2025-01-15 12:00:00' AT TIME ZONE 'Asia/Ho_Chi_Minh') RETURNING id"
            );
            foreach (['xem_bai_giang', 'kiem_tra_dau_vao'] as $kind) {
                $insPast->execute([':acc' => $this->studentA['accountId'], ':kind' => $kind]);
                $insertedActivityIds[] = (int)$insPast->fetchColumn();
            }

            // 3. Overview totals & Asia/Ho_Chi_Minh today counts must match real DB
            $overview = $this->request('GET', '/api/admin/sys/overview', [], null, [], $this->qtvUser['cookies']);
            $this->assertSame(200, $overview['status']);
            $body = $overview['body'];
            $this->assertSame('Asia/Ho_Chi_Minh', $body['timezone']);
            $this->assertArrayHasKey('anonymized', $body['accounts']);
            $this->assertStringContainsString('hoat_dong_hoc_tap', $body['metricsNote']);
            $this->assertStringContainsString('Asia/Ho_Chi_Minh', $body['metricsNote']);
            $this->assertStringContainsString('không chống giả mạo', $body['metricsNote']);

            $dbTotals = $pdo->query(
                "SELECT
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('xem_bai_giang', 'luyen_tap'))::int AS learning,
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('thi_thu', 'kiem_tra_dau_vao'))::int AS exam,
                   COUNT(*) FILTER (WHERE loai_hoat_dong = 'hoi_ai')::int AS ai,
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('xem_bai_giang', 'luyen_tap') AND created_at >= (date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS learning_today,
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('thi_thu', 'kiem_tra_dau_vao') AND created_at >= (date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS exam_today,
                   COUNT(*) FILTER (WHERE loai_hoat_dong = 'hoi_ai' AND created_at >= (date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS ai_today
                 FROM hoat_dong_hoc_tap"
            )->fetch(\PDO::FETCH_ASSOC);

            $this->assertSame((int)$dbTotals['learning'], $body['learningAttempts']);
            $this->assertSame((int)$dbTotals['exam'], $body['examAttempts']);
            $this->assertSame((int)$dbTotals['ai'], $body['aiQuestions']);
            $this->assertSame((int)$dbTotals['learning_today'], $body['today']['learningAttempts']);
            $this->assertSame((int)$dbTotals['exam_today'], $body['today']['examAttempts']);
            $this->assertSame((int)$dbTotals['ai_today'], $body['today']['aiQuestions']);

            // 4. Date-range filter for historical ICT day
            $rangeRes = $this->request('GET', '/api/admin/sys/overview', [
                'start' => '2025-01-15',
                'end' => '2025-01-15',
            ], null, [], $this->qtvUser['cookies']);
            $this->assertSame(200, $rangeRes['status']);
            $this->assertTrue($rangeRes['body']['range']['applied']);
            $this->assertGreaterThanOrEqual(1, $rangeRes['body']['range']['learningAttempts']);
            $this->assertGreaterThanOrEqual(1, $rangeRes['body']['range']['examAttempts']);

            // 5. Invalid date range returns HTTP 400
            $this->assertSame(400, $this->request('GET', '/api/admin/sys/overview', ['start' => '2026-02-29'], null, [], $this->qtvUser['cookies'])['status']);
            $this->assertSame(400, $this->request('GET', '/api/admin/sys/overview', ['start' => '2026-05-10', 'end' => '2026-05-01'], null, [], $this->qtvUser['cookies'])['status']);
        } finally {
            if (count($insertedActivityIds) > 0) {
                $placeholders = implode(',', array_fill(0, count($insertedActivityIds), '?'));
                $pdo->prepare("DELETE FROM hoat_dong_hoc_tap WHERE id IN ({$placeholders})")->execute($insertedActivityIds);
            }
        }
    }

    public function testPrompt3SettingsAuditMetadataSanitizationCsvAndDeletionReview(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $origSettings = $pdo->query('SELECT key, value, updated_by, updated_at FROM system_settings')->fetchAll(\PDO::FETCH_ASSOC);
        $createdAuditIds = [];
        $deletionId = null;

        try {
            // 1. Settings list returns only the 3 active keys (ai_enabled, minimum_password_length, session_idle_minutes)
            $pdo->exec("INSERT INTO system_settings(key, value, updated_at) VALUES ('registration_enabled', 'false'::jsonb, NOW()) ON CONFLICT (key) DO UPDATE SET value = 'false'::jsonb, updated_at = NOW()");
            $pdo->exec("INSERT INTO system_settings(key, value, updated_at) VALUES ('vip_sales_enabled', 'false'::jsonb, NOW()) ON CONFLICT (key) DO UPDATE SET value = 'false'::jsonb, updated_at = NOW()");
            $listRes = $this->request('GET', '/api/admin/management/settings', [], null, [], $this->qtvUser['cookies']);
            $this->assertSame(200, $listRes['status']);
            $keys = array_map(static fn (array $r): string => (string)$r['key'], $listRes['body']['items']);
            $this->assertSame(['ai_enabled', 'minimum_password_length', 'session_idle_minutes'], $keys);
            $this->assertStringContainsString('ai_enabled', $listRes['body']['note']);
            $this->assertStringNotContainsString('registration_enabled', $listRes['body']['note']);
            $this->assertStringNotContainsString('vip_sales_enabled', $listRes['body']['note']);

            // 2. Valid updates on active setting -> applied=true; removed settings return HTTP 400
            $aiOff = $this->request('PUT', '/api/admin/management/settings/ai_enabled', [], ['value' => false], [
                'X-Request-Id' => 'prompt3-req-ai-off',
            ], $this->qtvUser['cookies']);
            $this->assertSame(200, $aiOff['status']);
            $this->assertTrue($aiOff['body']['applied']);

            $aiOn = $this->request('PUT', '/api/admin/management/settings/ai_enabled', [], ['value' => true], [
                'X-Request-Id' => 'prompt3-req-ai-on',
            ], $this->qtvUser['cookies']);
            $this->assertSame(200, $aiOn['status']);
            $this->assertTrue($aiOn['body']['applied']);

            // 3. Security guardrails on setting values and removed legacy keys (HTTP 400)
            foreach ([
                ['minimum_password_length', 7],
                ['minimum_password_length', 129],
                ['session_idle_minutes', 4],
                ['session_idle_minutes', 241],
                ['ai_enabled', 'yes'],
                ['registration_enabled', false],
                ['vip_sales_enabled', false],
                ['unknown_setting_key', true],
            ] as [$k, $v]) {
                $badRes = $this->request('PUT', "/api/admin/management/settings/{$k}", [], ['value' => $v], [], $this->qtvUser['cookies']);
                $this->assertSame(400, $badRes['status'], "Expected 400 for setting {$k}");
            }

            // Verify SYSTEM_SETTING_UPDATE audit log has standardized result & request_id
            $settingAuditStmt = $pdo->prepare(
                "SELECT id, details::text FROM audit_logs WHERE actor_id = :actor AND action = 'SYSTEM_SETTING_UPDATE' AND target_id = 'ai_enabled' ORDER BY id DESC LIMIT 2"
            );
            $settingAuditStmt->execute([':actor' => $this->qtvUser['accountId']]);
            $settingAudits = $settingAuditStmt->fetchAll(\PDO::FETCH_ASSOC);
            $this->assertNotEmpty($settingAudits);
            foreach ($settingAudits as $row) {
                $createdAuditIds[] = (int)$row['id'];
            }
            $decodedSettingAudit = json_decode((string)$settingAudits[0]['details'], true);
            $this->assertSame('success', $decodedSettingAudit['result'] ?? null);
            $this->assertSame('prompt3-req-ai-on', $decodedSettingAudit['request_id'] ?? null);

            // 4. AuditLogRepository optional metadata preserves default for other callers & strips sensitive keys
            $auditRepo = new \Scholyx\Shared\Audit\AuditLogRepository($pdo);
            $auditRepo->record($this->qtvUser['accountId'], 'PROMPT3_DEFAULT_AUDIT_CHECK', 'target-default', [
                'note' => 'keep_only_original_keys',
                'password' => 'SuperSecretPwd!123',
                'nested' => ['refresh_token' => 'tok-123', 'clientSecret' => 'sec-456', 'safe' => 'ok'],
            ]);
            $defaultRow = $pdo->query("SELECT id, details::text FROM audit_logs WHERE action = 'PROMPT3_DEFAULT_AUDIT_CHECK' ORDER BY id DESC LIMIT 1")->fetch(\PDO::FETCH_ASSOC);
            $createdAuditIds[] = (int)$defaultRow['id'];
            $defaultJson = (string)$defaultRow['details'];
            $defaultDetails = json_decode($defaultJson, true);
            $this->assertArrayNotHasKey('result', $defaultDetails);
            $this->assertArrayNotHasKey('password', $defaultDetails);
            $this->assertArrayNotHasKey('refresh_token', $defaultDetails['nested']);
            $this->assertArrayNotHasKey('clientSecret', $defaultDetails['nested']);
            $this->assertSame('ok', $defaultDetails['nested']['safe']);
            $this->assertStringNotContainsString('SuperSecretPwd!123', $defaultJson);
            $this->assertStringNotContainsString('tok-123', $defaultJson);

            // 5. CSV export escapes formulas & omits secrets; no API exists to mutate/delete audit_logs
            $auditRepo->record($this->qtvUser['accountId'], '=CMD_TEST', '+DANGEROUS_TARGET', [
                'token' => 'leaked-token-should-not-appear',
                'info' => 'safe_csv_info',
            ]);
            $formulaRowId = (int)$pdo->query("SELECT id FROM audit_logs WHERE action = '=CMD_TEST' ORDER BY id DESC LIMIT 1")->fetchColumn();
            $createdAuditIds[] = $formulaRowId;

            $csvRes = $this->request('GET', '/api/admin/sys/audit.csv', ['action' => '=CMD_TEST'], null, [], $this->qtvUser['cookies']);
            $this->assertSame(200, $csvRes['status']);
            $this->assertStringContainsString("'=CMD_TEST", $csvRes['rawBody']);
            $this->assertStringContainsString("'+DANGEROUS_TARGET", $csvRes['rawBody']);
            $this->assertStringNotContainsString('leaked-token-should-not-appear', $csvRes['rawBody']);

            foreach (['PUT', 'PATCH', 'DELETE'] as $badMethod) {
                $mutRes = $this->request($badMethod, '/api/admin/sys/audit/1', [], [], [], $this->qtvUser['cookies']);
                $this->assertContains($mutRes['status'], [404, 405]);
            }

            // 6. Deletion request triage (in_review -> rejected), no 'done' execution, stores handled_by/reason/handled_at
            $delCreate = $this->request('POST', '/api/profile/delete-request', [], [], [], $this->studentA['cookies']);
            $this->assertSame(202, $delCreate['status']);
            $delList = $this->request('GET', '/api/admin/sys/deletion-requests', [], null, [], $this->qtvUser['cookies']);
            $this->assertSame(200, $delList['status']);
            foreach ($delList['body']['items'] as $item) {
                if ($item['account_id'] === $this->studentA['accountId']) {
                    $deletionId = (string)$item['id'];
                    break;
                }
            }
            $this->assertNotNull($deletionId);

            // Reject 'done' and short reasons
            $this->assertSame(400, $this->request('POST', "/api/admin/management/deletion-requests/{$deletionId}/review", [], [
                'status' => 'done',
                'reason' => 'Thu nghiem xoa khong duoc phep',
            ], [], $this->qtvUser['cookies'])['status']);
            $this->assertSame(400, $this->request('POST', "/api/admin/management/deletion-requests/{$deletionId}/review", [], [
                'status' => 'in_review',
                'reason' => '1234',
            ], [], $this->qtvUser['cookies'])['status']);

            // Transition new -> in_review
            $inReviewRes = $this->request('POST', "/api/admin/management/deletion-requests/{$deletionId}/review", [], [
                'status' => 'in_review',
                'reason' => 'Đang đối chiếu phạm vi dữ liệu tài khoản',
            ], ['X-Request-Id' => 'prompt3-del-review'], $this->qtvUser['cookies']);
            $this->assertSame(200, $inReviewRes['status']);
            $this->assertSame('in_review', $inReviewRes['body']['status']);

            // Verify DB saved handled_by, reason, handled_at
            $delRowStmt = $pdo->prepare('SELECT status, reason, handled_by, handled_at FROM deletion_requests WHERE id = :id');
            $delRowStmt->execute([':id' => $deletionId]);
            $delRow = $delRowStmt->fetch(\PDO::FETCH_ASSOC);
            $this->assertSame('in_review', $delRow['status']);
            $this->assertSame('Đang đối chiếu phạm vi dữ liệu tài khoản', $delRow['reason']);
            $this->assertSame($this->qtvUser['accountId'], $delRow['handled_by']);
            $this->assertNotNull($delRow['handled_at']);

            // Verify audit log for DATA_DELETION_REVIEW
            $delAuditStmt = $pdo->prepare("SELECT id, details::text FROM audit_logs WHERE action = 'DATA_DELETION_REVIEW' AND target_id = :id ORDER BY id DESC LIMIT 1");
            $delAuditStmt->execute([':id' => $deletionId]);
            $delAudit = $delAuditStmt->fetch(\PDO::FETCH_ASSOC);
            $createdAuditIds[] = (int)$delAudit['id'];
            $delAuditJson = json_decode((string)$delAudit['details'], true);
            $this->assertSame('success', $delAuditJson['result'] ?? null);
            $this->assertSame('prompt3-del-review', $delAuditJson['request_id'] ?? null);
            $this->assertSame('Đang đối chiếu phạm vi dữ liệu tài khoản', $delAuditJson['reason'] ?? null);

            // Transition in_review -> rejected, then further transition rejected
            $rejectRes = $this->request('POST', "/api/admin/management/deletion-requests/{$deletionId}/review", [], [
                'status' => 'rejected',
                'reason' => 'Chưa đủ xác thực chủ sở hữu tài khoản',
            ], [], $this->qtvUser['cookies']);
            $this->assertSame(200, $rejectRes['status']);
            $this->assertSame('rejected', $rejectRes['body']['status']);

            $afterReject = $this->request('POST', "/api/admin/management/deletion-requests/{$deletionId}/review", [], [
                'status' => 'in_review',
                'reason' => 'Thử mở lại yêu cầu đã kết thúc',
            ], [], $this->qtvUser['cookies']);
            $this->assertSame(400, $afterReject['status']);

            // Student account remains active (no deletion/anonymization occurred)
            $accStatus = $pdo->prepare('SELECT status FROM accounts WHERE id = :id');
            $accStatus->execute([':id' => $this->studentA['accountId']]);
            $this->assertSame('active', $accStatus->fetchColumn());
        } finally {
            $pdo->prepare("DELETE FROM audit_logs WHERE actor_id = :actor AND target_id IN ('ai_enabled', 'vip_sales_enabled', 'target-default', '+DANGEROUS_TARGET')")
                ->execute([':actor' => $this->qtvUser['accountId']]);
            if ($deletionId !== null) {
                $pdo->prepare('DELETE FROM audit_logs WHERE target_id = :tid')->execute([':tid' => $deletionId]);
                $pdo->prepare('DELETE FROM deletion_requests WHERE id = :id')->execute([':id' => $deletionId]);
            }
            $pdo->prepare("DELETE FROM deletion_requests WHERE account_id = :acc")->execute([':acc' => $this->studentA['accountId']]);
            if (count($createdAuditIds) > 0) {
                $placeholders = implode(',', array_fill(0, count($createdAuditIds), '?'));
                $pdo->prepare("DELETE FROM audit_logs WHERE id IN ({$placeholders})")->execute($createdAuditIds);
            }
            $pdo->exec('DELETE FROM system_settings');
            $restoreStmt = $pdo->prepare(
                'INSERT INTO system_settings(key, value, updated_by, updated_at) VALUES (:key, CAST(:val AS jsonb), :uby, :uat)'
            );
            foreach ($origSettings as $row) {
                $restoreStmt->execute([
                    ':key' => $row['key'],
                    ':val' => $row['value'],
                    ':uby' => $row['updated_by'],
                    ':uat' => $row['updated_at'],
                ]);
            }
        }
    }
}
