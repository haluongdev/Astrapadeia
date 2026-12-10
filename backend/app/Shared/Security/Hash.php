<?php

declare(strict_types=1);

namespace Scholyx\Shared\Security;

use Scholyx\Shared\Config\Env;

/**
 * Cryptographic and hashing utilities matching `backend/src/shared/security/crypto.ts`.
 * Supports SHA-256, HMAC-SHA256, timing-safe comparison, random tokens, 6-digit OTPs, and Argon2id password verification.
 */
final class Hash
{
    public static function sha256(string $value): string
    {
        return hash('sha256', $value);
    }

    public static function hmacSha256(string $value, ?string $secret = null): string
    {
        $key = $secret ?? Env::otpSecret();
        return hash_hmac('sha256', $value, $key);
    }

    public static function safeCompare(string $a, string $b): bool
    {
        if (strlen($a) !== strlen($b)) {
            return false;
        }
        return hash_equals($a, $b);
    }

    public static function generateRandomToken(int $bytes = 32): string
    {
        return bin2hex(random_bytes($bytes));
    }

    public static function generateNumericOtp(int $digits = 6): string
    {
        $max = (int)(10 ** $digits) - 1;
        $num = random_int(0, $max);
        return str_pad((string)$num, $digits, '0', STR_PAD_LEFT);
    }

    public static function hashPassword(string $password): string
    {
        if (defined('PASSWORD_ARGON2ID')) {
            return password_hash($password, PASSWORD_ARGON2ID);
        }
        return password_hash($password, PASSWORD_BCRYPT);
    }

    public static function verifyPassword(string $hash, string $password): bool
    {
        if ($hash === '') {
            return false;
        }
        return password_verify($password, $hash);
    }

    public static function randomUnusablePasswordHash(): string
    {
        return self::hashPassword(self::generateRandomToken(32));
    }
}
