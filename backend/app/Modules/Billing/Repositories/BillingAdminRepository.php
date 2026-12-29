<?php

declare(strict_types=1);

namespace Scholyx\Modules\Billing\Repositories;

use App\Validation\ScholyxFormat;
use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * BillingAdminRepository — Persistence for QTV VIP/PRE plans, transactions, reconciliation, and revenue reports.
 * Exact port of `backend/src/modules/billing/admin/billing-admin.repository.ts`.
 */
final class BillingAdminRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    public static function normalizePlanRow(array $row): array
    {
        $row['benefits'] = DatabaseConnection::decodeJson($row['benefits'] ?? '{}', []);
        $row['active'] = (bool)($row['active'] ?? false);
        $row['duration_days'] = (int)($row['duration_days'] ?? 0);
        return $row;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listPlans(): array
    {
        $rows = $this->pdo->query('SELECT id, ma_goi AS code, ten_goi AS name, loai_goi AS plan_type, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits, thu_tu AS sort_order, dang_ban AS active, created_at, updated_at FROM goi_pre ORDER BY thu_tu ASC, created_at DESC LIMIT 100')->fetchAll(PDO::FETCH_ASSOC);
        return array_map([self::class, 'normalizePlanRow'], $rows);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findPlanById(string $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT id, ma_goi AS code, ten_goi AS name, loai_goi AS plan_type, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits, thu_tu AS sort_order, dang_ban AS active, created_at, updated_at FROM goi_pre WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? self::normalizePlanRow($row) : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function planHistory(string $planId, int $limit = 50): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT l.id, l.actor_id, a.full_name AS actor_name, a.email AS actor_email, l.action, l.target_id, l.details, l.created_at
             FROM audit_logs l
             LEFT JOIN accounts a ON a.id = l.actor_id
             WHERE l.target_id = :id
               AND l.action IN ('VIP_PLAN_CREATE', 'VIP_PLAN_UPDATE', 'PRE_PLAN_BENEFITS_UPDATE')
             ORDER BY l.id DESC
             LIMIT :lim"
        );
        $stmt->bindValue(':id', $planId);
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
     * @return array{items: array<int, array<string, mixed>>, total: int, page: int, limit: int, summary: array<string, int>}
     */
    public function listSubscriptions(string $status, string $q, int $page, int $limit): array
    {
        $offset = ($page - 1) * $limit;
        $stmt = $this->pdo->prepare(
            "SELECT dk.ma_dang_ky, dk.ma_tai_khoan AS account_id, a.email, a.full_name,
                    dk.ma_goi, p.ten_goi AS plan_name, dk.ngay_bat_dau, dk.ngay_het_han,
                    dk.trang_thai AS status, dk.nguon_kich_hoat, dk.ma_thanh_toan, dk.created_at,
                    COUNT(*) OVER()::int AS total
             FROM dang_ky_pre dk
             JOIN accounts a ON a.id = dk.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.ma_goi = dk.ma_goi
             WHERE (CAST(:status_empty AS text) = '' OR dk.trang_thai = :status)
               AND (CAST(:q_empty AS text) = '' OR COALESCE(a.email,'') ILIKE '%'||:q1||'%' OR a.full_name ILIKE '%'||:q2||'%' OR dk.ma_dang_ky ILIKE '%'||:q3||'%' OR COALESCE(p.ten_goi,'') ILIKE '%'||:q4||'%')
             ORDER BY dk.created_at DESC, dk.ma_dang_ky DESC
             LIMIT :lim OFFSET :off"
        );
        $stmt->bindValue(':status_empty', $status);
        $stmt->bindValue(':status', $status);
        $stmt->bindValue(':q_empty', $q);
        $stmt->bindValue(':q1', $q);
        $stmt->bindValue(':q2', $q);
        $stmt->bindValue(':q3', $q);
        $stmt->bindValue(':q4', $q);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->bindValue(':off', $offset, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $total = isset($rows[0]['total']) ? (int)$rows[0]['total'] : 0;
        $items = array_map(static function (array $r): array {
            unset($r['total']);
            return $r;
        }, $rows);

        $sumRow = $this->pdo->query(
            "SELECT count(*) FILTER (WHERE trang_thai = 'active' AND ngay_het_han > now())::int AS active_count,
                    count(*) FILTER (WHERE trang_thai = 'expired' OR (trang_thai = 'active' AND ngay_het_han <= now()))::int AS expired_count,
                    count(*) FILTER (WHERE trang_thai = 'revoked')::int AS revoked_count,
                    count(*) FILTER (WHERE trang_thai = 'refunded')::int AS refunded_count
             FROM dang_ky_pre"
        )->fetch(PDO::FETCH_ASSOC) ?: [];

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'summary' => [
                'active' => (int)($sumRow['active_count'] ?? 0),
                'expired' => (int)($sumRow['expired_count'] ?? 0),
                'revoked' => (int)($sumRow['revoked_count'] ?? 0),
                'refunded' => (int)($sumRow['refunded_count'] ?? 0),
            ],
        ];
    }

    /**
     * Looks up a target account by UUID or email for QTV manual VIP grant/extension.
     *
     * @return array{id: string, email: string|null, full_name: string|null, status: string, is_student: bool}|null
     */
    public function findStudentAccountForManualVip(string $accountIdOrEmail): ?array
    {
        $clean = trim($accountIdOrEmail);
        if ($clean === '') {
            return null;
        }

        if (ScholyxFormat::matches($clean, ScholyxFormat::UUID)) {
            $stmt = $this->pdo->prepare(
                "SELECT a.id::text AS id, a.email, a.full_name, a.status,
                        EXISTS (
                          SELECT 1 FROM account_roles ar
                          WHERE ar.account_id = a.id AND ar.role_id = 'student'
                        ) AS is_student
                 FROM accounts a
                 WHERE a.id = CAST(:id AS uuid)
                 LIMIT 1"
            );
            $stmt->execute([':id' => $clean]);
        } else {
            $stmt = $this->pdo->prepare(
                "SELECT a.id::text AS id, a.email, a.full_name, a.status,
                        EXISTS (
                          SELECT 1 FROM account_roles ar
                          WHERE ar.account_id = a.id AND ar.role_id = 'student'
                        ) AS is_student
                 FROM accounts a
                 WHERE lower(a.email) = lower(:email)
                 LIMIT 1"
            );
            $stmt->execute([':email' => $clean]);
        }

        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['is_student'] = (bool)($row['is_student'] ?? false);
        return $row;
    }

    public function stampManualGrantActor(string $maDangKy, string $actorId): void
    {
        if (!ScholyxFormat::matches($actorId, ScholyxFormat::UUID)) {
            return;
        }
        $stmt = $this->pdo->prepare(
            'UPDATE dang_ky_pre SET ma_cap_tay = CAST(:actor AS uuid) WHERE ma_dang_ky = :id'
        );
        $stmt->execute([
            ':actor' => $actorId,
            ':id' => $maDangKy,
        ]);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findSubscriptionForUpdate(string $maDangKy): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT dk.ma_dang_ky, dk.ma_tai_khoan::text AS ma_tai_khoan, dk.ma_goi,
                    dk.ngay_bat_dau, dk.ngay_het_han, dk.trang_thai, dk.nguon_kich_hoat, dk.huy_luc,
                    a.email, a.full_name
             FROM dang_ky_pre dk
             JOIN accounts a ON a.id = dk.ma_tai_khoan
             WHERE dk.ma_dang_ky = :id
             FOR UPDATE OF dk'
        );
        $stmt->execute([':id' => $maDangKy]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function markSubscriptionRevoked(string $maDangKy): ?array
    {
        $stmt = $this->pdo->prepare(
            "UPDATE dang_ky_pre
             SET trang_thai = 'revoked', huy_luc = NOW()
             WHERE ma_dang_ky = :id
             RETURNING ma_dang_ky, ma_tai_khoan::text AS account_id, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai AS status, nguon_kich_hoat, huy_luc"
        );
        $stmt->execute([':id' => $maDangKy]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @param array{name: string, durationDays: int, priceVnd: int, description: string, benefitsJson: string} $input
     * @return array<string, mixed>
     */
    public function createPlan(array $input): array
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO goi_pre(ma_goi,ten_goi,so_ngay,gia_vnd,mo_ta,quyen_loi)
             VALUES (\'VIP_\' || replace(gen_random_uuid()::text,\'-\',\'\'),:name,:days,:price,:desc,CAST(:benefits AS jsonb))
             RETURNING id, ten_goi AS name, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits, dang_ban AS active, created_at, updated_at'
        );
        $stmt->execute([
            ':name' => $input['name'],
            ':days' => $input['durationDays'],
            ':price' => $input['priceVnd'],
            ':desc' => $input['description'],
            ':benefits' => $input['benefitsJson'],
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
        return self::normalizePlanRow($row);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findPlanForUpdate(string $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT id, ten_goi AS name, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits, dang_ban AS active, created_at, updated_at FROM goi_pre WHERE id = :id FOR UPDATE');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? self::normalizePlanRow($row) : null;
    }

    /**
     * @param array<string, mixed> $plan
     * @return array<string, mixed>
     */
    public function updatePlan(string $id, array $plan): array
    {
        $upd = $this->pdo->prepare(
            'UPDATE goi_pre
             SET ten_goi=:name,so_ngay=:days,gia_vnd=:price,mo_ta=:desc,
                 quyen_loi = CAST(:benefits AS jsonb), dang_ban = CAST(:active AS boolean), updated_at = NOW()
             WHERE id = :id RETURNING id, ten_goi AS name, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits, dang_ban AS active, created_at, updated_at'
        );
        $upd->execute([
            ':id' => $id,
            ':name' => $plan['name'],
            ':days' => $plan['duration_days'],
            ':price' => $plan['price_vnd'],
            ':desc' => $plan['description'],
            ':benefits' => is_string($plan['benefits']) ? $plan['benefits'] : json_encode($plan['benefits'], JSON_UNESCAPED_UNICODE),
            ':active' => !empty($plan['active']) ? 'true' : 'false',
        ]);
        $row = $upd->fetch(PDO::FETCH_ASSOC) ?: [];
        return self::normalizePlanRow($row);
    }

    /**
     * @return array<string, mixed>
     */
    public function updatePlanBenefits(string $id, string $benefitsJson): array
    {
        $upd = $this->pdo->prepare(
            'UPDATE goi_pre SET quyen_loi = CAST(:benefits AS jsonb), updated_at = NOW() WHERE id = :id RETURNING id, ten_goi AS name, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits, dang_ban AS active, created_at, updated_at'
        );
        $upd->execute([
            ':id' => $id,
            ':benefits' => $benefitsJson,
        ]);
        $row = $upd->fetch(PDO::FETCH_ASSOC) ?: [];
        return self::normalizePlanRow($row);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function transactions(string $status, int $limit = 100): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT t.id, t.created_at, t.trang_thai AS status, t.so_tien_vnd AS amount_vnd, t.nha_cung_cap AS provider, t.ma_tham_chieu_cong AS provider_transaction_id, a.email, COALESCE(t.ten_goi,p.ten_goi) AS plan_name
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.id = t.goi_id
             WHERE t.ma_tham_chieu_client IS NULL AND NOT t.la_demo AND (CAST(:status_empty AS text) = \'\' OR t.trang_thai = :status)
             ORDER BY t.created_at DESC LIMIT :lim'
        );
        $stmt->bindValue(':status_empty', $status);
        $stmt->bindValue(':status', $status);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findTransactionDetail(string $id): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT t.id, t.ma_giao_dich, t.ma_tai_khoan AS account_id, a.email, a.full_name,
                    t.goi_id AS plan_id, t.ma_goi, COALESCE(t.ten_goi, p.ten_goi) AS plan_name,
                    t.ma_dang_ky, t.loai_giao_dich, t.la_demo, t.phuong_thuc, t.nha_cung_cap AS provider,
                    t.ma_tham_chieu_cong AS provider_transaction_id, t.ma_tham_chieu_client AS client_reference,
                    t.so_tien_goc_vnd, t.so_tien_giam_vnd, t.so_tien_vnd AS amount_vnd, t.ma_giam_gia,
                    t.trang_thai AS status, t.da_kich_hoat, t.ghi_chu,
                    t.created_at, t.updated_at, t.paid_at, t.completed_at, t.expired_at, t.refunded_at
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.id = t.goi_id
             WHERE t.id = CAST(:id AS uuid)"
        );
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['la_demo'] = (bool)$row['la_demo'];
        $row['da_kich_hoat'] = (bool)$row['da_kich_hoat'];
        return $row;
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, total: int, page: int, limit: int}
     */
    public function transactionsDetailed(string $status, string $accountFilter, int $days, int $page = 1, int $limit = 100): array
    {
        $offset = ($page - 1) * $limit;
        $stmt = $this->pdo->prepare(
            "SELECT t.id, t.ma_giao_dich, t.ma_tai_khoan AS account_id, a.email, a.full_name,
                    t.goi_id AS plan_id, COALESCE(t.ten_goi,p.ten_goi) AS plan_name,
                    t.nha_cung_cap AS provider, t.phuong_thuc, t.ma_tham_chieu_cong AS provider_transaction_id,
                    t.trang_thai AS status, t.so_tien_vnd AS amount_vnd, t.paid_at, t.refunded_at, t.created_at,
                    COUNT(*) OVER()::int AS total
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.id = t.goi_id
             WHERE t.ma_tham_chieu_client IS NULL AND NOT t.la_demo
               AND (CAST(:status_empty AS text) = '' OR t.trang_thai = :status)
               AND (CAST(:account_empty AS text) = '' OR a.email ILIKE '%' || :account || '%' OR a.full_name ILIKE '%' || :account2 || '%' OR t.ma_giao_dich ILIKE '%' || :account3 || '%')
               AND t.created_at >= now() - (CAST(:days AS int) * interval '1 day')
             ORDER BY t.created_at DESC, t.id DESC
             LIMIT :lim OFFSET :off"
        );
        $stmt->bindValue(':status_empty', $status);
        $stmt->bindValue(':status', $status);
        $stmt->bindValue(':account_empty', $accountFilter);
        $stmt->bindValue(':account', $accountFilter);
        $stmt->bindValue(':account2', $accountFilter);
        $stmt->bindValue(':account3', $accountFilter);
        $stmt->bindValue(':days', $days, PDO::PARAM_INT);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->bindValue(':off', $offset, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $total = isset($rows[0]['total']) ? (int)$rows[0]['total'] : 0;
        $items = array_map(static function (array $r): array {
            unset($r['total']);
            return $r;
        }, $rows);

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function stalePendingTransactions(int $limit = 200): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT t.id, t.nha_cung_cap AS provider, t.ma_tham_chieu_cong AS provider_transaction_id, t.ma_tai_khoan AS account_id, t.so_tien_vnd AS amount_vnd, t.trang_thai AS status, t.created_at,
                    EXTRACT(EPOCH FROM (now() - t.created_at)) / 60 AS pending_minutes
             FROM giao_dich t
             WHERE NOT t.la_demo AND t.trang_thai = 'pending' AND t.created_at < now() - interval '15 minutes'
             ORDER BY t.created_at ASC LIMIT :lim"
        );
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function monthlyRevenue(int $limit = 24): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT to_char(paid_at, 'YYYY-MM') AS \"month\", sum(so_tien_vnd)::text AS revenue
             FROM giao_dich WHERE NOT la_demo AND trang_thai IN ('paid','thanh_cong') AND paid_at IS NOT NULL
             GROUP BY 1 ORDER BY 1 DESC LIMIT :lim"
        );
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function revenueByPeriod(string $format, int $days): array
    {
        $safeFormat = $format === 'YYYY-MM-DD' ? 'YYYY-MM-DD' : 'YYYY-MM';
        $stmt = $this->pdo->prepare(
            "SELECT to_char(paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh', '{$safeFormat}') AS period, count(*)::int AS transactions, coalesce(sum(so_tien_vnd), 0)::text AS revenue_vnd
             FROM giao_dich WHERE NOT la_demo AND trang_thai IN ('paid','thanh_cong') AND paid_at IS NOT NULL AND paid_at >= now() - (CAST(:days AS int) * interval '1 day')
             GROUP BY 1 ORDER BY 1 DESC"
        );
        $stmt->bindValue(':days', $days, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<string, mixed>
     */
    public function revenueSummary(int $days): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE trang_thai IN ('paid','thanh_cong') AND paid_at IS NOT NULL AND paid_at >= now() - (CAST(:d1 AS int) * interval '1 day')), 0)::bigint AS paid_vnd,
               COUNT(*) FILTER (WHERE trang_thai IN ('paid','thanh_cong') AND paid_at IS NOT NULL AND paid_at >= now() - (CAST(:d2 AS int) * interval '1 day'))::int AS paid_count,
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE trang_thai IN ('pending','processing','khoi_tao','cho_thanh_toan') AND created_at >= now() - (CAST(:d3 AS int) * interval '1 day')), 0)::bigint AS pending_vnd,
               COUNT(*) FILTER (WHERE trang_thai IN ('pending','processing','khoi_tao','cho_thanh_toan') AND created_at >= now() - (CAST(:d4 AS int) * interval '1 day'))::int AS pending_count,
               COUNT(*) FILTER (WHERE trang_thai IN ('failed','that_bai') AND created_at >= now() - (CAST(:d5 AS int) * interval '1 day'))::int AS failed_count,
               COUNT(*) FILTER (WHERE trang_thai IN ('cancelled','da_huy','expired','het_han') AND created_at >= now() - (CAST(:d6 AS int) * interval '1 day'))::int AS cancelled_count,
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE trang_thai IN ('refunded','da_hoan_tien') AND created_at >= now() - (CAST(:d7 AS int) * interval '1 day')), 0)::bigint AS refunded_vnd,
               COUNT(*) FILTER (WHERE trang_thai IN ('refunded','da_hoan_tien') AND created_at >= now() - (CAST(:d8 AS int) * interval '1 day'))::int AS refunded_count
             FROM giao_dich
             WHERE NOT la_demo AND ma_tham_chieu_client IS NULL"
        );
        for ($i = 1; $i <= 8; $i++) {
            $stmt->bindValue(":d{$i}", $days, PDO::PARAM_INT);
        }
        $stmt->execute();
        $row = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
        return [
            'paid_vnd' => (int)($row['paid_vnd'] ?? 0),
            'paid_count' => (int)($row['paid_count'] ?? 0),
            'pending_vnd' => (int)($row['pending_vnd'] ?? 0),
            'pending_count' => (int)($row['pending_count'] ?? 0),
            'failed_count' => (int)($row['failed_count'] ?? 0),
            'cancelled_count' => (int)($row['cancelled_count'] ?? 0),
            'refunded_vnd' => (int)($row['refunded_vnd'] ?? 0),
            'refunded_count' => (int)($row['refunded_count'] ?? 0),
            'currency' => 'VND',
            'days' => $days,
            'timezone' => 'Asia/Ho_Chi_Minh',
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function conversion(): array
    {
        $row = $this->pdo->query(
            "WITH registered AS (
               SELECT count(DISTINCT a.id)::int AS n FROM accounts a
               JOIN account_roles ar ON ar.account_id = a.id AND ar.role_id = 'student'
               WHERE a.status = 'active'
             ),
             vip AS (
               SELECT count(DISTINCT a.id)::int AS n FROM accounts a
               JOIN account_roles ar ON ar.account_id = a.id AND ar.role_id = 'student'
               WHERE a.status = 'active'
                 AND EXISTS (
                   SELECT 1 FROM dang_ky_pre dk
                   WHERE dk.ma_tai_khoan = a.id
                     AND dk.trang_thai = 'active'
                     AND dk.ngay_het_han > now()
                 )
             )
             SELECT registered.n AS total_students, vip.n AS active_pre,
                    CASE WHEN registered.n = 0 THEN 0 ELSE round(100.0 * vip.n / registered.n, 2) END AS conversion_pct
             FROM registered, vip"
        )->fetch(PDO::FETCH_ASSOC);

        return $row ?: ['total_students' => 0, 'active_pre' => 0, 'conversion_pct' => 0];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function demoTransactions(int $limit = 200): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT t.id, COALESCE(t.ma_tham_chieu_client, t.ma_giao_dich) AS client_reference,
                    COALESCE(t.ten_goi, p.ten_goi) AS plan_name,
                    t.so_tien_vnd AS amount_vnd, t.phuong_thuc AS payment_method, t.trang_thai AS status,
                    t.created_at, t.completed_at, a.email
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.id = t.goi_id
             WHERE t.la_demo
             ORDER BY t.created_at DESC LIMIT :lim'
        );
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}
