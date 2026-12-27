<?php

declare(strict_types=1);

namespace Scholyx\Modules\Analytics\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

final class AnalyticsRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function getScoreTimeline(string $accountId, ?string $subjectId = null): array
    {
        $params = [':acc_id' => $accountId];
        $subjectFilter = '';
        if ($subjectId !== null && $subjectId !== '') {
            $params[':subj_id'] = $subjectId;
            $subjectFilter = 'AND COALESCE(d.ma_mon, blt.ma_mon) = :subj_id';
        }

        $stmt = $this->pdo->prepare(
            "SELECT
               bl.ma_bai_lam,
               COALESCE(d.ma_mon, blt.ma_mon) AS ma_mon,
               COALESCE(d.tieu_de, blt.ten_bai) AS tieu_de,
               bl.che_do,
               bl.tong_diem,
               bl.so_cau_dung,
               bl.so_cau_sai,
               bl.thoi_gian_lam_giay,
               COALESCE(bl.thoi_gian_nop, bl.thoi_gian_bat_dau) AS ngay_lam
             FROM bai_lam bl
             LEFT JOIN de_thi d ON d.ma_de = bl.ma_de
             LEFT JOIN bai_luyen_tap blt ON blt.ma_bai = bl.ma_bai_luyen_tap
             WHERE bl.ma_tai_khoan = :acc_id
               AND bl.trang_thai IN ('da_nop', 'da_cham')
               {$subjectFilter}
             ORDER BY COALESCE(bl.thoi_gian_nop, bl.thoi_gian_bat_dau) ASC
             LIMIT 100"
        );
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['so_cau_dung'] = (int)($r['so_cau_dung'] ?? 0);
            $r['so_cau_sai'] = (int)($r['so_cau_sai'] ?? 0);
            if ($r['thoi_gian_lam_giay'] !== null) {
                $r['thoi_gian_lam_giay'] = (int)$r['thoi_gian_lam_giay'];
            }
            $r['ngay_lam'] = DatabaseConnection::toIso8601((string)$r['ngay_lam']) ?? (string)$r['ngay_lam'];
        }
        unset($r);
        return $rows;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function getCognitiveLevelBreakdown(string $accountId, ?string $subjectId = null): array
    {
        $params = [':acc_id' => $accountId];
        $subjectFilter = '';
        if ($subjectId !== null && $subjectId !== '') {
            $params[':subj_id'] = $subjectId;
            $subjectFilter = 'AND c.ma_mon = :subj_id';
        }

        $stmt = $this->pdo->prepare(
            "SELECT
               q.muc_do,
               COUNT(*)::int AS total_answered,
               COUNT(*) FILTER (WHERE ctl.diem_dat >= ctl.diem_toi_da AND ctl.diem_toi_da > 0)::int AS correct_answered,
               COALESCE(SUM(GREATEST(0, COALESCE(ctl.diem_dat, 0))), 0)::float AS earned_score,
               COALESCE(SUM(CASE WHEN ctl.diem_toi_da > 0 THEN ctl.diem_toi_da ELSE 0 END), 0)::float AS max_score
             FROM cau_tra_loi ctl
             JOIN bai_lam bl ON bl.ma_bai_lam = ctl.ma_bai_lam
             JOIN cau_hoi q ON q.ma_cau_hoi = ctl.ma_cau_hoi
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             WHERE bl.ma_tai_khoan = :acc_id
               AND bl.trang_thai IN ('da_nop', 'da_cham')
               {$subjectFilter}
             GROUP BY q.muc_do"
        );
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $result = [];
        foreach ($rows as $r) {
            $tot = (int)$r['total_answered'];
            $cor = (int)$r['correct_answered'];
            $earned = (float)($r['earned_score'] ?? 0.0);
            $max = (float)($r['max_score'] ?? 0.0);
            $accuracy = $max > 0.0
                ? round((min($max, max(0.0, $earned)) / $max) * 100, 1)
                : ($tot > 0 ? round(($cor / $tot) * 100, 1) : 0.0);
            $result[] = [
                'level' => $r['muc_do'],
                'totalAnswered' => $tot,
                'correctAnswered' => $cor,
                'accuracyPercent' => $accuracy,
            ];
        }
        return $result;
    }
}
