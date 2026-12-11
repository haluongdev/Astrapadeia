<?php

declare(strict_types=1);

namespace Scholyx\Modules\Admin\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * RbacRepository — Persistence for roles, permissions, role_permissions, and account_roles.
 * Exact port of `backend/src/modules/admin/rbac/rbac.repository.ts`.
 */
final class RbacRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @return array{roles: array<int, array<string, mixed>>, permissions: array<int, array<string, mixed>>, assignments: array<int, array<string, mixed>>}
     */
    public function overview(): array
    {
        $roles = $this->pdo->query(
            "SELECT r.id, r.description, r.is_system, count(DISTINCT ar.account_id)::int AS account_count,
                    coalesce(array_agg(DISTINCT rp.permission_id) FILTER (WHERE rp.permission_id IS NOT NULL), ARRAY[]::text[]) AS permissions
             FROM roles r
             LEFT JOIN account_roles ar ON ar.role_id = r.id
             LEFT JOIN role_permissions rp ON rp.role_id = r.id
             GROUP BY r.id ORDER BY r.is_system DESC, r.id"
        )->fetchAll(PDO::FETCH_ASSOC);

        foreach ($roles as &$r) {
            $r['is_system'] = (bool)$r['is_system'];
            $r['account_count'] = (int)$r['account_count'];
            $r['permissions'] = DatabaseConnection::parsePgTextArray($r['permissions'] ?? []);
        }
        unset($r);

        $permissions = $this->pdo->query(
            'SELECT id, description, module, action FROM permissions ORDER BY module, id'
        )->fetchAll(PDO::FETCH_ASSOC);

        $assignments = $this->pdo->query(
            'SELECT ar.role_id, ar.account_id, a.email, a.full_name, a.status
             FROM account_roles ar JOIN accounts a ON a.id = ar.account_id
             ORDER BY a.created_at DESC LIMIT 100'
        )->fetchAll(PDO::FETCH_ASSOC);

        return [
            'roles' => $roles,
            'permissions' => $permissions,
            'assignments' => $assignments,
        ];
    }

    /**
     * @return string[]
     */
    public function effectivePermissions(string $accountId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT DISTINCT rp.permission_id
             FROM account_roles ar
             JOIN role_permissions rp ON rp.role_id = ar.role_id
             WHERE ar.account_id = :acc
             ORDER BY rp.permission_id'
        );
        $stmt->execute([':acc' => $accountId]);
        return array_values(array_map('strval', $stmt->fetchAll(PDO::FETCH_COLUMN)));
    }

    public function createRole(string $id, string $description): bool
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO roles(id, description, is_system) VALUES (:id, :desc, false) ON CONFLICT DO NOTHING RETURNING id'
        );
        $stmt->execute([':id' => $id, ':desc' => $description]);
        return (bool)$stmt->fetchColumn();
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findRoleForUpdate(string $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT id, description, is_system FROM roles WHERE id = :id FOR UPDATE');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['is_system'] = (bool)$row['is_system'];
        return $row;
    }

    public function roleExists(string $id): bool
    {
        $stmt = $this->pdo->prepare('SELECT 1 FROM roles WHERE id = :id');
        $stmt->execute([':id' => $id]);
        return (bool)$stmt->fetchColumn();
    }

    public function updateRoleDescription(string $id, string $description): void
    {
        $upd = $this->pdo->prepare('UPDATE roles SET description = :desc WHERE id = :id');
        $upd->execute([':desc' => $description, ':id' => $id]);
    }

    public function roleHasAssignments(string $id): bool
    {
        $stmt = $this->pdo->prepare('SELECT 1 FROM account_roles WHERE role_id = :id LIMIT 1');
        $stmt->execute([':id' => $id]);
        return (bool)$stmt->fetchColumn();
    }

    public function deleteRole(string $id): void
    {
        $this->pdo->prepare('DELETE FROM role_permissions WHERE role_id = :id')->execute([':id' => $id]);
        $this->pdo->prepare('DELETE FROM roles WHERE id = :id')->execute([':id' => $id]);
    }

    /**
     * @param string[] $permissions
     */
    public function countKnownPermissions(array $permissions): int
    {
        if (count($permissions) === 0) {
            return 0;
        }
        $placeholders = implode(',', array_fill(0, count($permissions), '?'));
        $stmt = $this->pdo->prepare("SELECT count(*)::int FROM permissions WHERE id IN ({$placeholders})");
        $stmt->execute(array_values($permissions));
        return (int)$stmt->fetchColumn();
    }

    /**
     * @return string[]
     */
    public function rolePermissions(string $roleId): array
    {
        $stmt = $this->pdo->prepare('SELECT permission_id FROM role_permissions WHERE role_id = :id ORDER BY permission_id');
        $stmt->execute([':id' => $roleId]);
        return array_values(array_map('strval', $stmt->fetchAll(PDO::FETCH_COLUMN)));
    }

    /**
     * @param string[] $permissions
     */
    public function replaceRolePermissions(string $roleId, array $permissions): void
    {
        $this->pdo->prepare('DELETE FROM role_permissions WHERE role_id = :id')->execute([':id' => $roleId]);
        $ins = $this->pdo->prepare('INSERT INTO role_permissions(role_id, permission_id) VALUES (:role, :perm)');
        foreach ($permissions as $perm) {
            $ins->execute([':role' => $roleId, ':perm' => $perm]);
        }
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findAccountForUpdate(string $accountId): ?array
    {
        $stmt = $this->pdo->prepare('SELECT id, status FROM accounts WHERE id = :id FOR UPDATE');
        $stmt->execute([':id' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @return string[]
     */
    public function accountRoles(string $accountId): array
    {
        $stmt = $this->pdo->prepare('SELECT role_id FROM account_roles WHERE account_id = :id ORDER BY role_id');
        $stmt->execute([':id' => $accountId]);
        return array_values(array_map('strval', $stmt->fetchAll(PDO::FETCH_COLUMN)));
    }

    public function grantRole(string $accountId, string $roleId): void
    {
        $this->pdo->prepare('INSERT INTO account_roles(account_id, role_id) VALUES (:acc, :role)')
            ->execute([':acc' => $accountId, ':role' => $roleId]);
    }

    public function revokeRole(string $accountId, string $roleId): void
    {
        $this->pdo->prepare('DELETE FROM account_roles WHERE account_id = :acc AND role_id = :role')
            ->execute([':acc' => $accountId, ':role' => $roleId]);
    }

    public function countActiveQtv(): int
    {
        return (int)$this->pdo->query(
            "SELECT count(*)::int FROM accounts a
             WHERE a.status = 'active'
               AND EXISTS (SELECT 1 FROM account_roles ar WHERE ar.account_id = a.id AND ar.role_id = 'qtv')"
        )->fetchColumn();
    }
}
