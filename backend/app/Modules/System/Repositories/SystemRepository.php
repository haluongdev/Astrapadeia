<?php

declare(strict_types=1);

namespace Scholyx\Modules\System\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * SystemRepository — Persistence for QTV System Overview, Audit Logs, CSV Export, System Settings, and Deletion Requests.
 */
final class SystemRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public const STATS_TIMEZONE = 'Asia/Ho_Chi_Minh';

    /**
     * @return array<string, mixed>
     */
    public function overview(string $start = '', string $end = ''): array
    {
        $todayStartExpr = "(date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')";

        $accounts = $this->pdo->query(
            "SELECT count(*)::int AS total,
                    count(*) FILTER (WHERE status='active')::int AS active,
                    count(*) FILTER (WHERE status='locked')::int AS locked,
                    count(*) FILTER (WHERE status='disabled')::int AS disabled,
                    count(*) FILTER (WHERE status='pending')::int AS pending,
                    count(*) FILTER (WHERE status='anonymized')::int AS anonymized,
                    count(*) FILTER (WHERE created_at >= {$todayStartExpr})::int AS new_today
             FROM accounts"
        )->fetch(PDO::FETCH_ASSOC);

        $roles = $this->pdo->query(
            'SELECT r.id, count(ar.account_id)::int AS accounts
             FROM roles r LEFT JOIN account_roles ar ON ar.role_id = r.id
             GROUP BY r.id ORDER BY r.id'
        )->fetchAll(PDO::FETCH_ASSOC);

        $sessions = $this->pdo->query(
            "SELECT count(DISTINCT account_id)::int AS today FROM sessions WHERE created_at >= {$todayStartExpr}"
        )->fetch(PDO::FETCH_ASSOC);

        $deletion = $this->pdo->query(
            "SELECT count(*) FILTER (WHERE status='new')::int AS pending,
                    count(*) FILTER (WHERE created_at >= {$todayStartExpr})::int AS today
             FROM deletion_requests"
        )->fetch(PDO::FETCH_ASSOC);

        try {
            $activity = $this->pdo->query(
                "SELECT
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('xem_bai_giang', 'luyen_tap'))::int AS learning,
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('thi_thu', 'kiem_tra_dau_vao'))::int AS exam,
                   COUNT(*) FILTER (WHERE loai_hoat_dong = 'hoi_ai')::int AS ai,
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('xem_bai_giang', 'luyen_tap') AND created_at >= {$todayStartExpr})::int AS learning_today,
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('thi_thu', 'kiem_tra_dau_vao') AND created_at >= {$todayStartExpr})::int AS exam_today,
                   COUNT(*) FILTER (WHERE loai_hoat_dong = 'hoi_ai' AND created_at >= {$todayStartExpr})::int AS ai_today
                 FROM hoat_dong_hoc_tap"
            )->fetch(PDO::FETCH_ASSOC);
        } catch (\Throwable) {
            $activity = [
                'learning' => 0,
                'exam' => 0,
                'ai' => 0,
                'learning_today' => 0,
                'exam_today' => 0,
                'ai_today' => 0,
            ];
        }

        $rangeApplied = ($start !== '' || $end !== '');
        $rangeAccounts = (int)($accounts['total'] ?? 0);
        $rangeSessions = 0;
        $rangeDeletions = 0;
        $rangeLearning = (int)($activity['learning'] ?? 0);
        $rangeExam = (int)($activity['exam'] ?? 0);
        $rangeAi = (int)($activity['ai'] ?? 0);

        $buildWhere = static function (string $column) use ($start, $end): array {
            $clauses = [];
            $params = [];
            if ($start !== '') {
                $clauses[] = "{$column} >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')";
                $params[':start_date'] = $start;
            }
            if ($end !== '') {
                $clauses[] = "{$column} < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')";
                $params[':end_date'] = $end;
            }
            return [empty($clauses) ? '' : ('WHERE ' . implode(' AND ', $clauses)), $params];
        };

        [$accWhere, $accParams] = $buildWhere('created_at');
        $accRangeStmt = $this->pdo->prepare("SELECT COUNT(*)::int FROM accounts {$accWhere}");
        $accRangeStmt->execute($accParams);
        $rangeAccounts = (int)$accRangeStmt->fetchColumn();

        [$sessWhere, $sessParams] = $buildWhere('created_at');
        $sessRangeStmt = $this->pdo->prepare("SELECT COUNT(DISTINCT account_id)::int FROM sessions {$sessWhere}");
        $sessRangeStmt->execute($sessParams);
        $rangeSessions = (int)$sessRangeStmt->fetchColumn();

        [$delWhere, $delParams] = $buildWhere('created_at');
        $delRangeStmt = $this->pdo->prepare("SELECT COUNT(*)::int FROM deletion_requests {$delWhere}");
        $delRangeStmt->execute($delParams);
        $rangeDeletions = (int)$delRangeStmt->fetchColumn();

        try {
            [$actWhere, $actParams] = $buildWhere('created_at');
            $actRangeStmt = $this->pdo->prepare(
                "SELECT
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('xem_bai_giang', 'luyen_tap'))::int AS learning,
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('thi_thu', 'kiem_tra_dau_vao'))::int AS exam,
                   COUNT(*) FILTER (WHERE loai_hoat_dong = 'hoi_ai')::int AS ai
                 FROM hoat_dong_hoc_tap {$actWhere}"
            );
            $actRangeStmt->execute($actParams);
            $actRange = $actRangeStmt->fetch(PDO::FETCH_ASSOC) ?: [];
            $rangeLearning = (int)($actRange['learning'] ?? 0);
            $rangeExam = (int)($actRange['exam'] ?? 0);
            $rangeAi = (int)($actRange['ai'] ?? 0);
        } catch (\Throwable) {
            $rangeLearning = 0;
            $rangeExam = 0;
            $rangeAi = 0;
        }

        $newTodayAccounts = (int)($accounts['new_today'] ?? 0);
        unset($accounts['new_today']);

        return [
            'timezone' => self::STATS_TIMEZONE,
            'accounts' => $accounts,
            'roles' => $roles,
            'loginAccountsToday' => (int)($sessions['today'] ?? 0),
            'pendingDeletionRequests' => (int)($deletion['pending'] ?? 0),
            'learningAttempts' => (int)($activity['learning'] ?? 0),
            'examAttempts' => (int)($activity['exam'] ?? 0),
            'aiQuestions' => (int)($activity['ai'] ?? 0),
            'today' => [
                'timezone' => self::STATS_TIMEZONE,
                'newAccounts' => $newTodayAccounts,
                'loginAccounts' => (int)($sessions['today'] ?? 0),
                'deletionRequests' => (int)($deletion['today'] ?? 0),
                'learningAttempts' => (int)($activity['learning_today'] ?? 0),
                'examAttempts' => (int)($activity['exam_today'] ?? 0),
                'aiQuestions' => (int)($activity['ai_today'] ?? 0),
            ],
            'range' => [
                'applied' => $rangeApplied,
                'start' => $start !== '' ? $start : null,
                'end' => $end !== '' ? $end : null,
                'timezone' => self::STATS_TIMEZONE,
                'newAccounts' => $rangeAccounts,
                'loginAccounts' => $rangeSessions,
                'deletionRequests' => $rangeDeletions,
                'learningAttempts' => $rangeLearning,
                'examAttempts' => $rangeExam,
                'aiQuestions' => $rangeAi,
            ],
            'metricsNote' => 'Thống kê tổng hợp trực tiếp từ bảng accounts, roles, sessions, deletion_requests và hoat_dong_hoc_tap theo múi giờ Asia/Ho_Chi_Minh. Lưu ý: lượt học/thi/hỏi AI lấy từ bảng hoat_dong_hoc_tap mà học sinh có thể tự gửi qua API tiến độ, nên số liệu này không chống giả mạo.',
        ];
    }

    /**
     * @param array{actor: string, action: string, target: string, start: string, end: string} $filter
     * @return array{items: array<int, array<string, mixed>>, total: int, page: int, limit: int}
     */
    public function listAudit(array $filter, int $page, int $limit): array
    {
        $offset = ($page - 1) * $limit;
        $where = "WHERE (CAST(? AS text) = '' OR COALESCE(a.email,'') ILIKE '%'||?||'%' OR COALESCE(a.full_name,'') ILIKE '%'||?||'%')
                  AND (CAST(? AS text) = '' OR l.action ILIKE '%'||?||'%')
                  AND (CAST(? AS text) = '' OR COALESCE(l.target_id,'') ILIKE '%'||?||'%')
                  AND (CAST(? AS text) = '' OR l.created_at >= (CAST(NULLIF(?, '') AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
                  AND (CAST(? AS text) = '' OR l.created_at < ((CAST(NULLIF(?, '') AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))";

        $whereParams = [
            $filter['actor'], $filter['actor'], $filter['actor'],
            $filter['action'], $filter['action'],
            $filter['target'], $filter['target'],
            $filter['start'], $filter['start'],
            $filter['end'], $filter['end'],
        ];

        $stmt = $this->pdo->prepare(
            "SELECT l.id, l.actor_id, a.email AS actor_email, l.action, l.target_id, l.details, l.created_at
             FROM audit_logs l LEFT JOIN accounts a ON a.id = l.actor_id
             {$where}
             ORDER BY l.id DESC
             LIMIT ? OFFSET ?"
        );
        foreach ($whereParams as $idx => $val) {
            $stmt->bindValue($idx + 1, $val);
        }
        $stmt->bindValue(12, $limit, PDO::PARAM_INT);
        $stmt->bindValue(13, $offset, PDO::PARAM_INT);
        $stmt->execute();

        $items = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($items as &$item) {
            $item['details'] = DatabaseConnection::decodeJson($item['details'] ?? '{}', []);
        }
        unset($item);

        $cntStmt = $this->pdo->prepare(
            "SELECT count(*)::int AS total FROM audit_logs l LEFT JOIN accounts a ON a.id = l.actor_id {$where}"
        );
        $cntStmt->execute($whereParams);
        $total = (int)$cntStmt->fetchColumn();

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
        ];
    }

    /**
     * @param array{actor: string, action: string, target: string, start: string, end: string} $filter
     * @return array<int, array<string, mixed>>
     */
    public function listAuditForCsv(array $filter, int $limit = 10000): array
    {
        $where = "WHERE (CAST(? AS text) = '' OR COALESCE(a.email,'') ILIKE '%'||?||'%' OR COALESCE(a.full_name,'') ILIKE '%'||?||'%')
                  AND (CAST(? AS text) = '' OR l.action ILIKE '%'||?||'%')
                  AND (CAST(? AS text) = '' OR COALESCE(l.target_id,'') ILIKE '%'||?||'%')
                  AND (CAST(? AS text) = '' OR l.created_at >= (CAST(NULLIF(?, '') AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
                  AND (CAST(? AS text) = '' OR l.created_at < ((CAST(NULLIF(?, '') AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))";

        $whereParams = [
            $filter['actor'], $filter['actor'], $filter['actor'],
            $filter['action'], $filter['action'],
            $filter['target'], $filter['target'],
            $filter['start'], $filter['start'],
            $filter['end'], $filter['end'],
        ];

        $stmt = $this->pdo->prepare(
            "SELECT l.id, l.actor_id, a.email AS actor_email, l.action, l.target_id, l.details, l.created_at
             FROM audit_logs l LEFT JOIN accounts a ON a.id = l.actor_id
             {$where}
             ORDER BY l.id DESC
             LIMIT ?"
        );
        foreach ($whereParams as $idx => $val) {
            $stmt->bindValue($idx + 1, $val);
        }
        $stmt->bindValue(12, $limit, PDO::PARAM_INT);
        $stmt->execute();

        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listDeletionRequests(): array
    {
        return $this->pdo->query(
            'SELECT d.id, d.account_id, d.status, d.reason, d.handled_by, h.email AS handled_by_email,
                    d.created_at, d.handled_at, a.email, a.full_name, a.status AS account_status
             FROM deletion_requests d
             LEFT JOIN accounts a ON a.id = d.account_id
             LEFT JOIN accounts h ON h.id = d.handled_by
             ORDER BY d.created_at DESC LIMIT 100'
        )->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findDeletionRequestForUpdate(string $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT status, account_id FROM deletion_requests WHERE id = :id FOR UPDATE');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    public function updateDeletionRequestStatus(string $id, string $status, string $handledBy, string $reason): void
    {
        $upd = $this->pdo->prepare(
            'UPDATE deletion_requests
             SET status = :status,
                 reason = :reason,
                 handled_by = :handled_by,
                 handled_at = NOW()
             WHERE id = :id'
        );
        $upd->execute([
            ':status' => $status,
            ':reason' => $reason,
            ':handled_by' => $handledBy,
            ':id' => $id,
        ]);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listSettings(): array
    {
        $rows = $this->pdo->query(
            "SELECT key, value, updated_by, updated_at
             FROM system_settings
             WHERE key IN ('ai_enabled', 'minimum_password_length', 'session_idle_minutes')
             ORDER BY key"
        )->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['value'] = DatabaseConnection::decodeJson($r['value'], $r['value']);
        }
        unset($r);
        return $rows;
    }

    public function getSettingForUpdate(string $key): mixed
    {
        $stmt = $this->pdo->prepare('SELECT value FROM system_settings WHERE key = :key FOR UPDATE');
        $stmt->execute([':key' => $key]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? DatabaseConnection::decodeJson($row['value'], null) : null;
    }

    public function upsertSetting(string $key, mixed $value, string $actorId): void
    {
        $up = $this->pdo->prepare(
            'INSERT INTO system_settings(key, value, updated_by, updated_at)
             VALUES (:key, CAST(:val AS jsonb), :actor, NOW())
             ON CONFLICT (key) DO UPDATE SET
               value = EXCLUDED.value,
               updated_by = EXCLUDED.updated_by,
               updated_at = NOW()'
        );
        $up->execute([
            ':key' => $key,
            ':val' => json_encode($value),
            ':actor' => $actorId,
        ]);
    }
}
