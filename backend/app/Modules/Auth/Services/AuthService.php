<?php

declare(strict_types=1);

namespace Scholyx\Modules\Auth\Services;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Modules\Admin\Repositories\RbacRepository;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Modules\Auth\Repositories\OneTimeCodeRepository;
use Scholyx\Modules\Auth\Repositories\SessionRepository;
use Scholyx\Modules\System\Repositories\SystemRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Config\Env;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ConflictException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\UnauthorizedException;
use Scholyx\Shared\Security\Hash;
use Scholyx\Shared\Validation\Guards;

/**
 * AuthService — Registration, OTP activation, Login, Session Me, Logout, and Password Reset.
 * Exact port of `backend/src/modules/auth/services/auth.service.ts` and `otp.service.ts`.
 */
final class AuthService
{
    public const RESET_REQUEST_MESSAGE = 'Nếu tài khoản hợp lệ, hướng dẫn đặt lại mật khẩu đã được xử lý';
    public const RESEND_OTP_MESSAGE = 'Nếu tài khoản hợp lệ và đang chờ xác thực, mã OTP mới đã được gửi';

    /** @var array<string, array{code: string, expiresAt: int}> */
    private static array $devOtpInbox = [];

    public static function putDevOtp(string $accountId, string $code): void
    {
        if (!Env::isDevelopment()) {
            return;
        }
        self::$devOtpInbox[$accountId] = [
            'code' => $code,
            'expiresAt' => time() + OneTimeCodeRepository::OTP_TTL_MINUTES * 60,
        ];
    }

    public static function takeDevOtp(string $accountId): ?string
    {
        if (!Env::isDevelopment() || !isset(self::$devOtpInbox[$accountId])) {
            return null;
        }
        $entry = self::$devOtpInbox[$accountId];
        if (time() >= $entry['expiresAt']) {
            unset(self::$devOtpInbox[$accountId]);
            return null;
        }
        return $entry['code'];
    }

    /**
     * @param array<string, mixed> $account
     * @return array<string, mixed>
     */
    public function publicAccountWithRole(array $account): array
    {
        $pdo = DatabaseConnection::getInstance();
        $accountId = (string)$account['id'];
        $rbacRepo = new RbacRepository($pdo);
        $allRoles = $rbacRepo->accountRoles($accountId);
        $permissions = $rbacRepo->effectivePermissions($accountId);
        $role = in_array('qtv', $allRoles, true)
            ? 'qtv'
            : (in_array('qtnd', $allRoles, true) ? 'qtnd' : 'student');
        $vip = \Scholyx\Modules\Billing\Services\VipEntitlementService::userVipSummary($pdo, $accountId, $role);

        return [
            'id' => $account['id'],
            'fullName' => $account['full_name'],
            'email' => $account['email'] ?? null,
            'phone' => $account['phone'] ?? null,
            'grade' => isset($account['grade']) && $account['grade'] !== null ? (int)$account['grade'] : null,
            'status' => $account['status'],
            'role' => $role,
            'roles' => $allRoles,
            'permissions' => $permissions,
            'vipTier' => $vip['vipTier'],
            'vipExpiresAt' => $vip['vipExpiresAt'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function getSystemSettings(PDO $pdo, array $keys): array
    {
        try {
            $pgArr = DatabaseConnection::toPgTextArray($keys);
            $stmt = $pdo->prepare('SELECT key, value FROM system_settings WHERE key = ANY(CAST(:keys AS text[]))');
            $stmt->execute([':keys' => $pgArr]);
            $map = [];
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $r) {
                $map[(string)$r['key']] = DatabaseConnection::decodeJson($r['value'], $r['value']);
            }
            return $map;
        } catch (\Throwable) {
            return [];
        }
    }

    public function issueOtp(PDO $pdo, string $accountId, string $purpose, bool $enforceCooldown = false): string
    {
        $repo = new OneTimeCodeRepository($pdo);
        $rate = $repo->checkIssueRateLimit($accountId, $purpose);

        if (
            $enforceCooldown
            && $rate['secondsSinceLastIssue'] !== null
            && $rate['secondsSinceLastIssue'] < OneTimeCodeRepository::OTP_RESEND_COOLDOWN_SECONDS
        ) {
            $wait = max(1, OneTimeCodeRepository::OTP_RESEND_COOLDOWN_SECONDS - $rate['secondsSinceLastIssue']);
            throw new BadRequestException("Vui lòng đợi {$wait} giây trước khi yêu cầu gửi lại mã OTP");
        }
        if ($rate['recentCount'] >= OneTimeCodeRepository::OTP_MAX_ISSUES_PER_WINDOW) {
            $max = OneTimeCodeRepository::OTP_MAX_ISSUES_PER_WINDOW;
            $win = OneTimeCodeRepository::OTP_RATE_WINDOW_MINUTES;
            throw new BadRequestException("Đã vượt quá giới hạn gửi mã OTP ({$max} lần/{$win} phút). Vui lòng thử lại sau.");
        }

        $code = Hash::generateNumericOtp(6);
        $codeHash = Hash::hmacSha256($code);
        $repo->issue($accountId, $purpose, $codeHash);

        if (Env::isDevelopment()) {
            self::putDevOtp($accountId, $code);
        }

        return $code;
    }

    /**
     * @return array{valid: bool, row: array<string, mixed>|null, expiredOrMissing: bool}
     */
    public function verifyOtpForEmail(
        PDO $pdo,
        string $email,
        string $purpose,
        string $candidateCode,
        string $requiredAccountStatus
    ): array {
        $repo = new OneTimeCodeRepository($pdo);
        $row = $repo->latestOpenForEmailForUpdate($email, $purpose);

        if (!OneTimeCodeRepository::isCodeUsable($row, $requiredAccountStatus)) {
            return ['valid' => false, 'row' => $row, 'expiredOrMissing' => true];
        }

        $expectedHash = (string)$row['token_hash'];
        $candidateHash = Hash::hmacSha256($candidateCode);

        if (!Hash::safeCompare($expectedHash, $candidateHash)) {
            $repo->registerFailedAttempt((string)$row['id']);
            return ['valid' => false, 'row' => $row, 'expiredOrMissing' => false];
        }

        $repo->consume((string)$row['id']);
        $repo->consumeAllOpen((string)$row['account_id'], $purpose);
        return ['valid' => true, 'row' => $row, 'expiredOrMissing' => false];
    }

    /**
     * Trả cấu hình runtime công khai (không cần đăng nhập, không gây 401 cho Guest)
     * để đồng bộ ngay `registration_enabled`, `minimum_password_length`, `session_idle_minutes`,
     * `vip_sales_enabled`, `ai_enabled` và 4 hạn mức động từ `#29` (kể cả khi `visibilitychange`).
     *
     * @return array{
     *   registrationEnabled: bool,
     *   minPasswordLength: int,
     *   sessionIdleMinutes: int,
     *   vipSalesEnabled: bool,
     *   aiEnabled: bool,
     *   limits: array{
     *     freePracticeDailyLimit: int,
     *     freeMistakeBookLimit: int,
     *     freeAiDailyLimit: int,
     *     vipAiDailyLimit: int
     *   }
     * }
     */
    public function getPublicConfig(): array
    {
        $pdo = DatabaseConnection::getInstance();
        return [
            'registrationEnabled' => SystemRepository::getBoolSetting($pdo, 'registration_enabled', true),
            'minPasswordLength' => SystemRepository::getIntSetting($pdo, 'minimum_password_length', 8, 8, 128),
            'sessionIdleMinutes' => SystemRepository::getIntSetting($pdo, 'session_idle_minutes', SessionRepository::DEFAULT_SESSION_IDLE_MINUTES, 5, 240),
            'vipSalesEnabled' => SystemRepository::getBoolSetting($pdo, 'vip_sales_enabled', true),
            'aiEnabled' => SystemRepository::getBoolSetting($pdo, 'ai_enabled', true),
            'limits' => SystemRepository::getDynamicLimits($pdo),
        ];
    }

    /**
     * @param array<string, mixed> $input
     * @return array{code: string, deliveryMode: 'gmail_sent'|'local_preview', deliveryMessage: string}
     */
    public function register(array $input): array
    {
        $normalizedEmail = Guards::normalizeIdentifier($input['email'] ?? null);
        $fullName = $input['fullName'] ?? null;
        $grade = $input['grade'] ?? null;
        $password = $input['password'] ?? null;
        $agreeTerms = $input['agreeTerms'] ?? null;
        $agreePrivacy = $input['agreePrivacy'] ?? null;
        $termsVersion = $input['termsVersion'] ?? null;
        $privacyVersion = $input['privacyVersion'] ?? null;

        if (
            !is_string($fullName)
            || trim($fullName) === ''
            || !str_contains($normalizedEmail, '@')
            || !Guards::isGrade($grade)
            || !is_string($password)
            || strlen($password) > 1024
            || $agreeTerms !== true
            || $agreePrivacy !== true
            || empty($termsVersion)
            || empty($privacyVersion)
        ) {
            throw new BadRequestException('Thông tin đăng ký không hợp lệ hoặc thiếu thỏa thuận');
        }

        $pdo = DatabaseConnection::getInstance();
        if (!SystemRepository::getBoolSetting($pdo, 'registration_enabled', true)) {
            throw new ForbiddenException('Hệ thống đang tạm dừng đăng ký mới', 'REGISTRATION_DISABLED');
        }
        $minPwdLen = SystemRepository::getIntSetting($pdo, 'minimum_password_length', 8, 8, 128);
        if (strlen($password) < $minPwdLen) {
            throw new BadRequestException("Mật khẩu phải có tối thiểu {$minPwdLen} ký tự");
        }

        try {
            $code = UnitOfWork::withTransaction(function (PDO $txPdo) use (
                $fullName,
                $normalizedEmail,
                $grade,
                $password,
                $termsVersion,
                $privacyVersion
            ): string {
                $passwordHash = Hash::hashPassword($password);
                $accountId = (new AccountRepository($txPdo))->createStudent([
                    'fullName' => trim($fullName),
                    'email' => $normalizedEmail,
                    'grade' => (int)$grade,
                    'passwordHash' => $passwordHash,
                    'termsVersion' => (string)$termsVersion,
                    'privacyVersion' => (string)$privacyVersion,
                ]);
                $issuedCode = $this->issueOtp($txPdo, $accountId, 'activate');
                (new AuditLogRepository($txPdo))->record($accountId, 'REGISTER_PENDING', $accountId);
                return $issuedCode;
            });
        } catch (\Throwable $e) {
            if (DatabaseConnection::isUniqueViolation($e)) {
                throw new ConflictException('Email đã được sử dụng trong hệ thống');
            }
            throw $e;
        }

        $delivery = OtpMailSender::send($normalizedEmail, trim($fullName), $code, 'activate');

        return [
            'code' => $code,
            'deliveryMode' => $delivery['deliveryMode'],
            'deliveryMessage' => $delivery['message'],
        ];
    }

    /**
     * @return array{code: string, deliveryMode: 'gmail_sent'|'local_preview', deliveryMessage: string}|null
     */
    public function resendOtp(mixed $rawEmail, mixed $rawPurpose = null): ?array
    {
        $email = Guards::normalizeIdentifier($rawEmail);
        $purpose = $rawPurpose === 'reset' ? 'reset' : 'activate';
        if ($email === '' || strlen($email) > 254 || !str_contains($email, '@')) {
            throw new BadRequestException('Địa chỉ email không hợp lệ');
        }

        $issued = UnitOfWork::withTransaction(function (PDO $pdo) use ($email, $purpose): ?string {
            $accounts = new AccountRepository($pdo);
            $accountId = $purpose === 'activate'
                ? $accounts->findPendingIdByEmail($email)
                : $accounts->findActiveIdByEmailForUpdate($email);
            if ($accountId === null) {
                return null;
            }
            $code = $this->issueOtp($pdo, $accountId, $purpose, true);
            (new AuditLogRepository($pdo))->record($accountId, 'OTP_RESEND_REQUESTED', $accountId, ['purpose' => $purpose]);
            return $code;
        });

        if ($issued === null) {
            return null;
        }

        $delivery = OtpMailSender::send($email, 'Học sinh', $issued, $purpose);
        return [
            'code' => $issued,
            'deliveryMode' => $delivery['deliveryMode'],
            'deliveryMessage' => $delivery['message'],
        ];
    }

    public function activate(mixed $rawEmail, mixed $rawCode): void
    {
        $email = Guards::normalizeIdentifier($rawEmail);
        $code = (string)($rawCode ?? '');
        if ($email === '' || !ScholyxFormat::isOtpCode($code)) {
            throw new BadRequestException('Mã xác thực không hợp lệ');
        }

        $rejection = UnitOfWork::withTransaction(function (PDO $pdo) use ($email, $code): ?BadRequestException {
            $verification = $this->verifyOtpForEmail($pdo, $email, 'activate', $code, 'pending');
            if (!$verification['valid']) {
                if ($verification['expiredOrMissing']) {
                    throw new BadRequestException('Mã xác thực đã hết hạn hoặc không hợp lệ');
                }
                // Persist the failed-attempt counter before surfacing the validation error.
                return new BadRequestException('Mã xác thực không chính xác hoặc đã vượt quá 5 lần thử');
            }

            $row = $verification['row'];
            $accountId = (string)$row['account_id'];
            (new AccountRepository($pdo))->activate($accountId);
            (new AuditLogRepository($pdo))->record($accountId, 'ACCOUNT_ACTIVATED', $accountId);
            return null;
        });
        if ($rejection !== null) {
            throw $rejection;
        }
    }

    /**
     * @return array{code: string, deliveryMode: 'gmail_sent'|'local_preview', deliveryMessage: string}|null
     */
    public function forgotPassword(mixed $rawEmail): ?array
    {
        $email = Guards::normalizeIdentifier($rawEmail);
        if ($email === '' || strlen($email) > 254 || !str_contains($email, '@')) {
            throw new BadRequestException('Địa chỉ email không hợp lệ');
        }

        $resetCode = UnitOfWork::withTransaction(function (PDO $pdo) use ($email): ?string {
            $accountId = (new AccountRepository($pdo))->findActiveIdByEmailForUpdate($email);
            if ($accountId === null) {
                return null;
            }
            $code = $this->issueOtp($pdo, $accountId, 'reset');
            (new AuditLogRepository($pdo))->record($accountId, 'PASSWORD_RESET_REQUESTED', $accountId);
            return $code;
        });

        if ($resetCode === null) {
            return null;
        }

        $delivery = OtpMailSender::send($email, 'Học sinh', $resetCode, 'reset');
        return [
            'code' => $resetCode,
            'deliveryMode' => $delivery['deliveryMode'],
            'deliveryMessage' => $delivery['message'],
        ];
    }

    public function resetPassword(mixed $rawEmail, mixed $rawCode, mixed $rawNewPassword): void
    {
        $email = Guards::normalizeIdentifier($rawEmail);
        $pdo = DatabaseConnection::getInstance();
        $minPwdLen = SystemRepository::getIntSetting($pdo, 'minimum_password_length', 8, 8, 128);

        if (
            $email === ''
            || strlen($email) > 254
            || !ScholyxFormat::isOtpCode($rawCode)
            || !is_string($rawNewPassword)
            || strlen($rawNewPassword) > 1024
        ) {
            throw new BadRequestException('Thông tin đặt lại mật khẩu không hợp lệ');
        }
        if (strlen($rawNewPassword) < $minPwdLen) {
            throw new BadRequestException("Mật khẩu mới phải có tối thiểu {$minPwdLen} ký tự");
        }

        $code = (string)$rawCode;
        $rejection = UnitOfWork::withTransaction(function (PDO $txPdo) use ($email, $code, $rawNewPassword): ?BadRequestException {
            $verification = $this->verifyOtpForEmail($txPdo, $email, 'reset', $code, 'active');
            if (!$verification['valid']) {
                if ($verification['expiredOrMissing']) {
                    throw new BadRequestException('Mã khôi phục đã hết hạn hoặc không hợp lệ');
                }
                // Persist the failed-attempt counter before surfacing the validation error.
                return new BadRequestException('Mã khôi phục không chính xác hoặc đã vượt quá 5 lần thử');
            }

            $row = $verification['row'];
            $accountId = (string)$row['account_id'];
            $passwordHash = Hash::hashPassword($rawNewPassword);
            (new AccountRepository($txPdo))->resetPassword($accountId, $passwordHash);
            (new SessionRepository($txPdo))->revokeAllForAccount($accountId);
            (new AuditLogRepository($txPdo))->record($accountId, 'PASSWORD_RESET_SUCCESS', $accountId);
            return null;
        });
        if ($rejection !== null) {
            throw $rejection;
        }
    }

    /**
     * @return array{token: string, user: array<string, mixed>}
     */
    public function login(mixed $rawIdentifier, mixed $password): array
    {
        $identifier = Guards::normalizeIdentifier($rawIdentifier);
        if ($identifier === '' || !is_string($password)) {
            throw new BadRequestException('Thiếu thông tin đăng nhập');
        }

        $account = UnitOfWork::withTransaction(static function (PDO $pdo) use ($identifier, $password): array|UnauthorizedException {
            $accounts = new AccountRepository($pdo);
            $found = $accounts->findByIdentifierForUpdate($identifier);
            if ($found === null) {
                throw new UnauthorizedException('Thông tin đăng nhập không chính xác');
            }

            $verified = Hash::verifyPassword((string)($found['password_hash'] ?? ''), $password);
            if (!$verified) {
                (new AuditLogRepository($pdo))->record((string)$found['id'], 'LOGIN_FAILED', (string)$found['id']);
                // Commit the failed-login audit event before returning the authentication error.
                return new UnauthorizedException('Thông tin đăng nhập không chính xác');
            }

            if ((string)$found['status'] !== 'active') {
                throw new ForbiddenException('Tài khoản chưa được kích hoạt hoặc đã bị vô hiệu hóa');
            }

            $accounts->registerSuccessfulLogin((string)$found['id']);
            return $found;
        });

        if ($account instanceof UnauthorizedException) {
            throw $account;
        }

        $token = Hash::generateRandomToken(32);
        $accountId = (string)$account['id'];

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $token): void {
            (new SessionRepository($pdo))->create($accountId, Hash::sha256($token));
            (new AuditLogRepository($pdo))->record($accountId, 'LOGIN_SUCCESS', $accountId);
        });

        return [
            'token' => $token,
            'user' => $this->publicAccountWithRole($account),
        ];
    }

    public function logout(?string $sessionId): void
    {
        if ($sessionId !== null && $sessionId !== '') {
            (new SessionRepository(DatabaseConnection::getInstance()))->revoke($sessionId);
        }
    }

    public function devOtpFor(mixed $rawEmail): ?string
    {
        $email = is_string($rawEmail) ? trim($rawEmail) : '';
        if ($email === '' || strlen($email) > 254) {
            throw new BadRequestException('Invalid email');
        }
        $accountId = (new AccountRepository(DatabaseConnection::getInstance()))->findPendingIdByEmail($email);
        if ($accountId === null) {
            return null;
        }
        return self::takeDevOtp($accountId);
    }
}
