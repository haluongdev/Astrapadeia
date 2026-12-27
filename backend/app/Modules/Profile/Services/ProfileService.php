<?php

declare(strict_types=1);

namespace Scholyx\Modules\Profile\Services;

use PDO;
use Scholyx\Modules\Profile\Repositories\ProfileRepository;
use Scholyx\Modules\Profile\Validators\ProfileValidator;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;

final class ProfileService
{
    /**
     * @param array<string, mixed> $account
     * @return array<string, mixed>
     */
    private static function publicUser(PDO $pdo, array $account): array
    {
        $accountId = (string)$account['id'];
        $roles = (new \Scholyx\Modules\Auth\Repositories\AccountRepository($pdo))->systemRoles($accountId);
        $role = in_array('qtv', $roles, true)
            ? 'qtv'
            : (in_array('qtnd', $roles, true) ? 'qtnd' : 'student');
        $vip = \Scholyx\Modules\Billing\Services\VipEntitlementService::userVipSummary($pdo, $accountId, $role);

        return [
            'id' => $account['id'],
            'fullName' => $account['full_name'],
            'email' => $account['email'] ?? null,
            'phone' => $account['phone'] ?? null,
            'grade' => isset($account['grade']) && $account['grade'] !== null ? (int)$account['grade'] : null,
            'status' => $account['status'],
            'vipTier' => $vip['vipTier'],
            'vipExpiresAt' => $vip['vipExpiresAt'],
        ];
    }

    /**
     * @param array<string, mixed> $account
     * @return array{user: array<string, mixed>, profile: array<string, mixed>|null}
     */
    public function getProfile(array $account): array
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new ProfileRepository($pdo);
        $profile = $repo->findByAccount((string)$account['id']);
        return [
            'user' => self::publicUser($pdo, $account),
            'profile' => $profile,
        ];
    }

    /**
     * @param array<string, mixed> $account
     * @return array{profile: array<string, mixed>}
     */
    public function updateProfile(array $account, mixed $body): array
    {
        $patch = ProfileValidator::validateUpdate($body);
        $accountId = (string)$account['id'];

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $patch): array {
            $repo = new ProfileRepository($pdo);
            if ($patch['touchesAccount']) {
                $repo->updateAccountBasics($accountId, $patch['grade'], $patch['fullName']);
            }
            $profile = $repo->upsertStudentProfile(array_merge(['accountId' => $accountId], $patch));
            if ($profile === null) {
                throw new BadRequestException('Tài khoản không có quyền lưu hồ sơ Student');
            }
            return ['profile' => $profile];
        });
    }

    /**
     * @param array<string, mixed> $account
     * @return array{status: string, message: string}
     */
    public function requestDeletion(array $account): array
    {
        $accountId = (string)$account['id'];
        UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId): void {
            $repo = new ProfileRepository($pdo);
            if (!$repo->hasOpenDeletionRequest($accountId)) {
                $repo->createDeletionRequest($accountId);
            }
            (new AuditLogRepository($pdo))->record($accountId, 'DATA_DELETION_REQUEST', $accountId);
        });

        return [
            'status' => 'new',
            'message' => 'Đã tiếp nhận yêu cầu xóa dữ liệu; yêu cầu chưa được thực thi',
        ];
    }

    /**
     * @param array<string, mixed> $account
     * @return array<string, mixed>
     */
    public function exportMyData(array $account): array
    {
        $repo = new ProfileRepository(DatabaseConnection::getInstance());
        $data = $repo->exportOwnedData((string)$account['id']);
        return array_merge([
            'exportedAt' => gmdate('Y-m-d\TH:i:s.v\Z'),
            'scope' => 'Account, student profile, and deletion requests only; learning activity export not yet supported',
        ], $data);
    }
}
