<?php

declare(strict_types=1);

namespace Scholyx\Modules\Auth\Repositories;

use PDO;

/**
 * OneTimeCodeRepository — Persistence for hashed 6-digit OTP codes (`one_time_codes`).
 * Exact port of `backend/src/modules/auth/repositories/one-time-code.repository.ts`.
 */
final class OneTimeCodeRepository
{
    public const OTP_TTL_MINUTES = 10;
    public const OTP_MAX_ATTEMPTS = 5;
    public const OTP_RESEND_COOLDOWN_SECONDS = 60;
    public const OTP_MAX_ISSUES_PER_WINDOW = 5;
    public const OTP_RATE_WINDOW_MINUTES = 15;

    public function __construct(private readonly PDO $pdo)
    {
    }

    public function issue(string $accountId, string $purpose, string $codeHash): void
    {
        $consumeStmt = $this->pdo->prepare(
            'UPDATE one_time_codes SET consumed_at = NOW()
             WHERE account_id = :acc_id AND purpose = :purpose AND consumed_at IS NULL'
        );
        $consumeStmt->execute([
            ':acc_id' => $accountId,
            ':purpose' => $purpose,
        ]);

        $ttl = self::OTP_TTL_MINUTES;
        $insStmt = $this->pdo->prepare(
            "INSERT INTO one_time_codes(account_id, purpose, token_hash, expires_at)
             VALUES (:acc_id, :purpose, :hash, NOW() + INTERVAL '{$ttl} minutes')"
        );
        $insStmt->execute([
            ':acc_id' => $accountId,
            ':purpose' => $purpose,
            ':hash' => $codeHash,
        ]);
    }

    /**
     * @return array{recentCount: int, secondsSinceLastIssue: int|null}
     */
    public function checkIssueRateLimit(string $accountId, string $purpose): array
    {
        $win = self::OTP_RATE_WINDOW_MINUTES;
        $stmt = $this->pdo->prepare(
            "SELECT
               COUNT(*)::int AS recent_count,
               EXTRACT(EPOCH FROM (NOW() - MAX(created_at)))::int AS seconds_since_last
             FROM one_time_codes
             WHERE account_id = :acc_id
               AND purpose = :purpose
               AND created_at >= NOW() - INTERVAL '{$win} minutes'"
        );
        $stmt->execute([
            ':acc_id' => $accountId,
            ':purpose' => $purpose,
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return [
            'recentCount' => (int)($row['recent_count'] ?? 0),
            'secondsSinceLastIssue' => isset($row['seconds_since_last']) && $row['seconds_since_last'] !== null
                ? (int)$row['seconds_since_last']
                : null,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function latestOpenForEmailForUpdate(string $email, string $purpose): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT c.*, a.status, (c.expires_at > NOW()) AS is_not_expired
             FROM one_time_codes c
             JOIN accounts a ON a.id = c.account_id
             WHERE LOWER(a.email) = LOWER(:email) AND c.purpose = :purpose AND c.consumed_at IS NULL
             ORDER BY c.created_at DESC
             LIMIT 1
             FOR UPDATE OF c'
        );
        $stmt->execute([
            ':email' => $email,
            ':purpose' => $purpose,
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    public function registerFailedAttempt(string $codeId): void
    {
        $max = self::OTP_MAX_ATTEMPTS;
        $stmt = $this->pdo->prepare(
            "UPDATE one_time_codes
             SET attempts = attempts + 1,
                 consumed_at = CASE WHEN attempts + 1 >= {$max} THEN NOW() ELSE NULL END
             WHERE id = :id"
        );
        $stmt->execute([':id' => $codeId]);
    }

    public function consume(string $codeId): void
    {
        $stmt = $this->pdo->prepare('UPDATE one_time_codes SET consumed_at = NOW() WHERE id = :id');
        $stmt->execute([':id' => $codeId]);
    }

    public function consumeAllOpen(string $accountId, string $purpose): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE one_time_codes SET consumed_at = NOW()
             WHERE account_id = :acc_id AND purpose = :purpose AND consumed_at IS NULL'
        );
        $stmt->execute([
            ':acc_id' => $accountId,
            ':purpose' => $purpose,
        ]);
    }

    /**
     * @param array<string, mixed>|null $row
     */
    public static function isCodeUsable(?array $row, string $requiredAccountStatus): bool
    {
        if ($row === null) {
            return false;
        }
        if ((string)($row['status'] ?? '') !== $requiredAccountStatus) {
            return false;
        }
        $notExpired = isset($row['is_not_expired'])
            ? (bool)$row['is_not_expired']
            : (strtotime((string)($row['expires_at'] ?? '')) > time());
        return $notExpired && (int)($row['attempts'] ?? 0) < self::OTP_MAX_ATTEMPTS;
    }
}
