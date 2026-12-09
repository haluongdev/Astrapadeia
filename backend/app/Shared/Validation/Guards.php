<?php

declare(strict_types=1);

namespace Scholyx\Shared\Validation;

/**
 * Scholyx-specific predicates and normalization not replaced by equivalent Laravel rules.
 */
final class Guards
{
    public static function isGrade(mixed $value): bool
    {
        if (!is_int($value) && !is_numeric($value)) {
            return false;
        }
        $n = (int)$value;
        return (string)$n === (string)$value && in_array($n, [10, 11, 12], true);
    }

    public static function isIsoDate(mixed $value): bool
    {
        if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
            return false;
        }
        $parts = explode('-', $value);
        return checkdate((int)$parts[1], (int)$parts[2], (int)$parts[0]);
    }

    public static function isEmail(mixed $value): bool
    {
        return is_string($value)
            && strlen($value) >= 3
            && strlen($value) <= 254
            && filter_var($value, FILTER_VALIDATE_EMAIL) !== false;
    }

    public static function normalizeIdentifier(mixed $value): string
    {
        if (!is_string($value)) {
            return '';
        }
        return strtolower(trim($value));
    }

    public static function optionalString(mixed $value, int $maxLength = 200): string
    {
        if (!is_string($value)) {
            return '';
        }
        $trimmed = trim($value);
        if (mb_strlen($trimmed) > $maxLength) {
            return mb_substr($trimmed, 0, $maxLength);
        }
        return $trimmed;
    }

    public static function isPlainObject(mixed $value): bool
    {
        return is_array($value) && !array_is_list($value);
    }

    public static function isReason(mixed $value, int $min = 5, int $max = 500): bool
    {
        if (!is_string($value)) {
            return false;
        }
        $len = mb_strlen(trim($value));
        return $len >= $min && $len <= $max;
    }

    public static function isIntegerInRange(mixed $value, int $min, int $max): bool
    {
        return is_int($value) && $value >= $min && $value <= $max;
    }

    /**
     * @param array{defaultLimit?: int, maxLimit?: int} $options
     * @return array{page: int, limit: int, offset: int}
     */
    public static function parsePagination(mixed $rawPage, mixed $rawLimit, array $options = []): array
    {
        $defaultLimit = $options['defaultLimit'] ?? 20;
        $maxLimit = $options['maxLimit'] ?? 100;

        $page = is_numeric($rawPage) ? max(1, (int)$rawPage) : 1;
        $limit = is_numeric($rawLimit) ? max(1, min($maxLimit, (int)$rawLimit)) : $defaultLimit;
        $offset = ($page - 1) * $limit;

        return [
            'page' => $page,
            'limit' => $limit,
            'offset' => $offset,
        ];
    }
}
