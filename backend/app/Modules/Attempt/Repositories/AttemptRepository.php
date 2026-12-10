<?php

declare(strict_types=1);

namespace Scholyx\Modules\Attempt\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

final class AttemptRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    public static function normalizeSummaryRow(array $row): array
    {
        $row['so_cau_dung'] = (int)($row['so_cau_dung'] ?? 0);
        $row['so_cau_sai'] = (int)($row['so_cau_sai'] ?? 0);
        $row['so_cau_bo_trong'] = (int)($row['so_cau_bo_trong'] ?? 0);
        $row['thoi_gian_lam_giay'] = $row['thoi_gian_lam_giay'] === null ? null : (int)$row['thoi_gian_lam_giay'];
        $decodedTopics = DatabaseConnection::decodeJson($row['diem_theo_chu_de'] ?? '{}', []);
        $row['diem_theo_chu_de'] = is_array($decodedTopics) && count($decodedTopics) > 0 ? $decodedTopics : new \stdClass();
        foreach (['thoi_gian_bat_dau', 'thoi_gian_nop', 'han_nop_luc'] as $col) {
            if (!empty($row[$col])) {
                $row[$col] = DatabaseConnection::toIso8601((string)$row[$col]);
            }
        }
        return $row;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listByAccount(string $accountId, int $limit = 50): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT
               bl.ma_bai_lam, bl.ma_tai_khoan, bl.ma_de, d.tieu_de AS tieu_de_de,
               COALESCE(d.ma_mon, blt.ma_mon) AS ma_mon,
               bl.ma_bai_luyen_tap, blt.ten_bai AS ten_bai_luyen_tap,
               bl.thoi_gian_bat_dau, bl.thoi_gian_nop, bl.han_nop_luc,
               bl.tong_diem, bl.trang_thai, bl.diem_theo_chu_de,
               bl.so_cau_dung, bl.so_cau_sai, bl.so_cau_bo_trong,
               bl.thoi_gian_lam_giay, bl.che_do
             FROM bai_lam bl
             LEFT JOIN de_thi d ON d.ma_de = bl.ma_de
             LEFT JOIN bai_luyen_tap blt ON blt.ma_bai = bl.ma_bai_luyen_tap
             WHERE bl.ma_tai_khoan = :acc_id
             ORDER BY bl.thoi_gian_bat_dau DESC
             LIMIT :lim'
        );
        $stmt->bindValue(':acc_id', $accountId);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();

        return array_map([self::class, 'normalizeSummaryRow'], $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findById(string $attemptId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT
               bl.ma_bai_lam, bl.ma_tai_khoan, bl.ma_de, d.tieu_de AS tieu_de_de,
               COALESCE(d.ma_mon, blt.ma_mon) AS ma_mon,
               bl.ma_bai_luyen_tap, blt.ten_bai AS ten_bai_luyen_tap,
               bl.thoi_gian_bat_dau, bl.thoi_gian_nop, bl.han_nop_luc,
               bl.tong_diem, bl.trang_thai, bl.diem_theo_chu_de,
               bl.so_cau_dung, bl.so_cau_sai, bl.so_cau_bo_trong,
               bl.thoi_gian_lam_giay, bl.che_do
             FROM bai_lam bl
             LEFT JOIN de_thi d ON d.ma_de = bl.ma_de
             LEFT JOIN bai_luyen_tap blt ON blt.ma_bai = bl.ma_bai_luyen_tap
             WHERE bl.ma_bai_lam = :id'
        );
        $stmt->execute([':id' => $attemptId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? self::normalizeSummaryRow($row) : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listAnswers(string $attemptId, bool $includeSolutions): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
               ctl.ma_cau_tra_loi, ctl.ma_bai_lam, ctl.ma_cau_hoi,
               ctl.dap_an_da_luu, ctl.diem_dat, ctl.diem_toi_da,
               ctl.thu_tu_hien_thi, ctl.dung_sai_tung_y, ctl.danh_dau_xem_lai,
               COALESCE(s.snapshot_cau_hoi->>'noi_dung', q.noi_dung) AS noi_dung,
               COALESCE(s.snapshot_cau_hoi->>'dinh_dang_cau', q.dinh_dang_cau) AS dinh_dang_cau,
               COALESCE(s.snapshot_cau_hoi->>'muc_do', q.muc_do) AS muc_do,
               COALESCE(s.snapshot_cau_hoi->'du_lieu_cau_hoi', q.du_lieu_cau_hoi) AS du_lieu_cau_hoi,
               CASE WHEN CAST(:inc AS boolean) THEN COALESCE(s.snapshot_cau_hoi->'dap_an_dung',q.dap_an_dung) ELSE '{}'::jsonb END AS dap_an_dung,
               CASE WHEN CAST(:inc AS boolean) THEN COALESCE(s.snapshot_cau_hoi->>'loi_giai',q.loi_giai) ELSE NULL END AS loi_giai
             FROM cau_tra_loi ctl
             JOIN cau_hoi q ON q.ma_cau_hoi = ctl.ma_cau_hoi
             LEFT JOIN bai_luyen_tap_cau_hoi s ON s.ma_bai_lam=ctl.ma_bai_lam AND s.ma_cau_hoi=ctl.ma_cau_hoi
             WHERE ctl.ma_bai_lam = :id
             ORDER BY COALESCE(ctl.thu_tu_hien_thi, 0) ASC, ctl.ma_cau_tra_loi ASC"
        );
        $stmt->bindValue(':id', $attemptId);
        $stmt->bindValue(':inc', $includeSolutions, PDO::PARAM_BOOL);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['ma_cau_tra_loi'] = (int)$r['ma_cau_tra_loi'];
            $r['thu_tu_hien_thi'] = $r['thu_tu_hien_thi'] === null ? null : (int)$r['thu_tu_hien_thi'];
            $r['danh_dau_xem_lai'] = (bool)($r['danh_dau_xem_lai'] ?? false);
            $r['dap_an_da_luu'] = DatabaseConnection::decodeJson($r['dap_an_da_luu'] ?? '{}', new \stdClass());
            $r['dung_sai_tung_y'] = DatabaseConnection::decodeJson($r['dung_sai_tung_y'] ?? '{}', new \stdClass());
            $r['du_lieu_cau_hoi'] = DatabaseConnection::decodeJson($r['du_lieu_cau_hoi'] ?? '{}', new \stdClass());
            $r['dap_an_dung'] = DatabaseConnection::decodeJson($r['dap_an_dung'] ?? '{}', new \stdClass());
        }
        unset($r);
        return $rows;
    }
}
