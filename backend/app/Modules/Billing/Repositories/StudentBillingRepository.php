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
            'SELECT id, ten_goi AS name, so_ngay AS duration_days, gia_vnd AS price_vnd, mo_ta AS description, quyen_loi AS benefits
             FROM goi_pre WHERE dang_ban = true AND gia_vnd > 0 ORDER BY gia_vnd, id'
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
            'SELECT t.id, t.trang_thai AS status, t.so_tien_vnd AS amount_vnd, t.nha_cung_cap AS provider, t.created_at, t.completed_at AS demo_completed_at, COALESCE(t.ten_goi,p.ten_goi) AS plan_name, p.so_ngay AS duration_days
             FROM giao_dich t
             LEFT JOIN goi_pre p ON p.id = t.goi_id
             WHERE t.ma_tai_khoan = :acc AND t.ma_tham_chieu_client IS NULL
             ORDER BY t.created_at DESC LIMIT 100'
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
            "INSERT INTO giao_dich(ma_giao_dich,ma_tai_khoan,goi_id,ma_goi,ten_goi,nha_cung_cap,trang_thai,so_tien_vnd)
             SELECT gen_random_uuid()::text,:acc,id,ma_goi,ten_goi,'scholyx_demo','pending',:amt FROM goi_pre WHERE id=:plan
             RETURNING id,trang_thai AS status,so_tien_vnd AS amount_vnd,created_at"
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
            "SELECT id, trang_thai AS status FROM giao_dich WHERE id = :id AND ma_tai_khoan = :acc AND nha_cung_cap = 'scholyx_demo' FOR UPDATE"
        );
        $stmt->execute([':id' => $id, ':acc' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @return array<string, mixed>
     */
    public function markTransactionSimulated(string $id): array
    {
        $upd = $this->pdo->prepare(
            "UPDATE giao_dich SET trang_thai = 'simulated', la_demo=true, loai_giao_dich='demo', completed_at=NOW(),updated_at=NOW() WHERE id = :id
             RETURNING id,trang_thai AS status,completed_at AS demo_completed_at"
        );
        $upd->execute([':id' => $id]);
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
        string $method
    ): ?array {
        $stmt = $this->pdo->prepare(
            <<<'SQL'
            INSERT INTO giao_dich(ma_giao_dich,ma_tai_khoan,ma_tham_chieu_client,ten_goi,so_tien_vnd,phuong_thuc,
                                  nha_cung_cap,loai_giao_dich,la_demo,du_lieu_doi_soat)
            VALUES (gen_random_uuid()::text,:acc,:ref,:name,:amt,:method,'pre_demo','demo',true,
                    jsonb_build_object('plan_code',CAST(:code AS text)))
            ON CONFLICT (ma_tai_khoan,ma_tham_chieu_client) WHERE ma_tham_chieu_client IS NOT NULL DO NOTHING
            RETURNING id,ma_tham_chieu_client AS client_reference,trang_thai AS status
            SQL
        );
        $stmt->execute([
            ':acc' => $accountId,
            ':ref' => $clientReference,
            ':code' => $planCode,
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
    public function completePreDemoTransaction(string $accountId, string $reference): ?array
    {
        $stmt = $this->pdo->prepare(
            "UPDATE giao_dich SET trang_thai='simulated', completed_at=NOW(),updated_at=NOW()
             WHERE ma_tham_chieu_client=:ref AND ma_tai_khoan=:acc AND trang_thai='pending' AND la_demo AND nha_cung_cap='pre_demo'
             RETURNING id, ma_tham_chieu_client AS client_reference,trang_thai AS status,completed_at"
        );
        $stmt->execute([':ref' => $reference, ':acc' => $accountId]);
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
