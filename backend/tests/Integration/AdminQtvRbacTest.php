<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * Integration tests for QTV RBAC Overview, Role CRUD, Effective Permissions, and Audit Logs.
 * Complements `AdminQtvP0SecurityTest` without modifying or weakening Phase 1 tests.
 */
final class AdminQtvRbacTest extends TestCaseHelper
{
    private array $qtvUser;
    private array $qtndUser;
    private array $studentUser;
    private array $targetUser;
    private array $createdRoles = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->qtvUser = $this->createAuthenticatedUser(['qtv']);
        $this->qtndUser = $this->createAuthenticatedUser(['qtnd']);
        $this->studentUser = $this->createAuthenticatedUser(['student']);
        $this->targetUser = $this->createAuthenticatedUser(['student'], ['fullName' => 'RBAC Target User']);
    }

    protected function tearDown(): void
    {
        $pdo = DatabaseConnection::getInstance();
        foreach ($this->createdRoles as $roleId) {
            $pdo->prepare('DELETE FROM account_roles WHERE role_id = :r')->execute([':r' => $roleId]);
            $pdo->prepare('DELETE FROM role_permissions WHERE role_id = :r')->execute([':r' => $roleId]);
            $pdo->prepare('DELETE FROM roles WHERE id = :r')->execute([':r' => $roleId]);
        }
        $this->cleanupTestAccount($this->targetUser['accountId']);
        $this->cleanupTestAccount($this->studentUser['accountId']);
        $this->cleanupTestAccount($this->qtndUser['accountId']);
        $this->cleanupTestAccount($this->qtvUser['accountId']);
        parent::tearDown();
    }

    public function testRbacAuthorizationMatrix(): void
    {
        $this->assertSame(401, $this->request('GET', '/api/admin/rbac')['status']);
        $this->assertSame(403, $this->request('GET', '/api/admin/rbac', [], null, [], $this->studentUser['cookies'])['status']);
        $this->assertSame(403, $this->request('GET', '/api/admin/rbac', [], null, [], $this->qtndUser['cookies'])['status']);

        $qtvRes = $this->request('GET', '/api/admin/rbac', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $qtvRes['status']);
        $this->assertArrayHasKey('roles', $qtvRes['body']);
        $this->assertArrayHasKey('permissions', $qtvRes['body']);
        $this->assertArrayHasKey('assignments', $qtvRes['body']);
        $this->assertArrayHasKey('summary', $qtvRes['body']);
        $this->assertArrayHasKey('assignmentsTotal', $qtvRes['body']);
    }

    public function testRoleLifecycleValidationDuplicateAndEffectivePermissions(): void
    {
        $roleId = 'rbac_ext_' . bin2hex(random_bytes(3));
        $this->createdRoles[] = $roleId;

        // 1. Create custom role
        $createRes = $this->request('POST', '/api/admin/rbac/roles', [], [
            'id' => $roleId,
            'description' => 'Extended test role',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(201, $createRes['status']);

        // 2. Duplicate role -> 409 Conflict
        $dupRes = $this->request('POST', '/api/admin/rbac/roles', [], [
            'id' => $roleId,
            'description' => 'Duplicate role',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(409, $dupRes['status']);

        // 3. Invalid permission -> 400
        $badPerm = $this->request('PUT', "/api/admin/rbac/roles/{$roleId}/permissions", [], [
            'permissions' => ['non.existent.permission'],
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(400, $badPerm['status']);

        // 4. Update system role description -> 403
        $updSys = $this->request('PATCH', '/api/admin/rbac/roles/qtnd', [], [
            'description' => 'Attempted system role edit',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(403, $updSys['status']);

        // 5. Update custom role description -> 200
        $updCustom = $this->request('PATCH', "/api/admin/rbac/roles/{$roleId}", [], [
            'description' => 'Updated custom role description',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $updCustom['status']);

        // 6. Set valid permissions & grant to targetUser
        $setPerm = $this->request('PUT', "/api/admin/rbac/roles/{$roleId}/permissions", [], [
            'permissions' => ['study.practice'],
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $setPerm['status']);

        $grant = $this->request('POST', "/api/admin/rbac/accounts/{$this->targetUser['accountId']}/role", [], [
            'role' => $roleId,
            'mode' => 'grant',
        ], [], $this->qtvUser['cookies']);
        $this->assertSame(200, $grant['status']);

        // 7. Cannot delete role with active assignment -> 409
        $delInUse = $this->request('DELETE', "/api/admin/rbac/roles/{$roleId}", [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(409, $delInUse['status']);

        // 8. Overview search/filter finds assignment without leaking password_hash
        $filtered = $this->request('GET', '/api/admin/rbac', [
            'q' => $this->targetUser['email'],
            'role' => $roleId,
            'page' => '1',
            'limit' => '10',
        ], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $filtered['status']);
        $this->assertSame(1, $filtered['body']['assignmentsTotal']);
        $this->assertArrayNotHasKey('password_hash', $filtered['body']['assignments'][0]);

        // 9. Effective permissions endpoint
        $eff = $this->request('GET', "/api/admin/rbac/accounts/{$this->targetUser['accountId']}/effective", [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $eff['status']);
        $this->assertContains($roleId, $eff['body']['roles']);
        $this->assertContains('study.practice', $eff['body']['effectivePermissions']);

        // Invalid UUID -> 400
        $badEff = $this->request('GET', '/api/admin/rbac/accounts/not-a-uuid/effective', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(400, $badEff['status']);

        // 10. Revoke & delete role, verify audit logs recorded
        $this->assertSame(200, $this->request('POST', "/api/admin/rbac/accounts/{$this->targetUser['accountId']}/role", [], [
            'role' => $roleId,
            'mode' => 'revoke',
        ], [], $this->qtvUser['cookies'])['status']);

        $this->assertSame(200, $this->request('DELETE', "/api/admin/rbac/roles/{$roleId}", [], null, [], $this->qtvUser['cookies'])['status']);

        $pdo = DatabaseConnection::getInstance();
        $stmt = $pdo->prepare("SELECT action FROM audit_logs WHERE actor_id = :actor AND action LIKE 'RBAC_%'");
        $stmt->execute([':actor' => $this->qtvUser['accountId']]);
        $actions = $stmt->fetchAll(\PDO::FETCH_COLUMN);
        foreach (['RBAC_ROLE_CREATE', 'RBAC_ROLE_UPDATE', 'RBAC_ROLE_PERMISSIONS_SET', 'RBAC_ROLE_GRANT', 'RBAC_ROLE_REVOKE', 'RBAC_ROLE_DELETE'] as $expectedAction) {
            $this->assertContains($expectedAction, $actions);
        }
    }

    public function testEffectivePermissionsNotFoundAndNoRoleCases(): void
    {
        $pdo = DatabaseConnection::getInstance();

        // 1. Valid UUID, account exists, no roles -> 200 with empty roles/permissions
        $noRoleUser = $this->createAuthenticatedUser(['student']);
        try {
            $pdo->prepare('DELETE FROM account_roles WHERE account_id = :id')
                ->execute([':id' => $noRoleUser['accountId']]);

            $resNoRole = $this->request('GET', "/api/admin/rbac/accounts/{$noRoleUser['accountId']}/effective", [], null, [], $this->qtvUser['cookies']);
            $this->assertSame(200, $resNoRole['status']);
            $this->assertSame([], $resNoRole['body']['roles']);
            $this->assertSame([], $resNoRole['body']['effectivePermissions']);
        } finally {
            $this->cleanupTestAccount($noRoleUser['accountId']);
        }

        // 2. Valid UUID, account does not exist -> 404 Not Found
        $missingUuid = '00000000-0000-4000-8000-000000000999';
        $resMissing = $this->request('GET', "/api/admin/rbac/accounts/{$missingUuid}/effective", [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(404, $resMissing['status']);

        // 3. Unauthorized actor cannot inspect effective permissions -> 403
        $resForbidden = $this->request('GET', "/api/admin/rbac/accounts/{$this->targetUser['accountId']}/effective", [], null, [], $this->studentUser['cookies']);
        $this->assertSame(403, $resForbidden['status']);
    }

    public function testOverviewAssignmentsDefaultLimitAndPagination(): void
    {
        // 1. Without limit param -> defaultLimit is 100
        $defaultRes = $this->request('GET', '/api/admin/rbac', [], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $defaultRes['status']);
        $this->assertSame(100, $defaultRes['body']['assignmentsLimit']);

        // 2. Explicit limit=50 & limit=100
        $res50 = $this->request('GET', '/api/admin/rbac', ['limit' => '50'], null, [], $this->qtvUser['cookies']);
        $this->assertSame(50, $res50['body']['assignmentsLimit']);

        $res100 = $this->request('GET', '/api/admin/rbac', ['limit' => '100'], null, [], $this->qtvUser['cookies']);
        $this->assertSame(100, $res100['body']['assignmentsLimit']);

        // 3. Exceeding maxLimit (e.g. 500) -> clamped to 100
        $resClamped = $this->request('GET', '/api/admin/rbac', ['limit' => '500'], null, [], $this->qtvUser['cookies']);
        $this->assertSame(100, $resClamped['body']['assignmentsLimit']);

        // 4. Page 1 & Page 2 with limit=1
        $p1 = $this->request('GET', '/api/admin/rbac', ['page' => '1', 'limit' => '1'], null, [], $this->qtvUser['cookies']);
        $p2 = $this->request('GET', '/api/admin/rbac', ['page' => '2', 'limit' => '1'], null, [], $this->qtvUser['cookies']);
        $this->assertSame(200, $p1['status']);
        $this->assertSame(200, $p2['status']);
        $this->assertGreaterThanOrEqual(2, $p1['body']['assignmentsTotal']);
        $this->assertCount(1, $p1['body']['assignments']);
        $this->assertCount(1, $p2['body']['assignments']);
        $this->assertNotSame($p1['body']['assignments'][0]['account_id'] . ':' . $p1['body']['assignments'][0]['role_id'], $p2['body']['assignments'][0]['account_id'] . ':' . $p2['body']['assignments'][0]['role_id']);
    }
}
