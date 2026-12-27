<?php

declare(strict_types=1);

namespace Scholyx\Shared\Database;

use Illuminate\Support\Facades\DB;
use PDO;

/**
 * UnitOfWork — Executes transactional work with optional transaction-scoped PostgreSQL Advisory Lock
 * `pg_advisory_xact_lock(key1, key2)`.
 */
final class UnitOfWork
{
    public const LOCK_ACCOUNT_STATE = [20261027, 4001];
    public const LOCK_ACCOUNT_INVITE = [20261027, 4002];
    public const LOCK_PRACTICE_SESSION_NAMESPACE = 20261121;
    public const LOCK_EXAM_SUBMIT_NAMESPACE = 20261122;
    public const LOCK_AI_QUOTA_NAMESPACE = 20261123;

    /**
     * Exact port of TypeScript `hashUuidToInt(uuid: string): number` / `hashStringToInt(str: string): number`:
     * ```ts
     * let hash = 0;
     * for (let i = 0; i < str.length; i++) {
     *   hash = (hash * 31 + str.charCodeAt(i)) | 0;
     * }
     * return Math.abs(hash) || 1;
     * ```
     */
    public static function hashStringToInt(string $str): int
    {
        $hash = 0;
        $len = strlen($str);
        for ($i = 0; $i < $len; $i++) {
            $prod = ($hash * 31 + ord($str[$i])) & 0xFFFFFFFF;
            if ($prod >= 0x80000000) {
                $prod -= 0x100000000;
            }
            $hash = (int)$prod;
        }
        return abs($hash) ?: 1;
    }

    public static function hashUuidToInt(string $uuid): int
    {
        return self::hashStringToInt($uuid);
    }

    public static function acquireAdvisoryLock(PDO $tx, int $key1, int $key2): void
    {
        $stmt = $tx->prepare('SELECT pg_advisory_xact_lock(:k1, :k2)');
        $stmt->execute([
            ':k1' => $key1,
            ':k2' => $key2,
        ]);
    }

    /**
     * Runs `$work(PDO $pdo)` inside a PostgreSQL transaction.
     *
     * @template T
     * @param callable(PDO): T $work
     * @param array{0: int, 1: int}|null $advisoryLock
     * @return T
     */
    public static function withTransaction(callable $work, ?array $advisoryLock = null): mixed
    {
        $connection = DB::connection('pgsql');

        return $connection->transaction(static function () use ($connection, $work, $advisoryLock): mixed {
            $pdo = $connection->getPdo();
            if ($advisoryLock !== null) {
                self::acquireAdvisoryLock($pdo, $advisoryLock[0], $advisoryLock[1]);
            }
            return $work($pdo);
        });
    }
}
