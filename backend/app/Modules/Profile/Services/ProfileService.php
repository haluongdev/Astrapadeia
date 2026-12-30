<?php

declare(strict_types=1);

namespace Scholyx\Modules\Profile\Services;

use PDO;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Modules\Auth\Repositories\SessionRepository;
use Scholyx\Modules\Profile\Repositories\ProfileRepository;
use Scholyx\Modules\Profile\Validators\ProfileValidator;
use Scholyx\Modules\System\Repositories\SystemRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Security\Hash;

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
     * @return array{profile: array<string, mixed>|null, user?: array<string, mixed>}
     */
    public function updateProfile(array $account, mixed $body): array
    {
        $patch = ProfileValidator::validateUpdate($body);
        $accountId = (string)$account['id'];

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($account, $accountId, $patch): array {
            $repo = new ProfileRepository($pdo);
            $prevProfile = $repo->findByAccount($accountId);
            if ($patch['touchesAccount']) {
                $repo->updateAccountBasics($accountId, $patch['grade'], $patch['fullName']);
            }
            $profile = $repo->upsertStudentProfile(array_merge(['accountId' => $accountId], $patch));
            if ($profile === null) {
                $isBasicAccountOnlyUpdate =
                    $patch['fullName'] !== null
                    && $patch['grade'] === null
                    && $patch['school'] === null
                    && $patch['province'] === null
                    && $patch['selectedSubjects'] === null
                    && $patch['targetScoresJson'] === null
                    && $patch['targetExamDate'] === null
                    && $patch['aiPersonalization'] === null
                    && $patch['className'] === null
                    && $patch['avatarDataUrl'] === null;
                if ($isBasicAccountOnlyUpdate) {
                    (new AuditLogRepository($pdo))->record($accountId, 'PROFILE_UPDATE', $accountId, [
                        'touchesAccount' => true,
                        'aiPersonalizationChanged' => false,
                    ]);
                    $updatedAccount = array_merge($account, ['full_name' => $patch['fullName']]);
                    return [
                        'profile' => null,
                        'user' => self::publicUser($pdo, $updatedAccount),
                    ];
                }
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
     * Đổi mật khẩu cho người dùng đang đăng nhập (áp dụng `minimum_password_length` động,
     * xác thực mật khẩu hiện tại, thu hồi các phiên thiết bị khác và ghi `audit_logs`).
     *
     * @param array<string, mixed> $account
     * @return array{ok: bool, message: string, revokedOtherSessions: int}
     */
    public function changePassword(array $account, mixed $rawBody): array
    {
        $body = is_array($rawBody) ? $rawBody : [];
        $currentPassword = $body['currentPassword'] ?? null;
        $newPassword = $body['newPassword'] ?? null;

        $pdo = DatabaseConnection::getInstance();
        $minPwdLen = SystemRepository::getIntSetting($pdo, 'minimum_password_length', 8, 8, 128);

        if (
            !is_string($currentPassword)
            || $currentPassword === ''
            || strlen($currentPassword) > 1024
            || !is_string($newPassword)
            || strlen($newPassword) > 1024
        ) {
            throw new BadRequestException('Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới hợp lệ');
        }
        if (strlen($newPassword) < $minPwdLen) {
            throw new BadRequestException("Mật khẩu mới phải có tối thiểu {$minPwdLen} ký tự");
        }
        if ($newPassword === $currentPassword) {
            throw new BadRequestException('Mật khẩu mới phải khác mật khẩu hiện tại');
        }

        $accountId = (string)($account['id'] ?? '');
        $currentSid = isset($account['sid']) && is_string($account['sid']) ? $account['sid'] : null;

        $result = UnitOfWork::withTransaction(static function (PDO $txPdo) use ($accountId, $currentSid, $currentPassword, $newPassword): array|BadRequestException {
            $accounts = new AccountRepository($txPdo);
            $row = $accounts->findByIdForUpdate($accountId);
            if ($row === null || (string)($row['status'] ?? '') !== 'active') {
                throw new BadRequestException('Tài khoản không hợp lệ hoặc không còn hoạt động');
            }

            if (!Hash::verifyPassword((string)($row['password_hash'] ?? ''), $currentPassword)) {
                (new AuditLogRepository($txPdo))->record($accountId, 'PASSWORD_CHANGE_FAILED', $accountId, [
                    'reason' => 'invalid_current_password',
                ]);
                return new BadRequestException('Mật khẩu hiện tại không chính xác', 'INVALID_CURRENT_PASSWORD');
            }

            $newHash = Hash::hashPassword($newPassword);
            $accounts->resetPassword($accountId, $newHash);
            $revokedOthers = (new SessionRepository($txPdo))->revokeOtherSessionsForAccount($accountId, $currentSid);
            (new AuditLogRepository($txPdo))->record($accountId, 'PASSWORD_CHANGE_SUCCESS', $accountId, [
                'revokedOtherSessions' => $revokedOthers,
            ]);

            return [
                'ok' => true,
                'message' => 'Đổi mật khẩu thành công',
                'revokedOtherSessions' => $revokedOthers,
            ];
        });

        if ($result instanceof BadRequestException) {
            throw $result;
        }
        return $result;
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
            'scope' => 'Account, profile, deletion requests, lesson progress, attempts, and mistake notebook',
        ], $data);
    }
}
