<?php

declare(strict_types=1);

namespace App\Validation;

use Illuminate\Support\Facades\Validator;

/** Laravel rule sets that preserve Scholyx's historical input formats. */
final class ScholyxFormat
{
    public const UUID = ['bail', 'required', 'string', 'regex:/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i'];
    public const ROLE_ID = ['bail', 'required', 'string', 'regex:/^[a-z0-9_-]{2,40}$/'];
    public const CMS_ID = ['bail', 'required', 'string', 'regex:/^[A-Za-z0-9_-]{1,120}$/'];
    public const HEX_TOKEN = ['bail', 'required', 'string', 'regex:/^[0-9a-f]{64}$/i'];
    public const OTP = ['bail', 'required', 'string', 'regex:/^[0-9]{6}$/'];

    public static function matches(mixed $value, array $rules): bool
    {
        return Validator::make(['value' => $value], ['value' => $rules])->passes();
    }

    public static function isOtpCode(mixed $value): bool
    {
        // Normalize only for the predicate. The caller still receives the original code.
        return (is_string($value) || is_int($value)) && self::matches((string) $value, self::OTP);
    }

    public static function isNonEmptyString(mixed $value, int $max): bool
    {
        return self::matches($value, ['bail', 'required', 'string', 'max:' . $max]);
    }
}
