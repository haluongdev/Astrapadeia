<?php

declare(strict_types=1);

namespace Scholyx\Modules\Admin\Services;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Modules\Admin\Repositories\AccountLinkRepository;
use Scholyx\Modules\Auth\Repositories\SessionRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Config\Env;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ConflictException;
use Scholyx\Shared\Security\Hash;
use Scholyx\Shared\Validation\Guards;

/**
 * InvitationService — Internal account invitations (`qtnd`, `qtv`) and admin password reset links.
 * Exact port of `backend/src/modules/admin/invitations/invitation.service.ts`.
 */
final class InvitationService
{
    public const INVITABLE_ROLES = ['qtnd', 'qtv'];
    public const LINK_PURPOSES = ['invite', 'reset'];

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function inviteInternal(string $actorId, array $body): array
    {
        $fullName = isset($body['fullName']) && is_string($body['fullName']) ? trim($body['fullName']) : '';
        $email = Guards::normalizeIdentifier($body['email'] ?? '');
        $role = $body['role'] ?? null;

        if (
            mb_strlen($fullName) < 2
            || mb_strlen($fullName) > 150
            || !Guards::isEmail($email)
            || !in_array($role, self::INVITABLE_ROLES, true)
        ) {
            throw new BadRequestException('Họ tên, email hoặc vai trò không hợp lệ');
        }

        $this->assertMailConfigured();

        return UnitOfWork::withTransaction(function (PDO $pdo) use ($actorId, $fullName, $email, $role): array {
            $repo = new AccountLinkRepository($pdo);
            if ($repo->findAccountIdByEmail($email) !== null) {
                throw new ConflictException('Email đã tồn tại. Không tạo tài khoản trùng.');
            }

            $unusableHash = Hash::hashPassword(bin2hex(random_bytes(32)));
            $id = $repo->createPendingInternalAccount($fullName, $email, $unusableHash, (string)$role);
            $link = $this->issueLink($pdo, $id, 'invite', $actorId);
            $this->sendEmail($email, 'Scholyx - Mời thiết lập tài khoản nội bộ', self::mailBody($link));
            (new AuditLogRepository($pdo))->record($actorId, 'ADMIN_ACCOUNT_INVITED', $id, ['role' => $role, 'email' => $email]);

            return [
                'ok' => true,
                'message' => 'Đã gửi liên kết thiết lập mật khẩu tới email người nhận.',
                'id' => $id,
            ];
        }, UnitOfWork::LOCK_ACCOUNT_INVITE);
    }

    /**
     * @return array<string, mixed>
     */
    public function requestReset(string $actorId, string $accountId): array
    {
        if (!ScholyxFormat::matches($accountId, ScholyxFormat::UUID)) {
            throw new BadRequestException('ID không hợp lệ');
        }

        $this->assertMailConfigured();

        return UnitOfWork::withTransaction(function (PDO $pdo) use ($actorId, $accountId): array {
            $repo = new AccountLinkRepository($pdo);
            $account = $repo->findAccountForUpdate($accountId);
            if ($account === null || empty($account['email']) || $account['status'] !== 'active') {
                throw new BadRequestException('Chỉ có thể gửi cho tài khoản đang hoạt động có email');
            }
            $link = $this->issueLink($pdo, $accountId, 'reset', $actorId);
            $this->sendEmail((string)$account['email'], 'Scholyx - Đặt lại mật khẩu', self::mailBody($link));
            (new AuditLogRepository($pdo))->record($actorId, 'ADMIN_ACCOUNT_RESET_LINK_SENT', $accountId);

            return [
                'ok' => true,
                'message' => 'Đã gửi liên kết đặt lại mật khẩu tới email tài khoản.',
            ];
        });
    }

    /**
     * @param array<string, mixed> $body
     * @return array{ok: bool, message: string}
     */
    public function consumeLink(array $body): array
    {
        $token = isset($body['token']) && is_string($body['token']) ? $body['token'] : '';
        $purpose = isset($body['purpose']) && is_string($body['purpose']) ? $body['purpose'] : '';
        $password = $body['password'] ?? null;
        $agreeTerms = ($body['agreeTerms'] ?? null) === true;
        $agreePrivacy = ($body['agreePrivacy'] ?? null) === true;

        $minPwdLen = 8;
        try {
            $cfgStmt = DatabaseConnection::getInstance()->prepare(
                "SELECT value FROM system_settings WHERE key = 'minimum_password_length' LIMIT 1"
            );
            $cfgStmt->execute();
            $cfgRow = $cfgStmt->fetch(PDO::FETCH_ASSOC);
            if ($cfgRow) {
                $configured = DatabaseConnection::decodeJson($cfgRow['value'], 8);
                if (is_numeric($configured)) {
                    $minPwdLen = max(8, min(128, (int)$configured));
                }
            }
        } catch (\Throwable) {
            $minPwdLen = 8;
        }

        if (
            !ScholyxFormat::matches($token, ScholyxFormat::HEX_TOKEN)
            || !in_array($purpose, self::LINK_PURPOSES, true)
            || !is_string($password)
            || strlen($password) < 8
            || strlen($password) > 1024
        ) {
            throw new BadRequestException('Liên kết hoặc mật khẩu không hợp lệ');
        }
        if (strlen($password) < $minPwdLen) {
            throw new BadRequestException("Mật khẩu phải có ít nhất {$minPwdLen} ký tự");
        }
        if ($purpose === 'invite' && (!$agreeTerms || !$agreePrivacy)) {
            throw new BadRequestException('Cần đồng ý điều khoản và chính sách quyền riêng tư');
        }

        $tokenHash = Hash::sha256($token);

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($tokenHash, $purpose, $password): array {
            $repo = new AccountLinkRepository($pdo);
            $row = $repo->findUsableForUpdate($tokenHash, $purpose);

            if (
                $row === null
                || ($purpose === 'invite' && $row['status'] !== 'pending')
                || ($purpose === 'reset' && $row['status'] !== 'active')
            ) {
                throw new BadRequestException('Liên kết không hợp lệ, đã dùng hoặc hết hạn');
            }

            $passwordHash = Hash::hashPassword($password);
            $accountId = (string)$row['account_id'];

            if ($purpose === 'invite') {
                $repo->acceptInvite($accountId, $passwordHash);
            } else {
                $repo->completeReset($accountId, $passwordHash);
            }

            $repo->markAllUsed($accountId);
            (new SessionRepository($pdo))->revokeAllForAccount($accountId);
            (new AuditLogRepository($pdo))->record(
                $accountId,
                $purpose === 'invite' ? 'ADMIN_ACCOUNT_INVITE_ACCEPTED' : 'ADMIN_ACCOUNT_EMAIL_RESET_COMPLETED',
                $accountId
            );

            return [
                'ok' => true,
                'message' => 'Mật khẩu đã được thiết lập. Bạn có thể đăng nhập.',
            ];
        });
    }

    private function issueLink(PDO $pdo, string $accountId, string $purpose, string $actorId): string
    {
        $token = Hash::generateRandomToken(32);
        (new AccountLinkRepository($pdo))->issue($accountId, $purpose, Hash::sha256($token), $actorId);
        $base = rtrim(Env::frontendOrigin(), '/');
        $hash = http_build_query(['token' => $token, 'purpose' => $purpose]);
        return "{$base}/admin-password.html#{$hash}";
    }

    private function assertMailConfigured(): void
    {
        $resendKey = (string) config('services.resend.key');
        $mailFrom = (string) config('services.resend.from');
        if ($resendKey === '' || $mailFrom === '') {
            throw new BadRequestException('Chưa cấu hình dịch vụ email. Cần RESEND_API_KEY và SCHOLYX_MAIL_FROM trong backend/.env.');
        }
    }

    private function sendEmail(string $to, string $subject, string $text): void
    {
        $resendKey = (string) config('services.resend.key');
        $mailFrom = (string) config('services.resend.from');

        if (!function_exists('curl_init')) {
            throw new BadRequestException('Nhà cung cấp email từ chối gửi. Không có thay đổi tài khoản.');
        }

        $ch = curl_init('https://api.resend.com/emails');
        if ($ch === false) {
            throw new BadRequestException('Nhà cung cấp email từ chối gửi. Không có thay đổi tài khoản.');
        }

        $payload = json_encode([
            'from' => $mailFrom,
            'to' => [$to],
            'subject' => $subject,
            'text' => $text,
        ], JSON_UNESCAPED_UNICODE);

        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'Authorization: Bearer ' . $resendKey,
            ],
        ]);

        curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($status < 200 || $status >= 300) {
            throw new BadRequestException('Nhà cung cấp email từ chối gửi. Không có thay đổi tài khoản.');
        }
    }

    private static function mailBody(string $link): string
    {
        return "Scholyx\n\nMở liên kết sau để tự đặt mật khẩu (hiệu lực 30 phút, dùng một lần):\n{$link}\n\nNếu không yêu cầu, hãy bỏ qua email này.";
    }
}
