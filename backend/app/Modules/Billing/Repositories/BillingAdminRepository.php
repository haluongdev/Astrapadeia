<?php

declare(strict_types=1);

namespace Scholyx\Modules\Billing\Repositories;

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
        $rows = $this->pdo->query('SELECT id, ten_goi AS name, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits, dang_ban AS active, created_at, updated_at FROM goi_pre ORDER BY created_at DESC LIMIT 100')->fetchAll(PDO::FETCH_ASSOC);
        return array_map([self::class, 'normalizePlanRow'], $rows);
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
             WHERE t.ma_tham_chieu_client IS NULL AND (CAST(:status_empty AS text) = \'\' OR t.trang_thai = :status)
             ORDER BY t.created_at DESC LIMIT :lim'
        );
        $stmt->bindValue(':status_empty', $status);
        $stmt->bindValue(':status', $status);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function transactionsDetailed(string $status, string $accountFilter, int $days, int $limit = 500): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT t.id, t.ma_tai_khoan AS account_id, a.email, t.goi_id AS plan_id, COALESCE(t.ten_goi,p.ten_goi) AS plan_name, t.nha_cung_cap AS provider, t.ma_tham_chieu_cong AS provider_transaction_id,
                    t.trang_thai AS status, t.so_tien_vnd AS amount_vnd, t.paid_at, t.refunded_at, t.created_at
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.id = t.goi_id
             WHERE t.ma_tham_chieu_client IS NULL AND (CAST(:status_empty AS text) = '' OR t.trang_thai = :status)
               AND (CAST(:account_empty AS text) = '' OR a.email ILIKE '%' || :account || '%')
               AND t.created_at >= now() - (CAST(:days AS int) * interval '1 day')
             ORDER BY t.created_at DESC LIMIT :lim"
        );
        $stmt->bindValue(':status_empty', $status);
        $stmt->bindValue(':status', $status);
        $stmt->bindValue(':account_empty', $accountFilter);
        $stmt->bindValue(':account', $accountFilter);
        $stmt->bindValue(':days', $days, PDO::PARAM_INT);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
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
            "SELECT to_char(paid_at, '{$safeFormat}') AS period, count(*)::int AS transactions, coalesce(sum(so_tien_vnd), 0)::text AS revenue_vnd
             FROM giao_dich WHERE NOT la_demo AND trang_thai IN ('paid','thanh_cong') AND paid_at >= now() - (CAST(:days AS int) * interval '1 day')
             GROUP BY 1 ORDER BY 1 DESC"
        );
        $stmt->bindValue(':days', $days, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<string, mixed>
     */
    public function conversion(): array
    {
        $row = $this->pdo->query(
            "WITH registered AS (
               SELECT count(*)::int AS n FROM accounts a
               JOIN account_roles ar ON ar.account_id = a.id AND ar.role_id = 'student' WHERE a.status = 'active'
             ),
             vip AS (
               SELECT count(DISTINCT a.id)::int AS n FROM accounts a
               JOIN account_roles ar ON ar.account_id = a.id AND ar.role_id = 'student'
               WHERE a.status = 'active' AND (
                 EXISTS (SELECT 1 FROM dang_ky_pre dk WHERE dk.ma_tai_khoan = a.id AND dk.trang_thai = 'active' AND dk.ngay_het_han > now())
                 OR EXISTS (SELECT 1 FROM giao_dich t LEFT JOIN goi_pre p ON p.id = t.goi_id
                            WHERE t.ma_tai_khoan = a.id AND NOT t.la_demo AND t.trang_thai IN ('paid','thanh_cong') AND t.paid_at IS NOT NULL
                              AND t.paid_at + (p.so_ngay * interval '1 day') > now())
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
            'SELECT t.id, t.ma_tham_chieu_client AS client_reference, t.ten_goi AS plan_name, t.so_tien_vnd AS amount_vnd, t.phuong_thuc AS payment_method, t.trang_thai AS status, t.created_at, t.completed_at, a.email
             FROM giao_dich t JOIN accounts a ON a.id = t.ma_tai_khoan
             WHERE t.la_demo AND t.ma_tham_chieu_client IS NOT NULL
             ORDER BY t.created_at DESC LIMIT :lim'
        );
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}
