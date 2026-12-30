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
     * @return array{
     *   user: array<string, mixed>,
     *   profile: array<string, mixed>|null,
     *   deletionRequest: array<string, mixed>|null,
     *   deletionRequests: array<int, array<string, mixed>>
     * }
     */
    public function getProfile(array $account): array
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new ProfileRepository($pdo);
        $accountId = (string)$account['id'];
        $profile = $repo->findByAccount($accountId);
        $deletionRequests = $repo->listDeletionRequestsForAccount($accountId, 10);
        return [
            'user' => self::publicUser($pdo, $account),
            'profile' => $profile,
            'deletionRequest' => $deletionRequests[0] ?? null,
            'deletionRequests' => $deletionRequests,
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
            $prevProfile = $repo->findByAccount($accountId);
            if ($patch['touchesAccount']) {
                $repo->updateAccountBasics($accountId, $patch['grade'], $patch['fullName']);
            }
            $profile = $repo->upsertStudentProfile(array_merge(['accountId' => $accountId], $patch));
            if ($profile === null) {
                throw new BadRequestException('Tài khoản không có quyền lưu hồ sơ Student');
            }
            $audit = new AuditLogRepository($pdo);
            $audit->record($accountId, 'PROFILE_UPDATE', $accountId, [
                'touchesAccount' => (bool)$patch['touchesAccount'],
                'aiPersonalizationChanged' => $patch['aiPersonalization'] !== null,
            ]);
            if ($patch['aiPersonalization'] !== null) {
                $audit->record($accountId, 'AI_CONSENT_UPDATE', $accountId, [
                    'old' => $prevProfile !== null ? (bool)$prevProfile['ai_personalization'] : null,
                    'new' => (bool)$patch['aiPersonalization'],
                ]);
            }
            return ['profile' => $profile];
        });
    }

    /**
     * @param array<string, mixed> $account
     * @return array{status: string, message: string, deletionRequest: array<string, mixed>|null}
     */
    public function requestDeletion(array $account): array
    {
        $accountId = (string)$account['id'];
        $result = UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId): array {
            $repo = new ProfileRepository($pdo);
            $open = $repo->findOpenDeletionRequest($accountId);
            $created = false;
            if ($open === null) {
                $repo->createDeletionRequest($accountId);
                $open = $repo->findOpenDeletionRequest($accountId);
                $created = true;
            }
            $status = (string)($open['status'] ?? 'new');
            (new AuditLogRepository($pdo))->record($accountId, 'DATA_DELETION_REQUEST', $accountId, [
                'status' => $status,
                'created' => $created,
            ]);
            return [
                'status' => $status,
                'deletionRequest' => $open,
            ];
        });

        $status = $result['status'];
        $message = $status === 'in_review'
            ? 'Yêu cầu xóa dữ liệu của bạn đang được Quản trị viên xem xét'
            : 'Đã tiếp nhận yêu cầu xóa dữ liệu; yêu cầu chưa được thực thi';

        return [
            'status' => $status,
            'message' => $message,
            'deletionRequest' => $result['deletionRequest'],
        ];
    }

    /**
     * @param array<string, mixed> $account
     * @return array<string, mixed>
     */
    public function exportMyData(array $account): array
    {
        $pdo = DatabaseConnection::getInstance();
        $accountId = (string)$account['id'];
        $repo = new ProfileRepository($pdo);
        $data = $repo->exportOwnedData($accountId);
        try {
            (new AuditLogRepository($pdo))->record($accountId, 'DATA_EXPORT', $accountId, [
                'scope' => 'self_service',
            ]);
        } catch (\Throwable) {
            // Fail-safe audit logging
        }
        return array_merge([
            'exportedAt' => gmdate('Y-m-d\TH:i:s.v\Z'),
            'scope' => 'Account, student profile, and deletion requests only; learning activity export not yet supported',
        ], $data);
    }
}
