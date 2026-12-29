<?php

declare(strict_types=1);

namespace Scholyx\Modules\Admin\Services;

use App\Validation\ScholyxFormat;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use PDO;
use Scholyx\Modules\Admin\Repositories\AccountLinkRepository;
use Scholyx\Modules\Auth\Repositories\SessionRepository;
use Scholyx\Modules\System\Repositories\SystemRepository;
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
 *
 * Nguyên tắc an toàn:
 * - Pha 1 (DB Transaction ngắn): tạo tài khoản / token & ghi audit_logs rồi đóng transaction ngay,
 *   tuyệt đối KHÔNG giữ PostgreSQL Advisory Lock trong lúc chờ gửi email HTTP/SMTP.
 * - Pha 2 (Ngoài Transaction): gửi email theo chuỗi Resend -> SMTP -> local_preview an toàn (giống OtpMailSender),
 *   không bao giờ ghi cleartext token/link vào log hay làm rò rỉ link mời ra response ở production.
 * - `consumeLink()` đọc `minimum_password_length` động từ `system_settings`.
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

        // Pha 1 (Transaction ngắn): tạo tài khoản pending, cấp token và ghi Audit Log rồi nhả Advisory Lock ngay
        $issued = UnitOfWork::withTransaction(function (PDO $pdo) use ($actorId, $fullName, $email, $role): array {
            $repo = new AccountLinkRepository($pdo);
            if ($repo->findAccountIdByEmail($email) !== null) {
                throw new ConflictException('Email đã tồn tại. Không tạo tài khoản trùng.');
            }

            $unusableHash = Hash::hashPassword(bin2hex(random_bytes(32)));
            $id = $repo->createPendingInternalAccount($fullName, $email, $unusableHash, (string)$role);
            $link = $this->issueLink($pdo, $id, 'invite', $actorId);
            (new AuditLogRepository($pdo))->record($actorId, 'ADMIN_ACCOUNT_INVITED', $id, [
                'role' => $role,
                'email' => $email,
            ]);

            return ['id' => $id, 'link' => $link];
        }, UnitOfWork::LOCK_ACCOUNT_INVITE);

        // Pha 2 (NGOÀI DB Transaction): gửi email với fallback Resend -> SMTP -> local_preview an toàn
        $delivery = $this->deliverLinkEmail(
            $email,
            $fullName,
            'Astrapeidia - Mời thiết lập tài khoản nội bộ',
            self::mailBody($issued['link']),
            self::mailHtmlBody($fullName, $issued['link'], 'invite'),
            'invite'
        );

        return [
            'ok' => true,
            'id' => $issued['id'],
            'deliveryMode' => $delivery['deliveryMode'],
            'message' => $delivery['message'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function requestReset(string $actorId, string $accountId): array
    {
        if (!ScholyxFormat::matches($accountId, ScholyxFormat::UUID)) {
            throw new BadRequestException('ID không hợp lệ');
        }

        // Pha 1 (Transaction ngắn): khóa bản ghi tài khoản, phát hành link reset và ghi Audit Log
        $issued = UnitOfWork::withTransaction(function (PDO $pdo) use ($actorId, $accountId): array {
            $repo = new AccountLinkRepository($pdo);
            $account = $repo->findAccountForUpdate($accountId);
            if ($account === null || empty($account['email']) || $account['status'] !== 'active') {
                throw new BadRequestException('Chỉ có thể gửi cho tài khoản đang hoạt động có email');
            }
            $link = $this->issueLink($pdo, $accountId, 'reset', $actorId);
            (new AuditLogRepository($pdo))->record($actorId, 'ADMIN_ACCOUNT_RESET_LINK_SENT', $accountId);

            return [
                'email' => (string)$account['email'],
                'fullName' => (string)($account['full_name'] ?? 'Thành viên'),
                'link' => $link,
            ];
        });

        // Pha 2 (NGOÀI DB Transaction): gửi email không giữ kết nối/lock DB
        $delivery = $this->deliverLinkEmail(
            $issued['email'],
            $issued['fullName'],
            'Astrapeidia - Đặt lại mật khẩu tài khoản',
            self::mailBody($issued['link']),
            self::mailHtmlBody($issued['fullName'], $issued['link'], 'reset'),
            'reset'
        );

        return [
            'ok' => true,
            'deliveryMode' => $delivery['deliveryMode'],
            'message' => $delivery['message'],
        ];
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

        $minPwdLen = SystemRepository::getIntSetting(
            DatabaseConnection::getInstance(),
            'minimum_password_length',
            8,
            8,
            128
        );

        if (
            !ScholyxFormat::matches($token, ScholyxFormat::HEX_TOKEN)
            || !in_array($purpose, self::LINK_PURPOSES, true)
            || !is_string($password)
            || strlen($password) > 1024
        ) {
            throw new BadRequestException('Liên kết hoặc mật khẩu không hợp lệ');
        }
        if (strlen($password) < $minPwdLen) {
            throw new BadRequestException("Mật khẩu phải có tối thiểu {$minPwdLen} ký tự");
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

    /**
     * @return array{deliveryMode: 'resend_sent'|'smtp_sent'|'local_preview', message: string}
     */
    private function deliverLinkEmail(
        string $to,
        string $fullName,
        string $subject,
        string $plainText,
        string $htmlBody,
        string $purpose
    ): array {
        $cleanEmail = strtolower(trim($to));
        $actionLabel = $purpose === 'invite' ? 'thiết lập mật khẩu' : 'đặt lại mật khẩu';

        // 1. Ưu tiên Resend HTTP API (timeout ngắn 4s)
        $resendKey = trim((string) config('services.resend.key', ''));
        $mailFrom = trim((string) config('services.resend.from', ''));
        if ($mailFrom === '') {
            $mailFrom = 'noreply@astrapeidia.edu.vn';
        }
        if ($resendKey !== '') {
            try {
                $resp = Http::connectTimeout(2.0)
                    ->timeout(4.0)
                    ->withToken($resendKey)
                    ->post('https://api.resend.com/emails', [
                        'from' => str_contains($mailFrom, '<') ? $mailFrom : "Astrapeidia <{$mailFrom}>",
                        'to' => [$cleanEmail],
                        'subject' => $subject,
                        'text' => $plainText,
                        'html' => $htmlBody,
                    ]);
                if ($resp->successful()) {
                    return [
                        'deliveryMode' => 'resend_sent',
                        'message' => "Đã gửi liên kết {$actionLabel} tới email người nhận.",
                    ];
                }
                Log::warning('Resend admin link email returned non-2xx', [
                    'to' => self::maskEmail($cleanEmail),
                    'purpose' => $purpose,
                    'status' => $resp->status(),
                ]);
            } catch (\Throwable $e) {
                Log::warning('Resend admin link email failed', [
                    'to' => self::maskEmail($cleanEmail),
                    'purpose' => $purpose,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        // 2. Fallback Laravel SMTP nếu được cấu hình
        $mailer = trim((string) config('mail.default', 'log'));
        $smtpHost = trim((string) config('mail.mailers.smtp.host', ''));
        if ($mailer === 'smtp' && $smtpHost !== '') {
            try {
                Mail::html($htmlBody, static function ($message) use ($cleanEmail, $subject): void {
                    $message->to($cleanEmail)->subject($subject);
                });
                return [
                    'deliveryMode' => 'smtp_sent',
                    'message' => "Đã gửi liên kết {$actionLabel} qua SMTP tới email người nhận.",
                ];
            } catch (\Throwable $e) {
                Log::warning('SMTP admin link email failed', [
                    'to' => self::maskEmail($cleanEmail),
                    'purpose' => $purpose,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        // 3. Chế độ local_preview an toàn (tuyệt đối KHÔNG log cleartext token/link, KHÔNG trả link ở response)
        Log::info('[Astrapeidia Admin Link Mail Local Preview]', [
            'to' => self::maskEmail($cleanEmail),
            'recipientName' => $fullName,
            'purpose' => $purpose,
            'deliveryMode' => 'local_preview',
        ]);

        if (Env::isProduction()) {
            return [
                'deliveryMode' => 'local_preview',
                'message' => "Đã tạo liên kết {$actionLabel} trên hệ thống nhưng dịch vụ gửi email chưa khả dụng; vui lòng kiểm tra cấu hình Resend/SMTP.",
            ];
        }

        return [
            'deliveryMode' => 'local_preview',
            'message' => "Đã tạo liên kết {$actionLabel} cho {$cleanEmail} (chế độ thử nghiệm chưa cấu hình Resend/SMTP).",
        ];
    }

    private static function maskEmail(string $email): string
    {
        $parts = explode('@', $email, 2);
        if (count($parts) !== 2) {
            return '***';
        }
        $local = $parts[0];
        $visible = mb_substr($local, 0, min(2, mb_strlen($local)));
        return $visible . '***@' . $parts[1];
    }

    private static function mailBody(string $link): string
    {
        return "Astrapeidia\n\nMở liên kết sau để tự đặt mật khẩu (hiệu lực 30 phút, dùng một lần):\n{$link}\n\nNếu không yêu cầu, hãy bỏ qua email này.";
    }

    private static function mailHtmlBody(string $fullName, string $link, string $purpose): string
    {
        $safeName = trim($fullName) !== '' ? trim($fullName) : 'Thành viên';
        $title = $purpose === 'invite'
            ? 'Mời thiết lập tài khoản nội bộ Astrapeidia'
            : 'Đặt lại mật khẩu tài khoản Astrapeidia';
        $cta = $purpose === 'invite' ? 'Thiết lập mật khẩu ngay' : 'Đặt lại mật khẩu';

        return sprintf(
            '<div style="font-family:Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">'
            . '<h2 style="color:#4f46e5;margin:0 0 12px;">%s</h2>'
            . '<p>Xin chào <strong>%s</strong>,</p>'
            . '<p>Nhấn vào liên kết bên dưới để hoàn tất đặt mật khẩu (hiệu lực <strong>30 phút</strong>, dùng một lần):</p>'
            . '<p style="margin:18px 0;"><a href="%s" style="display:inline-block;padding:12px 20px;background:#4f46e5;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">%s</a></p>'
            . '<p style="color:#475569;font-size:12px;">Nếu bạn không yêu cầu thao tác này, vui lòng bỏ qua email.</p>'
            . '</div>',
            e($title),
            e($safeName),
            e($link),
            e($cta)
        );
    }
}
