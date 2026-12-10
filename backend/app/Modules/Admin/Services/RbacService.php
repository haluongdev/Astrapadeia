<?php

declare(strict_types=1);

namespace Scholyx\Modules\Admin\Services;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Modules\Admin\Repositories\RbacRepository;
use Scholyx\Modules\Auth\Repositories\SessionRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ConflictException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Validation\Guards;

/**
 * RbacService — Business logic for Role-Based Access Control (roles, permissions, assignments).
 * Exact port of `backend/src/modules/admin/rbac/rbac.service.ts`.
 */
final class RbacService
{
    public const LOCKED_ROLES = ['student', 'qtnd', 'qtv'];
    public const RESERVED_ROLE_NAMES = ['public', 'guest', 'vip', 'pre', 'free'];
    public const QTV_CORE_PERMISSIONS = [
        'rbac.manage',
        'admin.accounts',
        'system.config',
        'system.audit',
        'system.stats',
        'system.deletions',
        'vip.plans',
        'vip.transactions',
        'vip.revenue',
    ];
    public const MAX_ROLE_DESCRIPTION = 300;
    public const MAX_PERMISSIONS_PER_ROLE = 200;

    /**
     * @return array<string, mixed>
     */
    public function overview(): array
    {
        return (new RbacRepository(DatabaseConnection::getInstance()))->overview();
    }

    /**
     * @return array{accountId: string, permissions: string[]}
     */
    public function effectivePermissions(string $accountId): array
    {
        if (!ScholyxFormat::matches($accountId, ScholyxFormat::UUID)) {
            throw new BadRequestException('ID không hợp lệ');
        }
        $permissions = (new RbacRepository(DatabaseConnection::getInstance()))->effectivePermissions($accountId);
        return [
            'accountId' => $accountId,
            'permissions' => $permissions,
        ];
    }

    /**
     * @return array{ok: bool, id: string}
     */
    public function createRole(string $actorId, mixed $rawId, mixed $rawDescription): array
    {
        $id = is_string($rawId) ? strtolower(trim($rawId)) : '';
        $normalizedToken = preg_replace('/[\s_-]+/', '', $id) ?? $id;
        $description = Guards::optionalString($rawDescription, self::MAX_ROLE_DESCRIPTION);

        if (
            !ScholyxFormat::matches($id, ScholyxFormat::ROLE_ID)
            || in_array($id, self::LOCKED_ROLES, true)
            || in_array($id, self::RESERVED_ROLE_NAMES, true)
            || in_array($normalizedToken, self::RESERVED_ROLE_NAMES, true)
            || mb_strlen($description) < 2
        ) {
            throw new BadRequestException('Mã vai trò (a-z0-9_-) hoặc mô tả không hợp lệ');
        }

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $id, $description): void {
            $repo = new RbacRepository($pdo);
            if (!$repo->createRole($id, $description)) {
                throw new ConflictException('Vai trò đã tồn tại');
            }
            (new AuditLogRepository($pdo))->record($actorId, 'RBAC_ROLE_CREATE', $id, ['description' => $description]);
        }, UnitOfWork::LOCK_ACCOUNT_STATE);

        return ['ok' => true, 'id' => $id];
    }

    /**
     * @return array{ok: bool}
     */
    public function updateRole(string $actorId, string $roleId, mixed $rawDescription): array
    {
        $description = Guards::optionalString($rawDescription, self::MAX_ROLE_DESCRIPTION);
        if (!ScholyxFormat::matches($roleId, ScholyxFormat::ROLE_ID) || mb_strlen($description) < 2) {
            throw new BadRequestException('Mô tả vai trò không hợp lệ');
        }

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $roleId, $description): void {
            $repo = new RbacRepository($pdo);
            $old = $repo->findRoleForUpdate($roleId);
            if ($old === null) {
                throw new NotFoundException('Không tìm thấy vai trò');
            }
            if (!empty($old['is_system'])) {
                throw new ForbiddenException('Không được sửa vai trò mặc định');
            }
            $repo->updateRoleDescription($roleId, $description);
            (new AuditLogRepository($pdo))->record($actorId, 'RBAC_ROLE_UPDATE', $roleId, [
                'before' => $old['description'],
                'after' => $description,
                'oldDescription' => $old['description'],
                'newDescription' => $description,
            ]);
        }, UnitOfWork::LOCK_ACCOUNT_STATE);

        return ['ok' => true];
    }

    /**
     * @return array{ok: bool}
     */
    public function deleteRole(string $actorId, string $roleId): array
    {
        if (!ScholyxFormat::matches($roleId, ScholyxFormat::ROLE_ID)) {
            throw new BadRequestException('Mã vai trò không hợp lệ');
        }

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $roleId): void {
            $repo = new RbacRepository($pdo);
            $role = $repo->findRoleForUpdate($roleId);
            if ($role === null) {
                throw new NotFoundException('Không tìm thấy vai trò');
            }
            if (!empty($role['is_system']) || in_array($roleId, self::LOCKED_ROLES, true)) {
                throw new BadRequestException('Không thể xóa vai trò hệ thống');
            }
            if ($repo->roleHasAssignments($roleId)) {
                throw new ConflictException('Không thể xóa vai trò đang được gán cho tài khoản');
            }
            $repo->deleteRole($roleId);
            (new AuditLogRepository($pdo))->record($actorId, 'RBAC_ROLE_DELETE', $roleId, ['description' => $role['description']]);
        }, UnitOfWork::LOCK_ACCOUNT_STATE);

        return ['ok' => true];
    }

    /**
     * @return array{ok: bool, permissions: string[]}
     */
    public function setPermissions(string $actorId, string $roleId, mixed $rawPermissions): array
    {
        if (!ScholyxFormat::matches($roleId, ScholyxFormat::ROLE_ID) || !is_array($rawPermissions) || count($rawPermissions) > self::MAX_PERMISSIONS_PER_ROLE) {
            throw new BadRequestException('Danh sách quyền không hợp lệ');
        }

        $permissions = array_values(array_unique(array_filter(
            $rawPermissions,
            static fn($x): bool => ScholyxFormat::isNonEmptyString($x, 80)
        )));

        if ($roleId === 'qtv') {
            foreach (self::QTV_CORE_PERMISSIONS as $p) {
                if (!in_array($p, $permissions, true)) {
                    throw new BadRequestException("Vai trò {$roleId} bắt buộc giữ quyền {$p}");
                }
            }
        }

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $roleId, $permissions): void {
            $repo = new RbacRepository($pdo);
            if ($repo->findRoleForUpdate($roleId) === null) {
                throw new NotFoundException('Không tìm thấy vai trò');
            }
            if ($repo->countKnownPermissions($permissions) !== count($permissions)) {
                throw new BadRequestException('Có mã quyền không tồn tại');
            }

            $oldPerms = $repo->rolePermissions($roleId);
            $repo->replaceRolePermissions($roleId, $permissions);
            (new AuditLogRepository($pdo))->record($actorId, 'RBAC_ROLE_PERMISSIONS_SET', $roleId, [
                'before' => $oldPerms,
                'after' => $permissions,
                'oldPermissions' => $oldPerms,
                'newPermissions' => $permissions,
            ]);
        }, UnitOfWork::LOCK_ACCOUNT_STATE);

        return ['ok' => true, 'permissions' => $permissions];
    }

    /**
     * Supports both `POST /api/admin/rbac/accounts/:accountId/role` (`{ role, mode }`)
     * and `POST /api/admin/rbac/assign` (`{ accountId, roleId, action }`).
     *
     * @return array{ok: bool}
     */
    public function changeAssignment(string $actorId, mixed $rawAccountId, mixed $rawRole, mixed $rawMode): array
    {
        $accountId = is_string($rawAccountId) ? trim($rawAccountId) : '';
        $roleId = is_string($rawRole) ? trim($rawRole) : '';
        $action = is_string($rawMode) ? trim($rawMode) : '';

        if (!ScholyxFormat::matches($accountId, ScholyxFormat::UUID) || !ScholyxFormat::matches($roleId, ScholyxFormat::ROLE_ID) || !in_array($action, ['grant', 'revoke'], true)) {
            throw new BadRequestException('Thông tin gán vai trò không hợp lệ');
        }
        if ($accountId === $actorId && $roleId === 'qtv' && $action === 'revoke') {
            throw new BadRequestException('Không thể tự gỡ vai trò QTV của chính mình');
        }

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $accountId, $roleId, $action): void {
            $repo = new RbacRepository($pdo);
            $account = $repo->findAccountForUpdate($accountId);
            if ($account === null) {
                throw new NotFoundException('Không tìm thấy tài khoản');
            }
            if (!$repo->roleExists($roleId)) {
                throw new NotFoundException('Không tìm thấy vai trò');
            }

            $oldRoles = $repo->accountRoles($accountId);

            if ($action === 'grant') {
                if (in_array($roleId, $oldRoles, true)) {
                    throw new ConflictException('Tài khoản đã có vai trò này');
                }
                $repo->grantRole($accountId, $roleId);
            } else {
                if (!in_array($roleId, $oldRoles, true)) {
                    throw new BadRequestException('Tài khoản chưa có vai trò này');
                }
                if ($roleId === 'qtv' && $account['status'] === 'active' && $repo->countActiveQtv() <= 1) {
                    throw new BadRequestException('Không thể gỡ QTV khỏi quản trị viên hoạt động cuối cùng');
                }
                if (count($oldRoles) <= 1) {
                    throw new BadRequestException('Tài khoản phải giữ ít nhất một vai trò');
                }
                $repo->revokeRole($accountId, $roleId);
            }

            // Revoke live sessions so role changes take effect immediately
            (new SessionRepository($pdo))->revokeAllForAccount($accountId);
            (new AuditLogRepository($pdo))->record(
                $actorId,
                $action === 'grant' ? 'RBAC_ROLE_GRANT' : 'RBAC_ROLE_REVOKE',
                $accountId,
                [
                    'role' => $roleId,
                    'roleId' => $roleId,
                    'before' => $oldRoles,
                    'oldRoles' => $oldRoles,
                    'after' => $action === 'grant'
                        ? array_values(array_unique(array_merge($oldRoles, [$roleId])))
                        : array_values(array_filter($oldRoles, static fn($r): bool => $r !== $roleId)),
                ]
            );
        }, UnitOfWork::LOCK_ACCOUNT_STATE);

        return ['ok' => true];
    }
}
