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
     * @return array{items: array<int, array<string, mixed>>, total: int, page: int, limit: int, summary: array<string, mixed>}
     */
    public function listSubscriptions(string $status, string $q, int $page, int $limit): array
    {
        $offset = ($page - 1) * $limit;
        $stmt = $this->pdo->prepare(
            "SELECT dk.ma_dang_ky, dk.ma_tai_khoan AS account_id, a.email, a.full_name,
                    dk.ma_goi, p.ten_goi AS plan_name, dk.ngay_bat_dau, dk.ngay_het_han,
                    CASE
                      WHEN dk.trang_thai = 'active' AND dk.ngay_het_han <= NOW() THEN 'expired'
                      ELSE dk.trang_thai
                    END AS status,
                    dk.trang_thai AS raw_status,
                    (dk.trang_thai = 'active' AND dk.ngay_het_han > NOW() AND dk.ngay_het_han <= NOW() + INTERVAL '7 days') AS expiring_soon,
                    CASE
                      WHEN dk.trang_thai = 'active' AND dk.ngay_het_han > NOW()
                      THEN GREATEST(1, CEIL(EXTRACT(EPOCH FROM (dk.ngay_het_han - NOW())) / 86400.0))::int
                      ELSE 0
                    END AS days_remaining,
                    dk.nguon_kich_hoat, dk.ma_thanh_toan, dk.huy_luc, dk.created_at,
                    COUNT(*) OVER()::int AS total
             FROM dang_ky_pre dk
             JOIN accounts a ON a.id = dk.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.ma_goi = dk.ma_goi
             WHERE (
               CAST(:status_empty AS text) = ''
               OR (:status_1 = 'active' AND dk.trang_thai = 'active' AND dk.ngay_het_han > NOW())
               OR (:status_2 = 'expired' AND (dk.trang_thai = 'expired' OR (dk.trang_thai = 'active' AND dk.ngay_het_han <= NOW())))
               OR (:status_3 = 'expiring_soon' AND dk.trang_thai = 'active' AND dk.ngay_het_han > NOW() AND dk.ngay_het_han <= NOW() + INTERVAL '7 days')
               OR (:status_4 IN ('revoked', 'refunded') AND dk.trang_thai = :status_5)
             )
               AND (
                 CAST(:q_empty AS text) = ''
                 OR COALESCE(a.email,'') ILIKE '%'||:q1||'%'
                 OR a.full_name ILIKE '%'||:q2||'%'
                 OR dk.ma_dang_ky ILIKE '%'||:q3||'%'
                 OR COALESCE(p.ten_goi,'') ILIKE '%'||:q4||'%'
                 OR dk.ma_goi ILIKE '%'||:q5||'%'
               )
             ORDER BY
               CASE WHEN :status_sort = 'expiring_soon' THEN dk.ngay_het_han END ASC NULLS LAST,
               dk.created_at DESC,
               dk.ma_dang_ky DESC
             LIMIT :lim OFFSET :off"
        );
        $stmt->bindValue(':status_empty', $status);
        $stmt->bindValue(':status_1', $status);
        $stmt->bindValue(':status_2', $status);
        $stmt->bindValue(':status_3', $status);
        $stmt->bindValue(':status_4', $status);
        $stmt->bindValue(':status_5', $status);
        $stmt->bindValue(':status_sort', $status);
        $stmt->bindValue(':q_empty', $q);
        $stmt->bindValue(':q1', $q);
        $stmt->bindValue(':q2', $q);
        $stmt->bindValue(':q3', $q);
        $stmt->bindValue(':q4', $q);
        $stmt->bindValue(':q5', $q);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->bindValue(':off', $offset, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $total = isset($rows[0]['total']) ? (int)$rows[0]['total'] : 0;
        $items = array_map(static function (array $r): array {
            unset($r['total']);
            $r['expiring_soon'] = (bool)($r['expiring_soon'] ?? false);
            $r['days_remaining'] = (int)($r['days_remaining'] ?? 0);
            return $r;
        }, $rows);

        $sumRow = $this->pdo->query(
            "SELECT count(*) FILTER (WHERE trang_thai = 'active' AND ngay_het_han > now())::int AS active_count,
                    count(*) FILTER (WHERE trang_thai = 'active' AND ngay_het_han > now() AND ngay_het_han <= now() + interval '7 days')::int AS expiring_soon_count,
                    count(*) FILTER (WHERE trang_thai = 'expired' OR (trang_thai = 'active' AND ngay_het_han <= now()))::int AS expired_count,
                    count(*) FILTER (WHERE trang_thai = 'revoked')::int AS revoked_count,
                    count(*) FILTER (WHERE trang_thai = 'refunded')::int AS refunded_count,
                    count(*) FILTER (WHERE trang_thai = 'active' AND ngay_het_han > now() AND nguon_kich_hoat = 'thanh_toan')::int AS src_paid,
                    count(*) FILTER (WHERE trang_thai = 'active' AND ngay_het_han > now() AND nguon_kich_hoat = 'dung_thu')::int AS src_demo,
                    count(*) FILTER (WHERE trang_thai = 'active' AND ngay_het_han > now() AND nguon_kich_hoat = 'cap_tay')::int AS src_manual,
                    count(*) FILTER (WHERE trang_thai = 'active' AND ngay_het_han > now() AND nguon_kich_hoat = 'khuyen_mai')::int AS src_promo
             FROM dang_ky_pre"
        )->fetch(PDO::FETCH_ASSOC) ?: [];

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'summary' => [
                'active' => (int)($sumRow['active_count'] ?? 0),
                'expiringSoon' => (int)($sumRow['expiring_soon_count'] ?? 0),
                'expired' => (int)($sumRow['expired_count'] ?? 0),
                'revoked' => (int)($sumRow['revoked_count'] ?? 0),
                'refunded' => (int)($sumRow['refunded_count'] ?? 0),
                'bySource' => [
                    'thanh_toan' => (int)($sumRow['src_paid'] ?? 0),
                    'dung_thu' => (int)($sumRow['src_demo'] ?? 0),
                    'cap_tay' => (int)($sumRow['src_manual'] ?? 0),
                    'khuyen_mai' => (int)($sumRow['src_promo'] ?? 0),
                ],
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

    public function planCodeExists(string $code): bool
    {
        $stmt = $this->pdo->prepare('SELECT 1 FROM goi_pre WHERE ma_goi = :code LIMIT 1');
        $stmt->execute([':code' => $code]);
        return (bool)$stmt->fetchColumn();
    }

    /**
     * @param array{name: string, durationDays: int, priceVnd: int, description: string, benefitsJson: string, code?: ?string, sortOrder?: int} $input
     * @return array<string, mixed>
     */
    public function createPlan(array $input): array
    {
        $customCode = isset($input['code']) && is_string($input['code']) && trim($input['code']) !== ''
            ? trim($input['code'])
            : null;
        $sortOrder = isset($input['sortOrder']) && is_int($input['sortOrder']) ? $input['sortOrder'] : 0;

        $stmt = $this->pdo->prepare(
            "INSERT INTO goi_pre(ma_goi, ten_goi, so_ngay, gia_vnd, mo_ta, quyen_loi, thu_tu)
             VALUES (COALESCE(:code, 'VIP_' || replace(gen_random_uuid()::text,'-','')), :name, :days, :price, :desc, CAST(:benefits AS jsonb), :sort)
             RETURNING id, ma_goi AS code, ten_goi AS name, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits, thu_tu AS sort_order, dang_ban AS active, created_at, updated_at"
        );
        $stmt->execute([
            ':code' => $customCode,
            ':name' => $input['name'],
            ':days' => $input['durationDays'],
            ':price' => $input['priceVnd'],
            ':desc' => $input['description'],
            ':benefits' => $input['benefitsJson'],
            ':sort' => $sortOrder,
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
             WHERE NOT t.la_demo AND (CAST(:status_empty AS text) = \'\' OR t.trang_thai = :status)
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
    public function transactionsDetailed(
        string $status,
        string $accountFilter,
        string $startDate,
        string $endDate,
        int $page = 1,
        int $limit = 50,
        string $methodFilter = ''
    ): array {
        $offset = ($page - 1) * $limit;
        $stmt = $this->pdo->prepare(
            "SELECT t.id, t.ma_giao_dich, t.ma_tai_khoan AS account_id, a.email, a.full_name,
                    t.goi_id AS plan_id, COALESCE(t.ten_goi,p.ten_goi) AS plan_name,
                    t.nha_cung_cap AS provider, t.phuong_thuc, t.ma_tham_chieu_cong AS provider_transaction_id,
                    t.ma_tham_chieu_client AS client_reference,
                    t.trang_thai AS status, t.so_tien_vnd AS amount_vnd,
                    t.paid_at, t.refunded_at, t.expired_at, t.ghi_chu, t.created_at,
                    (t.trang_thai IN ('pending','processing','khoi_tao','cho_thanh_toan')
                     AND t.created_at <= NOW() - INTERVAL '15 minutes') AS is_overdue,
                    ROUND(GREATEST(0, EXTRACT(EPOCH FROM (NOW() - t.created_at)) / 60.0)::numeric, 1) AS pending_minutes,
                    COUNT(*) OVER()::int AS total
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.id = t.goi_id
             WHERE NOT t.la_demo
               AND (CAST(:status_empty AS text) = '' OR t.trang_thai = :status)
               AND (CAST(:method_empty AS text) = '' OR LOWER(COALESCE(NULLIF(t.phuong_thuc, ''), t.nha_cung_cap, '')) = LOWER(:method))
               AND (CAST(:account_empty AS text) = '' OR a.email ILIKE '%' || :account || '%' OR a.full_name ILIKE '%' || :account2 || '%' OR t.ma_giao_dich ILIKE '%' || :account3 || '%' OR COALESCE(t.ma_tham_chieu_client,'') ILIKE '%' || :account4 || '%')
               AND t.created_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
               AND t.created_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
             ORDER BY t.created_at DESC, t.id DESC
             LIMIT :lim OFFSET :off"
        );
        $stmt->bindValue(':status_empty', $status);
        $stmt->bindValue(':status', $status);
        $stmt->bindValue(':method_empty', $methodFilter);
        $stmt->bindValue(':method', $methodFilter);
        $stmt->bindValue(':account_empty', $accountFilter);
        $stmt->bindValue(':account', $accountFilter);
        $stmt->bindValue(':account2', $accountFilter);
        $stmt->bindValue(':account3', $accountFilter);
        $stmt->bindValue(':account4', $accountFilter);
        $stmt->bindValue(':start_date', $startDate);
        $stmt->bindValue(':end_date', $endDate);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->bindValue(':off', $offset, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $total = isset($rows[0]['total']) ? (int)$rows[0]['total'] : 0;
        $items = array_map(static function (array $r): array {
            unset($r['total']);
            $r['is_overdue'] = (bool)($r['is_overdue'] ?? false);
            $r['pending_minutes'] = (float)($r['pending_minutes'] ?? 0);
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
     * @return array<string, mixed>|null
     */
    public function findTransactionForCancelPending(string $id): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT t.id::text AS id, t.ma_giao_dich, t.ma_tai_khoan::text AS account_id,
                    a.email, a.full_name, t.trang_thai, t.la_demo, t.so_tien_vnd,
                    t.ma_tham_chieu_client AS client_reference, t.created_at, t.expired_at,
                    ROUND(GREATEST(0, EXTRACT(EPOCH FROM (NOW() - t.created_at)) / 60.0)::numeric, 1) AS pending_minutes,
                    (COALESCE(t.expired_at, t.created_at + INTERVAL '15 minutes') <= NOW()) AS is_stale
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             WHERE t.id = CAST(:id AS uuid)
             FOR UPDATE OF t"
        );
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['la_demo'] = (bool)($row['la_demo'] ?? false);
        $row['is_stale'] = (bool)($row['is_stale'] ?? false);
        $row['pending_minutes'] = (float)($row['pending_minutes'] ?? 0);
        return $row;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function markPendingTransactionClosed(string $id, string $newStatus, string $note): ?array
    {
        $stmt = $this->pdo->prepare(
            "UPDATE giao_dich
             SET trang_thai = :st,
                 expired_at = COALESCE(expired_at, NOW()),
                 ghi_chu = :note,
                 updated_at = NOW()
             WHERE id = CAST(:id AS uuid)
             RETURNING id::text AS id, ma_giao_dich, trang_thai AS status, la_demo,
                       so_tien_vnd AS amount_vnd, ma_tham_chieu_client AS client_reference,
                       expired_at, ghi_chu, updated_at"
        );
        $stmt->execute([
            ':st' => $newStatus,
            ':note' => $note,
            ':id' => $id,
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['la_demo'] = (bool)($row['la_demo'] ?? false);
        return $row;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function stalePendingTransactions(int $limit = 200): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT t.id, t.ma_giao_dich, t.nha_cung_cap AS provider, t.phuong_thuc, t.la_demo,
                    t.ma_tham_chieu_cong AS provider_transaction_id, t.ma_tham_chieu_client AS client_reference,
                    t.ma_tai_khoan AS account_id, a.email, a.full_name,
                    COALESCE(t.ten_goi, p.ten_goi) AS plan_name,
                    t.so_tien_vnd AS amount_vnd, t.trang_thai AS status, t.created_at,
                    ROUND((EXTRACT(EPOCH FROM (now() - t.created_at)) / 60.0)::numeric, 1) AS pending_minutes
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.id = t.goi_id
             WHERE NOT t.la_demo
               AND t.trang_thai IN ('pending', 'processing', 'khoi_tao', 'cho_thanh_toan')
               AND t.created_at <= now() - interval '15 minutes'
             ORDER BY t.created_at ASC LIMIT :lim"
        );
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function staleDemoPendingTransactions(int $limit = 200): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT t.id, t.ma_giao_dich, t.nha_cung_cap AS provider, t.phuong_thuc AS payment_method, t.la_demo,
                    COALESCE(t.ma_tham_chieu_client, t.ma_giao_dich) AS client_reference,
                    t.ma_tai_khoan AS account_id, a.email, a.full_name,
                    COALESCE(t.ten_goi, p.ten_goi) AS plan_name,
                    t.so_tien_vnd AS amount_vnd, t.trang_thai AS status, t.created_at,
                    ROUND((EXTRACT(EPOCH FROM (now() - t.created_at)) / 60.0)::numeric, 1) AS pending_minutes
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.id = t.goi_id
             WHERE t.la_demo
               AND t.trang_thai = 'pending'
               AND COALESCE(t.expired_at, t.created_at + interval '15 minutes') <= now()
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
            "SELECT to_char(paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS \"month\", sum(so_tien_vnd)::text AS revenue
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
    public function revenueByPeriodRange(string $format, string $startDate, string $endDate): array
    {
        $safeFormat = $format === 'YYYY-MM-DD' ? 'YYYY-MM-DD' : 'YYYY-MM';
        $stmt = $this->pdo->prepare(
            "SELECT to_char(paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh', '{$safeFormat}') AS period,
                    count(*)::int AS transactions,
                    coalesce(sum(so_tien_vnd), 0)::text AS revenue_vnd
             FROM giao_dich
             WHERE NOT la_demo
               AND trang_thai IN ('paid','thanh_cong')
               AND paid_at IS NOT NULL
               AND paid_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
               AND paid_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
             GROUP BY 1 ORDER BY 1 DESC"
        );
        $stmt->bindValue(':start_date', $startDate);
        $stmt->bindValue(':end_date', $endDate);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function dailyDualSeries(string $startDate, string $endDate): array
    {
        $stmt = $this->pdo->prepare(
            "WITH days AS (
               SELECT gs::date AS day
               FROM generate_series(CAST(:s0 AS date), CAST(:e0 AS date), INTERVAL '1 day') AS gs
             ),
             real_agg AS (
               SELECT (paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
                      COUNT(*)::int AS real_transactions,
                      COALESCE(SUM(so_tien_vnd), 0)::bigint AS real_revenue_vnd
               FROM giao_dich
               WHERE NOT la_demo
                 AND trang_thai IN ('paid', 'thanh_cong')
                 AND paid_at IS NOT NULL
                 AND paid_at >= (CAST(:s1 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND paid_at < ((CAST(:e1 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
               GROUP BY 1
             ),
             demo_done AS (
               SELECT (COALESCE(completed_at, updated_at, created_at) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
                      COUNT(*)::int AS demo_completed_count,
                      COALESCE(SUM(so_tien_vnd), 0)::bigint AS demo_amount_vnd
               FROM giao_dich
               WHERE la_demo
                 AND trang_thai = 'simulated'
                 AND COALESCE(completed_at, updated_at, created_at) >= (CAST(:s2 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND COALESCE(completed_at, updated_at, created_at) < ((CAST(:e2 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
               GROUP BY 1
             ),
             demo_pend AS (
               SELECT (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
                      COUNT(*)::int AS demo_pending_count
               FROM giao_dich
               WHERE la_demo
                 AND trang_thai = 'pending'
                 AND created_at >= (CAST(:s3 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:e3 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
               GROUP BY 1
             )
             SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
                    COALESCE(r.real_revenue_vnd, 0)::bigint AS real_revenue_vnd,
                    COALESCE(r.real_transactions, 0)::int AS real_transactions,
                    COALESCE(dd.demo_amount_vnd, 0)::bigint AS demo_amount_vnd,
                    COALESCE(dd.demo_completed_count, 0)::int AS demo_completed_count,
                    COALESCE(dp.demo_pending_count, 0)::int AS demo_pending_count
             FROM days d
             LEFT JOIN real_agg r ON r.day = d.day
             LEFT JOIN demo_done dd ON dd.day = d.day
             LEFT JOIN demo_pend dp ON dp.day = d.day
             ORDER BY d.day ASC"
        );
        $stmt->execute([
            ':s0' => $startDate, ':e0' => $endDate,
            ':s1' => $startDate, ':e1' => $endDate,
            ':s2' => $startDate, ':e2' => $endDate,
            ':s3' => $startDate, ':e3' => $endDate,
        ]);
        return array_map(static fn(array $r): array => [
            'date' => (string)$r['date'],
            'realRevenueVnd' => (int)$r['real_revenue_vnd'],
            'realTransactions' => (int)$r['real_transactions'],
            'demoAmountVnd' => (int)$r['demo_amount_vnd'],
            'demoCompletedCount' => (int)$r['demo_completed_count'],
            'demoPendingCount' => (int)$r['demo_pending_count'],
        ], $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * @return array<string, mixed>
     */
    public function revenueSummaryRange(string $startDate, string $endDate, int $days): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE trang_thai IN ('paid','thanh_cong') AND paid_at IS NOT NULL
                 AND paid_at >= (CAST(:s1 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND paid_at < ((CAST(:e1 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')), 0)::bigint AS paid_vnd,
               COUNT(*) FILTER (WHERE trang_thai IN ('paid','thanh_cong') AND paid_at IS NOT NULL
                 AND paid_at >= (CAST(:s2 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND paid_at < ((CAST(:e2 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS paid_count,
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE trang_thai IN ('pending','processing','khoi_tao','cho_thanh_toan')
                 AND created_at >= (CAST(:s3 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:e3 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')), 0)::bigint AS pending_vnd,
               COUNT(*) FILTER (WHERE trang_thai IN ('pending','processing','khoi_tao','cho_thanh_toan')
                 AND created_at >= (CAST(:s4 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:e4 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS pending_count,
               COUNT(*) FILTER (WHERE trang_thai IN ('failed','that_bai')
                 AND created_at >= (CAST(:s5 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:e5 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS failed_count,
               COUNT(*) FILTER (WHERE trang_thai IN ('cancelled','da_huy','expired','het_han')
                 AND created_at >= (CAST(:s6 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:e6 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS cancelled_count,
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE trang_thai IN ('refunded','da_hoan_tien')
                 AND COALESCE(refunded_at, updated_at, created_at) >= (CAST(:s7 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND COALESCE(refunded_at, updated_at, created_at) < ((CAST(:e7 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')), 0)::bigint AS refunded_vnd,
               COUNT(*) FILTER (WHERE trang_thai IN ('refunded','da_hoan_tien')
                 AND COALESCE(refunded_at, updated_at, created_at) >= (CAST(:s8 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND COALESCE(refunded_at, updated_at, created_at) < ((CAST(:e8 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS refunded_count
             FROM giao_dich
             WHERE NOT la_demo"
        );
        for ($i = 1; $i <= 8; $i++) {
            $stmt->bindValue(":s{$i}", $startDate);
            $stmt->bindValue(":e{$i}", $endDate);
        }
        $stmt->execute();
        $row = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
        $paidVnd = (int)($row['paid_vnd'] ?? 0);
        $paidCount = (int)($row['paid_count'] ?? 0);
        $refundedVnd = (int)($row['refunded_vnd'] ?? 0);

        return [
            'paid_vnd' => $paidVnd,
            'paid_count' => $paidCount,
            'net_vnd' => max(0, $paidVnd - $refundedVnd),
            'arpu_vnd' => $paidCount > 0 ? (int)round($paidVnd / $paidCount) : 0,
            'pending_vnd' => (int)($row['pending_vnd'] ?? 0),
            'pending_count' => (int)($row['pending_count'] ?? 0),
            'failed_count' => (int)($row['failed_count'] ?? 0),
            'cancelled_count' => (int)($row['cancelled_count'] ?? 0),
            'refunded_vnd' => $refundedVnd,
            'refunded_count' => (int)($row['refunded_count'] ?? 0),
            'currency' => 'VND',
            'days' => $days,
            'start' => $startDate,
            'end' => $endDate,
            'timezone' => 'Asia/Ho_Chi_Minh',
        ];
    }

    /**
     * Thống kê tổng quan riêng cho giao dịch mô phỏng (`la_demo = true`), tuyệt đối không trộn vào doanh thu thực.
     *
     * @return array<string, mixed>
     */
    public function demoSummaryRange(string $startDate, string $endDate): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE trang_thai = 'simulated'
                 AND COALESCE(completed_at, updated_at, created_at) >= (CAST(:s1 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND COALESCE(completed_at, updated_at, created_at) < ((CAST(:e1 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')), 0)::bigint AS completed_vnd,
               COUNT(*) FILTER (WHERE trang_thai = 'simulated'
                 AND COALESCE(completed_at, updated_at, created_at) >= (CAST(:s2 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND COALESCE(completed_at, updated_at, created_at) < ((CAST(:e2 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS completed_count,
               COUNT(DISTINCT ma_tai_khoan) FILTER (WHERE trang_thai = 'simulated'
                 AND COALESCE(completed_at, updated_at, created_at) >= (CAST(:s3 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND COALESCE(completed_at, updated_at, created_at) < ((CAST(:e3 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS unique_students,
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE trang_thai = 'pending'
                 AND COALESCE(expired_at, created_at + INTERVAL '15 minutes') > NOW()
                 AND created_at >= (CAST(:s4 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:e4 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')), 0)::bigint AS pending_vnd,
               COUNT(*) FILTER (WHERE trang_thai = 'pending'
                 AND COALESCE(expired_at, created_at + INTERVAL '15 minutes') > NOW()
                 AND created_at >= (CAST(:s5 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:e5 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS pending_count,
               COUNT(*) FILTER (WHERE trang_thai = 'pending'
                 AND COALESCE(expired_at, created_at + INTERVAL '15 minutes') <= NOW()
                 AND created_at >= (CAST(:s6 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:e6 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS overdue_pending_count,
               COUNT(*) FILTER (WHERE trang_thai IN ('expired', 'het_han', 'cancelled', 'da_huy', 'failed', 'that_bai')
                 AND created_at >= (CAST(:s7 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:e7 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS closed_count,
               COUNT(*) FILTER (WHERE created_at >= (CAST(:s8 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND created_at < ((CAST(:e8 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS total_attempts
             FROM giao_dich
             WHERE la_demo"
        );
        for ($i = 1; $i <= 8; $i++) {
            $stmt->bindValue(":s{$i}", $startDate);
            $stmt->bindValue(":e{$i}", $endDate);
        }
        $stmt->execute();
        $row = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
        $completedCount = (int)($row['completed_count'] ?? 0);
        $totalAttempts = (int)($row['total_attempts'] ?? 0);

        return [
            'completed_vnd' => (int)($row['completed_vnd'] ?? 0),
            'completed_count' => $completedCount,
            'unique_students' => (int)($row['unique_students'] ?? 0),
            'pending_vnd' => (int)($row['pending_vnd'] ?? 0),
            'pending_count' => (int)($row['pending_count'] ?? 0),
            'overdue_pending_count' => (int)($row['overdue_pending_count'] ?? 0),
            'expired_cancelled_count' => (int)($row['closed_count'] ?? 0),
            'total_attempts' => $totalAttempts,
            'completion_rate_pct' => $totalAttempts > 0 ? round(100.0 * $completedCount / $totalAttempts, 1) : 0.0,
            'currency' => 'VND',
        ];
    }

    /**
     * Phân bổ doanh thu thực, giá trị mô phỏng và số thuê bao đang hoạt động theo từng gói PRE.
     *
     * @return array<int, array<string, mixed>>
     */
    public function planBreakdown(string $startDate, string $endDate): array
    {
        $stmt = $this->pdo->prepare(
            "WITH real_by_plan AS (
               SELECT COALESCE(t.ma_goi, p.ma_goi, 'UNKNOWN') AS ma_goi,
                      COUNT(*)::int AS real_count,
                      COALESCE(SUM(t.so_tien_vnd), 0)::bigint AS real_revenue_vnd
               FROM giao_dich t
               LEFT JOIN goi_pre p ON p.id = t.goi_id
               WHERE NOT t.la_demo
                 AND t.trang_thai IN ('paid', 'thanh_cong')
                 AND t.paid_at IS NOT NULL
                 AND t.paid_at >= (CAST(:s1 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND t.paid_at < ((CAST(:e1 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
               GROUP BY 1
             ),
             demo_by_plan AS (
               SELECT COALESCE(t.ma_goi, p.ma_goi, 'UNKNOWN') AS ma_goi,
                      COUNT(*)::int AS demo_count,
                      COALESCE(SUM(t.so_tien_vnd), 0)::bigint AS demo_amount_vnd
               FROM giao_dich t
               LEFT JOIN goi_pre p ON p.id = t.goi_id
               WHERE t.la_demo
                 AND t.trang_thai = 'simulated'
                 AND COALESCE(t.completed_at, t.updated_at, t.created_at) >= (CAST(:s2 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND COALESCE(t.completed_at, t.updated_at, t.created_at) < ((CAST(:e2 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
               GROUP BY 1
             ),
             active_subs AS (
               SELECT ma_goi, COUNT(*)::int AS active_subscriptions
               FROM dang_ky_pre
               WHERE trang_thai = 'active' AND ngay_het_han > NOW()
               GROUP BY ma_goi
             )
             SELECT g.ma_goi, g.ten_goi AS plan_name, g.so_ngay AS duration_days, g.gia_vnd AS price_vnd,
                    g.dang_ban AS active,
                    COALESCE(r.real_revenue_vnd, 0)::bigint AS real_revenue_vnd,
                    COALESCE(r.real_count, 0)::int AS real_count,
                    COALESCE(d.demo_amount_vnd, 0)::bigint AS demo_amount_vnd,
                    COALESCE(d.demo_count, 0)::int AS demo_count,
                    COALESCE(s.active_subscriptions, 0)::int AS active_subscriptions
             FROM goi_pre g
             LEFT JOIN real_by_plan r ON r.ma_goi = g.ma_goi
             LEFT JOIN demo_by_plan d ON d.ma_goi = g.ma_goi
             LEFT JOIN active_subs s ON s.ma_goi = g.ma_goi
             ORDER BY g.thu_tu ASC, g.gia_vnd ASC, g.ma_goi ASC"
        );
        $stmt->execute([
            ':s1' => $startDate, ':e1' => $endDate,
            ':s2' => $startDate, ':e2' => $endDate,
        ]);
        return array_map(static fn(array $r): array => [
            'ma_goi' => (string)$r['ma_goi'],
            'plan_name' => (string)$r['plan_name'],
            'duration_days' => (int)$r['duration_days'],
            'price_vnd' => (int)$r['price_vnd'],
            'active' => (bool)$r['active'],
            'real_revenue_vnd' => (int)$r['real_revenue_vnd'],
            'real_count' => (int)$r['real_count'],
            'demo_amount_vnd' => (int)$r['demo_amount_vnd'],
            'demo_count' => (int)$r['demo_count'],
            'active_subscriptions' => (int)$r['active_subscriptions'],
        ], $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * Phân bổ giao dịch thực & mô phỏng theo phương thức thanh toán (VietQR, MoMo, ZaloPay, VNPay...).
     *
     * @return array<int, array<string, mixed>>
     */
    public function methodBreakdown(string $startDate, string $endDate): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
               LOWER(COALESCE(NULLIF(BTRIM(phuong_thuc), ''), NULLIF(BTRIM(nha_cung_cap), ''), 'other')) AS method,
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE NOT la_demo AND trang_thai IN ('paid', 'thanh_cong') AND paid_at IS NOT NULL
                 AND paid_at >= (CAST(:s1 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND paid_at < ((CAST(:e1 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')), 0)::bigint AS real_revenue_vnd,
               COUNT(*) FILTER (WHERE NOT la_demo AND trang_thai IN ('paid', 'thanh_cong') AND paid_at IS NOT NULL
                 AND paid_at >= (CAST(:s2 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND paid_at < ((CAST(:e2 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS real_count,
               COALESCE(SUM(so_tien_vnd) FILTER (WHERE la_demo AND trang_thai = 'simulated'
                 AND COALESCE(completed_at, updated_at, created_at) >= (CAST(:s3 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND COALESCE(completed_at, updated_at, created_at) < ((CAST(:e3 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')), 0)::bigint AS demo_amount_vnd,
               COUNT(*) FILTER (WHERE la_demo AND trang_thai = 'simulated'
                 AND COALESCE(completed_at, updated_at, created_at) >= (CAST(:s4 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND COALESCE(completed_at, updated_at, created_at) < ((CAST(:e4 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS demo_count
             FROM giao_dich
             WHERE (
               (NOT la_demo AND trang_thai IN ('paid', 'thanh_cong') AND paid_at IS NOT NULL
                 AND paid_at >= (CAST(:s5 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND paid_at < ((CAST(:e5 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
               OR (la_demo AND trang_thai = 'simulated'
                 AND COALESCE(completed_at, updated_at, created_at) >= (CAST(:s6 AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                 AND COALESCE(completed_at, updated_at, created_at) < ((CAST(:e6 AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
             )
             GROUP BY 1
             ORDER BY (COALESCE(SUM(so_tien_vnd) FILTER (WHERE NOT la_demo AND trang_thai IN ('paid', 'thanh_cong')), 0)
                       + COALESCE(SUM(so_tien_vnd) FILTER (WHERE la_demo AND trang_thai = 'simulated'), 0)) DESC, 1 ASC"
        );
        for ($i = 1; $i <= 6; $i++) {
            $stmt->bindValue(":s{$i}", $startDate);
            $stmt->bindValue(":e{$i}", $endDate);
        }
        $stmt->execute();
        return array_map(static fn(array $r): array => [
            'method' => (string)$r['method'],
            'real_revenue_vnd' => (int)$r['real_revenue_vnd'],
            'real_count' => (int)$r['real_count'],
            'demo_amount_vnd' => (int)$r['demo_amount_vnd'],
            'demo_count' => (int)$r['demo_count'],
        ], $stmt->fetchAll(PDO::FETCH_ASSOC));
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
             ),
             src AS (
               SELECT
                 count(*) FILTER (WHERE trang_thai = 'active' AND ngay_het_han > now() AND nguon_kich_hoat = 'thanh_toan')::int AS thanh_toan,
                 count(*) FILTER (WHERE trang_thai = 'active' AND ngay_het_han > now() AND nguon_kich_hoat = 'dung_thu')::int AS dung_thu,
                 count(*) FILTER (WHERE trang_thai = 'active' AND ngay_het_han > now() AND nguon_kich_hoat = 'cap_tay')::int AS cap_tay,
                 count(*) FILTER (WHERE trang_thai = 'active' AND ngay_het_han > now() AND nguon_kich_hoat = 'khuyen_mai')::int AS khuyen_mai,
                 count(*) FILTER (WHERE trang_thai = 'active' AND ngay_het_han > now() AND ngay_het_han <= now() + interval '7 days')::int AS expiring_soon
               FROM dang_ky_pre
             )
             SELECT registered.n AS total_students, vip.n AS active_pre,
                    CASE WHEN registered.n = 0 THEN 0 ELSE round(100.0 * vip.n / registered.n, 2) END AS conversion_pct,
                    src.thanh_toan, src.dung_thu, src.cap_tay, src.khuyen_mai, src.expiring_soon
             FROM registered, vip, src"
        )->fetch(PDO::FETCH_ASSOC);

        if (!$row) {
            return [
                'total_students' => 0,
                'active_pre' => 0,
                'conversion_pct' => 0,
                'expiring_soon' => 0,
                'by_source' => ['thanh_toan' => 0, 'dung_thu' => 0, 'cap_tay' => 0, 'khuyen_mai' => 0],
            ];
        }

        return [
            'total_students' => (int)($row['total_students'] ?? 0),
            'active_pre' => (int)($row['active_pre'] ?? 0),
            'conversion_pct' => (float)($row['conversion_pct'] ?? 0),
            'expiring_soon' => (int)($row['expiring_soon'] ?? 0),
            'by_source' => [
                'thanh_toan' => (int)($row['thanh_toan'] ?? 0),
                'dung_thu' => (int)($row['dung_thu'] ?? 0),
                'cap_tay' => (int)($row['cap_tay'] ?? 0),
                'khuyen_mai' => (int)($row['khuyen_mai'] ?? 0),
            ],
        ];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, total: int, page: int, limit: int, summary: array<string, int>}
     */
    public function demoTransactionsPaged(
        string $status = '',
        string $method = '',
        string $q = '',
        ?string $startDate = null,
        ?string $endDate = null,
        int $page = 1,
        int $limit = 20
    ): array {
        $offset = ($page - 1) * $limit;
        $hasRange = $startDate !== null && $startDate !== '' && $endDate !== null && $endDate !== '';
        $dateClause = $hasRange
            ? " AND t.created_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                AND t.created_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')"
            : '';

        $stmt = $this->pdo->prepare(
            "SELECT t.id, t.ma_giao_dich, COALESCE(t.ma_tham_chieu_client, t.ma_giao_dich) AS client_reference,
                    COALESCE(t.ten_goi, p.ten_goi) AS plan_name,
                    t.so_tien_vnd AS amount_vnd, t.phuong_thuc AS payment_method, t.trang_thai AS status,
                    (t.trang_thai = 'pending' AND COALESCE(t.expired_at, t.created_at + INTERVAL '15 minutes') <= NOW()) AS is_overdue,
                    ROUND(GREATEST(0, EXTRACT(EPOCH FROM (NOW() - t.created_at)) / 60.0)::numeric, 1) AS pending_minutes,
                    t.created_at, t.completed_at, t.expired_at, t.ghi_chu, a.email, a.full_name,
                    COUNT(*) OVER()::int AS total
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.id = t.goi_id
             WHERE t.la_demo
               AND (
                 CAST(:status_empty AS text) = ''
                 OR (:status_1 = 'overdue_pending' AND t.trang_thai = 'pending' AND COALESCE(t.expired_at, t.created_at + INTERVAL '15 minutes') <= NOW())
                 OR (:status_2 <> 'overdue_pending' AND t.trang_thai = :status_3)
               )
               AND (CAST(:method_empty AS text) = '' OR LOWER(COALESCE(t.phuong_thuc, '')) = LOWER(:method))
               AND (
                 CAST(:q_empty AS text) = ''
                 OR COALESCE(a.email, '') ILIKE '%' || :q1 || '%'
                 OR COALESCE(a.full_name, '') ILIKE '%' || :q2 || '%'
                 OR COALESCE(t.ma_tham_chieu_client, '') ILIKE '%' || :q3 || '%'
                 OR t.ma_giao_dich ILIKE '%' || :q4 || '%'
                 OR COALESCE(t.ten_goi, p.ten_goi, '') ILIKE '%' || :q5 || '%'
               )
               {$dateClause}
             ORDER BY t.created_at DESC, t.id DESC
             LIMIT :lim OFFSET :off"
        );
        $stmt->bindValue(':status_empty', $status);
        $stmt->bindValue(':status_1', $status);
        $stmt->bindValue(':status_2', $status);
        $stmt->bindValue(':status_3', $status);
        $stmt->bindValue(':method_empty', $method);
        $stmt->bindValue(':method', $method);
        $stmt->bindValue(':q_empty', $q);
        $stmt->bindValue(':q1', $q);
        $stmt->bindValue(':q2', $q);
        $stmt->bindValue(':q3', $q);
        $stmt->bindValue(':q4', $q);
        $stmt->bindValue(':q5', $q);
        if ($hasRange) {
            $stmt->bindValue(':start_date', $startDate);
            $stmt->bindValue(':end_date', $endDate);
        }
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->bindValue(':off', $offset, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $total = isset($rows[0]['total']) ? (int)$rows[0]['total'] : 0;
        $items = array_map(static function (array $r): array {
            unset($r['total']);
            $r['is_overdue'] = (bool)($r['is_overdue'] ?? false);
            $r['pending_minutes'] = (float)($r['pending_minutes'] ?? 0);
            return $r;
        }, $rows);

        $sumRow = $this->pdo->query(
            "SELECT
               COUNT(*) FILTER (WHERE trang_thai = 'simulated')::int AS simulated_count,
               COUNT(*) FILTER (WHERE trang_thai = 'pending' AND COALESCE(expired_at, created_at + INTERVAL '15 minutes') > NOW())::int AS active_pending_count,
               COUNT(*) FILTER (WHERE trang_thai = 'pending' AND COALESCE(expired_at, created_at + INTERVAL '15 minutes') <= NOW())::int AS overdue_pending_count,
               COUNT(*) FILTER (WHERE trang_thai IN ('expired', 'het_han', 'cancelled', 'da_huy', 'failed', 'that_bai'))::int AS closed_count
             FROM giao_dich
             WHERE la_demo"
        )->fetch(PDO::FETCH_ASSOC) ?: [];

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'summary' => [
                'simulated' => (int)($sumRow['simulated_count'] ?? 0),
                'pending' => (int)($sumRow['active_pending_count'] ?? 0),
                'overduePending' => (int)($sumRow['overdue_pending_count'] ?? 0),
                'closed' => (int)($sumRow['closed_count'] ?? 0),
            ],
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listTransactionsForCsv(
        string $scope,
        string $status,
        string $method,
        string $accountFilter,
        string $startDate,
        string $endDate,
        int $limit = 10000
    ): array {
        $scopeClause = match ($scope) {
            'real' => 'NOT t.la_demo',
            'demo' => 't.la_demo',
            default => 'TRUE',
        };
        $stmt = $this->pdo->prepare(
            "SELECT t.id, t.ma_giao_dich, t.ma_tham_chieu_client AS client_reference,
                    t.la_demo, a.email, a.full_name,
                    COALESCE(t.ten_goi, p.ten_goi, t.ma_goi) AS plan_name,
                    t.nha_cung_cap AS provider, t.phuong_thuc AS payment_method,
                    t.trang_thai AS status, t.so_tien_vnd AS amount_vnd,
                    t.created_at, t.paid_at, t.completed_at, t.refunded_at
             FROM giao_dich t
             JOIN accounts a ON a.id = t.ma_tai_khoan
             LEFT JOIN goi_pre p ON p.id = t.goi_id
             WHERE {$scopeClause}
               AND (CAST(:status_empty AS text) = '' OR t.trang_thai = :status)
               AND (CAST(:method_empty AS text) = '' OR LOWER(COALESCE(NULLIF(t.phuong_thuc, ''), t.nha_cung_cap, '')) = LOWER(:method))
               AND (CAST(:account_empty AS text) = '' OR a.email ILIKE '%' || :account || '%' OR a.full_name ILIKE '%' || :account2 || '%' OR t.ma_giao_dich ILIKE '%' || :account3 || '%' OR COALESCE(t.ma_tham_chieu_client,'') ILIKE '%' || :account4 || '%')
               AND t.created_at >= (CAST(:start_date AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
               AND t.created_at < ((CAST(:end_date AS date) + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
             ORDER BY t.created_at DESC, t.id DESC
             LIMIT :lim"
        );
        $stmt->bindValue(':status_empty', $status);
        $stmt->bindValue(':status', $status);
        $stmt->bindValue(':method_empty', $method);
        $stmt->bindValue(':method', $method);
        $stmt->bindValue(':account_empty', $accountFilter);
        $stmt->bindValue(':account', $accountFilter);
        $stmt->bindValue(':account2', $accountFilter);
        $stmt->bindValue(':account3', $accountFilter);
        $stmt->bindValue(':account4', $accountFilter);
        $stmt->bindValue(':start_date', $startDate);
        $stmt->bindValue(':end_date', $endDate);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}
