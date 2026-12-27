<?php

declare(strict_types=1);

namespace Scholyx\Modules\Grading\Repositories;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;

final class GradingRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function getQuestionScore(string $attemptId, string $questionId): ?float
    {
        $stmt = $this->pdo->prepare(
            'SELECT diem_dat FROM cau_tra_loi WHERE ma_bai_lam = :attempt_id AND ma_cau_hoi = :question_id'
        );
        $stmt->execute([
            ':attempt_id' => $attemptId,
            ':question_id' => $questionId,
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row || $row['diem_dat'] === null) {
            return null;
        }
        return (float)$row['diem_dat'];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function getQuestionAnswerDetail(string $attemptId, string $questionId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ctl.ma_cau_hoi, ctl.diem_dat, ctl.diem_toi_da, ctl.dap_an_da_luu,
                    ch.dinh_dang_cau, ch.ma_chu_de, COALESCE(cd.ten_chu_de, ch.ma_chu_de) AS ten_chu_de
             FROM cau_tra_loi ctl
             JOIN cau_hoi ch ON ch.ma_cau_hoi = ctl.ma_cau_hoi
             LEFT JOIN chu_de cd ON cd.ma_chu_de = ch.ma_chu_de
             WHERE ctl.ma_bai_lam = :attempt_id AND ctl.ma_cau_hoi = :question_id
             FOR UPDATE OF ctl'
        );
        $stmt->execute([
            ':attempt_id' => $attemptId,
            ':question_id' => $questionId,
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function loadAttemptQuestionRows(string $attemptId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ctl.ma_cau_hoi, ctl.diem_dat, ctl.diem_toi_da, ctl.dap_an_da_luu,
                    ch.dinh_dang_cau, ch.ma_chu_de, COALESCE(cd.ten_chu_de, ch.ma_chu_de) AS ten_chu_de
             FROM cau_tra_loi ctl
             JOIN cau_hoi ch ON ch.ma_cau_hoi = ctl.ma_cau_hoi
             LEFT JOIN chu_de cd ON cd.ma_chu_de = ch.ma_chu_de
             WHERE ctl.ma_bai_lam = :attempt_id'
        );
        $stmt->execute([':attempt_id' => $attemptId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function getExamScale(string $examId): float
    {
        $stmt = $this->pdo->prepare('SELECT thang_diem FROM de_thi WHERE ma_de = :id LIMIT 1');
        $stmt->execute([':id' => $examId]);
        $raw = $stmt->fetchColumn();
        if ($raw === false || $raw === null || !is_numeric($raw)) {
            return 10.0;
        }
        $scale = (float)$raw;
        if ($scale <= 0.0) {
            return 10.0;
        }
        return min(99.99, round($scale, 2));
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listPendingAttempts(int $limit = 50): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
               bl.ma_bai_lam, bl.ma_tai_khoan, a.full_name, a.email,
               bl.ma_de, d.tieu_de AS ten_de, bl.ma_bai_luyen_tap,
               bl.thoi_gian_bat_dau, bl.thoi_gian_nop, bl.tong_diem, bl.trang_thai
             FROM bai_lam bl
             JOIN accounts a ON a.id = bl.ma_tai_khoan
             LEFT JOIN de_thi d ON d.ma_de = bl.ma_de
             WHERE bl.trang_thai IN ('cho_cham', 'da_nop', 'da_cham')
             ORDER BY COALESCE(bl.thoi_gian_nop, bl.thoi_gian_bat_dau) DESC
             LIMIT :lim"
        );
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findAttemptForUpdate(string $attemptId): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ma_bai_lam, ma_tai_khoan, tong_diem, trang_thai, ma_de, ma_bai_luyen_tap
             FROM bai_lam
             WHERE ma_bai_lam = :id
             FOR UPDATE'
        );
        $stmt->execute([':id' => $attemptId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * @param array<string, bool>|null $propositionBreakdown
     */
    public function updateQuestionScore(
        string $attemptId,
        string $questionId,
        float $score,
        ?array $propositionBreakdown = null
    ): void {
        if ($propositionBreakdown !== null) {
            $stmt = $this->pdo->prepare(
                'UPDATE cau_tra_loi
                 SET diem_dat = :score,
                     dung_sai_tung_y = CAST(:props AS jsonb)
                 WHERE ma_bai_lam = :attempt_id AND ma_cau_hoi = :question_id'
            );
            $stmt->execute([
                ':score' => $score,
                ':props' => json_encode($propositionBreakdown, JSON_UNESCAPED_UNICODE) ?: '{}',
                ':attempt_id' => $attemptId,
                ':question_id' => $questionId,
            ]);
            return;
        }

        $stmt = $this->pdo->prepare(
            'UPDATE cau_tra_loi SET diem_dat = :score WHERE ma_bai_lam = :attempt_id AND ma_cau_hoi = :question_id'
        );
        $stmt->execute([
            ':score' => $score,
            ':attempt_id' => $attemptId,
            ':question_id' => $questionId,
        ]);
    }

    /**
     * @param array<string, mixed> $answer
     */
    public function updateQuestionAnswer(string $attemptId, string $questionId, array $answer): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE cau_tra_loi SET dap_an_da_luu = CAST(:ans AS jsonb) WHERE ma_bai_lam = :attempt_id AND ma_cau_hoi = :question_id'
        );
        $stmt->execute([
            ':ans' => json_encode($answer, JSON_UNESCAPED_UNICODE) ?: '{}',
            ':attempt_id' => $attemptId,
            ':question_id' => $questionId,
        ]);
    }

    /**
     * @return array<string, array<string, mixed>>
     */
    public function loadSavedAnswers(string $attemptId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ma_cau_hoi, dap_an_da_luu FROM cau_tra_loi WHERE ma_bai_lam = :id'
        );
        $stmt->execute([':id' => $attemptId]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $map = [];
        foreach ($rows as $row) {
            $decoded = DatabaseConnection::decodeJson($row['dap_an_da_luu'] ?? '{}', []);
            $map[(string)$row['ma_cau_hoi']] = is_array($decoded) ? $decoded : [];
        }
        return $map;
    }

    public function updateAttemptScore(string $attemptId, float $newScore): void
    {
        $stmt = $this->pdo->prepare(
            "UPDATE bai_lam
             SET tong_diem = :score,
                 diem_tam_tinh = :score,
                 trang_thai = 'da_cham'
             WHERE ma_bai_lam = :id"
        );
        $stmt->execute([
            ':score' => $newScore,
            ':id' => $attemptId,
        ]);
    }

    /**
     * @param array<string, mixed> $topicBreakdown
     */
    public function updateAttemptStatsAndScore(
        string $attemptId,
        float $score,
        string $status,
        array $topicBreakdown,
        int $correctCount,
        int $wrongCount,
        int $unansweredCount
    ): void {
        $stmt = $this->pdo->prepare(
            'UPDATE bai_lam
             SET tong_diem = :score,
                 diem_tam_tinh = :score,
                 trang_thai = :status,
                 diem_theo_chu_de = CAST(:topics AS jsonb),
                 so_cau_dung = :correct,
                 so_cau_sai = :wrong,
                 so_cau_bo_trong = :unanswered
             WHERE ma_bai_lam = :id'
        );
        $stmt->execute([
            ':id' => $attemptId,
            ':score' => $score,
            ':status' => $status,
            ':topics' => json_encode($topicBreakdown ?: new \stdClass(), JSON_UNESCAPED_UNICODE) ?: '{}',
            ':correct' => $correctCount,
            ':wrong' => $wrongCount,
            ':unanswered' => $unansweredCount,
        ]);
    }

    public function syncLearningActivityScore(string $attemptId, float $score): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE hoat_dong_hoc_tap SET diem_dat = :score WHERE ma_bai_lam = :attempt_id'
        );
        $stmt->execute([
            ':score' => $score,
            ':attempt_id' => $attemptId,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function recordRegrade(
        string $attemptId,
        ?float $oldScore,
        float $newScore,
        string $reason,
        string $actorId
    ): array {
        $stmt = $this->pdo->prepare(
            'INSERT INTO lich_su_cham_lai (ma_bai_lam, diem_cu, diem_moi, ly_do, nguoi_thuc_hien)
             VALUES (:attempt_id, :old_score, :new_score, :reason, :actor)
             RETURNING id, ma_bai_lam, diem_cu, diem_moi, ly_do, nguoi_thuc_hien, created_at'
        );
        $stmt->execute([
            ':attempt_id' => $attemptId,
            ':old_score' => $oldScore,
            ':new_score' => $newScore,
            ':reason' => $reason,
            ':actor' => $actorId,
        ]);
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listRegradeHistory(string $attemptId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT l.id, l.ma_bai_lam, l.diem_cu, l.diem_moi, l.ly_do,
                    l.nguoi_thuc_hien,
                    COALESCE(NULLIF(BTRIM(a.full_name), \'\'), a.email, l.nguoi_thuc_hien::text) AS nguoi_thuc_hien_ten,
                    l.created_at
             FROM lich_su_cham_lai l
             LEFT JOIN accounts a ON a.id = l.nguoi_thuc_hien
             WHERE l.ma_bai_lam = :id
             ORDER BY l.created_at DESC'
        );
        $stmt->execute([':id' => $attemptId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Loads full answer sheet details for a single attempt so QTND can inspect student answers before regrading.
     *
     * @return array<string, mixed>|null
     */
    public function getAttemptAnswersForGrading(string $attemptId): ?array
    {
        $attStmt = $this->pdo->prepare(
            'SELECT bl.ma_bai_lam, bl.ma_tai_khoan, a.full_name, a.email,
                    bl.ma_de, d.tieu_de AS ten_de, COALESCE(d.thang_diem, 10.00) AS thang_diem,
                    COALESCE(d.xao_tron_cau, false) AS xao_tron_cau,
                    COALESCE(d.xao_tron_phuong_an, false) AS xao_tron_phuong_an,
                    bl.ma_bai_luyen_tap, bl.tong_diem, bl.trang_thai,
                    bl.so_cau_dung, bl.so_cau_sai, bl.so_cau_bo_trong,
                    bl.thoi_gian_bat_dau, bl.thoi_gian_nop
             FROM bai_lam bl
             JOIN accounts a ON a.id = bl.ma_tai_khoan
             LEFT JOIN de_thi d ON d.ma_de = bl.ma_de
             WHERE bl.ma_bai_lam = :id
             LIMIT 1'
        );
        $attStmt->execute([':id' => $attemptId]);
        $attempt = $attStmt->fetch(PDO::FETCH_ASSOC);
        if (!$attempt) {
            return null;
        }

        $qStmt = $this->pdo->prepare(
            'SELECT ctl.ma_cau_hoi, ctl.dap_an_da_luu, ctl.diem_dat, ctl.diem_toi_da, ctl.dung_sai_tung_y,
                    ctl.thu_tu_hien_thi,
                    ch.noi_dung, ch.dinh_dang_cau, ch.muc_do, ch.du_lieu_cau_hoi, ch.dap_an_dung,
                    ch.ma_chu_de, COALESCE(cd.ten_chu_de, ch.ma_chu_de) AS ten_chu_de,
                    COALESCE(ctd.thu_tu, blt.thu_tu, 0) AS thu_tu,
                    ctd.phan_thi
             FROM cau_tra_loi ctl
             JOIN cau_hoi ch ON ch.ma_cau_hoi = ctl.ma_cau_hoi
             LEFT JOIN chu_de cd ON cd.ma_chu_de = ch.ma_chu_de
             LEFT JOIN cau_hoi_trong_de ctd ON ctd.ma_de = :exam_id AND ctd.ma_cau_hoi = ctl.ma_cau_hoi
             LEFT JOIN bai_luyen_tap_cau_hoi blt ON blt.ma_bai_lam = ctl.ma_bai_lam AND blt.ma_cau_hoi = ctl.ma_cau_hoi
             WHERE ctl.ma_bai_lam = :attempt_id
             ORDER BY COALESCE(ctl.thu_tu_hien_thi, ctd.thu_tu, blt.thu_tu, 999999) ASC, ctl.ma_cau_tra_loi ASC'
        );
        $qStmt->execute([
            ':attempt_id' => $attemptId,
            ':exam_id' => $attempt['ma_de'] ?? null,
        ]);
        $rows = $qStmt->fetchAll(PDO::FETCH_ASSOC);

        $items = [];
        foreach ($rows as $row) {
            $savedAns = DatabaseConnection::decodeJson($row['dap_an_da_luu'] ?? '{}', []);
            $qData = DatabaseConnection::decodeJson($row['du_lieu_cau_hoi'] ?? '{}', []);
            $correctKey = DatabaseConnection::decodeJson($row['dap_an_dung'] ?? '{}', []);
            $propsBreakdown = DatabaseConnection::decodeJson($row['dung_sai_tung_y'] ?? '{}', []);
            $format = (string) ($row['dinh_dang_cau'] ?? 'nhieu_lua_chon');
            $items[] = [
                'ma_cau_hoi' => (string) $row['ma_cau_hoi'],
                'thu_tu' => (int) ($row['thu_tu'] ?? 0),
                'thu_tu_hien_thi' => $row['thu_tu_hien_thi'] !== null ? (int) $row['thu_tu_hien_thi'] : null,
                'phan_thi' => $row['phan_thi'] !== null ? (string) $row['phan_thi'] : null,
                'dinh_dang_cau' => $format,
                'muc_do' => (string) ($row['muc_do'] ?? 'biet'),
                'ma_chu_de' => (string) ($row['ma_chu_de'] ?? ''),
                'ten_chu_de' => (string) ($row['ten_chu_de'] ?? ''),
                'noi_dung' => (string) ($row['noi_dung'] ?? ''),
                'diem_dat' => $row['diem_dat'] !== null ? (float) $row['diem_dat'] : 0.0,
                'diem_toi_da' => $row['diem_toi_da'] !== null ? (float) $row['diem_toi_da'] : ($format === 'dung_sai' ? 1.0 : 0.25),
                'dap_an_da_luu' => is_array($savedAns) ? $savedAns : [],
                'user_answer_summary' => \Scholyx\Modules\Grading\Services\GradingService::formatUserAnswerSummary($format, $savedAns),
                'du_lieu_cau_hoi' => is_array($qData) ? $qData : [],
                'dap_an_dung' => is_array($correctKey) ? $correctKey : [],
                'dung_sai_tung_y' => is_array($propsBreakdown) ? $propsBreakdown : [],
            ];
        }

        $attempt['tong_diem'] = $attempt['tong_diem'] !== null ? (float) $attempt['tong_diem'] : null;
        $attempt['thang_diem'] = (float) ($attempt['thang_diem'] ?? 10.0);
        $attempt['xao_tron_cau'] = (bool) ($attempt['xao_tron_cau'] ?? false);
        $attempt['xao_tron_phuong_an'] = (bool) ($attempt['xao_tron_phuong_an'] ?? false);
        $attempt['so_cau_dung'] = (int) ($attempt['so_cau_dung'] ?? 0);
        $attempt['so_cau_sai'] = (int) ($attempt['so_cau_sai'] ?? 0);
        $attempt['so_cau_bo_trong'] = (int) ($attempt['so_cau_bo_trong'] ?? 0);

        return [
            'attempt' => $attempt,
            'items' => $items,
        ];
    }
}
