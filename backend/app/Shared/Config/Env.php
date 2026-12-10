<?php

declare(strict_types=1);

namespace Scholyx\Shared\Config;

/**
 * Compatibility for application diagnostics, signed data and legacy AI settings.
 * Compatible with `backend/.env` and process environment variables on Windows (XAMPP/Laragon) and Linux.
 */
final class Env
{
    /** Compatibility lookup backed only by Laravel's loaded configuration. */
    public static function get(string $key, ?string $default = null): ?string
    {
        $value = config('scholyx.legacy.' . $key);
        return is_bool($value) ? ($value ? 'true' : 'false') : (is_scalar($value) ? (string) $value : $default);
    }

    public static function appEnv(): string
    {
        return self::get('APP_ENV', self::get('NODE_ENV', 'local')) ?? 'local';
    }

    public static function isProduction(): bool
    {
        return self::appEnv() === 'production';
    }

    public static function isDevelopment(): bool
    {
        return in_array(self::appEnv(), ['development', 'local', 'dev', 'testing'], true);
    }

    public static function isDemoMode(): bool
    {
        $val = strtolower((string)self::get('DEMO_MODE', 'false'));
        return in_array($val, ['1', 'true', 'yes'], true);
    }

    public static function frontendOrigin(): string
    {
        return (string) config('scholyx.frontend_origin');
    }

    /**
     * @return string[]
     */
    public static function corsAllowedOrigins(): array
    {
        return config('cors.allowed_origins', []);
    }

    public static function otpSecret(): string
    {
        $secret = self::get('OTP_SECRET', self::get('SESSION_SECRET', '')) ?? '';
        if ($secret === '' && self::isDevelopment()) {
            return 'scholyx-local-dev-otp-hmac-key-do-not-use-in-production-2026';
        }
        return $secret;
    }

    /**
     * Checks required PHP extensions and environment variables for XAMPP/Laragon local deployment.
     *
     * @return array{
     *   valid: bool,
     *   phpVersion: string,
     *   extensions: array<string, bool>,
     *   missingExtensions: string[],
     *   configErrors: string[]
     * }
     */
    public static function validateEnvironment(): array
    {

        $requiredExtensions = [
            'pdo',
            'pdo_pgsql',
            'pgsql',
            'mbstring',
            'openssl',
            'json',
            'fileinfo',
            'curl',
        ];

        $extStatus = [];
        $missingExt = [];
        foreach ($requiredExtensions as $ext) {
            $loaded = extension_loaded($ext);
            $extStatus[$ext] = $loaded;
            if (!$loaded && in_array($ext, ['pdo', 'pdo_pgsql', 'mbstring', 'openssl', 'json'], true)) {
                $missingExt[] = $ext;
            }
        }

        $configErrors = [];
        $dbUrl = self::get('DATABASE_URL', '');
        $dbHost = self::get('DB_HOST', '');
        $dbName = self::get('DB_DATABASE', '');
        $dbUser = self::get('DB_USERNAME', '');

        if ($dbUrl === '' || $dbUrl === null) {
            if ($dbHost === '' || $dbHost === null) {
                $configErrors[] = 'Thiếu cấu hình DB_HOST trong file backend/.env';
            }
            if ($dbName === '' || $dbName === null) {
                $configErrors[] = 'Thiếu cấu hình DB_DATABASE trong file backend/.env';
            }
            if ($dbUser === '' || $dbUser === null) {
                $configErrors[] = 'Thiếu cấu hình DB_USERNAME trong file backend/.env';
            }
        }

        if (self::isProduction()) {
            $sessionSecret = self::get('SESSION_SECRET', '');
            $otpSecret = self::get('OTP_SECRET', '');
            if ($sessionSecret === null || strlen($sessionSecret) < 32) {
                $configErrors[] = 'Thiếu hoặc SESSION_SECRET quá ngắn (< 32 ký tự) trong môi trường production';
            }
            if ($otpSecret === null || strlen($otpSecret) < 32) {
                $configErrors[] = 'Thiếu hoặc OTP_SECRET quá ngắn (< 32 ký tự) trong môi trường production';
            }
        }

        return [
            'valid' => count($missingExt) === 0 && count($configErrors) === 0,
            'phpVersion' => PHP_VERSION,
            'extensions' => $extStatus,
            'missingExtensions' => $missingExt,
            'configErrors' => $configErrors,
        ];
    }
}
