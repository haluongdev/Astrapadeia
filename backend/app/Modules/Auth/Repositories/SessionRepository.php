<?php

declare(strict_types=1);

namespace Scholyx\Modules\Auth\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * SessionRepository — Persistence for opaque, SHA-256 hashed session tokens in `sessions`.
 * Exact port of `backend/src/modules/auth/repositories/session.repository.ts`.
 */
final class SessionRepository
{
    public const SESSION_TTL_HOURS = 12;
    public const DEFAULT_SESSION_IDLE_MINUTES = 30;

    public function __construct(private readonly PDO $pdo)
    {
    }

    public function create(string $accountId, string $tokenHash): void
    {
        $ttlHours = self::SESSION_TTL_HOURS;
        $stmt = $this->pdo->prepare(
            "INSERT INTO sessions(account_id, token_hash, expires_at)
             VALUES (:acc_id, :token_hash, NOW() + INTERVAL '{$ttlHours} hours')"
        );
        $stmt->execute([
            ':acc_id' => $accountId,
            ':token_hash' => $tokenHash,
        ]);
    }

    /**
     * Resolves a live session to its active account (null when expired / revoked / idle).
     *
     * @return array<string, mixed>|null
     */
    public function resolveActive(string $tokenHash): ?array
    {
        $idleMinutes = self::DEFAULT_SESSION_IDLE_MINUTES;
        try {
            $cfgStmt = $this->pdo->prepare("SELECT value FROM system_settings WHERE key = 'session_idle_minutes' LIMIT 1");
            $cfgStmt->execute();
            $cfgRow = $cfgStmt->fetch(PDO::FETCH_ASSOC);
            if ($cfgRow) {
                $configured = DatabaseConnection::decodeJson($cfgRow['value'], null);
                if (is_numeric($configured) && (int)$configured >= 5 && (int)$configured <= 240) {
                    $idleMinutes = (int)$configured;
                }
            }
        } catch (\Throwable) {
            $idleMinutes = self::DEFAULT_SESSION_IDLE_MINUTES;
        }

        $stmt = $this->pdo->prepare(
            "SELECT a.id, a.full_name, a.email, a.phone, a.grade, a.status, s.id AS sid
             FROM sessions s
             JOIN accounts a ON a.id = s.account_id
             WHERE s.token_hash = :token_hash
               AND s.revoked_at IS NULL
               AND s.expires_at > NOW()
               AND s.last_seen_at > NOW() - (CAST(:idle_mins AS int) * INTERVAL '1 minute')
               AND a.status = 'active'"
        );
        $stmt->bindValue(':token_hash', $tokenHash);
        $stmt->bindValue(':idle_mins', $idleMinutes, PDO::PARAM_INT);
        $stmt->execute();

        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        if ($row['grade'] !== null) {
            $row['grade'] = (int)$row['grade'];
        }
        return $row;
    }

    public function touch(string $sessionId): void
    {
        $stmt = $this->pdo->prepare('UPDATE sessions SET last_seen_at = NOW() WHERE id = :id');
        $stmt->execute([':id' => $sessionId]);
    }

    public function revoke(string $sessionId): void
    {
        $stmt = $this->pdo->prepare('UPDATE sessions SET revoked_at = NOW() WHERE id = :id');
        $stmt->execute([':id' => $sessionId]);
    }

    public function revokeAllForAccount(string $accountId): int
    {
        $stmt = $this->pdo->prepare(
            'UPDATE sessions SET revoked_at = NOW() WHERE account_id = :acc_id AND revoked_at IS NULL'
        );
        $stmt->execute([':acc_id' => $accountId]);
        return $stmt->rowCount();
    }

    public function revokeOtherSessionsForAccount(string $accountId, ?string $keepSessionId): int
    {
        if ($keepSessionId === null || $keepSessionId === '') {
            return $this->revokeAllForAccount($accountId);
        }
        $stmt = $this->pdo->prepare(
            'UPDATE sessions SET revoked_at = NOW() WHERE account_id = :acc_id AND id <> :keep_id AND revoked_at IS NULL'
        );
        $stmt->execute([
            ':acc_id' => $accountId,
            ':keep_id' => $keepSessionId,
        ]);
        return $stmt->rowCount();
    }
}
