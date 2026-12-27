<?php

declare(strict_types=1);

namespace Scholyx\Modules\Exam\Repositories;

use PDO;
use Scholyx\Modules\Question\Repositories\QuestionRepository;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * ExamRepository — Persistence for `de_thi`, `de_thi_day_du`, exam rules JSONB, `cau_hoi_trong_de`, and `bai_lam`.
 * Exact port of `backend/src/modules/exam/repositories/exam.repository.ts`.
 */
final class ExamRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    public static function normalizeExamRow(array $row): array
    {
        $row['thoi_gian_phut'] = (int)($row['thoi_gian_phut'] ?? 0);
        $row['phien_ban'] = (int)($row['phien_ban'] ?? 1);
        $row['nam'] = $row['nam'] === null ? null : (int)$row['nam'];
        $row['so_lan_lam_toi_da'] = $row['so_lan_lam_toi_da'] === null ? null : (int)$row['so_lan_lam_toi_da'];
        $row['xao_tron_cau'] = (bool)($row['xao_tron_cau'] ?? false);
        $row['xao_tron_phuong_an'] = (bool)($row['xao_tron_phuong_an'] ?? false);
        if (isset($row['so_phan'])) {
            $row['so_phan'] = (int)$row['so_phan'];
        }
        if (isset($row['so_cau_thuc_te'])) {
            $row['so_cau_thuc_te'] = (int)$row['so_cau_thuc_te'];
        }
        if (isset($row['so_cau_biet'])) {
            $row['so_cau_biet'] = (int)$row['so_cau_biet'];
        }
        if (isset($row['so_cau_hieu'])) {
            $row['so_cau_hieu'] = (int)$row['so_cau_hieu'];
        }
        if (isset($row['so_cau_van_dung'])) {
            $row['so_cau_van_dung'] = (int)$row['so_cau_van_dung'];
        }
        if (isset($row['so_luot_thi'])) {
            $row['so_luot_thi'] = (int)$row['so_luot_thi'];
        }
        foreach (['mo_luc', 'dong_luc', 'created_at', 'updated_at'] as $tsCol) {
            if (!empty($row[$tsCol])) {
                $row[$tsCol] = DatabaseConnection::toIso8601((string)$row[$tsCol]);
            }
        }
        return $row;
    }

    public static function isExamHierarchyPublished(?array $exam): bool
    {
        if ($exam === null || (string)($exam['trang_thai'] ?? '') !== 'published') {
            return false;
        }
        if (isset($exam['subject_status']) && (string)$exam['subject_status'] !== 'published') {
            return false;
        }
        if (isset($exam['course_status']) && $exam['course_status'] !== null && (string)$exam['course_status'] !== 'published') {
            return false;
        }
        return true;
    }

    /**
     * @param array<string, mixed> $filters
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function listPublished(array $filters): array
    {
        $params = [];
        $clauses = [
            "d.trang_thai = 'published'",
            "m.trang_thai = 'published'",
            "(m.ma_khoa IS NULL OR k.trang_thai = 'published')",
        ];

        if (!empty($filters['subjectId'])) {
            $params[':subj_id'] = $filters['subjectId'];
            $clauses[] = 'd.ma_mon = :subj_id';
        }
        if (!empty($filters['examType'])) {
            $params[':exam_type'] = $filters['examType'];
            $clauses[] = 'd.loai_de = :exam_type';
        }
        if (isset($filters['year']) && $filters['year'] !== null) {
            $params[':year'] = (int)$filters['year'];
            $clauses[] = 'd.nam = :year';
        }
        if (!empty($filters['accessTier']) && $filters['accessTier'] !== 'all') {
            $params[':tier'] = $filters['accessTier'];
            $clauses[] = 'd.muc_truy_cap = :tier';
        }
        if (!empty($filters['difficulty'])) {
            $params[':diff'] = $filters['difficulty'];
            $clauses[] = "COALESCE(v.muc_do_de, 'hon_hop') = :diff";
        }
        if (!empty($filters['search'])) {
            $params[':search'] = '%' . $filters['search'] . '%';
            $clauses[] = "(d.tieu_de ILIKE :search OR d.ma_de ILIKE :search OR COALESCE(d.ten_de, '') ILIKE :search OR COALESCE(v.ten_mon, '') ILIKE :search)";
        }

        $whereSql = implode(' AND ', $clauses);

        $cntStmt = $this->pdo->prepare(
            "SELECT COUNT(*)::int AS cnt
             FROM de_thi d
             JOIN mon_hoc m ON m.ma_mon = d.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN de_thi_day_du v ON v.ma_de = d.ma_de
             WHERE {$whereSql}"
        );
        $cntStmt->execute($params);
        $total = (int)($cntStmt->fetch(PDO::FETCH_ASSOC)['cnt'] ?? 0);

        $limit = min(max((int)($filters['limit'] ?? 100), 1), 200);
        $offset = max((int)($filters['offset'] ?? 0), 0);

        $stmt = $this->pdo->prepare(
            "SELECT
               d.*,
               v.ten_mon,
               COALESCE(v.so_phan, 0)::int AS so_phan,
               COALESCE(v.so_cau_thuc_te, 0)::int AS so_cau_thuc_te,
               COALESCE(v.tong_diem_toi_da, 0) AS tong_diem_toi_da,
               COALESCE(v.so_cau_biet, 0)::int AS so_cau_biet,
               COALESCE(v.so_cau_hieu, 0)::int AS so_cau_hieu,
               COALESCE(v.so_cau_van_dung, 0)::int AS so_cau_van_dung,
               COALESCE(v.muc_do_de, 'hon_hop') AS muc_do_de,
               COALESCE(v.so_luot_thi, 0)::int AS so_luot_thi
             FROM de_thi d
             JOIN mon_hoc m ON m.ma_mon = d.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN de_thi_day_du v ON v.ma_de = d.ma_de
             WHERE {$whereSql}
             ORDER BY d.created_at DESC, d.ma_de ASC
             LIMIT :lim OFFSET :off"
        );
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->bindValue(':off', $offset, PDO::PARAM_INT);
        $stmt->execute();

        $rows = array_map([self::class, 'normalizeExamRow'], $stmt->fetchAll(PDO::FETCH_ASSOC));
        return [
            'items' => $rows,
            'total' => $total,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findById(string $examId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
               d.*,
               v.ten_mon,
               m.trang_thai AS subject_status,
               k.trang_thai AS course_status,
               COALESCE(v.so_phan, 0)::int AS so_phan,
               COALESCE(v.so_cau_thuc_te, 0)::int AS so_cau_thuc_te,
               COALESCE(v.tong_diem_toi_da, 0) AS tong_diem_toi_da,
               COALESCE(v.so_cau_biet, 0)::int AS so_cau_biet,
               COALESCE(v.so_cau_hieu, 0)::int AS so_cau_hieu,
               COALESCE(v.so_cau_van_dung, 0)::int AS so_cau_van_dung,
               COALESCE(v.muc_do_de, 'hon_hop') AS muc_do_de,
               COALESCE(v.so_luot_thi, 0)::int AS so_luot_thi
             FROM de_thi d
             LEFT JOIN mon_hoc m ON m.ma_mon = d.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN de_thi_day_du v ON v.ma_de = d.ma_de
             WHERE d.ma_de = :id
                OR (d.slug IS NOT NULL AND lower(d.slug) = lower(:slug))
             LIMIT 1"
        );
        $stmt->execute([':id' => $examId, ':slug' => $examId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ? self::normalizeExamRow($row) : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listSections(string $examId): array
    {
        $stmt = $this->pdo->prepare(
            <<<'SQL'
            SELECT s.id, d.ma_de, s.phan_thi, s.ten_phan, s.thu_tu,
                   COALESCE(s.so_cau, q.cnt, 0)::int AS so_cau, s.thoi_gian_phut,
                   COALESCE(s.thang_diem, q.total_pts, 0) AS thang_diem,
                   s.diem_moi_cau, s.quy_tac_diem_dung_sai
            FROM de_thi d
            CROSS JOIN LATERAL jsonb_to_recordset(
              CASE WHEN jsonb_typeof(d.quy_tac_cham_diem->'phan_thi') = 'array'
                THEN d.quy_tac_cham_diem->'phan_thi' ELSE '[]'::jsonb END
            ) AS s(id bigint, phan_thi text, ten_phan text, thu_tu int, so_cau int,
                   thoi_gian_phut int, thang_diem numeric, diem_moi_cau numeric, quy_tac_diem_dung_sai jsonb)
            LEFT JOIN LATERAL (
              SELECT count(*)::int AS cnt, sum(ctd.diem_toi_da) AS total_pts
              FROM cau_hoi_trong_de ctd WHERE ctd.ma_de=d.ma_de AND ctd.phan_thi=s.phan_thi
            ) q ON true
            WHERE d.ma_de=:id ORDER BY s.thu_tu, s.id
            SQL
        );
        $stmt->execute([':id' => $examId]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        if ($rows === []) {
            $fallback = $this->pdo->prepare(<<<'SQL'
                WITH grouped AS (
                  SELECT ma_de, phan_thi, count(*)::int AS so_cau, sum(diem_toi_da) AS thang_diem,
                         CASE phan_thi WHEN 'phan_I' THEN 1 WHEN 'phan_II' THEN 2 WHEN 'phan_III' THEN 3 ELSE 4 END AS thu_tu
                  FROM cau_hoi_trong_de WHERE ma_de=:id GROUP BY ma_de, phan_thi
                )
                SELECT row_number() OVER (ORDER BY g.thu_tu,g.phan_thi) AS id, g.ma_de,g.phan_thi,
                       CASE g.phan_thi WHEN 'phan_I' THEN 'Phần I. Trắc nghiệm nhiều phương án lựa chọn'
                         WHEN 'phan_II' THEN 'Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)'
                         WHEN 'phan_III' THEN 'Phần III. Trắc nghiệm trả lời ngắn' ELSE g.phan_thi END AS ten_phan,
                       g.thu_tu,g.so_cau,NULL AS thoi_gian_phut,g.thang_diem,round(g.thang_diem/g.so_cau,2) AS diem_moi_cau,
                       CASE WHEN g.phan_thi='phan_II' THEN COALESCE(
                         d.quy_tac_cham_diem #> '{mac_dinh_theo_dang,quy_tac_diem_dung_sai}',
                         '{"1":0.1,"2":0.25,"3":0.5,"4":1.0}'::jsonb) END AS quy_tac_diem_dung_sai
                FROM grouped g JOIN de_thi d ON d.ma_de=g.ma_de ORDER BY g.thu_tu,g.phan_thi
                SQL);
            $fallback->execute([':id' => $examId]);
            $rows = $fallback->fetchAll(PDO::FETCH_ASSOC);
        }
        foreach ($rows as &$r) {
            $r['id'] = (int)$r['id'];
            $r['thu_tu'] = (int)$r['thu_tu'];
            $r['so_cau'] = (int)$r['so_cau'];
            $r['thoi_gian_phut'] = $r['thoi_gian_phut'] === null ? null : (int)$r['thoi_gian_phut'];
            $r['quy_tac_diem_dung_sai'] = $r['quy_tac_diem_dung_sai'] === null
                ? null
                : DatabaseConnection::decodeJson($r['quy_tac_diem_dung_sai'], null);
        }
        unset($r);
        return $rows;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listQuestionsInExam(string $examId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT
               q.ma_cau_hoi, q.ma_ngan_hang, q.ma_chu_de, c.ten_chu_de, c.ma_mon, c.khoi_lop,
               q.noi_dung, q.dinh_dang_cau, q.muc_do, q.du_lieu_cau_hoi, q.dap_an_dung,
               q.loi_giai, q.sai_so_cho_phep, q.huong_dan_cham, q.the, q.muc_truy_cap, q.trang_thai, q.phien_ban,
               ctd.phan_thi, ctd.thu_tu AS thu_tu_trong_de, ctd.diem_toi_da, ctd.phien_ban_cau_hoi,
               CASE WHEN q.dinh_dang_cau = \'dung_sai\' THEN
                 COALESCE(dtp.rules, d.quy_tac_cham_diem #> \'{mac_dinh_theo_dang,quy_tac_diem_dung_sai}\')
               END AS quy_tac_diem_dung_sai
             FROM cau_hoi_trong_de ctd
             JOIN cau_hoi q ON q.ma_cau_hoi = ctd.ma_cau_hoi
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             JOIN de_thi d ON d.ma_de=ctd.ma_de
             LEFT JOIN LATERAL (
               SELECT NULLIF(part->\'quy_tac_diem_dung_sai\', \'null\'::jsonb) AS rules
               FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.quy_tac_cham_diem->\'phan_thi\')=\'array\'
                 THEN d.quy_tac_cham_diem->\'phan_thi\' ELSE \'[]\'::jsonb END) part
               WHERE part->>\'phan_thi\'=ctd.phan_thi LIMIT 1
             ) dtp ON true
             WHERE ctd.ma_de = :id
             ORDER BY ctd.thu_tu ASC'
        );
        $stmt->execute([':id' => $examId]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r = QuestionRepository::normalizeRow($r);
            $r['thu_tu_trong_de'] = (int)($r['thu_tu_trong_de'] ?? 0);
            $r['phien_ban_cau_hoi'] = (int)($r['phien_ban_cau_hoi'] ?? 1);
            $r['quy_tac_diem_dung_sai'] = isset($r['quy_tac_diem_dung_sai']) && $r['quy_tac_diem_dung_sai'] !== null
                ? DatabaseConnection::decodeJson($r['quy_tac_diem_dung_sai'], null)
                : null;
        }
        unset($r);
        return $rows;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function loadGradeableQuestions(string $examId): array
    {
        return $this->listQuestionsInExam($examId);
    }

    public function countCompletedAttempts(string $accountId, string $examId): int
    {
        $stmt = $this->pdo->prepare(
            "SELECT COUNT(*)::int AS cnt
             FROM bai_lam
             WHERE ma_tai_khoan = :acc_id AND ma_de = :exam_id AND trang_thai IN ('da_nop', 'cho_cham', 'da_cham')"
        );
        $stmt->execute([
            ':acc_id' => $accountId,
            ':exam_id' => $examId,
        ]);
        return (int)($stmt->fetch(PDO::FETCH_ASSOC)['cnt'] ?? 0);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listValidExamAttemptsForStats(string $examId): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
               bl.ma_bai_lam,
               bl.ma_tai_khoan,
               bl.tong_diem,
               bl.thoi_gian_lam_giay,
               bl.thoi_gian_nop,
               bl.so_cau_dung,
               bl.so_cau_sai,
               bl.so_cau_bo_trong
             FROM bai_lam bl
             WHERE bl.ma_de = :exam_id
               AND bl.trang_thai = 'da_cham'
               AND bl.tong_diem IS NOT NULL
               AND bl.la_lam_thu = false
             ORDER BY bl.tong_diem DESC, COALESCE(bl.thoi_gian_lam_giay, 999999) ASC, bl.thoi_gian_nop ASC, bl.ma_bai_lam ASC"
        );
        $stmt->execute([':exam_id' => $examId]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['tong_diem'] = (float)$r['tong_diem'];
            $r['thoi_gian_lam_giay'] = $r['thoi_gian_lam_giay'] === null ? null : (int)$r['thoi_gian_lam_giay'];
            $r['thoi_gian_nop'] = $r['thoi_gian_nop'] === null ? null : DatabaseConnection::toIso8601((string)$r['thoi_gian_nop']);
            $r['so_cau_dung'] = (int)($r['so_cau_dung'] ?? 0);
            $r['so_cau_sai'] = (int)($r['so_cau_sai'] ?? 0);
            $r['so_cau_bo_trong'] = (int)($r['so_cau_bo_trong'] ?? 0);
        }
        unset($r);
        return $rows;
    }
}
