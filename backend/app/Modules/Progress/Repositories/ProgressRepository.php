<?php

declare(strict_types=1);

namespace Scholyx\Modules\Progress\Repositories;

use PDO;
use Scholyx\Modules\Progress\Mastery;
use Scholyx\Shared\Database\DatabaseConnection;

/**
 * ProgressRepository — Persistence for student learning progress dashboard and topic mastery.
 * Exact port of `backend/src/modules/progress/repositories/progress.repository.ts`.
 */
final class ProgressRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @return array<string, mixed>
     */
    public function getOverview(string $accountId): array
    {
        $lessonsStmt = $this->pdo->prepare(
            'SELECT
               COUNT(*) FILTER (WHERE da_hoan_thanh)::int AS completed,
               COUNT(*)::int AS total_started
             FROM tien_do_bai_giang
             WHERE ma_tai_khoan = :acc_id'
        );
        $lessonsStmt->execute([':acc_id' => $accountId]);
        $lessonsRow = $lessonsStmt->fetch(PDO::FETCH_ASSOC) ?: [];

        $attemptsStmt = $this->pdo->prepare(
            "SELECT
               COUNT(*)::int AS total_attempts,
               COUNT(*) FILTER (WHERE ma_de IS NOT NULL)::int AS exam_attempts,
               COUNT(*) FILTER (WHERE ma_bai_luyen_tap IS NOT NULL)::int AS practice_attempts,
               ROUND(AVG(tong_diem) FILTER (WHERE trang_thai IN ('da_nop', 'da_cham'))::numeric, 2) AS avg_score,
               COALESCE(SUM(so_cau_dung), 0)::int AS total_correct,
               COALESCE(SUM(so_cau_sai), 0)::int AS total_wrong,
               COALESCE(SUM(so_cau_bo_trong), 0)::int AS total_unanswered
             FROM bai_lam
             WHERE ma_tai_khoan = :acc_id AND trang_thai IN ('da_nop', 'cho_cham', 'da_cham')"
        );
        $attemptsStmt->execute([':acc_id' => $accountId]);
        $attemptsRow = $attemptsStmt->fetch(PDO::FETCH_ASSOC) ?: [];

        $mistakesStmt = $this->pdo->prepare(
            'SELECT
               COUNT(*) FILTER (WHERE da_khac_phuc = false)::int AS open_mistakes,
               COUNT(*) FILTER (WHERE da_khac_phuc = true)::int AS resolved_mistakes
             FROM so_cau_sai
             WHERE ma_tai_khoan = :acc_id'
        );
        $mistakesStmt->execute([':acc_id' => $accountId]);
        $mistakesRow = $mistakesStmt->fetch(PDO::FETCH_ASSOC) ?: [];

        $recentStmt = $this->pdo->prepare(
            'SELECT id, loai_hoat_dong, ma_bai_giang, ma_bai_lam, ma_phien, thoi_luong_giay, diem_dat, created_at
             FROM hoat_dong_hoc_tap
             WHERE ma_tai_khoan = :acc_id
             ORDER BY created_at DESC
             LIMIT 25'
        );
        $recentStmt->execute([':acc_id' => $accountId]);
        $recentRows = $recentStmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($recentRows as &$r) {
            $r['id'] = (int)$r['id'];
            if ($r['thoi_luong_giay'] !== null) {
                $r['thoi_luong_giay'] = (int)$r['thoi_luong_giay'];
            }
            $r['created_at'] = DatabaseConnection::toIso8601((string)$r['created_at']) ?? (string)$r['created_at'];
        }
        unset($r);

        $subjStmt = $this->pdo->prepare(
            "SELECT
               m.ma_mon,
               m.ten_mon,
               COUNT(bl.ma_bai_lam)::int AS attempt_count,
               ROUND(AVG(bl.tong_diem) FILTER (WHERE bl.trang_thai IN ('da_nop', 'da_cham'))::numeric, 2) AS avg_score,
               COALESCE(SUM(bl.so_cau_dung), 0)::int AS total_correct,
               COALESCE(SUM(bl.so_cau_sai), 0)::int AS total_wrong,
               COALESCE(SUM(bl.so_cau_bo_trong), 0)::int AS total_unanswered
             FROM mon_hoc m
             LEFT JOIN bai_lam bl ON bl.ma_tai_khoan = :acc_id
               AND bl.trang_thai IN ('da_nop', 'cho_cham', 'da_cham')
               AND (
                 EXISTS (SELECT 1 FROM de_thi d WHERE d.ma_de = bl.ma_de AND d.ma_mon = m.ma_mon)
                 OR EXISTS (SELECT 1 FROM bai_luyen_tap blt WHERE blt.ma_bai = bl.ma_bai_luyen_tap AND blt.ma_mon = m.ma_mon)
               )
             GROUP BY m.ma_mon, m.ten_mon, m.thu_tu
             ORDER BY m.thu_tu ASC"
        );
        $subjStmt->execute([':acc_id' => $accountId]);
        $subjRows = $subjStmt->fetchAll(PDO::FETCH_ASSOC);

        $actStatsStmt = $this->pdo->prepare(
            "SELECT
               COALESCE(SUM(thoi_luong_giay), 0)::int AS total_study_seconds,
               COUNT(*) FILTER (WHERE loai_hoat_dong = 'xem_bai_giang')::int AS lesson_activities,
               COUNT(*) FILTER (WHERE loai_hoat_dong = 'luyen_tap')::int AS practice_activities,
               COUNT(*) FILTER (WHERE loai_hoat_dong IN ('thi_thu', 'kiem_tra_dau_vao'))::int AS exam_activities,
               COUNT(*) FILTER (WHERE loai_hoat_dong = 'hoi_ai')::int AS ai_activities
             FROM hoat_dong_hoc_tap
             WHERE ma_tai_khoan = :acc_id"
        );
        $actStatsStmt->execute([':acc_id' => $accountId]);
        $actStatsRow = $actStatsStmt->fetch(PDO::FETCH_ASSOC) ?: [];

        $totalCorrect = (int)($attemptsRow['total_correct'] ?? 0);
        $totalWrong = (int)($attemptsRow['total_wrong'] ?? 0);
        $totalUnanswered = (int)($attemptsRow['total_unanswered'] ?? 0);
        $totalQuestionsAnswered = $totalCorrect + $totalWrong + $totalUnanswered;

        $subjectBreakdown = [];
        foreach ($subjRows as $s) {
            $subjectBreakdown[] = [
                'subjectId' => $s['ma_mon'],
                'subjectName' => $s['ten_mon'],
                'attemptCount' => (int)($s['attempt_count'] ?? 0),
                'averageScore' => $s['avg_score'] === null ? null : (float)$s['avg_score'],
                'totalCorrect' => (int)($s['total_correct'] ?? 0),
                'totalWrong' => (int)($s['total_wrong'] ?? 0),
                'totalUnanswered' => (int)($s['total_unanswered'] ?? 0),
            ];
        }

        return [
            'lessonsCompleted' => (int)($lessonsRow['completed'] ?? 0),
            'lessonsStarted' => (int)($lessonsRow['total_started'] ?? 0),
            'totalStudySeconds' => (int)($actStatsRow['total_study_seconds'] ?? 0),
            'lessonActivities' => (int)($actStatsRow['lesson_activities'] ?? 0),
            'practiceActivities' => (int)($actStatsRow['practice_activities'] ?? 0),
            'examActivities' => (int)($actStatsRow['exam_activities'] ?? 0),
            'aiActivities' => (int)($actStatsRow['ai_activities'] ?? 0),
            'totalAttempts' => (int)($attemptsRow['total_attempts'] ?? 0),
            'examAttempts' => (int)($attemptsRow['exam_attempts'] ?? 0),
            'practiceAttempts' => (int)($attemptsRow['practice_attempts'] ?? 0),
            'averageScore' => ($attemptsRow['avg_score'] ?? null) === null ? null : (float)$attemptsRow['avg_score'],
            'totalQuestionsAnswered' => $totalQuestionsAnswered,
            'totalCorrectAnswers' => $totalCorrect,
            'totalWrongAnswers' => $totalWrong,
            'totalUnansweredAnswers' => $totalUnanswered,
            'openMistakes' => (int)($mistakesRow['open_mistakes'] ?? 0),
            'resolvedMistakes' => (int)($mistakesRow['resolved_mistakes'] ?? 0),
            'subjectBreakdown' => $subjectBreakdown,
            'recentActivities' => $recentRows,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function computeTopicMastery(string $accountId, ?string $subjectId = null): array
    {
        $params = [':acc_id' => $accountId];
        $subjectClause = '';
        if ($subjectId !== null && $subjectId !== '') {
            $params[':subj_id'] = $subjectId;
            $subjectClause = 'AND c.ma_mon = :subj_id';
        }

        $stmt = $this->pdo->prepare(
            "SELECT
               m.ma_mon,
               m.ten_mon,
               c.ma_chu_de,
               c.ten_chu_de,
               c.la_trong_tam,
               COALESCE(ans.total_q, 0)::int AS total_q,
               COALESCE(ans.correct_q, 0)::int AS correct_q,
               COALESCE(ans.earned_score, 0)::float AS earned_score,
               COALESCE(ans.max_score, 0)::float AS max_score,
               COALESCE(les.completed_lessons, 0)::int AS completed_lessons,
               COALESCE(les.total_lessons, 0)::int AS total_lessons
             FROM chu_de c
             JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             LEFT JOIN (
               SELECT
                   ranked.ma_chu_de,
                   COUNT(*)::int AS total_q,
                   COUNT(*) FILTER (WHERE ranked.diem_dat >= ranked.diem_toi_da AND ranked.diem_toi_da > 0)::int AS correct_q,
                   COALESCE(SUM(GREATEST(0, COALESCE(ranked.diem_dat, 0))), 0)::float AS earned_score,
                   COALESCE(SUM(CASE WHEN ranked.diem_toi_da > 0 THEN ranked.diem_toi_da ELSE 0 END), 0)::float AS max_score
                 FROM (
                   SELECT ctl.*, q.ma_chu_de,
                          ROW_NUMBER() OVER (
                            PARTITION BY q.ma_chu_de
                            ORDER BY COALESCE(bl.thoi_gian_nop, bl.thoi_gian_bat_dau) DESC, ctl.ma_cau_tra_loi DESC
                          ) AS answer_rank
                   FROM cau_tra_loi ctl
                   JOIN bai_lam bl ON bl.ma_bai_lam = ctl.ma_bai_lam
                   JOIN cau_hoi q ON q.ma_cau_hoi = ctl.ma_cau_hoi
                   WHERE bl.ma_tai_khoan = :acc_id
                     AND bl.trang_thai IN ('da_nop', 'da_cham')
                 ) ranked
                 JOIN cau_hoi q ON q.ma_cau_hoi = ranked.ma_cau_hoi
                 WHERE ranked.answer_rank <= 30
                 GROUP BY ranked.ma_chu_de
             ) ans ON ans.ma_chu_de = c.ma_chu_de
             LEFT JOIN (
               SELECT
                 b.ma_chu_de,
                 COUNT(*)::int AS total_lessons,
                 COUNT(*) FILTER (WHERE td.da_hoan_thanh = true)::int AS completed_lessons
               FROM bai_giang b
               LEFT JOIN tien_do_bai_giang td
                 ON td.ma_bai_giang = b.ma_bai_giang AND td.ma_tai_khoan = :acc_id
               WHERE b.trang_thai = 'published'
               GROUP BY b.ma_chu_de
             ) les ON les.ma_chu_de = c.ma_chu_de
             WHERE c.trang_thai = 'published' {$subjectClause}
             ORDER BY m.thu_tu ASC, c.thu_tu ASC"
        );
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $resultList = [];
        foreach ($rows as $r) {
            $totalQ = (int)$r['total_q'];
            $correctQ = (int)$r['correct_q'];
            $earnedScore = (float)($r['earned_score'] ?? 0.0);
            $maxScore = (float)($r['max_score'] ?? 0.0);
            $classified = Mastery::classifyTopicMasteryByScore($earnedScore, $maxScore, $totalQ, $correctQ);

            $resultList[] = [
                'ma_mon' => $r['ma_mon'],
                'ten_mon' => $r['ten_mon'],
                'ma_chu_de' => $r['ma_chu_de'],
                'ten_chu_de' => $r['ten_chu_de'],
                'la_trong_tam' => (bool)$r['la_trong_tam'],
                'total_questions_answered' => $totalQ,
                'correct_questions_answered' => $correctQ,
                'mastery_ratio' => $classified['masteryRatio'],
                'cap_do' => $classified['level'],
                'completed_lessons' => (int)$r['completed_lessons'],
                'total_lessons' => (int)$r['total_lessons'],
            ];
        }
        return $resultList;
    }
}
