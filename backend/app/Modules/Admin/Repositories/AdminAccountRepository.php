<?php

declare(strict_types=1);

namespace Scholyx\Modules\Admin\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * AdminAccountRepository — Persistence for QTV account administration (`accounts`, `account_roles`, `audit_logs`).
 */
final class AdminAccountRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, total: int, page: int, limit: int, summary: array<string, int>}
     */
    public function listAccounts(
        string $q,
        string $role,
        string $status,
        int $page,
        int $limit,
        string $sort = 'created_at',
        string $direction = 'desc'
    ): array {
        $offset = ($page - 1) * $limit;
        $orderDir = $direction === 'asc' ? 'ASC' : 'DESC';
        $orderExpr = match ($sort) {
            'full_name' => "LOWER(a.full_name) {$orderDir}, a.id ASC",
            'email' => "LOWER(COALESCE(a.email, '')) {$orderDir}, a.id ASC",
            'status' => "a.status {$orderDir}, a.created_at DESC, a.id ASC",
            'last_login_at' => "a.last_login_at {$orderDir} NULLS LAST, a.created_at DESC, a.id ASC",
            default => "a.created_at {$orderDir}, a.id ASC",
        };

        $stmt = $this->pdo->prepare(
            "SELECT a.id, a.full_name, a.email, a.phone, a.grade, a.status,
                    a.lock_reason, a.last_login_at, a.anonymized_at, a.created_at,
                    COALESCE(array_agg(ar.role_id) FILTER (WHERE ar.role_id IS NOT NULL), ARRAY[]::text[]) AS roles,
                    COUNT(*) OVER()::int AS total
             FROM accounts a
             LEFT JOIN account_roles ar ON ar.account_id = a.id
             WHERE (CAST(? AS text) = '' OR a.full_name ILIKE '%' || ? || '%' OR a.email ILIKE '%' || ? || '%' OR a.phone ILIKE '%' || ? || '%')
               AND (CAST(? AS text) = '' OR EXISTS (SELECT 1 FROM account_roles r WHERE r.account_id = a.id AND r.role_id = ?))
               AND (CAST(? AS text) = '' OR a.status = ?)
             GROUP BY a.id
             ORDER BY {$orderExpr}
             LIMIT ? OFFSET ?"
        );
        $stmt->bindValue(1, $q);
        $stmt->bindValue(2, $q);
        $stmt->bindValue(3, $q);
        $stmt->bindValue(4, $q);
        $stmt->bindValue(5, $role);
        $stmt->bindValue(6, $role);
        $stmt->bindValue(7, $status);
        $stmt->bindValue(8, $status);
        $stmt->bindValue(9, $limit, PDO::PARAM_INT);
        $stmt->bindValue(10, $offset, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $total = isset($rows[0]['total']) ? (int)$rows[0]['total'] : 0;
        $items = array_map(static function (array $r): array {
            unset($r['total']);
            $r['roles'] = DatabaseConnection::parsePgTextArray($r['roles'] ?? []);
            return $r;
        }, $rows);

        $summaryRow = $this->pdo->query(
            "SELECT count(*)::int AS total,
                    count(*) FILTER (WHERE status = 'active')::int AS active,
                    count(*) FILTER (WHERE status = 'locked')::int AS locked,
                    count(*) FILTER (WHERE status = 'pending')::int AS pending,
                    count(*) FILTER (WHERE status = 'disabled')::int AS disabled,
                    count(*) FILTER (WHERE status = 'anonymized')::int AS anonymized
             FROM accounts"
        )->fetch(PDO::FETCH_ASSOC) ?: [];

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'summary' => [
                'total' => (int)($summaryRow['total'] ?? 0),
                'active' => (int)($summaryRow['active'] ?? 0),
                'locked' => (int)($summaryRow['locked'] ?? 0),
                'pending' => (int)($summaryRow['pending'] ?? 0),
                'disabled' => (int)($summaryRow['disabled'] ?? 0),
                'anonymized' => (int)($summaryRow['anonymized'] ?? 0),
            ],
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function recentAudit(int $limit = 100): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT l.id, l.actor_id, a.full_name AS actor_name, a.email AS actor_email, l.action, l.target_id, l.details, l.created_at
             FROM audit_logs l
             LEFT JOIN accounts a ON a.id = l.actor_id
             ORDER BY l.id DESC
             LIMIT :lim'
        );
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['details'] = DatabaseConnection::decodeJson($r['details'] ?? '{}', []);
        }
        unset($r);
        return $rows;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findAccountForUpdate(string $accountId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT a.id, a.status,
                    EXISTS (SELECT 1 FROM account_roles r WHERE r.account_id = a.id AND r.role_id = 'qtv') AS is_qtv
             FROM accounts a WHERE a.id = :id FOR UPDATE OF a"
        );
        $stmt->execute([':id' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    public function countActiveQtv(): int
    {
        $stmt = $this->pdo->query(
            "SELECT count(*)::int AS count FROM accounts a
             WHERE a.status = 'active'
               AND EXISTS (SELECT 1 FROM account_roles r WHERE r.account_id = a.id AND r.role_id = 'qtv')"
        );
        return (int)($stmt ? $stmt->fetchColumn() : 0);
    }

    public function updateStatus(string $accountId, string $status, ?string $lockReason): void
    {
        $upd = $this->pdo->prepare(
            'UPDATE accounts SET status = :status, lock_reason = :lock_reason, updated_at = NOW() WHERE id = :id'
        );
        $upd->execute([
            ':status' => $status,
            ':lock_reason' => $lockReason,
            ':id' => $accountId,
        ]);
    }
}
