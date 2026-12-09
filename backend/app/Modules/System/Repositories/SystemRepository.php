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

    /**
     * @return array<string, mixed>
     */
    public function overview(): array
    {
        $accounts = $this->pdo->query(
            "SELECT count(*)::int AS total,
                    count(*) FILTER (WHERE status='active')::int AS active,
                    count(*) FILTER (WHERE status='locked')::int AS locked,
                    count(*) FILTER (WHERE status='disabled')::int AS disabled,
                    count(*) FILTER (WHERE status='pending')::int AS pending
             FROM accounts"
        )->fetch(PDO::FETCH_ASSOC);

        $roles = $this->pdo->query(
            'SELECT r.id, count(ar.account_id)::int AS accounts
             FROM roles r LEFT JOIN account_roles ar ON ar.role_id = r.id
             GROUP BY r.id ORDER BY r.id'
        )->fetchAll(PDO::FETCH_ASSOC);

        $sessions = $this->pdo->query(
            "SELECT count(DISTINCT account_id)::int AS today FROM sessions WHERE created_at >= date_trunc('day', now())"
        )->fetch(PDO::FETCH_ASSOC);

        $deletion = $this->pdo->query(
            "SELECT count(*) FILTER (WHERE status='new')::int AS pending FROM deletion_requests"
        )->fetch(PDO::FETCH_ASSOC);

        try {
            $activity = $this->pdo->query(
                "SELECT
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('xem_bai_giang', 'luyen_tap'))::int AS learning,
                   COUNT(*) FILTER (WHERE loai_hoat_dong IN ('thi_thu', 'kiem_tra_dau_vao'))::int AS exam,
                   COUNT(*) FILTER (WHERE loai_hoat_dong = 'hoi_ai')::int AS ai
                 FROM hoat_dong_hoc_tap"
            )->fetch(PDO::FETCH_ASSOC);
        } catch (\Throwable) {
            $activity = ['learning' => 0, 'exam' => 0, 'ai' => 0];
        }

        return [
            'accounts' => $accounts,
            'roles' => $roles,
            'loginAccountsToday' => (int)($sessions['today'] ?? 0),
            'pendingDeletionRequests' => (int)($deletion['pending'] ?? 0),
            'learningAttempts' => (int)($activity['learning'] ?? 0),
            'examAttempts' => (int)($activity['exam'] ?? 0),
            'aiQuestions' => (int)($activity['ai'] ?? 0),
            'metricsNote' => 'Thống kê tổng hợp trực tiếp từ bảng hoat_dong_hoc_tap, bai_lam và sessions.',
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
                  AND (CAST(? AS text) = '' OR l.created_at >= CAST(NULLIF(?, '') AS date))
                  AND (CAST(? AS text) = '' OR l.created_at < (CAST(NULLIF(?, '') AS date) + INTERVAL '1 day'))";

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
                  AND (CAST(? AS text) = '' OR l.created_at >= CAST(NULLIF(?, '') AS date))
                  AND (CAST(? AS text) = '' OR l.created_at < (CAST(NULLIF(?, '') AS date) + INTERVAL '1 day'))";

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
            'SELECT d.id, d.account_id, d.status, d.created_at, d.handled_at, a.email
             FROM deletion_requests d LEFT JOIN accounts a ON a.id = d.account_id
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

    public function updateDeletionRequestStatus(string $id, string $status): void
    {
        $upd = $this->pdo->prepare(
            "UPDATE deletion_requests SET status = :status, handled_at = CASE WHEN :status_check = 'rejected' THEN now() ELSE NULL END WHERE id = :id"
        );
        $upd->execute([':status' => $status, ':status_check' => $status, ':id' => $id]);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listSettings(): array
    {
        $rows = $this->pdo->query('SELECT key, value, updated_by, updated_at FROM system_settings ORDER BY key')->fetchAll(PDO::FETCH_ASSOC);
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

    public function isStaffAccount(string $accountId): bool
    {
        $stmt = $this->pdo->prepare(
            "SELECT 1 FROM account_roles WHERE account_id = :id AND role_id IN ('qtv', 'qtnd') LIMIT 1"
        );
        $stmt->execute([':id' => $accountId]);
        return (bool)$stmt->fetchColumn();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listNotifications(string $accountId, int $limit = 30): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ma_thong_bao, ma_tai_khoan, loai, tieu_de, noi_dung, lien_ket, da_doc, created_at
             FROM thong_bao
             WHERE ma_tai_khoan = :uid
             ORDER BY created_at DESC
             LIMIT :lim'
        );
        $stmt->bindValue(':uid', $accountId);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function markNotificationRead(string $accountId, ?int $notificationId): int
    {
        if ($notificationId === null) {
            $stmt = $this->pdo->prepare(
                'UPDATE thong_bao SET da_doc = true WHERE ma_tai_khoan = :uid AND da_doc = false'
            );
            $stmt->execute([':uid' => $accountId]);
            return $stmt->rowCount();
        }

        $stmt = $this->pdo->prepare(
            'UPDATE thong_bao SET da_doc = true WHERE ma_thong_bao = :id AND ma_tai_khoan = :uid'
        );
        $stmt->execute([':id' => $notificationId, ':uid' => $accountId]);
        return $stmt->rowCount();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listFeedback(?string $onlyAccountId = null, int $limit = 100): array
    {
        $sql = 'SELECT p.ma_phan_hoi, p.ma_tai_khoan, p.loai, p.doi_tuong, p.mo_ta, p.trang_thai,
                       p.phan_hoi_lai, p.xu_ly_boi, p.created_at, p.xu_ly_luc,
                       a.full_name AS nguoi_gui_ten, a.email AS nguoi_gui_email
                FROM phan_hoi p
                LEFT JOIN accounts a ON a.id = p.ma_tai_khoan';
        if ($onlyAccountId !== null) {
            $sql .= ' WHERE p.ma_tai_khoan = :uid';
        }
        $sql .= ' ORDER BY p.created_at DESC LIMIT :lim';

        $stmt = $this->pdo->prepare($sql);
        if ($onlyAccountId !== null) {
            $stmt->bindValue(':uid', $onlyAccountId);
        }
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<string, mixed>
     */
    public function insertFeedback(string $accountId, string $loai, ?string $doiTuong, string $moTa): array
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO phan_hoi (ma_tai_khoan, loai, doi_tuong, mo_ta)
             VALUES (:uid, :loai, :doi_tuong, :mo_ta)
             RETURNING ma_phan_hoi, ma_tai_khoan, loai, doi_tuong, mo_ta, trang_thai, phan_hoi_lai, created_at'
        );
        $stmt->execute([
            ':uid' => $accountId,
            ':loai' => $loai,
            ':doi_tuong' => $doiTuong !== '' ? $doiTuong : null,
            ':mo_ta' => $moTa,
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: [];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findFeedbackForUpdate(int $id): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ma_phan_hoi, ma_tai_khoan, loai, doi_tuong, trang_thai FROM phan_hoi WHERE ma_phan_hoi = :id FOR UPDATE'
        );
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    public function updateFeedbackReply(int $id, string $trangThai, string $phanHoiLai, string $actorId): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE phan_hoi
             SET trang_thai = :status, phan_hoi_lai = :reply, xu_ly_boi = :actor, xu_ly_luc = NOW()
             WHERE ma_phan_hoi = :id'
        );
        $stmt->execute([
            ':status' => $trangThai,
            ':reply' => $phanHoiLai,
            ':actor' => $actorId,
            ':id' => $id,
        ]);
    }

    public function insertNotification(string $accountId, string $loai, string $tieuDe, string $noiDung, ?string $lienKet = null): void
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO thong_bao (ma_tai_khoan, loai, tieu_de, noi_dung, lien_ket)
             VALUES (:uid, :loai, :tieu_de, :noi_dung, :lien_ket)'
        );
        $stmt->execute([
            ':uid' => $accountId,
            ':loai' => $loai,
            ':tieu_de' => $tieuDe,
            ':noi_dung' => $noiDung,
            ':lien_ket' => $lienKet,
        ]);
    }
}
