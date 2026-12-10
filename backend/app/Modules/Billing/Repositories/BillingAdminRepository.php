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
        $rows = $this->pdo->query('SELECT id, ma_goi, ten_goi AS name, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits, dang_ban AS active, created_at, updated_at FROM goi_pre ORDER BY created_at DESC LIMIT 100')->fetchAll(PDO::FETCH_ASSOC);
        return array_map([self::class, 'normalizePlanRow'], $rows);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findPlanById(string $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT id, ma_goi, ten_goi AS name, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits, dang_ban AS active, created_at, updated_at FROM goi_pre WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? self::normalizePlanRow($row) : null;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findPlanByCode(string $maGoi): ?array
    {
        $stmt = $this->pdo->prepare('SELECT id, ma_goi, ten_goi AS name, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits, dang_ban AS active, created_at, updated_at FROM goi_pre WHERE ma_goi = :code LIMIT 1');
        $stmt->execute([':code' => $maGoi]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? self::normalizePlanRow($row) : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function planHistory(string $planId, int $limit = 100): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT l.id, l.actor_id, a.email AS actor_email, a.full_name AS actor_name,
                    l.action, l.target_id, l.details, l.created_at
             FROM audit_logs l
             LEFT JOIN accounts a ON a.id = l.actor_id
             WHERE l.target_id = :pid
               AND l.action IN ('VIP_PLAN_CREATE', 'VIP_PLAN_UPDATE', 'PRE_PLAN_BENEFITS_UPDATE')
             ORDER BY l.id DESC
             LIMIT :lim"
        );
        $stmt->bindValue(':pid', $planId);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        $items = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($items as &$item) {
            $item['details'] = DatabaseConnection::decodeJson($item['details'] ?? '{}', []);
        }
        unset($item);
        return $items;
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
    public function transactionsDetailed(
        string $status,
        string $searchFilter,
        int $days,
        string $start = '',
        string $end = '',
        int $limit = 500
    ): array {
        $where = [
            't.ma_tham_chieu_client IS NULL',
        ];
        $params = [];

        if ($status !== '') {
            if ($status === 'paid') {
                $where[] = "t.trang_thai IN ('paid', 'thanh_cong')";
            } elseif ($status === 'refunded') {
                $where[] = "t.trang_thai IN ('refunded', 'da_hoan_tien')";
            } elseif ($status === 'failed') {
                $where[] = "t.trang_thai IN ('failed', 'that_bai')";
            } elseif ($status === 'cancelled') {
                $where[] = "t.trang_thai IN ('cancelled', 'da_huy')";
            } elseif ($status === 'expired') {
                $where[] = "t.trang_thai IN ('expired', 'het_han')";
            } else {
                $where[] = 't.trang_thai = :status';
                $params[':status'] = $status;
            }
        }

        if ($searchFilter !== '') {
            $where[] = "(a.email ILIKE :q OR a.full_name ILIKE :q OR t.ma_giao_dich ILIKE :q OR COALESCE(t.ma_tham_chieu_cong, '') ILIKE :q OR t.id::text ILIKE :q)";
            $params[':q'] = '%' . $searchFilter . '%';
        }

        if ($start !== '' || $end !== '') {
            if ($start !== '') {
                $where[] = "t.created_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')";
                $params[':start_date'] = $start;
            }
            if ($end !== '') {
                $where[] = "t.created_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')";
                $params[':end_date'] = $end;
            }
        } else {
            $where[] = "t.created_at >= now() - (CAST(:days AS int) * interval '1 day')";
            $params[':days'] = $days;
        }

        $whereSql = implode(' AND ', $where);
        $stmt = $this->pdo->prepare(
            "SELECT t.id, t.ma_giao_dich, t.ma_tai_khoan AS account_id, a.email, a.full_name,
                    t.goi_id AS plan_id, t.ma_goi AS plan_code, COALESCE(t.ten_goi,p.ten_goi) AS plan_name,
                    t.ma_dang_ky, t.la_demo, t.loai_giao_dich, t.phuong_thuc,
                    t.nha_cung_cap AS provider, t.ma_tham_chieu_cong AS provider_transaction_id,
                    t.trang_thai AS status, t.so_tien_goc_vnd, t.so_tien_giam_vnd, t.so_tien_vnd AS amount_vnd,
                    t.paid_at, t.completed_at, t.expired_at, t.refunded_at, t.created_at
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.id = t.goi_id OR p.ma_goi = t.ma_goi
             WHERE {$whereSql}
             ORDER BY t.created_at DESC LIMIT :lim"
        );
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v, is_int($v) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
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
            'SELECT t.id, t.ma_giao_dich, t.ma_tai_khoan AS account_id, a.email, a.full_name,
                    t.goi_id AS plan_id, t.ma_goi AS plan_code, COALESCE(t.ten_goi, p.ten_goi) AS plan_name,
                    p.so_ngay AS plan_duration_days, t.ma_dang_ky, t.la_demo, t.loai_giao_dich,
                    t.phuong_thuc, t.nha_cung_cap AS provider, t.ma_tham_chieu_cong AS provider_transaction_id,
                    t.so_tien_goc_vnd, t.so_tien_giam_vnd, t.so_tien_vnd AS amount_vnd,
                    t.trang_thai AS status, t.da_kich_hoat, t.du_lieu_doi_soat, t.ghi_chu,
                    t.created_at, t.updated_at, t.paid_at, t.completed_at, t.expired_at, t.refunded_at,
                    dk.trang_thai AS subscription_status, dk.ngay_bat_dau AS subscription_start,
                    dk.ngay_het_han AS subscription_end, dk.nguon_kich_hoat AS subscription_source,
                    dk.huy_luc AS subscription_revoked_at
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.id = t.goi_id OR p.ma_goi = t.ma_goi
             LEFT JOIN dang_ky_pre dk ON dk.ma_dang_ky = t.ma_dang_ky
             WHERE t.id = CAST(:id AS uuid)
             LIMIT 1'
        );
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['du_lieu_doi_soat'] = DatabaseConnection::decodeJson($row['du_lieu_doi_soat'] ?? '{}', []);
        return $row;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listSubscriptions(string $status = '', string $search = '', string $source = '', int $limit = 100): array
    {
        $where = [];
        $params = [];

        if ($status === 'active') {
            $where[] = "dk.trang_thai = 'active' AND dk.ngay_het_han > NOW()";
        } elseif ($status === 'expired') {
            $where[] = "(dk.trang_thai = 'expired' OR (dk.trang_thai = 'active' AND dk.ngay_het_han <= NOW()))";
        } elseif ($status !== '') {
            $where[] = 'dk.trang_thai = :status';
            $params[':status'] = $status;
        }

        if ($source !== '') {
            $where[] = 'dk.nguon_kich_hoat = :source';
            $params[':source'] = $source;
        }

        if ($search !== '') {
            $where[] = "(a.email ILIKE :q OR a.full_name ILIKE :q OR dk.ma_dang_ky ILIKE :q OR dk.ma_goi ILIKE :q OR dk.ma_tai_khoan::text ILIKE :q)";
            $params[':q'] = '%' . $search . '%';
        }

        $whereSql = empty($where) ? '' : ('WHERE ' . implode(' AND ', $where));
        $stmt = $this->pdo->prepare(
            "SELECT dk.ma_dang_ky, dk.ma_tai_khoan AS account_id, a.email, a.full_name, a.status AS account_status,
                    dk.ma_goi, gp.ten_goi AS plan_name, dk.ngay_bat_dau, dk.ngay_het_han,
                    CASE WHEN dk.trang_thai = 'active' AND dk.ngay_het_han <= NOW() THEN 'expired' ELSE dk.trang_thai END AS status,
                    dk.nguon_kich_hoat, dk.ma_thanh_toan, dk.ma_cap_tay,
                    mgr.email AS granted_by_email, dk.huy_luc, dk.created_at
             FROM dang_ky_pre dk
             JOIN accounts a ON a.id = dk.ma_tai_khoan
             LEFT JOIN goi_pre gp ON gp.ma_goi = dk.ma_goi
             LEFT JOIN accounts mgr ON mgr.id = dk.ma_cap_tay
             {$whereSql}
             ORDER BY dk.created_at DESC
             LIMIT :lim"
        );
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listSubscriptionAuditHistory(string $search = '', int $limit = 100): array
    {
        $where = ["l.action IN ('VIP_MANUAL_GRANT', 'VIP_MANUAL_EXTEND', 'VIP_MANUAL_REVOKE', 'VIP_PAYMENT_CONFIRMED', 'VIP_PAYMENT_REFUNDED')"];
        $params = [];
        if ($search !== '') {
            $where[] = "(COALESCE(a.email, '') ILIKE :q OR COALESCE(l.target_id, '') ILIKE :q OR l.details::text ILIKE :q)";
            $params[':q'] = '%' . $search . '%';
        }
        $whereSql = implode(' AND ', $where);
        $stmt = $this->pdo->prepare(
            "SELECT l.id, l.actor_id, a.email AS actor_email, l.action, l.target_id, l.details, l.created_at
             FROM audit_logs l
             LEFT JOIN accounts a ON a.id = l.actor_id
             WHERE {$whereSql}
             ORDER BY l.id DESC
             LIMIT :lim"
        );
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        $items = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($items as &$item) {
            $item['details'] = DatabaseConnection::decodeJson($item['details'] ?? '{}', []);
        }
        unset($item);
        return $items;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listActiveStudents(string $search = '', int $limit = 50): array
    {
        $params = [];
        $searchSql = '';
        if ($search !== '') {
            $searchSql = "AND (COALESCE(a.email, '') ILIKE :q OR a.full_name ILIKE :q OR a.id::text ILIKE :q)";
            $params[':q'] = '%' . $search . '%';
        }
        $stmt = $this->pdo->prepare(
            "SELECT a.id, a.email, a.full_name, a.status
             FROM accounts a
             JOIN account_roles ar ON ar.account_id = a.id AND ar.role_id = 'student'
             WHERE a.status = 'active' {$searchSql}
             ORDER BY a.created_at DESC
             LIMIT :lim"
        );
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findAccountEligibility(string $accountId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT a.id, a.email, a.full_name, a.status,
                    EXISTS (SELECT 1 FROM account_roles ar WHERE ar.account_id = a.id AND ar.role_id = 'student') AS is_student
             FROM accounts a
             WHERE a.id = CAST(:id AS uuid)
             FOR UPDATE OF a"
        );
        $stmt->execute([':id' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    public function findMaxActiveExpiry(string $accountId): ?string
    {
        $stmt = $this->pdo->prepare(
            "SELECT max(ngay_het_han) FROM dang_ky_pre WHERE ma_tai_khoan = :acc AND trang_thai = 'active' AND ngay_het_han > NOW()"
        );
        $stmt->execute([':acc' => $accountId]);
        $val = $stmt->fetchColumn();
        return is_string($val) && $val !== '' ? $val : null;
    }

    /**
     * @return array<string, mixed>
     */
    public function insertManualSubscription(string $accountId, string $maGoi, int $days, string $actorId): array
    {
        $oldExpiry = $this->findMaxActiveExpiry($accountId);
        $maDangKy = 'DK_MAN_' . strtoupper(bin2hex(random_bytes(6)));
        $stmt = $this->pdo->prepare(
            "INSERT INTO dang_ky_pre(ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat, ma_cap_tay)
             SELECT :id, CAST(:acc AS uuid), :goi, window_start,
                    window_start + make_interval(days => CAST(:days AS int)),
                    'active', 'cap_tay', CAST(:actor AS uuid)
             FROM (SELECT greatest(NOW(), CAST(:expiry AS timestamptz)) AS window_start) w
             RETURNING ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat, ma_cap_tay, created_at"
        );
        $stmt->execute([
            ':id' => $maDangKy,
            ':acc' => $accountId,
            ':goi' => $maGoi,
            ':days' => $days,
            ':actor' => $actorId,
            ':expiry' => $oldExpiry,
        ]);
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
    }

    public function findSubscriptionAccountId(string $maDangKy): ?string
    {
        $stmt = $this->pdo->prepare('SELECT ma_tai_khoan::text FROM dang_ky_pre WHERE ma_dang_ky = :id LIMIT 1');
        $stmt->execute([':id' => $maDangKy]);
        $val = $stmt->fetchColumn();
        return is_string($val) && $val !== '' ? $val : null;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findSubscriptionForUpdate(string $maDangKy): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ma_dang_ky, ma_tai_khoan::text AS ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat, ma_cap_tay, huy_luc
             FROM dang_ky_pre WHERE ma_dang_ky = :id FOR UPDATE'
        );
        $stmt->execute([':id' => $maDangKy]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @return array<string, mixed>
     */
    public function markSubscriptionRevoked(string $maDangKy): array
    {
        $stmt = $this->pdo->prepare(
            "UPDATE dang_ky_pre
             SET trang_thai = 'revoked', huy_luc = COALESCE(huy_luc, NOW())
             WHERE ma_dang_ky = :id
             RETURNING ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat, ma_cap_tay, huy_luc"
        );
        $stmt->execute([':id' => $maDangKy]);
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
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
    public function revenueByPeriod(string $format, int $days, string $start = '', string $end = ''): array
    {
        $safeFormat = $format === 'YYYY-MM-DD' ? 'YYYY-MM-DD' : 'YYYY-MM';
        [$paidRangeSql, $paidParams] = self::buildTsFilter('paid_at', $days, $start, $end);
        [$refundRangeSql, $refundParams] = self::buildTsFilter('COALESCE(refunded_at, updated_at)', $days, $start, $end, '_ref');

        $sql = "
            WITH paid_rows AS (
              SELECT to_char(paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh', '{$safeFormat}') AS period,
                     count(*)::int AS transactions,
                     coalesce(sum(so_tien_vnd), 0)::bigint AS revenue_vnd
              FROM giao_dich
              WHERE NOT la_demo
                AND trang_thai IN ('paid', 'thanh_cong')
                AND paid_at IS NOT NULL
                {$paidRangeSql}
              GROUP BY 1
            ),
            refund_rows AS (
              SELECT to_char(COALESCE(refunded_at, updated_at) AT TIME ZONE 'Asia/Ho_Chi_Minh', '{$safeFormat}') AS period,
                     count(*)::int AS refunded_transactions,
                     coalesce(sum(so_tien_vnd), 0)::bigint AS refunded_vnd
              FROM giao_dich
              WHERE NOT la_demo
                AND trang_thai IN ('refunded', 'da_hoan_tien')
                {$refundRangeSql}
              GROUP BY 1
            )
            SELECT COALESCE(p.period, r.period) AS period,
                   COALESCE(p.transactions, 0)::int AS transactions,
                   COALESCE(p.revenue_vnd, 0)::text AS revenue_vnd,
                   COALESCE(r.refunded_transactions, 0)::int AS refunded_transactions,
                   COALESCE(r.refunded_vnd, 0)::text AS refunded_vnd,
                   (COALESCE(p.revenue_vnd, 0) + COALESCE(r.refunded_vnd, 0))::text AS gross_revenue_vnd,
                   COALESCE(p.revenue_vnd, 0)::text AS net_revenue_vnd
            FROM paid_rows p
            FULL OUTER JOIN refund_rows r ON r.period = p.period
            ORDER BY 1 DESC
        ";
        $stmt = $this->pdo->prepare($sql);
        foreach (array_merge($paidParams, $refundParams) as $k => $v) {
            $stmt->bindValue($k, $v, is_int($v) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<string, mixed>
     */
    public function revenueSummary(int $days, string $start = '', string $end = ''): array
    {
        [$paidRangeSql, $paidParams] = self::buildTsFilter('paid_at', $days, $start, $end);
        [$refundRangeSql, $refundParams] = self::buildTsFilter('COALESCE(refunded_at, updated_at)', $days, $start, $end, '_ref');
        [$createdRangeSql, $createdParams] = self::buildTsFilter('created_at', $days, $start, $end, '_cre');

        $paidStmt = $this->pdo->prepare(
            "SELECT count(*)::int AS cnt, coalesce(sum(so_tien_vnd), 0)::bigint AS amt
             FROM giao_dich
             WHERE NOT la_demo AND trang_thai IN ('paid', 'thanh_cong') AND paid_at IS NOT NULL {$paidRangeSql}"
        );
        foreach ($paidParams as $k => $v) {
            $paidStmt->bindValue($k, $v, is_int($v) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
        $paidStmt->execute();
        $paidRow = $paidStmt->fetch(PDO::FETCH_ASSOC) ?: ['cnt' => 0, 'amt' => 0];

        $refundStmt = $this->pdo->prepare(
            "SELECT count(*)::int AS cnt, coalesce(sum(so_tien_vnd), 0)::bigint AS amt
             FROM giao_dich
             WHERE NOT la_demo AND trang_thai IN ('refunded', 'da_hoan_tien') {$refundRangeSql}"
        );
        foreach ($refundParams as $k => $v) {
            $refundStmt->bindValue($k, $v, is_int($v) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
        $refundStmt->execute();
        $refundRow = $refundStmt->fetch(PDO::FETCH_ASSOC) ?: ['cnt' => 0, 'amt' => 0];

        $exclStmt = $this->pdo->prepare(
            "SELECT
               count(*) FILTER (WHERE NOT la_demo AND trang_thai IN ('failed', 'that_bai'))::int AS failed_count,
               count(*) FILTER (WHERE NOT la_demo AND trang_thai IN ('pending', 'processing', 'khoi_tao', 'cho_thanh_toan'))::int AS pending_count,
               count(*) FILTER (WHERE NOT la_demo AND trang_thai IN ('cancelled', 'da_huy', 'expired', 'het_han'))::int AS cancelled_expired_count,
               count(*) FILTER (WHERE la_demo OR trang_thai = 'simulated')::int AS simulated_count
             FROM giao_dich
             WHERE 1=1 {$createdRangeSql}"
        );
        foreach ($createdParams as $k => $v) {
            $exclStmt->bindValue($k, $v, is_int($v) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
        $exclStmt->execute();
        $exclRow = $exclStmt->fetch(PDO::FETCH_ASSOC) ?: [];

        $paidRevenue = (int)($paidRow['amt'] ?? 0);
        $refundedVnd = (int)($refundRow['amt'] ?? 0);
        $grossRevenue = $paidRevenue + $refundedVnd;

        return [
            'paidTransactions' => (int)($paidRow['cnt'] ?? 0),
            'paidRevenueVnd' => $paidRevenue,
            'refundedTransactions' => (int)($refundRow['cnt'] ?? 0),
            'refundedVnd' => $refundedVnd,
            'grossRevenueVnd' => $grossRevenue,
            'netRevenueVnd' => $grossRevenue - $refundedVnd,
            'excludedCounts' => [
                'failed' => (int)($exclRow['failed_count'] ?? 0),
                'pending' => (int)($exclRow['pending_count'] ?? 0),
                'cancelledOrExpired' => (int)($exclRow['cancelled_expired_count'] ?? 0),
                'simulated' => (int)($exclRow['simulated_count'] ?? 0),
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function conversion(string $start = '', string $end = ''): array
    {
        $row = $this->pdo->query(
            "WITH registered AS (
               SELECT a.id
               FROM accounts a
               JOIN account_roles ar ON ar.account_id = a.id AND ar.role_id = 'student'
               WHERE a.status = 'active'
               GROUP BY a.id
             ),
             active_subs AS (
               SELECT DISTINCT dk.ma_tai_khoan, dk.nguon_kich_hoat
               FROM dang_ky_pre dk
               JOIN registered r ON r.id = dk.ma_tai_khoan
               WHERE dk.trang_thai = 'active' AND dk.ngay_het_han > now()
             )
             SELECT (SELECT count(*)::int FROM registered) AS total_students,
                    (SELECT count(DISTINCT ma_tai_khoan)::int FROM active_subs) AS active_pre,
                    (SELECT count(DISTINCT ma_tai_khoan)::int FROM active_subs WHERE nguon_kich_hoat = 'thanh_toan') AS active_pre_paid,
                    (SELECT count(DISTINCT ma_tai_khoan)::int FROM active_subs WHERE nguon_kich_hoat = 'cap_tay') AS active_pre_manual,
                    (SELECT count(DISTINCT ma_tai_khoan)::int FROM active_subs WHERE nguon_kich_hoat NOT IN ('thanh_toan', 'cap_tay')) AS active_pre_other"
        )->fetch(PDO::FETCH_ASSOC) ?: [];

        $totalStudents = (int)($row['total_students'] ?? 0);
        $activePre = (int)($row['active_pre'] ?? 0);
        $activePrePaid = (int)($row['active_pre_paid'] ?? 0);
        $activePreManual = (int)($row['active_pre_manual'] ?? 0);
        $activePreOther = (int)($row['active_pre_other'] ?? 0);
        $conversionPct = $totalStudents === 0 ? 0.0 : round(100.0 * $activePre / $totalStudents, 2);
        $paidConversionPct = $totalStudents === 0 ? 0.0 : round(100.0 * $activePrePaid / $totalStudents, 2);

        $periodConverted = null;
        if ($start !== '' || $end !== '') {
            $clauses = ["dk.nguon_kich_hoat = 'thanh_toan'", "dk.trang_thai <> 'refunded'"];
            $params = [];
            if ($start !== '') {
                $clauses[] = "dk.created_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')";
                $params[':start_date'] = $start;
            }
            if ($end !== '') {
                $clauses[] = "dk.created_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')";
                $params[':end_date'] = $end;
            }
            $pSql = implode(' AND ', $clauses);
            $pStmt = $this->pdo->prepare(
                "SELECT count(DISTINCT dk.ma_tai_khoan)::int
                 FROM dang_ky_pre dk
                 JOIN accounts a ON a.id = dk.ma_tai_khoan AND a.status = 'active'
                 JOIN account_roles ar ON ar.account_id = a.id AND ar.role_id = 'student'
                 WHERE {$pSql}"
            );
            $pStmt->execute($params);
            $periodConverted = (int)$pStmt->fetchColumn();
        }

        return [
            'total_students' => $totalStudents,
            'active_pre' => $activePre,
            'active_pre_paid' => $activePrePaid,
            'active_pre_manual' => $activePreManual,
            'active_pre_other' => $activePreOther,
            'conversion_pct' => $conversionPct,
            'paid_conversion_pct' => $paidConversionPct,
            'period_converted_students' => $periodConverted,
            'formula' => 'Tỷ lệ chuyển đổi = (Số tài khoản học sinh active đang có dang_ky_pre active còn hạn [không trùng tài khoản, loại simulated/failed/pending/revoked/refunded] / Tổng tài khoản học sinh active) × 100%; tách riêng nguồn thanh_toan và cap_tay.',
        ];
    }

    /**
     * @return array{0: string, 1: array<string, mixed>}
     */
    private static function buildTsFilter(string $column, int $days, string $start, string $end, string $suffix = ''): array
    {
        $clauses = [];
        $params = [];
        if ($start !== '' || $end !== '') {
            if ($start !== '') {
                $key = ':start_date' . $suffix;
                $clauses[] = "{$column} >= (CAST({$key} AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')";
                $params[$key] = $start;
            }
            if ($end !== '') {
                $key = ':end_date' . $suffix;
                $clauses[] = "{$column} < ((CAST({$key} AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')";
                $params[$key] = $end;
            }
        } else {
            $key = ':days' . $suffix;
            $clauses[] = "{$column} >= now() - (CAST({$key} AS int) * interval '1 day')";
            $params[$key] = $days;
        }
        return [' AND ' . implode(' AND ', $clauses), $params];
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
