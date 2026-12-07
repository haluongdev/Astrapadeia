<?php

declare(strict_types=1);

namespace Scholyx\Modules\PersonalizedLearning\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

final class PersonalizedLearningRepository
{
    private PDO $pdo;

    public function __construct(?PDO $pdo = null)
    {
        $this->pdo = $pdo ?? DatabaseConnection::getInstance();
    }

    /**
     * @param array{
     *   grade: int,
     *   targetExamDate: string|null,
     *   dailyStudyMinutes: int,
     *   allowAiPersonalization: bool,
     *   subjectGoals: array<int, array{subjectId: string, targetScore: float, isGraduationSubject: bool, priority: int}>
     * } $input
     * @return array<string, mixed>
     */
    public function upsertLearningProfile(string $accountId, array $input): array
    {
        $maHoSo = 'HS_' . str_replace('-', '', $accountId);
        $stmt = $this->pdo->prepare(
            "INSERT INTO ho_so_hoc_tap (
               ma_ho_so, ma_tai_khoan, lop_dang_hoc, ngay_thi_muc_tieu,
               so_phut_hoc_moi_ngay, cho_phep_ca_nhan_hoa_ai
             )
             VALUES (:ma_ho_so, :acc_id, :grade, :exam_date, :mins, :ai)
             ON CONFLICT (ma_tai_khoan) DO UPDATE SET
               lop_dang_hoc = EXCLUDED.lop_dang_hoc,
               ngay_thi_muc_tieu = COALESCE(EXCLUDED.ngay_thi_muc_tieu, ho_so_hoc_tap.ngay_thi_muc_tieu),
               so_phut_hoc_moi_ngay = EXCLUDED.so_phut_hoc_moi_ngay,
               cho_phep_ca_nhan_hoa_ai = EXCLUDED.cho_phep_ca_nhan_hoa_ai,
               updated_at = NOW()
             RETURNING
               ma_ho_so, ma_tai_khoan, ma_bai_lam_dau_vao, lop_dang_hoc,
               ngay_thi_muc_tieu, so_phut_hoc_moi_ngay, cho_phep_ca_nhan_hoa_ai"
        );
        $stmt->bindValue(':ma_ho_so', $maHoSo);
        $stmt->bindValue(':acc_id', $accountId);
        $stmt->bindValue(':grade', $input['grade'], PDO::PARAM_INT);
        $stmt->bindValue(':exam_date', $input['targetExamDate']);
        $stmt->bindValue(':mins', $input['dailyStudyMinutes'], PDO::PARAM_INT);
        $stmt->bindValue(':ai', $input['allowAiPersonalization'], PDO::PARAM_BOOL);
        $stmt->execute();

        $profile = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];

        foreach ($input['subjectGoals'] as $goal) {
            $maMucTieu = 'MT_' . $profile['ma_ho_so'] . '_' . $goal['subjectId'];
            $goalStmt = $this->pdo->prepare(
                "INSERT INTO muc_tieu_mon_hoc (
                   ma_muc_tieu, ma_ho_so, ma_mon, diem_muc_tieu, du_thi_tot_nghiep, muc_uu_tien
                 )
                 VALUES (:id, :hs, :mon, :diem, :grad, :prio)
                 ON CONFLICT (ma_ho_so, ma_mon) DO UPDATE SET
                   diem_muc_tieu = EXCLUDED.diem_muc_tieu,
                   du_thi_tot_nghiep = EXCLUDED.du_thi_tot_nghiep,
                   muc_uu_tien = EXCLUDED.muc_uu_tien"
            );
            $goalStmt->bindValue(':id', $maMucTieu);
            $goalStmt->bindValue(':hs', $profile['ma_ho_so']);
            $goalStmt->bindValue(':mon', $goal['subjectId']);
            $goalStmt->bindValue(':diem', $goal['targetScore']);
            $goalStmt->bindValue(':grad', $goal['isGraduationSubject'], PDO::PARAM_BOOL);
            $goalStmt->bindValue(':prio', $goal['priority'], PDO::PARAM_INT);
            $goalStmt->execute();
        }

        return $profile;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findProfileByAccount(string $accountId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT ma_ho_so, ma_tai_khoan, ma_bai_lam_dau_vao, lop_dang_hoc,
                    ngay_thi_muc_tieu, so_phut_hoc_moi_ngay, cho_phep_ca_nhan_hoa_ai
             FROM ho_so_hoc_tap
             WHERE ma_tai_khoan = :acc_id"
        );
        $stmt->execute([':acc_id' => $accountId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findActiveRoadmap(string $profileId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT ma_lo_trinh, ma_ho_so, phien_ban, danh_gia_diem_yeu,
                    dang_ap_dung, ngay_bat_dau, ngay_ket_thuc, canh_bao_thieu_thoi_gian, ghi_chu
             FROM lo_trinh_hoc_tap
             WHERE ma_ho_so = :hs AND dang_ap_dung = true
             LIMIT 1"
        );
        $stmt->execute([':hs' => $profileId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['danh_gia_diem_yeu'] = DatabaseConnection::decodeJson($row['danh_gia_diem_yeu'] ?? '{}', []);
        return $row;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listStages(string $roadmapId): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT ma_chang, ma_lo_trinh, thu_tu, loai_chang, muc_tieu_can_dat, trang_thai, nguong_dat, ngay_bat_dau, ngay_ket_thuc
             FROM chang_hoc_tap
             WHERE ma_lo_trinh = :lt
             ORDER BY thu_tu ASC"
        );
        $stmt->execute([':lt' => $roadmapId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC) ?: [];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listTasks(string $roadmapId): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
               nv.ma_nhiem_vu, nv.ma_chang, nv.ma_chu_de, cd.ten_chu_de, cd.ma_mon,
               nv.tuan, nv.ngay_hoc, nv.ly_do_de_xuat, nv.thu_tu_trong_ngay,
               nv.so_phut_du_kien, nv.trang_thai, nv.ma_bai_giang, nv.ma_bai_luyen_tap, nv.ma_de, nv.hoan_thanh_luc
             FROM nhiem_vu_hoc_tap nv
             JOIN chang_hoc_tap ch ON ch.ma_chang = nv.ma_chang
             JOIN chu_de cd ON cd.ma_chu_de = nv.ma_chu_de
             WHERE ch.ma_lo_trinh = :lt
             ORDER BY nv.ngay_hoc ASC, nv.thu_tu_trong_ngay ASC"
        );
        $stmt->execute([':lt' => $roadmapId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC) ?: [];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function updateTaskStatus(string $accountId, string $taskId, string $status): ?array
    {
        $stmt = $this->pdo->prepare(
            "UPDATE nhiem_vu_hoc_tap nv
             SET trang_thai = :status,
                 hoan_thanh_luc = CASE WHEN :status_check = 'hoan_thanh' THEN NOW() ELSE NULL END
             FROM chang_hoc_tap ch
             JOIN lo_trinh_hoc_tap lt ON lt.ma_lo_trinh = ch.ma_lo_trinh
             JOIN ho_so_hoc_tap hs ON hs.ma_ho_so = lt.ma_ho_so
             WHERE nv.ma_chang = ch.ma_chang
               AND nv.ma_nhiem_vu = :tid
               AND hs.ma_tai_khoan = :acc
             RETURNING
               nv.ma_nhiem_vu, nv.ma_chang, nv.ma_chu_de,
               nv.tuan, nv.ngay_hoc, nv.ly_do_de_xuat, nv.thu_tu_trong_ngay,
               nv.so_phut_du_kien, nv.trang_thai, nv.ma_bai_giang, nv.ma_bai_luyen_tap, nv.ma_de, nv.hoan_thanh_luc"
        );
        $stmt->execute([
            ':tid' => $taskId,
            ':acc' => $accountId,
            ':status' => $status,
            ':status_check' => $status,
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }
}
