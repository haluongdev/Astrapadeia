<?php

declare(strict_types=1);

namespace Scholyx\Shared\Database;

use PDO;
use PDOException;

/** Laravel PDO access and PostgreSQL value normalization for legacy repositories. */
final class DatabaseConnection
{
    public static function getInstance(): PDO
    {
        return app(PDO::class);
    }

    public static function checkHealth(): array
    {
        $start = microtime(true);
        try {
            $pdo = self::getInstance();
            $stmt = $pdo->query('SELECT 1 AS ok, NOW() AS now');
            $row = $stmt ? $stmt->fetch(PDO::FETCH_ASSOC) : null;
            $latencyMs = (int)round((microtime(true) - $start) * 1000);
            $connected = isset($row['ok']) && (int)$row['ok'] === 1;
            return [
                'connected' => $connected,
                'timestamp' => isset($row['now']) ? self::toIso8601((string)$row['now']) : gmdate('Y-m-d\TH:i:s.v\Z'),
                'latencyMs' => $latencyMs,
            ];
        } catch (PDOException $e) {
            report($e);
            $latencyMs = (int)round((microtime(true) - $start) * 1000);
            return [
                'connected' => false,
                'latencyMs' => $latencyMs,
                'error' => 'Database connection failed',
            ];
        }
    }

    public static function toIso8601(?string $pgTimestamp): ?string
    {
        if ($pgTimestamp === null || $pgTimestamp === '') {
            return null;
        }
        try {
            $dt = new \DateTimeImmutable($pgTimestamp);
            return $dt->setTimezone(new \DateTimeZone('UTC'))->format('Y-m-d\TH:i:s.v\Z');
        } catch (\Throwable) {
            return $pgTimestamp;
        }
    }

    /**
     * Parses PostgreSQL text[] literal like "{a,b,c}" or "{}" into PHP array of strings.
     *
     * @return string[]
     */
    public static function parsePgTextArray(mixed $value): array
    {
        if (is_array($value)) {
            return array_values(array_map('strval', $value));
        }
        if (!is_string($value)) {
            return [];
        }
        $trimmed = trim($value);
        if ($trimmed === '{}' || $trimmed === '') {
            return [];
        }
        if (str_starts_with($trimmed, '{') && str_ends_with($trimmed, '}')) {
            $inner = substr($trimmed, 1, -1);
            if ($inner === '') {
                return [];
            }
            $items = str_getcsv($inner, ',', '"', '');
            return array_values(array_filter(array_map(static fn($v) => $v === null ? '' : (string)$v, $items), static fn($v) => $v !== ''));
        }
        return [$trimmed];
    }

    /**
     * Encodes PHP string[] into PostgreSQL text[] literal "{...}".
     *
     * @param array<int, mixed> $items
     */
    public static function toPgTextArray(array $items): string
    {
        if (count($items) === 0) {
            return '{}';
        }
        $escaped = array_map(static function ($item): string {
            $s = (string)$item;
            $s = str_replace(['\\', '"'], ['\\\\', '\\"'], $s);
            return '"' . $s . '"';
        }, $items);
        return '{' . implode(',', $escaped) . '}';
    }

    /**
     * Decodes a JSON/JSONB column returned by PDO into an associative array or scalar.
     */
    public static function decodeJson(mixed $value, mixed $default = []): mixed
    {
        if ($value === null) {
            return $default;
        }
        if (is_array($value) || is_object($value)) {
            return $value;
        }
        if (is_string($value)) {
            $decoded = json_decode($value, true);
            if (json_last_error() === JSON_ERROR_NONE) {
                return $decoded;
            }
        }
        return $default;
    }

    /**
     * Checks if a PDOException is a PostgreSQL UNIQUE violation (SQLSTATE 23505).
     */
    public static function isUniqueViolation(\Throwable $e): bool
    {
        if ($e instanceof PDOException) {
            return (string)$e->getCode() === '23505' || ($e->errorInfo[0] ?? '') === '23505';
        }
        return false;
    }
}
