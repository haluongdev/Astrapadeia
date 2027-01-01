<?php

declare(strict_types=1);

namespace Scholyx\Modules\Billing\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * StudentBillingRepository — Persistence for student PRE/VIP plans, unified `giao_dich` transactions.
 */
final class StudentBillingRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listActivePlans(): array
    {
        $stmt = $this->pdo->query(
            'SELECT id, ma_goi AS code, ten_goi AS name, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits
             FROM goi_pre WHERE dang_ban = true AND gia_vnd > 0 ORDER BY thu_tu ASC, gia_vnd ASC, id ASC'
        );
        $items = $stmt ? $stmt->fetchAll(PDO::FETCH_ASSOC) : [];
        foreach ($items as &$row) {
            $row['benefits'] = DatabaseConnection::decodeJson($row['benefits'] ?? '[]', []);
        }
        unset($row);
        return $items;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listTransactionsForAccount(string $accountId): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT t.id,
                    t.ma_tham_chieu_client AS client_reference,
                    CASE
                      WHEN t.la_demo
                       AND t.trang_thai = 'pending'
                       AND COALESCE(t.expired_at, t.created_at + INTERVAL '15 minutes') <= NOW()
                      THEN 'expired'
                      ELSE t.trang_thai
                    END AS status,
                    t.so_tien_vnd AS amount_vnd,
                    t.nha_cung_cap AS provider,
                    t.phuong_thuc AS payment_method,
                    COALESCE(t.ma_goi, p.ma_goi, p2.ma_goi) AS plan_code,
                    t.la_demo AS is_demo,
                    t.loai_giao_dich AS transaction_type,
                    t.created_at,
                    t.completed_at AS demo_completed_at,
                    COALESCE(t.expired_at, CASE WHEN t.la_demo THEN t.created_at + INTERVAL '15 minutes' ELSE NULL END) AS expires_at,
                    COALESCE(t.ten_goi, p.ten_goi, p2.ten_goi) AS plan_name,
                    COALESCE(p.so_ngay, p2.so_ngay) AS duration_days
             FROM giao_dich t
             LEFT JOIN goi_pre p ON p.id = t.goi_id
             LEFT JOIN goi_pre p2 ON t.goi_id IS NULL AND p2.ma_goi = t.ma_goi
             WHERE t.ma_tai_khoan = :acc
             ORDER BY t.created_at DESC LIMIT 100"
        );
        $stmt->execute([':acc' => $accountId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findActivePlanForShare(string $planId): ?array
    {
        $stmt = $this->pdo->prepare('SELECT id, gia_vnd AS price_vnd FROM goi_pre WHERE id = :id AND dang_ban = true AND gia_vnd > 0 FOR SHARE');
        $stmt->execute([':id' => $planId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @return array<string, mixed>
     */
    public function createSimulationTransaction(string $accountId, string $planId, mixed $priceVnd): array
    {
        $ins = $this->pdo->prepare(
            "INSERT INTO giao_dich(
               ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi,
               nha_cung_cap, loai_giao_dich, la_demo, trang_thai, so_tien_vnd
             )
             SELECT gen_random_uuid()::text, :acc, id, ma_goi, ten_goi,
                    'scholyx_demo', 'demo', true, 'pending', :amt
             FROM goi_pre WHERE id = :plan
             RETURNING id, trang_thai AS status, so_tien_vnd AS amount_vnd, la_demo, loai_giao_dich, created_at"
        );
        $ins->execute([
            ':acc' => $accountId,
            ':plan' => $planId,
            ':amt' => $priceVnd,
        ]);
        return $ins->fetch(PDO::FETCH_ASSOC) ?: [];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findDemoTransactionForUpdate(string $id, string $accountId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT gd.id, gd.trang_thai AS status, gd.ma_giao_dich, gd.goi_id::text AS goi_id, gd.ma_goi,
                    gp.ma_goi AS plan_code, gp.so_ngay AS duration_days
             FROM giao_dich gd
             LEFT JOIN goi_pre gp ON gp.id = gd.goi_id OR gp.ma_goi = gd.ma_goi
             WHERE gd.id = :id AND gd.ma_tai_khoan = :acc AND gd.nha_cung_cap = 'scholyx_demo'
             FOR UPDATE OF gd"
        );
        $stmt->execute([':id' => $id, ':acc' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @return array<string, mixed>
     */
    public function markTransactionSimulated(string $id, ?string $subscriptionId = null): array
    {
        $upd = $this->pdo->prepare(
            "UPDATE giao_dich
             SET trang_thai = 'simulated',
                 la_demo = true,
                 loai_giao_dich = 'demo',
                 ma_dang_ky = COALESCE(:sub_id, ma_dang_ky),
                 da_kich_hoat = (:sub_id IS NOT NULL),
                 completed_at = NOW(),
                 updated_at = NOW()
             WHERE id = :id
             RETURNING id, trang_thai AS status, completed_at AS demo_completed_at, ma_dang_ky"
        );
        $upd->execute([':id' => $id, ':sub_id' => $subscriptionId]);
        return $upd->fetch(PDO::FETCH_ASSOC) ?: [];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function createPreDemoTransaction(
        string $accountId,
        string $clientReference,
        string $planCode,
        string $planName,
        int $amountVnd,
        string $method,
        ?string $planUuid = null,
        ?string $canonicalPlanCode = null
    ): ?array {
        $stmt = $this->pdo->prepare(
            <<<'SQL'
            INSERT INTO giao_dich(
              ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ma_tham_chieu_client, ten_goi, so_tien_vnd, phuong_thuc,
              nha_cung_cap, loai_giao_dich, la_demo, expired_at, du_lieu_doi_soat
            )
            VALUES (
              gen_random_uuid()::text, :acc, CAST(:goi_id AS uuid), :ma_goi, :ref, :name, :amt, :method,
              'pre_demo', 'demo', true, NOW() + INTERVAL '15 minutes',
              jsonb_build_object('plan_code', CAST(:code AS text), 'canonical_plan_code', CAST(:canon AS text))
            )
            ON CONFLICT (ma_tai_khoan, ma_tham_chieu_client) WHERE ma_tham_chieu_client IS NOT NULL DO NOTHING
            RETURNING id, ma_tham_chieu_client AS client_reference, trang_thai AS status, ma_goi, so_tien_vnd AS amount_vnd, created_at, expired_at AS expires_at
            SQL
        );
        $stmt->execute([
            ':acc' => $accountId,
            ':goi_id' => $planUuid,
            ':ma_goi' => $canonicalPlanCode,
            ':ref' => $clientReference,
            ':code' => $planCode,
            ':canon' => $canonicalPlanCode ?? $planCode,
            ':name' => $planName,
            ':amt' => $amountVnd,
            ':method' => $method,
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findPendingPreDemoForUpdate(string $accountId, string $reference): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
               id::text AS id,
               ma_giao_dich,
               ma_tham_chieu_client AS client_reference,
               goi_id::text AS goi_id,
               ma_goi,
               ten_goi,
               so_tien_vnd,
               trang_thai,
               created_at,
               expired_at,
               (COALESCE(expired_at, created_at + INTERVAL '15 minutes') <= NOW()) AS is_expired,
               du_lieu_doi_soat->>'plan_code' AS plan_code,
               du_lieu_doi_soat->>'canonical_plan_code' AS canonical_plan_code
             FROM giao_dich
             WHERE ma_tham_chieu_client = :ref
               AND ma_tai_khoan = :acc
               AND trang_thai IN ('pending', 'expired')
               AND la_demo = true
               AND nha_cung_cap = 'pre_demo'
             FOR UPDATE"
        );
        $stmt->execute([':ref' => $reference, ':acc' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    public function markPreDemoExpired(string $accountId, string $reference): void
    {
        $stmt = $this->pdo->prepare(
            "UPDATE giao_dich
             SET trang_thai = 'expired',
                 expired_at = COALESCE(expired_at, created_at + INTERVAL '15 minutes'),
                 updated_at = NOW()
             WHERE ma_tham_chieu_client = :ref
               AND ma_tai_khoan = :acc
               AND trang_thai = 'pending'
               AND la_demo = true
               AND nha_cung_cap = 'pre_demo'"
        );
        $stmt->execute([':ref' => $reference, ':acc' => $accountId]);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function completePreDemoTransaction(
        string $accountId,
        string $reference,
        ?string $subscriptionId = null,
        ?string $canonicalPlanCode = null,
        ?string $planUuid = null
    ): ?array {
        $stmt = $this->pdo->prepare(
            "UPDATE giao_dich
             SET trang_thai = 'simulated',
                 ma_dang_ky = COALESCE(:sub_id, ma_dang_ky),
                 ma_goi = COALESCE(:ma_goi, ma_goi),
                 goi_id = COALESCE(CAST(:goi_id AS uuid), goi_id),
                 da_kich_hoat = (:sub_id IS NOT NULL),
                 completed_at = NOW(),
                 updated_at = NOW()
             WHERE ma_tham_chieu_client = :ref
               AND ma_tai_khoan = :acc
               AND trang_thai = 'pending'
               AND la_demo = true
               AND nha_cung_cap = 'pre_demo'
             RETURNING id, ma_tham_chieu_client AS client_reference, trang_thai AS status, completed_at, ma_dang_ky"
        );
        $stmt->execute([
            ':ref' => $reference,
            ':acc' => $accountId,
            ':sub_id' => $subscriptionId,
            ':ma_goi' => $canonicalPlanCode,
            ':goi_id' => $planUuid,
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listCompletedPreDemoTransactions(string $accountId): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT ma_tham_chieu_client AS client_reference,du_lieu_doi_soat->>'plan_code' AS plan_code,completed_at
             FROM giao_dich WHERE ma_tai_khoan=:acc AND la_demo AND nha_cung_cap='pre_demo' AND trang_thai='simulated' AND completed_at IS NOT NULL
             ORDER BY completed_at DESC LIMIT 100"
        );
        $stmt->execute([':acc' => $accountId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}
