<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Scholyx\Tests\TestCaseHelper;

final class RBACTest extends TestCaseHelper
{
    private array $studentUser;
    private array $qtndUser;
    private array $qtvUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->studentUser = $this->createAuthenticatedUser(['student']);
        $this->qtndUser = $this->createAuthenticatedUser(['qtnd']);
        $this->qtvUser = $this->createAuthenticatedUser(['qtv']);
    }

    protected function tearDown(): void
    {
        $this->cleanupTestAccount($this->studentUser['accountId']);
        $this->cleanupTestAccount($this->qtndUser['accountId']);
        $this->cleanupTestAccount($this->qtvUser['accountId']);
        parent::tearDown();
    }

    public function testStudentCannotAccessGradingQueueOrAdminEndpoints(): void
    {
        // Student lacks cms.grading
        $gradingRes = $this->request('GET', '/api/grading/queue', [], null, [], $this->studentUser['cookies']);
        $this->assertSame(403, $gradingRes['status']);
        $this->assertSame('FORBIDDEN', $gradingRes['body']['code']);

        // Student lacks qtv role
        $adminRes = $this->request('GET', '/api/admin/sys/overview', [], null, [], $this->studentUser['cookies']);
        $this->assertSame(403, $adminRes['status']);
        $this->assertSame('FORBIDDEN', $adminRes['body']['code']);
    }

    public function testContentManagerQtndCanAccessManualEssayGradingQueue(): void
    {
        $gradingRes = $this->request('GET', '/api/grading/queue', [], null, [], $this->qtndUser['cookies']);
        $this->assertSame(200, $gradingRes['status']);
        $this->assertArrayHasKey('items', $gradingRes['body']);
    }

    public function testAdminQtvCanAccessAdminOverviewAndAccountsList(): void
    {
        $overviewRes = $this->request('GET', '/api/admin/sys/overview', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $overviewRes['status']);
        $this->assertArrayHasKey('accounts', $overviewRes['body']);
        $this->assertArrayHasKey('roles', $overviewRes['body']);

        $usersRes = $this->request('GET', '/api/admin/accounts', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $usersRes['status']);
        $this->assertArrayHasKey('items', $usersRes['body']);
        $this->assertNotEmpty($usersRes['body']['items']);
    }

    public function testRoleAndPermissionRouteMatrixEnforces401And403AndImmediateRevocation(): void
    {
        $pdo = \Scholyx\Shared\Database\DatabaseConnection::getInstance();
        $customRole = 'auditor_p2_' . bin2hex(random_bytes(3));
        $txRole = 'tx_only_p2_' . bin2hex(random_bytes(3));
        $delegatedUser = $this->createAuthenticatedUser(['student']);
        $txUser = $this->createAuthenticatedUser(['student']);

        try {
            // 1. Unauthenticated -> 401 across profile, sys, vip report, rbac
            foreach ([
                '/api/profile',
                '/api/admin/rbac',
                '/api/admin/sys/overview',
                '/api/admin/sys/audit',
                '/api/admin/sys/audit.csv',
                '/api/admin/sys/deletion-requests',
                '/api/admin/management/vip/report',
                '/api/admin/management/vip/report-full',
                '/api/admin/management/vip/reports',
            ] as $uri) {
                $this->assertSame(401, $this->request('GET', $uri)['status'], "Guest should get 401 on {$uri}");
            }

            // 2. Student -> 200 on /api/profile (profile.self), 403 on all admin/cms endpoints
            $this->assertSame(200, $this->request('GET', '/api/profile', [], null, [], $this->studentUser['cookies'])['status']);
            foreach ([
                '/api/admin/rbac',
                '/api/admin/sys/overview',
                '/api/admin/sys/audit',
                '/api/admin/sys/audit.csv',
                '/api/admin/sys/deletion-requests',
                '/api/admin/management/vip/report',
                '/api/admin/management/vip/report-full',
                '/api/admin/management/vip/reports',
                '/api/cms/lessons',
            ] as $uri) {
                $this->assertSame(403, $this->request('GET', $uri, [], null, [], $this->studentUser['cookies'])['status'], "Student should get 403 on {$uri}");
            }

            // 3. QTND -> 200 on /api/profile & /api/ai/status (Method B keeps auth:scholyx), 403 on sys/rbac/vip
            $this->assertSame(200, $this->request('GET', '/api/profile', [], null, [], $this->qtndUser['cookies'])['status']);
            $this->assertSame(200, $this->request('GET', '/api/ai/status', [], null, [], $this->qtndUser['cookies'])['status']);
            foreach ([
                '/api/admin/rbac',
                '/api/admin/sys/overview',
                '/api/admin/sys/audit',
                '/api/admin/sys/deletion-requests',
                '/api/admin/management/vip/report',
            ] as $uri) {
                $this->assertSame(403, $this->request('GET', $uri, [], null, [], $this->qtndUser['cookies'])['status'], "QTND should get 403 on {$uri}");
            }

            // 4. QTV -> 200 on all admin/sys/vip report & profile, 403 on CMS (lacks cms.lessons)
            foreach ([
                '/api/profile',
                '/api/admin/rbac',
                '/api/admin/sys/overview',
                '/api/admin/sys/audit',
                '/api/admin/sys/audit.csv',
                '/api/admin/sys/deletion-requests',
                '/api/admin/management/vip/report',
                '/api/admin/management/vip/report-full',
                '/api/admin/management/vip/reports',
            ] as $uri) {
                $this->assertSame(200, $this->request('GET', $uri, [], null, [], $this->qtvUser['cookies'])['status'], "QTV should get 200 on {$uri}");
            }
            $this->assertSame(403, $this->request('GET', '/api/cms/lessons', [], null, [], $this->qtvUser['cookies'])['status']);

            // 5. Granular custom role (`system.audit` only) & AuthService roles[]/permissions[] + immediate revocation
            $this->assertSame(201, $this->request('POST', '/api/admin/rbac/roles', [], [
                'id' => $customRole,
                'description' => 'Kiem toan he thong Prompt 2',
            ], [], $this->qtvUser['cookies'])['status']);

            $this->assertSame(200, $this->request('PUT', "/api/admin/rbac/roles/{$customRole}/permissions", [], [
                'permissions' => ['system.audit'],
            ], [], $this->qtvUser['cookies'])['status']);

            $this->assertSame(200, $this->request('POST', "/api/admin/rbac/accounts/{$delegatedUser['accountId']}/role", [], [
                'role' => $customRole,
                'mode' => 'grant',
            ], [], $this->qtvUser['cookies'])['status']);

            // Granting revoked prior session -> old cookie 401
            $this->assertSame(401, $this->request('GET', '/api/auth/me', [], null, [], $delegatedUser['cookies'])['status']);

            $loginRes = $this->request('POST', '/api/auth/login', [], [
                'identifier' => $delegatedUser['email'],
                'password' => 'StrongPass!2026',
            ]);
            $this->assertSame(200, $loginRes['status']);
            $this->assertSame('student', $loginRes['body']['user']['role']);
            $this->assertContains($customRole, $loginRes['body']['user']['roles'] ?? []);
            $this->assertContains('system.audit', $loginRes['body']['user']['permissions'] ?? []);
            $newCookie = [$loginRes['cookies'][0]['name'] => $loginRes['cookies'][0]['value']];

            $this->assertSame(200, $this->request('GET', '/api/admin/sys/audit', [], null, [], $newCookie)['status']);
            $this->assertSame(200, $this->request('GET', '/api/admin/sys/audit.csv', [], null, [], $newCookie)['status']);
            $this->assertSame(403, $this->request('GET', '/api/admin/sys/overview', [], null, [], $newCookie)['status']);
            $this->assertSame(403, $this->request('GET', '/api/admin/sys/deletion-requests', [], null, [], $newCookie)['status']);
            $this->assertSame(403, $this->request('GET', '/api/admin/rbac', [], null, [], $newCookie)['status']);

            // Revoke `system.audit` from customRole -> next request immediately gets 403
            $this->assertSame(200, $this->request('PUT', "/api/admin/rbac/roles/{$customRole}/permissions", [], [
                'permissions' => [],
            ], [], $this->qtvUser['cookies'])['status']);
            $this->assertSame(403, $this->request('GET', '/api/admin/sys/audit', [], null, [], $newCookie)['status']);

            // 6. vip.transactions alone cannot access vip/report* (now gated by vip.revenue)
            $this->assertSame(201, $this->request('POST', '/api/admin/rbac/roles', [], [
                'id' => $txRole,
                'description' => 'Doi soat giao dich khong xem doanh thu',
            ], [], $this->qtvUser['cookies'])['status']);
            $this->assertSame(200, $this->request('PUT', "/api/admin/rbac/roles/{$txRole}/permissions", [], [
                'permissions' => ['vip.transactions'],
            ], [], $this->qtvUser['cookies'])['status']);
            $this->assertSame(200, $this->request('POST', "/api/admin/rbac/accounts/{$txUser['accountId']}/role", [], [
                'role' => $txRole,
                'mode' => 'grant',
            ], [], $this->qtvUser['cookies'])['status']);

            $txLogin = $this->request('POST', '/api/auth/login', [], [
                'identifier' => $txUser['email'],
                'password' => 'StrongPass!2026',
            ]);
            $txCookie = [$txLogin['cookies'][0]['name'] => $txLogin['cookies'][0]['value']];
            $this->assertSame(200, $this->request('GET', '/api/admin/management/vip/transactions', [], null, [], $txCookie)['status']);
            $this->assertSame(403, $this->request('GET', '/api/admin/management/vip/report', [], null, [], $txCookie)['status']);
            $this->assertSame(403, $this->request('GET', '/api/admin/management/vip/report-full', [], null, [], $txCookie)['status']);
            $this->assertSame(403, $this->request('GET', '/api/admin/management/vip/reports', [], null, [], $txCookie)['status']);
        } finally {
            $pdo->prepare('DELETE FROM audit_logs WHERE target_id IN (?, ?, ?, ?)')->execute([
                $customRole,
                $txRole,
                $delegatedUser['accountId'],
                $txUser['accountId'],
            ]);
            $this->cleanupTestAccount($delegatedUser['accountId']);
            $this->cleanupTestAccount($txUser['accountId']);
            $pdo->prepare('DELETE FROM role_permissions WHERE role_id IN (?, ?)')->execute([$customRole, $txRole]);
            $pdo->prepare('DELETE FROM roles WHERE id IN (?, ?)')->execute([$customRole, $txRole]);
        }
    }

    public function testReservedPrePublicRoleNamesSystemRolesAndAntiPrivilegeEscalation(): void
    {
        $pdo = \Scholyx\Shared\Database\DatabaseConnection::getInstance();
        $assignedRole = 'assigned_p2_' . bin2hex(random_bytes(3));
        $target = $this->createAuthenticatedUser(['student']);

        try {
            // 1. Cannot create roles matching public, guest, vip, pre, free, or system role IDs
            foreach (['public', 'PUBLIC', 'guest', 'g_u_e_s_t', 'vip', 'V-I-P', 'pre', 'free', 'student', 'qtnd', 'qtv'] as $badId) {
                $res = $this->request('POST', '/api/admin/rbac/roles', [], [
                    'id' => $badId,
                    'description' => 'Thu tao vai tro cam',
                ], [], $this->qtvUser['cookies']);
                $this->assertSame(400, $res['status'], "Role id '{$badId}' must be rejected");
            }

            // 2. System roles cannot be updated (403) or deleted (400)
            foreach (['student', 'qtnd', 'qtv'] as $sysRole) {
                $upd = $this->request('PATCH', "/api/admin/rbac/roles/{$sysRole}", [], [
                    'description' => 'Co sua mo ta vai tro he thong',
                ], [], $this->qtvUser['cookies']);
                $this->assertSame(403, $upd['status']);

                $del = $this->request('DELETE', "/api/admin/rbac/roles/{$sysRole}", [], null, [], $this->qtvUser['cookies']);
                $this->assertSame(400, $del['status']);
            }

            // 3. Assigned custom role cannot be deleted (409); after revoking, session ends (401) and delete succeeds (200)
            $this->assertSame(201, $this->request('POST', '/api/admin/rbac/roles', [], [
                'id' => $assignedRole,
                'description' => 'Vai tro dang gan tai khoan',
            ], [], $this->qtvUser['cookies'])['status']);

            $this->assertSame(200, $this->request('POST', '/api/admin/rbac/assign', [], [
                'accountId' => $target['accountId'],
                'roleId' => $assignedRole,
                'action' => 'grant',
            ], [], $this->qtvUser['cookies'])['status']);

            $delBusy = $this->request('DELETE', "/api/admin/rbac/roles/{$assignedRole}", [], null, [], $this->qtvUser['cookies']);
            $this->assertSame(409, $delBusy['status']);

            $relogin = $this->request('POST', '/api/auth/login', [], [
                'identifier' => $target['email'],
                'password' => 'StrongPass!2026',
            ]);
            $freshCookie = [$relogin['cookies'][0]['name'] => $relogin['cookies'][0]['value']];

            $this->assertSame(200, $this->request('POST', '/api/admin/rbac/assign', [], [
                'accountId' => $target['accountId'],
                'roleId' => $assignedRole,
                'action' => 'revoke',
            ], [], $this->qtvUser['cookies'])['status']);

            $this->assertSame(401, $this->request('GET', '/api/auth/me', [], null, [], $freshCookie)['status']);
            $this->assertSame(200, $this->request('DELETE', "/api/admin/rbac/roles/{$assignedRole}", [], null, [], $this->qtvUser['cookies'])['status']);

            // 4. Student cannot self-escalate via profile update or call RBAC endpoints directly
            $this->assertSame(200, $this->request('PATCH', '/api/profile', [], [
                'fullName' => 'Hoc Sinh Tu Nang Quyen',
                'role' => 'qtv',
                'roles' => ['qtv'],
                'permissions' => ['rbac.manage'],
            ], [], $this->studentUser['cookies'])['status']);

            $meAfter = $this->request('GET', '/api/auth/me', [], null, [], $this->studentUser['cookies']);
            $this->assertSame('student', $meAfter['body']['user']['role']);
            $this->assertSame(['student'], $meAfter['body']['user']['roles']);
            $this->assertNotContains('rbac.manage', $meAfter['body']['user']['permissions']);

            $selfEscalate = $this->request('POST', '/api/admin/rbac/assign', [], [
                'accountId' => $this->studentUser['accountId'],
                'roleId' => 'qtv',
                'action' => 'grant',
            ], [], $this->studentUser['cookies']);
            $this->assertSame(403, $selfEscalate['status']);
        } finally {
            $pdo->prepare('DELETE FROM audit_logs WHERE target_id IN (?, ?)')->execute([$assignedRole, $target['accountId']]);
            $this->cleanupTestAccount($target['accountId']);
            $pdo->prepare('DELETE FROM role_permissions WHERE role_id = ?')->execute([$assignedRole]);
            $pdo->prepare('DELETE FROM roles WHERE id = ?')->execute([$assignedRole]);
        }
    }
}
