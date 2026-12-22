<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Illuminate\Support\Facades\DB;
use PDO;
use Scholyx\Modules\Admin\Services\RbacService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Tests\TestCaseHelper;

/**
 * Phase 1 P0 Security Hardening tests for QTV Admin RBAC and Account Management.
 */
final class AdminQtvP0SecurityTest extends TestCaseHelper
{
    private array $qtvUser;
    private array $studentUser;
    private array $delegatedUser;
    private array $targetUser;
    private array $createdRoles = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->qtvUser = $this->createAuthenticatedUser(['qtv']);
        $this->studentUser = $this->createAuthenticatedUser(['student']);
        $this->delegatedUser = $this->createAuthenticatedUser(['student']);
        $this->targetUser = $this->createAuthenticatedUser(['student']);
    }

    protected function tearDown(): void
    {
        $pdo = DatabaseConnection::getInstance();
        foreach ($this->createdRoles as $roleId) {
            $pdo->prepare('DELETE FROM account_roles WHERE role_id = :r')->execute([':r' => $roleId]);
            $pdo->prepare('DELETE FROM role_permissions WHERE role_id = :r')->execute([':r' => $roleId]);
            $pdo->prepare('DELETE FROM roles WHERE id = :r')->execute([':r' => $roleId]);
        }
        $this->cleanupTestAccount($this->qtvUser['accountId']);
        $this->cleanupTestAccount($this->studentUser['accountId']);
        $this->cleanupTestAccount($this->delegatedUser['accountId']);
        $this->cleanupTestAccount($this->targetUser['accountId']);
        parent::tearDown();
    }

    private function createDelegatedRbacManager(array $permissions): string
    {
        $roleId = 'rbac_mgr_' . bin2hex(random_bytes(3));
        $this->createdRoles[] = $roleId;

        $createRes = $this->request('POST', '/api/admin/rbac/roles', [], [
            'id' => $roleId,
            'description' => 'Delegated RBAC manager for test',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(201, $createRes['status']);

        $permRes = $this->request('PUT', "/api/admin/rbac/roles/{$roleId}/permissions", [], [
            'permissions' => $permissions,
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $permRes['status']);

        $assignRes = $this->request('POST', "/api/admin/rbac/accounts/{$this->delegatedUser['accountId']}/role", [], [
            'role' => $roleId,
            'mode' => 'grant',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $assignRes['status']);

        // Role assignment revokes existing sessions; re-issue a fresh session for delegatedUser
        $token = \Scholyx\Shared\Security\Hash::generateRandomToken(32);
        (new \Scholyx\Modules\Auth\Repositories\SessionRepository(\Scholyx\Shared\Database\DatabaseConnection::getInstance()))
            ->create($this->delegatedUser['accountId'], \Scholyx\Shared\Security\Hash::sha256($token));
        $this->delegatedUser['sessionToken'] = $token;
        $this->delegatedUser['cookies'] = [(string) config('scholyx.session_cookie') => $token];

        return $roleId;
    }

    public function testNonQtvCannotAssignQtvOrEscalateOwnPrivileges(): void
    {
        $this->createDelegatedRbacManager(['rbac.manage', 'study.practice']);

        // 1. Non-QTV with rbac.manage cannot grant qtv role to another account
        $grantQtvOther = $this->request('POST', "/api/admin/rbac/accounts/{$this->targetUser['accountId']}/role", [], [
            'role' => 'qtv',
            'mode' => 'grant',
        ], [], $this->delegatedUser['cookies']);
        $this->assertSame(403, $grantQtvOther['status']);
        $this->assertSame('FORBIDDEN', $grantQtvOther['body']['code']);

        // 2. Non-QTV cannot grant any role to self (self-privilege escalation)
        $helperRole = 'helper_' . bin2hex(random_bytes(3));
        $this->createdRoles[] = $helperRole;
        $this->request('POST', '/api/admin/rbac/roles', [], [
            'id' => $helperRole,
            'description' => 'Helper role',
        ], [], $this->qtvUser['cookies']);

        $grantSelf = $this->request('POST', "/api/admin/rbac/accounts/{$this->delegatedUser['accountId']}/role", [], [
            'role' => $helperRole,
            'mode' => 'grant',
        ], [], $this->delegatedUser['cookies']);
        $this->assertSame(403, $grantSelf['status']);
        $this->assertSame('FORBIDDEN', $grantSelf['body']['code']);

        // 3. Non-QTV cannot grant a role that holds permissions the actor does not possess
        $grantQtnd = $this->request('POST', "/api/admin/rbac/accounts/{$this->targetUser['accountId']}/role", [], [
            'role' => 'qtnd',
            'mode' => 'grant',
        ], [], $this->delegatedUser['cookies']);
        $this->assertSame(403, $grantQtnd['status']);
        $this->assertSame('FORBIDDEN', $grantQtnd['body']['code']);
    }

    public function testNonQtvCannotGrantUnauthorizedPermissions(): void
    {
        $this->createDelegatedRbacManager(['rbac.manage']);

        $customRole = 'custom_' . bin2hex(random_bytes(3));
        $this->createdRoles[] = $customRole;
        $this->request('POST', '/api/admin/rbac/roles', [], [
            'id' => $customRole,
            'description' => 'Custom role',
        ], [], $this->qtvUser['cookies']);

        // Attempt to grant system.config / admin.accounts which delegatedUser does not have
        $escalatePerm = $this->request('PUT', "/api/admin/rbac/roles/{$customRole}/permissions", [], [
            'permissions' => ['system.config', 'admin.accounts'],
        ], [], $this->delegatedUser['cookies']);
        $this->assertSame(403, $escalatePerm['status']);
        $this->assertSame('FORBIDDEN', $escalatePerm['body']['code']);

        // Attempt to modify system role permissions as non-QTV
        $sysRolePerm = $this->request('PUT', '/api/admin/rbac/roles/qtnd/permissions', [], [
            'permissions' => ['rbac.manage'],
        ], [], $this->delegatedUser['cookies']);
        $this->assertSame(403, $sysRolePerm['status']);
        $this->assertSame('FORBIDDEN', $sysRolePerm['body']['code']);
    }

    public function testReservedRoleNamesAndProtectedSystemRolesAreRejected(): void
    {
        foreach (['admin', 'giao_vien', 'hoc_sinh', 'superadmin', 'root', 'system', 'public', 'guest', 'qtv', 'qtnd', 'student'] as $reserved) {
            $res = $this->request('POST', '/api/admin/rbac/roles', [], [
                'id' => $reserved,
                'description' => 'Attempt reserved role',
            ], [], $this->qtvUser['cookies']);
            $this->assertSame(400, $res['status'], "Reserved role '{$reserved}' must be rejected");
        }

        foreach (['qtv', 'qtnd', 'student'] as $systemRole) {
            $delRes = $this->request('DELETE', "/api/admin/rbac/roles/{$systemRole}", [], null, [], $this->qtvUser['cookies']);
            $this->assertSame(400, $delRes['status'], "System role '{$systemRole}' must not be deleted");
        }
    }

    public function testCannotRemoveLastActiveQtv(): void
    {
        $conn = DB::connection('pgsql');
        $pdo = $conn->getPdo();
        $secondQtv = $this->createAuthenticatedUser(['qtv']);
        $initialTxLevel = $conn->transactionLevel();
        $conn->beginTransaction();
        try {
            // Temporarily lock all other active QTVs (including secondQtv) inside rollback-only Laravel transaction
            // so that qtvUser is the sole remaining active QTV (countActiveQtv() === 1).
            $pdo->prepare(
                "UPDATE accounts SET status = 'locked', lock_reason = 'Temp test isolation'
                 WHERE id <> :keep
                   AND status = 'active'
                   AND EXISTS (SELECT 1 FROM account_roles ar WHERE ar.account_id = accounts.id AND ar.role_id = 'qtv')"
            )->execute([':keep' => $this->qtvUser['accountId']]);

            // 1. Self-revoke is rejected (line 224)
            $selfRevoke = $this->request('POST', "/api/admin/rbac/accounts/{$this->qtvUser['accountId']}/role", [], [
                'role' => 'qtv',
                'mode' => 'revoke',
            ], [], $this->qtvUser['cookies']);
            $this->assertSame(400, $selfRevoke['status']);

            // 2. Non-self QTV actor attempting to revoke the sole remaining active QTV hits countActiveQtv() <= 1
            $caughtLastQtv = false;
            try {
                (new RbacService())->changeAssignment(
                    $secondQtv['accountId'],
                    $this->qtvUser['accountId'],
                    'qtv',
                    'revoke'
                );
            } catch (BadRequestException $e) {
                $caughtLastQtv = str_contains($e->getMessage(), 'quản trị viên hoạt động cuối cùng');
            }
            $this->assertTrue($caughtLastQtv, 'Expected BadRequestException from countActiveQtv() <= 1 guard');

            // Verify last QTV status and role remain unchanged
            $status = $pdo->prepare('SELECT status FROM accounts WHERE id = :id');
            $status->execute([':id' => $this->qtvUser['accountId']]);
            $this->assertSame('active', $status->fetchColumn());

            $hasQtv = $pdo->prepare("SELECT 1 FROM account_roles WHERE account_id = :id AND role_id = 'qtv'");
            $hasQtv->execute([':id' => $this->qtvUser['accountId']]);
            $this->assertSame(1, (int)$hasQtv->fetchColumn());
        } finally {
            while ($conn->transactionLevel() > $initialTxLevel) {
                $conn->rollBack();
            }
            $this->cleanupTestAccount($secondQtv['accountId']);
        }
    }

    public function testNonQtvRevokePermissionContainment(): void
    {
        $this->createDelegatedRbacManager(['rbac.manage', 'study.practice']);

        $inScopeRole = 'inscope_' . bin2hex(random_bytes(3));
        $this->createdRoles[] = $inScopeRole;
        $this->request('POST', '/api/admin/rbac/roles', [], [
            'id' => $inScopeRole,
            'description' => 'In-scope role',
        ], [], $this->qtvUser['cookies']);
        $this->request('PUT', "/api/admin/rbac/roles/{$inScopeRole}/permissions", [], [
            'permissions' => ['study.practice'],
        ], [], $this->qtvUser['cookies']);

        $qtndTarget = $this->createAuthenticatedUser(['qtnd']);
        try {
            // Grant in-scope role to targetUser so QTV/delegatedUser can test revoking it
            $this->request('POST', "/api/admin/rbac/accounts/{$this->targetUser['accountId']}/role", [], [
                'role' => $inScopeRole,
                'mode' => 'grant',
            ], [], $this->qtvUser['cookies']);

            // 1. Non-QTV cannot revoke qtnd (out-of-scope permissions) from another account
            $revokeQtnd = $this->request('POST', "/api/admin/rbac/accounts/{$qtndTarget['accountId']}/role", [], [
                'role' => 'qtnd',
                'mode' => 'revoke',
            ], [], $this->delegatedUser['cookies']);
            $this->assertSame(403, $revokeQtnd['status']);
            $this->assertSame('FORBIDDEN', $revokeQtnd['body']['code']);

            // 2. Non-QTV cannot revoke qtv from another account
            $revokeQtv = $this->request('POST', "/api/admin/rbac/accounts/{$this->qtvUser['accountId']}/role", [], [
                'role' => 'qtv',
                'mode' => 'revoke',
            ], [], $this->delegatedUser['cookies']);
            $this->assertSame(403, $revokeQtv['status']);

            // 3. Non-QTV CAN revoke in-scope custom role from another account
            $revokeInScope = $this->request('POST', "/api/admin/rbac/accounts/{$this->targetUser['accountId']}/role", [], [
                'role' => $inScopeRole,
                'mode' => 'revoke',
            ], [], $this->delegatedUser['cookies']);
            $this->assertSame(200, $revokeInScope['status']);

            // 4. QTV CAN validly revoke qtnd from another account
            $qtvRevokeQtnd = $this->request('POST', "/api/admin/rbac/accounts/{$qtndTarget['accountId']}/role", [], [
                'role' => 'qtnd',
                'mode' => 'revoke',
            ], [], $this->qtvUser['cookies']);
            $this->assertSame(200, $qtvRevokeQtnd['status']);
        } finally {
            $this->cleanupTestAccount($qtndTarget['accountId']);
        }
    }

    public function testAnonymizedAccountOperationsAreRejected(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $anonUser = $this->createAuthenticatedUser(['student']);
        try {
            $pdo->prepare(
                "UPDATE accounts SET status = 'anonymized', anonymized_at = NOW(), lock_reason = NULL WHERE id = :id"
            )->execute([':id' => $anonUser['accountId']]);

            foreach (['lock', 'unlock', 'disable', 'force-logout'] as $action) {
                $res = $this->request('POST', "/api/admin/accounts/{$anonUser['accountId']}/{$action}", [], [
                    'reason' => 'Kiểm tra bảo vệ tài khoản đã ẩn danh',
                ], [], $this->qtvUser['cookies']);
                $this->assertSame(400, $res['status'], "Action '{$action}' on anonymized account must return 400");
            }
        } finally {
            $this->cleanupTestAccount($anonUser['accountId']);
        }
    }

    public function testValidQtvRbacAndAccountOperationsContinueWorking(): void
    {
        $roleId = 'verifier_' . bin2hex(random_bytes(3));
        $this->createdRoles[] = $roleId;

        $createRes = $this->request('POST', '/api/admin/rbac/roles', [], [
            'id' => $roleId,
            'description' => 'Valid custom role',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(201, $createRes['status']);

        $permRes = $this->request('PUT', "/api/admin/rbac/roles/{$roleId}/permissions", [], [
            'permissions' => ['study.practice'],
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $permRes['status']);

        $grantRes = $this->request('POST', "/api/admin/rbac/accounts/{$this->targetUser['accountId']}/role", [], [
            'role' => $roleId,
            'mode' => 'grant',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $grantRes['status']);

        $revokeRes = $this->request('POST', "/api/admin/rbac/accounts/{$this->targetUser['accountId']}/role", [], [
            'role' => $roleId,
            'mode' => 'revoke',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $revokeRes['status']);

        $delRes = $this->request('DELETE', "/api/admin/rbac/roles/{$roleId}", [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $delRes['status']);

        $lockRes = $this->request('POST', "/api/admin/accounts/{$this->targetUser['accountId']}/lock", [], [
            'reason' => 'Khóa kiểm thử hợp lệ bởi QTV',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $lockRes['status']);
        $this->assertSame('locked', $lockRes['body']['status']);

        $unlockRes = $this->request('POST', "/api/admin/accounts/{$this->targetUser['accountId']}/unlock", [], [
            'reason' => 'Mở khóa kiểm thử hợp lệ bởi QTV',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $unlockRes['status']);
        $this->assertSame('active', $unlockRes['body']['status']);
    }
}
