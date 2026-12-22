<?php

declare(strict_types=1);

namespace Scholyx\Modules\Admin\Services;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Modules\Admin\Repositories\AdminAccountRepository;
use Scholyx\Modules\Auth\Repositories\SessionRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Validation\Guards;

/**
 * AdminAccountService — Business logic for QTV account listing, locking, unlocking, disabling, and session revocation.
 */
final class AdminAccountService
{
    public const ACCOUNT_ACTIONS = ['lock', 'unlock', 'disable', 'force-logout', 'revoke_sessions'];

    public const ACTION_TARGETS = [
        'lock' => [
            'status' => 'locked',
            'audit' => 'ADMIN_ACCOUNT_LOCK',
            'error' => 'Không thể khóa QTV hoạt động cuối cùng',
        ],
        'unlock' => [
            'status' => 'active',
            'audit' => 'ADMIN_ACCOUNT_UNLOCK',
            'error' => '',
        ],
        'disable' => [
            'status' => 'disabled',
            'audit' => 'ADMIN_ACCOUNT_DISABLE',
            'error' => 'Không thể khóa QTV hoạt động cuối cùng',
        ],
    ];

    public const ALLOWED_STATUS_FILTERS = ['active', 'pending', 'locked', 'disabled', 'anonymized'];
    public const ALLOWED_SORT_FIELDS = ['created_at', 'full_name', 'email', 'status', 'last_login_at'];
    public const ALLOWED_SORT_DIRECTIONS = ['asc', 'desc'];

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function list(array $query): array
    {
        $page = max(1, (int)($query['page'] ?? 1));
        $limit = min(50, max(1, (int)($query['limit'] ?? 12)));
        $q = Guards::optionalString($query['q'] ?? null, 100);
        $role = Guards::optionalString($query['role'] ?? null, 40);
        $status = Guards::optionalString($query['status'] ?? null, 20);
        $sort = Guards::optionalString($query['sort'] ?? null, 30);
        $direction = strtolower(Guards::optionalString($query['direction'] ?? null, 10));

        if ($status !== '' && !in_array($status, self::ALLOWED_STATUS_FILTERS, true)) {
            throw new BadRequestException('Trạng thái lọc không hợp lệ');
        }
        if ($sort === '') {
            $sort = 'created_at';
        } elseif (!in_array($sort, self::ALLOWED_SORT_FIELDS, true)) {
            throw new BadRequestException('Trường sắp xếp không hợp lệ');
        }
        if ($direction === '') {
            $direction = 'desc';
        } elseif (!in_array($direction, self::ALLOWED_SORT_DIRECTIONS, true)) {
            throw new BadRequestException('Hướng sắp xếp không hợp lệ');
        }

        $repo = new AdminAccountRepository(DatabaseConnection::getInstance());
        return $repo->listAccounts($q, $role, $status, $page, $limit, $sort, $direction);
    }

    /**
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function recentAudit(): array
    {
        $repo = new AdminAccountRepository(DatabaseConnection::getInstance());
        return ['items' => $repo->recentAudit(100)];
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function manage(string $actorId, string $accountId, string $action, array $body): array
    {
        $reason = isset($body['reason']) && is_string($body['reason']) ? trim($body['reason']) : '';

        if (!ScholyxFormat::matches($accountId, ScholyxFormat::UUID) || !in_array($action, self::ACCOUNT_ACTIONS, true)) {
            throw new BadRequestException('Thao tác không hợp lệ');
        }
        if (in_array($action, ['lock', 'unlock', 'disable'], true) && (mb_strlen($reason) < 5 || mb_strlen($reason) > 500)) {
            throw new BadRequestException('Phải nhập lý do từ 5 đến 500 ký tự');
        }
        if ($accountId === $actorId && in_array($action, ['lock', 'disable'], true)) {
            throw new ForbiddenException('Không thể tự khóa hoặc vô hiệu hóa tài khoản đang quản trị');
        }

        $actionTargets = self::ACTION_TARGETS;

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $accountId, $action, $reason, $actionTargets): array {
            $repo = new AdminAccountRepository($pdo);
            $target = $repo->findAccountForUpdate($accountId);
            if ($target === null) {
                throw new NotFoundException('Không tìm thấy tài khoản');
            }
            if ($target['status'] === 'anonymized') {
                throw new BadRequestException('Tài khoản đã được ẩn danh, không thể thực hiện thao tác quản trị này');
            }

            if ($action === 'revoke_sessions' || $action === 'force-logout') {
                $revoked = (new SessionRepository($pdo))->revokeAllForAccount($accountId);
                (new AuditLogRepository($pdo))->record($actorId, 'ADMIN_ACCOUNT_FORCE_LOGOUT', $accountId, [
                    'reason' => $reason !== '' ? $reason : 'QTV yêu cầu buộc đăng xuất',
                    'oldStatus' => $target['status'],
                    'newStatus' => $target['status'],
                    'revokedSessions' => $revoked,
                ]);
                return [
                    'ok' => true,
                    'id' => $accountId,
                    'status' => $target['status'],
                    'revokedSessions' => $revoked,
                ];
            }

            $spec = $actionTargets[$action];
            $isQtv = (bool)$target['is_qtv'];
            if ($spec['error'] !== '' && $isQtv && $target['status'] === 'active') {
                if ($repo->countActiveQtv() <= 1) {
                    throw new ForbiddenException($spec['error']);
                }
            }
            if ($action === 'unlock' && $target['status'] !== 'locked') {
                throw new BadRequestException('Chỉ có thể mở khóa tài khoản đang khóa');
            }
            if ($action === 'lock' && $target['status'] !== 'active') {
                throw new BadRequestException('Chỉ khóa tài khoản đang hoạt động');
            }
            if ($action === 'disable' && $target['status'] === 'disabled') {
                throw new BadRequestException('Tài khoản đã vô hiệu hóa');
            }

            $lockReason = $action === 'lock' ? $reason : null;
            $repo->updateStatus($accountId, $spec['status'], $lockReason);

            $revoked = 0;
            if ($action !== 'unlock') {
                $revoked = (new SessionRepository($pdo))->revokeAllForAccount($accountId);
            }
            (new AuditLogRepository($pdo))->record($actorId, $spec['audit'], $accountId, [
                'reason' => $reason,
                'oldStatus' => $target['status'],
                'newStatus' => $spec['status'],
                'revokedSessions' => $revoked,
            ]);

            return [
                'ok' => true,
                'id' => $accountId,
                'status' => $spec['status'],
                'revokedSessions' => $revoked,
            ];
        }, UnitOfWork::LOCK_ACCOUNT_STATE);
    }
}
