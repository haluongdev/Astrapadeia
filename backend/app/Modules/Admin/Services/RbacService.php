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
    public const RESERVED_ROLE_IDS = [
        'student',
        'qtnd',
        'qtv',
        'admin',
        'giao_vien',
        'hoc_sinh',
        'superadmin',
        'root',
        'system',
        'public',
        'guest',
    ];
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

    /**
     * Separation-of-Duties (SoD) cross-domain restrictions applied strictly to the 3 system roles.
     * Custom roles remain flexible for delegated/composite operational profiles.
     *
     * @var array<string, array{prefixes: string[], exact: string[]}>
     */
    public const SYSTEM_ROLE_SOD_FORBIDDEN = [
        'qtv' => [
            'prefixes' => ['cms.', 'study.'],
            'exact' => ['feedback.manage', 'feedback.send', 'ai.self', 'vip.self', 'public.try'],
        ],
        'qtnd' => [
            'prefixes' => ['admin.', 'rbac.', 'system.', 'vip.', 'study.'],
            'exact' => ['ai.self', 'public.try'],
        ],
        'student' => [
            'prefixes' => ['admin.', 'rbac.', 'system.', 'cms.'],
            'exact' => ['feedback.manage', 'vip.plans', 'vip.transactions', 'vip.revenue'],
        ],
    ];
    public const MAX_ROLE_DESCRIPTION = 300;
    public const MAX_PERMISSIONS_PER_ROLE = 200;

    /**
     * Return any permission IDs that violate Separation of Duties for a system role.
     *
     * @param string[] $permissions
     * @return string[]
     */
    public static function violatingSodPermissions(string $roleId, array $permissions): array
    {
        if (!isset(self::SYSTEM_ROLE_SOD_FORBIDDEN[$roleId])) {
            return [];
        }
        $rules = self::SYSTEM_ROLE_SOD_FORBIDDEN[$roleId];
        $violations = [];
        foreach ($permissions as $perm) {
            if (in_array($perm, $rules['exact'], true)) {
                $violations[] = $perm;
                continue;
            }
            foreach ($rules['prefixes'] as $prefix) {
                if (str_starts_with($perm, $prefix)) {
                    $violations[] = $perm;
                    break;
                }
            }
        }
        return array_values(array_unique($violations));
    }

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function overview(array $query = []): array
    {
        $q = Guards::optionalString($query['q'] ?? null, 100);
        $role = Guards::optionalString($query['role'] ?? null, 40);
        if ($role !== '' && !ScholyxFormat::matches($role, ScholyxFormat::ROLE_ID)) {
            throw new BadRequestException('Mã vai trò lọc không hợp lệ');
        }
        $pagination = Guards::parsePagination($query['page'] ?? 1, $query['limit'] ?? 100, [
            'defaultLimit' => 100,
            'maxLimit' => 100,
        ]);

        return (new RbacRepository(DatabaseConnection::getInstance()))->overview(
            $q,
            $role,
            $pagination['page'],
            $pagination['limit']
        );
    }

    /**
     * @return array{accountId: string, roles: string[], permissions: string[], effectivePermissions: string[]}
     */
    public function effectivePermissions(string $accountId): array
    {
        if (!ScholyxFormat::matches($accountId, ScholyxFormat::UUID)) {
            throw new BadRequestException('ID không hợp lệ');
        }
        $repo = new RbacRepository(DatabaseConnection::getInstance());
        if (!$repo->accountExists($accountId)) {
            throw new NotFoundException('Không tìm thấy tài khoản');
        }
        $roles = $repo->accountRoles($accountId);
        $permissions = $repo->effectivePermissions($accountId);
        return [
            'accountId' => $accountId,
            'roles' => $roles,
            'permissions' => $permissions,
            'effectivePermissions' => $permissions,
        ];
    }

    /**
     * @return array{ok: bool, id: string}
     */
    public function createRole(string $actorId, mixed $rawId, mixed $rawDescription): array
    {
        $id = is_string($rawId) ? strtolower(trim($rawId)) : '';
        $description = Guards::optionalString($rawDescription, self::MAX_ROLE_DESCRIPTION);

        if (!ScholyxFormat::matches($id, ScholyxFormat::ROLE_ID) || mb_strlen($description) < 2) {
            throw new BadRequestException('Mã vai trò (a-z0-9_-) hoặc mô tả không hợp lệ');
        }
        if (in_array($id, self::RESERVED_ROLE_IDS, true)) {
            throw new BadRequestException('Mã vai trò thuộc danh sách bảo lưu hệ thống');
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

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $roleId, $permissions): void {
            $repo = new RbacRepository($pdo);
            $role = $repo->findRoleForUpdate($roleId);
            if ($role === null) {
                throw new NotFoundException('Không tìm thấy vai trò');
            }

            $oldPerms = $repo->rolePermissions($roleId);
            $actorRoles = $repo->accountRoles($actorId);
            $actorIsQtv = in_array('qtv', $actorRoles, true);

            if (!$actorIsQtv) {
                if (!empty($role['is_system']) || in_array($roleId, self::LOCKED_ROLES, true)) {
                    throw new ForbiddenException('Chỉ QTV mới có quyền thay đổi quyền của vai trò hệ thống');
                }
                $actorPerms = $repo->effectivePermissions($actorId);
                $added = array_diff($permissions, $oldPerms);
                $removed = array_diff($oldPerms, $permissions);
                if (array_diff($added, $actorPerms) !== [] || array_diff($removed, $actorPerms) !== []) {
                    throw new ForbiddenException('Không thể cấp hoặc thu hồi quyền vượt quá phạm vi quyền hiện tại của bạn');
                }
            }

            if ($repo->countKnownPermissions($permissions) !== count($permissions)) {
                throw new BadRequestException('Có mã quyền không tồn tại');
            }

            if ($roleId === 'qtv') {
                foreach (self::QTV_CORE_PERMISSIONS as $p) {
                    if (!in_array($p, $permissions, true)) {
                        throw new BadRequestException("Vai trò {$roleId} bắt buộc giữ quyền {$p}");
                    }
                }
            }

            $sodViolations = self::violatingSodPermissions($roleId, $permissions);
            if ($sodViolations !== []) {
                throw new ConflictException(
                    "Vi phạm tách bạch vai trò (SoD): vai trò {$roleId} không được phép sở hữu quyền " . implode(', ', $sodViolations),
                    'SOD_PERMISSION_CONFLICT'
                );
            }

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
     * Modes: `grant` (custom roles or initial role), `revoke`, `replace` (atomic system role switch).
     *
     * @return array{ok: bool, roles?: string[]}
     */
    public function changeAssignment(string $actorId, mixed $rawAccountId, mixed $rawRole, mixed $rawMode): array
    {
        $accountId = is_string($rawAccountId) ? trim($rawAccountId) : '';
        $roleId = is_string($rawRole) ? trim($rawRole) : '';
        $action = is_string($rawMode) ? trim($rawMode) : '';

        if (!ScholyxFormat::matches($accountId, ScholyxFormat::UUID) || !ScholyxFormat::matches($roleId, ScholyxFormat::ROLE_ID) || !in_array($action, ['grant', 'revoke', 'replace'], true)) {
            throw new BadRequestException('Thông tin gán vai trò không hợp lệ');
        }
        if ($action === 'replace' && !in_array($roleId, self::LOCKED_ROLES, true)) {
            throw new BadRequestException('Chế độ chuyển vai trò (replace) chỉ áp dụng cho vai trò hệ thống (student, qtnd, qtv)');
        }
        if ($accountId === $actorId && $roleId === 'qtv' && $action === 'revoke') {
            throw new BadRequestException('Không thể tự gỡ vai trò QTV của chính mình');
        }

        $updatedRoles = [];
        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $accountId, $roleId, $action, &$updatedRoles): void {
            $repo = new RbacRepository($pdo);
            $account = $repo->findAccountForUpdate($accountId);
            if ($account === null) {
                throw new NotFoundException('Không tìm thấy tài khoản');
            }
            if (!$repo->roleExists($roleId)) {
                throw new NotFoundException('Không tìm thấy vai trò');
            }

            $oldRoles = $repo->accountRoles($accountId);
            $actorRoles = $repo->accountRoles($actorId);
            $actorIsQtv = in_array('qtv', $actorRoles, true);

            if ($accountId === $actorId && $action === 'grant') {
                throw new ForbiddenException('Không thể tự gán thêm vai trò cho chính mình');
            }
            if ($accountId === $actorId && $action === 'replace') {
                if (in_array('qtv', $oldRoles, true) && $roleId !== 'qtv') {
                    throw new BadRequestException('Không thể tự gỡ vai trò QTV của chính mình');
                }
                throw new ForbiddenException('Không thể tự chuyển đổi vai trò hệ thống của chính mình');
            }
            if (!$actorIsQtv) {
                if ($action === 'replace') {
                    throw new ForbiddenException('Chỉ QTV mới có quyền chuyển đổi vai trò hệ thống');
                }
                if ($roleId === 'qtv') {
                    throw new ForbiddenException('Chỉ QTV mới có quyền gán hoặc gỡ vai trò QTV');
                }
                $rolePerms = $repo->rolePermissions($roleId);
                $actorPerms = $repo->effectivePermissions($actorId);
                if (array_diff($rolePerms, $actorPerms) !== []) {
                    $msg = $action === 'grant'
                        ? 'Không thể gán vai trò có quyền vượt quá quyền hiện tại của bạn'
                        : 'Không thể gỡ vai trò có quyền vượt quá quyền hiện tại của bạn';
                    throw new ForbiddenException($msg);
                }
            }

            if ($action === 'grant') {
                if (in_array($roleId, $oldRoles, true)) {
                    throw new ConflictException('Tài khoản đã có vai trò này');
                }
                if (in_array($roleId, self::LOCKED_ROLES, true)) {
                    $existingSystemRoles = array_values(array_intersect($oldRoles, self::LOCKED_ROLES));
                    if ($existingSystemRoles !== []) {
                        throw new ConflictException(
                            'Vi phạm tách bạch vai trò (SoD): tài khoản đang giữ vai trò hệ thống (' . implode(', ', $existingSystemRoles) . '). Vui lòng dùng chế độ chuyển vai trò (replace) thay vì gán chồng.',
                            'SOD_SYSTEM_ROLE_CONFLICT'
                        );
                    }
                }
                $repo->grantRole($accountId, $roleId);
                $updatedRoles = $repo->accountRoles($accountId);
                $auditAction = 'RBAC_ROLE_GRANT';
            } elseif ($action === 'replace') {
                $existingSystemRoles = array_values(array_intersect($oldRoles, self::LOCKED_ROLES));
                if ($existingSystemRoles === [$roleId]) {
                    throw new ConflictException('Tài khoản đã đang giữ vai trò hệ thống này');
                }
                if (in_array('qtv', $oldRoles, true) && $roleId !== 'qtv' && $account['status'] === 'active' && $repo->countActiveQtv() <= 1) {
                    throw new BadRequestException('Không thể gỡ QTV khỏi quản trị viên hoạt động cuối cùng');
                }
                $repo->replaceSystemRole($accountId, $roleId, self::LOCKED_ROLES);
                $updatedRoles = $repo->accountRoles($accountId);
                $auditAction = 'RBAC_ROLE_REPLACE';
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
                $updatedRoles = $repo->accountRoles($accountId);
                $auditAction = 'RBAC_ROLE_REVOKE';
            }

            // Revoke live sessions so role changes take effect immediately
            (new SessionRepository($pdo))->revokeAllForAccount($accountId);
            (new AuditLogRepository($pdo))->record(
                $actorId,
                $auditAction,
                $accountId,
                [
                    'role' => $roleId,
                    'roleId' => $roleId,
                    'mode' => $action,
                    'before' => $oldRoles,
                    'oldRoles' => $oldRoles,
                    'after' => $updatedRoles,
                ]
            );
        }, UnitOfWork::LOCK_ACCOUNT_STATE);

        return ['ok' => true, 'roles' => $updatedRoles];
    }
}
