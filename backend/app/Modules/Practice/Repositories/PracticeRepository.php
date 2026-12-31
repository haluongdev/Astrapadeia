<?php

declare(strict_types=1);

namespace Scholyx\Modules\Practice\Repositories;

use PDO;
use Scholyx\Modules\Progress\Mastery;
use Scholyx\Modules\Question\Repositories\QuestionRepository;
use Scholyx\Modules\System\Repositories\SystemRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;

/**
 * PracticeRepository — Persistence for `bai_luyen_tap`, `bai_luyen_tap_cau_hoi`, `bai_lam`,
 * `cau_tra_loi`, `so_cau_sai`, `quyen_loi_cap`, `dang_ky_pre`, `giao_dich`, and `tien_do_chu_de`.
 *
 * Refactored per PHẦN III & PHẦN IV:
 * - Validates subject & topic existence and ownership (`chu_de.ma_mon = :subjectId`) in Database.
 * - Filters valid published questions (`trang_thai = 'published' AND da_duyet = true`) and randomizes
 *   at the start of each new practice attempt.
 * - Persists the exact randomized question set per practice attempt (`ma_bai_lam`) in `bai_luyen_tap_cau_hoi`
 *   alongside `cau_tra_loi` so each student/attempt is 100% isolated and never re-randomized on resume/F5.
 * - Uses unified `goi_pre` and `giao_dich` tables for VIP entitlement checks.
 */
final class PracticeRepository
{
    private const DEMO_PLAN_DAYS = [
        'plan-comet' => 30,
        'plan-galaxy' => 90,
        'plan-cosmos' => 365,
        'PRE_30' => 30,
        'PRE_90' => 90,
        'PRE_365' => 365,
    ];

    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    public static function normalizeExerciseRow(array $row): array
    {
        $row['so_cau'] = (int)($row['so_cau'] ?? 0);
        $row['che_do_hoc'] = (bool)($row['che_do_hoc'] ?? false);
        return $row;
    }

    /**
     * Validates that subject exists in `mon_hoc` and topic exists in `chu_de` (and belongs to subject if both provided).
     *
     * @return array{subjectId: string|null, topicId: string|null, topicName: string|null}
     */
    public function validateSubjectAndTopicCriteria(?string $subjectId, ?string $topicId): array
    {
        $resolvedSubjectId = $subjectId;
        $resolvedTopicId = $topicId;
        $topicName = null;

        if ($resolvedSubjectId !== null && $resolvedSubjectId !== '') {
            $subStmt = $this->pdo->prepare(
                "SELECT m.ma_mon, m.trang_thai AS subject_status, k.trang_thai AS course_status
                 FROM mon_hoc m
                 LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
                 WHERE m.ma_mon = :id
                 LIMIT 1"
            );
            $subStmt->execute([':id' => $resolvedSubjectId]);
            $subRow = $subStmt->fetch(PDO::FETCH_ASSOC);
            if (
                !$subRow
                || (string)($subRow['subject_status'] ?? '') !== 'published'
                || ($subRow['course_status'] !== null && (string)$subRow['course_status'] !== 'published')
            ) {
                throw new BadRequestException("Môn học '{$resolvedSubjectId}' không tồn tại hoặc không khả dụng");
            }
            $resolvedSubjectId = (string)$subRow['ma_mon'];
        }

        if ($resolvedTopicId !== null && $resolvedTopicId !== '') {
            $topStmt = $this->pdo->prepare(
                "SELECT c.ma_chu_de, c.ma_mon, c.ten_chu_de, c.trang_thai,
                        m.trang_thai AS subject_status, k.trang_thai AS course_status
                 FROM chu_de c
                 JOIN mon_hoc m ON m.ma_mon = c.ma_mon
                 LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
                 WHERE c.ma_chu_de = :id
                 LIMIT 1"
            );
            $topStmt->execute([':id' => $resolvedTopicId]);
            $topRow = $topStmt->fetch(PDO::FETCH_ASSOC);
            if (
                !$topRow
                || ($topRow['trang_thai'] ?? '') !== 'published'
                || ($topRow['subject_status'] ?? '') !== 'published'
                || ($topRow['course_status'] !== null && (string)$topRow['course_status'] !== 'published')
            ) {
                throw new BadRequestException("Chủ đề '{$resolvedTopicId}' không tồn tại hoặc không khả dụng");
            }
            if ($resolvedSubjectId !== null && (string)$topRow['ma_mon'] !== $resolvedSubjectId) {
                throw new BadRequestException(
                    "Chủ đề '{$resolvedTopicId}' không thuộc môn học '{$resolvedSubjectId}'"
                );
            }
            $resolvedSubjectId = (string)$topRow['ma_mon'];
            $topicName = (string)$topRow['ten_chu_de'];
        }

        return [
            'subjectId' => $resolvedSubjectId,
            'topicId' => $resolvedTopicId,
            'topicName' => $topicName,
        ];
    }

    /**
     * @param array{subjectId?: string|null, topicId?: string|null} $filters
     * @return array<int, array<string, mixed>>
     */
    public function listPublishedExercises(array $filters): array
    {
        $params = [];
        $clauses = [
            "blt.trang_thai = 'published'",
            "blt.ma_bai NOT LIKE 'BLT_MISTAKE_%'",
            "blt.ma_bai !~ '^BLT_[A-Z0-9_]+_[0-9]{10,}_[0-9]+$'",
            "(blt.ma_chu_de IS NULL OR c.trang_thai = 'published')",
            "(m.ma_mon IS NULL OR m.trang_thai = 'published')",
            "(m.ma_khoa IS NULL OR k.trang_thai = 'published')",
        ];
        if (!empty($filters['topicId'])) {
            $params[':topic_id'] = $filters['topicId'];
            $clauses[] = 'blt.ma_chu_de = :topic_id';
        }
        if (!empty($filters['subjectId'])) {
            $params[':subject_id'] = $filters['subjectId'];
            $clauses[] = 'blt.ma_mon = :subject_id';
        }
        $whereSql = implode(' AND ', $clauses);
        $stmt = $this->pdo->prepare(
            "SELECT blt.ma_bai, blt.ma_chu_de, blt.ten_bai, blt.so_cau, blt.muc_do, blt.dinh_dang_cau,
                    blt.ma_mon, blt.che_do_hoc, blt.muc_truy_cap, blt.trang_thai
             FROM bai_luyen_tap blt
             LEFT JOIN chu_de c ON c.ma_chu_de = blt.ma_chu_de
             LEFT JOIN mon_hoc m ON m.ma_mon = COALESCE(blt.ma_mon, c.ma_mon)
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             WHERE {$whereSql}
             ORDER BY blt.created_at DESC"
        );
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        return array_map([self::class, 'normalizeExerciseRow'], $rows);
    }

    /**
     * Resolves account VIP/PRE status and daily practice quota + mistake notebook limit
     * using unified `dang_ky_pre`, `giao_dich`, and `goi_pre` tables.
     *
     * @return array{
     *   tier: 'mien_phi'|'vip',
     *   isVip: bool,
     *   dailyLimit: int|null,
     *   usedToday: int,
     *   remainingToday: int|null,
     *   mistakeBookLimit: int|null
     * }
     */
    public function getAccountPracticeQuota(string $accountId): array
    {
        $isVip = $this->hasActiveVipEntitlement($accountId);

        $tier = $isVip ? 'vip' : 'mien_phi';

        $limitsStmt = $this->pdo->prepare(
            "SELECT khoa_quyen, gia_tri
             FROM quyen_loi_cap
             WHERE cap = :tier AND khoa_quyen IN ('luyen_tap_cau_ngay', 'so_cau_sai_toi_da')"
        );
        $limitsStmt->execute([':tier' => $tier]);
        $limitRows = $limitsStmt->fetchAll(PDO::FETCH_ASSOC);

        $dailyLimit = $isVip ? null : 30;
        $mistakeBookLimit = $isVip ? null : 50;

        foreach ($limitRows as $lRow) {
            $val = DatabaseConnection::decodeJson($lRow['gia_tri'] ?? null, null);
            $numVal = is_numeric($val) && (int)$val > 0 ? (int)$val : null;
            if ($lRow['khoa_quyen'] === 'luyen_tap_cau_ngay') {
                $dailyLimit = $numVal;
            } elseif ($lRow['khoa_quyen'] === 'so_cau_sai_toi_da') {
                $mistakeBookLimit = $numVal;
            }
        }

        // Dynamic QTV `system_settings` takes precedence for Free accounts (safe fallback to quyen_loi_cap / 30 / 50)
        if (!$isVip) {
            $dynLimits = SystemRepository::getDynamicLimits($this->pdo);
            $dailyLimit = $dynLimits['freePracticeDailyLimit'];
            $mistakeBookLimit = $dynLimits['freeMistakeBookLimit'];
        }

        $usageStmt = $this->pdo->prepare(
            "SELECT COALESCE(SUM(q_cnt), 0)::int AS used_today
             FROM (
               SELECT
                 bl.ma_bai_lam,
                 CASE
                   WHEN bl.trang_thai = 'dang_lam' THEN GREATEST(
                     (SELECT COUNT(*)::int FROM bai_luyen_tap_cau_hoi lq WHERE lq.ma_bai_lam = bl.ma_bai_lam),
                     (SELECT COUNT(*)::int FROM cau_tra_loi ctl WHERE ctl.ma_bai_lam = bl.ma_bai_lam)
                   )
                   ELSE GREATEST(
                     COALESCE(bl.so_cau_dung, 0) + COALESCE(bl.so_cau_sai, 0),
                     (SELECT COUNT(*)::int FROM bai_luyen_tap_cau_hoi lq WHERE lq.ma_bai_lam = bl.ma_bai_lam),
                     (SELECT COUNT(*)::int FROM cau_tra_loi ctl WHERE ctl.ma_bai_lam = bl.ma_bai_lam)
                   )
                 END AS q_cnt
               FROM bai_lam bl
               WHERE bl.ma_tai_khoan = :acc_id
                 AND bl.ma_de IS NULL
                 AND bl.ma_bai_luyen_tap IS NOT NULL
                 AND bl.ma_bai_luyen_tap NOT LIKE 'BLT_MISTAKE_%'
                 AND COALESCE(bl.tieu_chi_luyen_tap->>'retryMistakes', 'false') <> 'true'
                 AND bl.thoi_gian_bat_dau >= (date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')
             ) sub"
        );
        $usageStmt->execute([':acc_id' => $accountId]);
        $usageRow = $usageStmt->fetch(PDO::FETCH_ASSOC);
        $usedToday = (int)($usageRow['used_today'] ?? 0);
        $remainingToday = $dailyLimit === null ? null : max(0, $dailyLimit - $usedToday);

        return [
            'tier' => $tier,
            'isVip' => $isVip,
            'dailyLimit' => $dailyLimit,
            'usedToday' => $usedToday,
            'remainingToday' => $remainingToday,
            'mistakeBookLimit' => $mistakeBookLimit,
        ];
    }

    public function hasActiveVipEntitlement(string $accountId): bool
    {
        return \Scholyx\Modules\Billing\Services\VipEntitlementService::hasActiveVip($this->pdo, $accountId);
    }

    /**
     * Builds a normalized question row from a `bai_luyen_tap_cau_hoi` row, preferring `snapshot_cau_hoi`
     * captured at the time the attempt was created so subsequent edits to `cau_hoi` never corrupt
     * active or historical practice attempts.
     *
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private static function hydrateQuestionFromAttemptRow(array $row): array
    {
        $snapshot = DatabaseConnection::decodeJson($row['snapshot_cau_hoi'] ?? '{}', []);
        if (is_array($snapshot) && !empty($snapshot['ma_cau_hoi']) && isset($snapshot['noi_dung'])) {
            $merged = array_merge($row, $snapshot);
            $merged['thu_tu'] = isset($row['thu_tu']) ? (int)$row['thu_tu'] : (int)($snapshot['thu_tu'] ?? 0);
            $merged['diem_toi_da'] = isset($row['diem_toi_da']) ? (float)$row['diem_toi_da'] : (float)($snapshot['diem_toi_da'] ?? 0.25);
            unset($merged['snapshot_cau_hoi']);
            return QuestionRepository::normalizeRow($merged);
        }
        unset($row['snapshot_cau_hoi']);
        return QuestionRepository::normalizeRow($row);
    }

    /**
     * Loads the persisted ordered question list for a specific practice attempt (`ma_bai_lam`)
     * from `bai_luyen_tap_cau_hoi` (preferring `snapshot_cau_hoi`, with fallback to `cau_tra_loi` for historical attempts).
     * Never performs random selection!
     *
     * @return array<int, array<string, mixed>>
     */
    public function loadPersistedAttemptQuestions(string $attemptId): array
    {
        $lqStmt = $this->pdo->prepare(
            'SELECT
               lq.ma_cau_hoi,
               q.ma_ngan_hang, q.ma_chu_de, c.ten_chu_de, c.ma_mon, c.khoi_lop,
               q.noi_dung, q.dinh_dang_cau, q.muc_do, q.du_lieu_cau_hoi, q.dap_an_dung,
               q.loi_giai, q.sai_so_cho_phep, q.huong_dan_cham, q.the, q.muc_truy_cap, q.trang_thai, q.phien_ban,
               lq.thu_tu, lq.diem_toi_da, lq.snapshot_cau_hoi
             FROM bai_luyen_tap_cau_hoi lq
             LEFT JOIN cau_hoi q ON q.ma_cau_hoi = lq.ma_cau_hoi
             LEFT JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             WHERE lq.ma_bai_lam = :attempt_id
             ORDER BY lq.thu_tu ASC, lq.id ASC'
        );
        $lqStmt->execute([':attempt_id' => $attemptId]);
        $rows = $lqStmt->fetchAll(PDO::FETCH_ASSOC);

        if (count($rows) > 0) {
            return array_map([self::class, 'hydrateQuestionFromAttemptRow'], $rows);
        }

        // Fallback for historical attempts before `ma_bai_lam` column existed
        $qStmt = $this->pdo->prepare(
            'SELECT
               q.ma_cau_hoi, q.ma_ngan_hang, q.ma_chu_de, c.ten_chu_de, c.ma_mon, c.khoi_lop,
               q.noi_dung, q.dinh_dang_cau, q.muc_do, q.du_lieu_cau_hoi, q.dap_an_dung,
               q.loi_giai, q.sai_so_cho_phep, q.huong_dan_cham, q.the, q.muc_truy_cap, q.trang_thai, q.phien_ban,
               COALESCE(ctl.thu_tu_hien_thi, 0) AS thu_tu, ctl.diem_toi_da
             FROM cau_tra_loi ctl
             JOIN cau_hoi q ON q.ma_cau_hoi = ctl.ma_cau_hoi
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             WHERE ctl.ma_bai_lam = :attempt_id
             ORDER BY COALESCE(ctl.thu_tu_hien_thi, 0) ASC, ctl.ma_cau_tra_loi ASC'
        );
        $qStmt->execute([':attempt_id' => $attemptId]);
        return array_map([QuestionRepository::class, 'normalizeRow'], $qStmt->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * Finds a specific practice session by `attemptId` and verifies ownership.
     *
     * @return array{attempt: array<string, mixed>, practice: array<string, mixed>|null, questions: array<int, array<string, mixed>>, savedAnswers: array<string, mixed>}
     */
    public function findPracticeAttemptByIdForAccount(string $accountId, string $attemptId): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT
               bl.ma_bai_lam, bl.ma_tai_khoan, bl.ma_bai_luyen_tap,
               bl.thoi_gian_bat_dau, bl.thoi_gian_nop, bl.tong_diem,
               bl.trang_thai, bl.tieu_chi_luyen_tap
             FROM bai_lam bl
             WHERE bl.ma_bai_lam = :attempt_id AND bl.ma_de IS NULL
             LIMIT 1"
        );
        $stmt->execute([':attempt_id' => $attemptId]);
        $attempt = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$attempt) {
            throw new NotFoundException('Không tìm thấy phiên luyện tập');
        }
        if ((string)$attempt['ma_tai_khoan'] !== $accountId) {
            throw new ForbiddenException('Không có quyền truy cập bài luyện tập của tài khoản khác');
        }

        $attempt['thoi_gian_bat_dau'] = DatabaseConnection::toIso8601((string)$attempt['thoi_gian_bat_dau']) ?? (string)$attempt['thoi_gian_bat_dau'];
        $attempt['tieu_chi_luyen_tap'] = DatabaseConnection::decodeJson($attempt['tieu_chi_luyen_tap'] ?? '{}', []);

        $practice = null;
        if (!empty($attempt['ma_bai_luyen_tap'])) {
            $pracStmt = $this->pdo->prepare(
                'SELECT ma_bai, ma_chu_de, ten_bai, so_cau, muc_do, dinh_dang_cau, ma_mon, che_do_hoc, muc_truy_cap, trang_thai
                 FROM bai_luyen_tap WHERE ma_bai = :ma_bai'
            );
            $pracStmt->execute([':ma_bai' => $attempt['ma_bai_luyen_tap']]);
            $practiceRow = $pracStmt->fetch(PDO::FETCH_ASSOC);
            if ($practiceRow) {
                $practice = self::normalizeExerciseRow($practiceRow);
            }
        }

        $questions = $this->loadPersistedAttemptQuestions((string)$attempt['ma_bai_lam']);
        if ($practice !== null) {
            $practice['so_cau'] = count($questions);
        }

        $savedAnswers = $this->loadSavedAnswers((string)$attempt['ma_bai_lam']);

        return [
            'attempt' => $attempt,
            'practice' => $practice,
            'questions' => $questions,
            'savedAnswers' => $savedAnswers,
        ];
    }

    /**
     * Finds any active (`dang_lam`) practice session for the given account.
     *
     * @param array{attemptId?: string|null, practiceId?: string|null, subjectId?: string|null, topicId?: string|null, level?: string|null, format?: string|null} $filters
     * @return array{attempt: array<string, mixed>, practice: array<string, mixed>|null, questions: array<int, array<string, mixed>>, savedAnswers: array<string, mixed>}|null
     */
    public function findOpenPracticeAttempt(string $accountId, array $filters = []): ?array
    {
        if (!empty($filters['attemptId'])) {
            $found = $this->findPracticeAttemptByIdForAccount($accountId, (string)$filters['attemptId']);
            if (($found['attempt']['trang_thai'] ?? '') === 'dang_lam') {
                return $found;
            }
            return null;
        }

        $params = [':acc_id' => $accountId];
        $clauses = [
            'bl.ma_tai_khoan = :acc_id',
            "bl.trang_thai = 'dang_lam'",
            'bl.ma_de IS NULL',
            'bl.ma_bai_luyen_tap IS NOT NULL',
        ];

        if (!empty($filters['practiceId'])) {
            $params[':prac_id'] = $filters['practiceId'];
            $clauses[] = 'bl.ma_bai_luyen_tap = :prac_id';
        }
        if (!empty($filters['subjectId'])) {
            $params[':subj_id'] = $filters['subjectId'];
            $clauses[] = 'blt.ma_mon = :subj_id';
        }
        if (!empty($filters['topicId'])) {
            $params[':topic_id'] = $filters['topicId'];
            $clauses[] = 'blt.ma_chu_de = :topic_id';
        }
        if (!empty($filters['level']) && $filters['level'] !== 'hon_hop') {
            $params[':level'] = $filters['level'];
            $clauses[] = 'blt.muc_do = :level';
        }
        if (!empty($filters['format']) && $filters['format'] !== 'hon_hop') {
            $params[':format'] = $filters['format'];
            $clauses[] = 'blt.dinh_dang_cau = :format';
        }

        $whereSql = implode(' AND ', $clauses);
        $stmt = $this->pdo->prepare(
            "SELECT bl.ma_bai_lam, bl.ma_tai_khoan, bl.ma_bai_luyen_tap, bl.thoi_gian_bat_dau, bl.trang_thai, bl.tieu_chi_luyen_tap
             FROM bai_lam bl
             JOIN bai_luyen_tap blt ON blt.ma_bai = bl.ma_bai_luyen_tap
             WHERE {$whereSql}
             ORDER BY bl.thoi_gian_bat_dau DESC
             LIMIT 1"
        );
        $stmt->execute($params);
        $attempt = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$attempt) {
            return null;
        }

        $attempt['thoi_gian_bat_dau'] = DatabaseConnection::toIso8601((string)$attempt['thoi_gian_bat_dau']) ?? (string)$attempt['thoi_gian_bat_dau'];
        $attempt['tieu_chi_luyen_tap'] = DatabaseConnection::decodeJson($attempt['tieu_chi_luyen_tap'] ?? '{}', []);

        $pracStmt = $this->pdo->prepare(
            'SELECT ma_bai, ma_chu_de, ten_bai, so_cau, muc_do, dinh_dang_cau, ma_mon, che_do_hoc, muc_truy_cap, trang_thai
             FROM bai_luyen_tap WHERE ma_bai = :ma_bai'
        );
        $pracStmt->execute([':ma_bai' => $attempt['ma_bai_luyen_tap']]);
        $practiceRow = $pracStmt->fetch(PDO::FETCH_ASSOC);
        $practice = $practiceRow ? self::normalizeExerciseRow($practiceRow) : null;

        $questions = $this->loadPersistedAttemptQuestions((string)$attempt['ma_bai_lam']);
        if ($practice !== null && count($questions) > 0) {
            $practice['so_cau'] = count($questions);
        }

        $savedAnswers = $this->loadSavedAnswers((string)$attempt['ma_bai_lam']);

        return [
            'attempt' => $attempt,
            'practice' => $practice,
            'questions' => $questions,
            'savedAnswers' => $savedAnswers,
        ];
    }

    /**
     * Loads saved draft answers for an attempt.
     *
     * @return array<string, array<string, mixed>>
     */
    public function loadSavedAnswers(string $attemptId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT ma_cau_hoi, dap_an_da_luu, danh_dau_xem_lai
             FROM cau_tra_loi
             WHERE ma_bai_lam = :attempt_id
             ORDER BY COALESCE(thu_tu_hien_thi, 0) ASC'
        );
        $stmt->execute([':attempt_id' => $attemptId]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $map = [];
        foreach ($rows as $r) {
            $saved = DatabaseConnection::decodeJson($r['dap_an_da_luu'] ?? '{}', []);
            if (!is_array($saved)) {
                $saved = [];
            }
            $isFlagged = (bool)($r['danh_dau_xem_lai'] ?? false);

            $hasContent = array_key_exists('selectedOptionIndex', $saved)
                || array_key_exists('selectedOption', $saved)
                || (!empty($saved['selectedPropositions']) && is_array($saved['selectedPropositions']))
                || (isset($saved['shortAnswerText']) && is_string($saved['shortAnswerText']) && $saved['shortAnswerText'] !== '')
                || (isset($saved['essayText']) && is_string($saved['essayText']) && $saved['essayText'] !== '')
                || $isFlagged === true;

            if ($hasContent) {
                $saved['isFlagged'] = $isFlagged;
                $map[(string)$r['ma_cau_hoi']] = $saved;
            }
        }
        return $map;
    }

    public function abandonOpenPracticeAttempts(string $accountId, ?string $attemptId = null): int
    {
        if ($attemptId !== null && $attemptId !== '') {
            $stmt = $this->pdo->prepare(
                "DELETE FROM bai_lam
                 WHERE ma_bai_lam = :attempt_id AND ma_tai_khoan = :acc_id
                   AND trang_thai = 'dang_lam' AND ma_de IS NULL"
            );
            $stmt->execute([
                ':attempt_id' => $attemptId,
                ':acc_id' => $accountId,
            ]);
            return $stmt->rowCount();
        }

        $stmt = $this->pdo->prepare(
            "DELETE FROM bai_lam
             WHERE ma_tai_khoan = :acc_id AND trang_thai = 'dang_lam' AND ma_de IS NULL"
        );
        $stmt->execute([':acc_id' => $accountId]);
        return $stmt->rowCount();
    }

    /**
     * Selects random questions from `cau_hoi` matching the validated criteria and prepares the `bai_luyen_tap` metadata.
     *
     * Rules enforced (PHẦN IV & PHẦN XIII):
     * - Validates subject & topic relationship in DB.
     * - Filters strictly by subject, topic, difficulty level (`muc_do`), question format (`dinh_dang_cau`),
     *   access tier (`public`/`free` vs `vip`), and active status (`trang_thai = 'published' AND da_duyet = true`).
     * - Randomly selects up to `$questionCount` unique questions (`ORDER BY RANDOM() LIMIT :lim`).
     * - Never pulls questions outside the student's selected criteria and never fabricates fake questions.
     *
     * @param array<string, mixed> $input
     * @return array{
     *   practice: array<string, mixed>,
     *   questions: array<int, array<string, mixed>>,
     *   isMistakeRetry: bool,
     *   requestedQuestionCount: int,
     *   availableQuestionCount: int,
     *   criteria: array<string, mixed>
     * }
     */
    public function selectRandomPracticeQuestions(array $input): array
    {
        $practiceId = $input['practiceId'] ?? null;
        $rawTopicId = $input['topicId'] ?? null;
        $rawSubjectId = $input['subjectId'] ?? null;
        $level = $input['level'] ?? 'hon_hop';
        $levels = $input['levels'] ?? null;
        $format = $input['format'] ?? 'hon_hop';
        $formats = $input['formats'] ?? null;
        $questionCount = (int)($input['questionCount'] ?? 10);
        $studyMode = (bool)($input['studyMode'] ?? false);
        $accountId = (string)$input['accountId'];
        $isVip = (bool)($input['isVip'] ?? false);
        $questionIds = $input['questionIds'] ?? null;
        $retryMistakes = (bool)($input['retryMistakes'] ?? false);
        $allowPartial = ($input['allowPartial'] ?? true) !== false;

        // If practiceId references an existing template in `bai_luyen_tap`, resolve its criteria
        $templateRow = null;
        if ($practiceId !== null && $practiceId !== '') {
            $exStmt = $this->pdo->prepare(
                'SELECT ma_bai, ma_chu_de, ten_bai, so_cau, muc_do, dinh_dang_cau, ma_mon, che_do_hoc, muc_truy_cap, trang_thai
                 FROM bai_luyen_tap WHERE ma_bai = :ma_bai'
            );
            $exStmt->execute([':ma_bai' => $practiceId]);
            $templateRow = $exStmt->fetch(PDO::FETCH_ASSOC) ?: null;
            if ($templateRow) {
                $rawTopicId = $rawTopicId ?? (string)$templateRow['ma_chu_de'];
                $rawSubjectId = $rawSubjectId ?? ($templateRow['ma_mon'] ? (string)$templateRow['ma_mon'] : null);
                if ($level === 'hon_hop' && !empty($templateRow['muc_do'])) {
                    $level = (string)$templateRow['muc_do'];
                }
                if ($format === 'hon_hop' && !empty($templateRow['dinh_dang_cau'])) {
                    $format = (string)$templateRow['dinh_dang_cau'];
                }
            }
        }

        // Validate subject & topic in Database
        $validated = $this->validateSubjectAndTopicCriteria($rawSubjectId, $rawTopicId);
        $subjectId = $validated['subjectId'];
        $topicId = $validated['topicId'];
        $validatedTopicName = $validated['topicName'];

        // 1. Mistake retry mode (Luyện lại câu hỏi sai từ Sổ câu sai)
        if ($retryMistakes || (is_array($questionIds) && count($questionIds) > 0)) {
            $fetchEligibleMistakes = function (?array $explicitQuestionIds) use (
                $accountId,
                $isVip,
                $subjectId,
                $topicId,
                $questionCount
            ): array {
                $params = [':acc_id' => $accountId];
                $clauses = [
                    's.ma_tai_khoan = :acc_id',
                    "q.trang_thai = 'published'",
                    'q.da_duyet = true',
                    "c.trang_thai = 'published'",
                    "m.trang_thai = 'published'",
                    "(m.ma_khoa IS NULL OR k.trang_thai = 'published')",
                    "(q.ma_ngan_hang IS NULL OR b.trang_thai = 'active')",
                ];

                if (!$isVip) {
                    $clauses[] = "q.muc_truy_cap IN ('public', 'free')";
                    $clauses[] = "(q.ma_ngan_hang IS NULL OR b.muc_truy_cap IN ('public', 'free'))";
                }

                if (is_array($explicitQuestionIds) && count($explicitQuestionIds) > 0) {
                    $params[':q_ids'] = DatabaseConnection::toPgTextArray($explicitQuestionIds);
                    $clauses[] = 'q.ma_cau_hoi = ANY(CAST(:q_ids AS text[]))';
                } else {
                    $clauses[] = 's.da_khac_phuc = false';
                }

                if ($subjectId) {
                    $params[':subj_id'] = $subjectId;
                    $clauses[] = 'c.ma_mon = :subj_id';
                }
                if ($topicId) {
                    $params[':topic_id'] = $topicId;
                    $clauses[] = 'q.ma_chu_de = :topic_id';
                }

                $whereSql = implode(' AND ', $clauses);
                $mStmt = $this->pdo->prepare(
                    "SELECT
                       q.ma_cau_hoi, q.ma_ngan_hang, q.ma_chu_de, c.ten_chu_de, c.ma_mon, c.khoi_lop,
                       q.noi_dung, q.dinh_dang_cau, q.muc_do, q.du_lieu_cau_hoi, q.dap_an_dung,
                       q.loi_giai, q.sai_so_cho_phep, q.huong_dan_cham, q.the, q.muc_truy_cap, q.trang_thai, q.phien_ban
                     FROM so_cau_sai s
                     JOIN cau_hoi q ON q.ma_cau_hoi = s.ma_cau_hoi
                     JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
                     JOIN mon_hoc m ON m.ma_mon = c.ma_mon
                     LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
                     LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
                     WHERE {$whereSql}
                     ORDER BY
                       CASE
                         WHEN COALESCE(s.streak_khac_phuc, 0) = 0 THEN 0
                         WHEN s.lan_on_tiep_theo IS NULL OR s.lan_on_tiep_theo <= NOW() THEN 1
                         ELSE 2
                       END ASC,
                       RANDOM()
                     LIMIT :lim"
                );
                foreach ($params as $k => $v) {
                    $mStmt->bindValue($k, $v);
                }
                $mStmt->bindValue(':lim', $questionCount, PDO::PARAM_INT);
                $mStmt->execute();
                return array_map([QuestionRepository::class, 'normalizeRow'], $mStmt->fetchAll(PDO::FETCH_ASSOC));
            };

            $mistakeQuestions = $fetchEligibleMistakes($questionIds);
            // Nếu tab cũ gửi lên `questionIds` nhưng toàn bộ các câu đó vừa bị archived hoặc vượt tầng VIP ->
            // êm ái fallback sang các câu sai hợp lệ còn lại của học sinh (không văng 400 oan).
            if (count($mistakeQuestions) === 0 && $retryMistakes && is_array($questionIds) && count($questionIds) > 0) {
                $mistakeQuestions = $fetchEligibleMistakes(null);
            }

            $criteriaMeta = [
                'subjectId' => $subjectId,
                'topicId' => $topicId,
                'level' => 'hon_hop',
                'format' => 'hon_hop',
                'requestedCount' => $questionCount,
                'selectedCount' => count($mistakeQuestions),
                'retryMistakes' => true,
            ];

            if (count($mistakeQuestions) === 0) {
                return [
                    'practice' => [
                        'ma_bai' => '',
                        'ma_chu_de' => $topicId ?? 'TOAN_KSHS',
                        'ten_bai' => 'Luyện lại câu sai',
                        'so_cau' => 0,
                        'muc_do' => 'hon_hop',
                        'dinh_dang_cau' => 'hon_hop',
                        'ma_mon' => $subjectId,
                        'che_do_hoc' => $studyMode,
                        'muc_truy_cap' => 'free',
                        'trang_thai' => 'published',
                    ],
                    'questions' => [],
                    'isMistakeRetry' => true,
                    'requestedQuestionCount' => $questionCount,
                    'availableQuestionCount' => 0,
                    'criteria' => $criteriaMeta,
                ];
            }

            $resolvedTopicId = (string)$mistakeQuestions[0]['ma_chu_de'];
            $resolvedSubjectId = $subjectId ?? ($mistakeQuestions[0]['ma_mon'] ?? null);
            $nowMs = (int)round(microtime(true) * 1000);
            $maBai = sprintf('BLT_MISTAKE_%s_%d_%d', substr($accountId, 0, 8), $nowMs, random_int(10, 99));

            $insStmt = $this->pdo->prepare(
                "INSERT INTO bai_luyen_tap (
                   ma_bai, ma_chu_de, ten_bai, so_cau, muc_do, dinh_dang_cau, ma_mon, che_do_hoc, muc_truy_cap, trang_thai, created_by
                 )
                 VALUES (:ma_bai, :ma_chu_de, :ten_bai, :so_cau, 'hon_hop', 'hon_hop', :ma_mon, :che_do_hoc, 'free', 'published', :created_by)
                 RETURNING ma_bai, ma_chu_de, ten_bai, so_cau, muc_do, dinh_dang_cau, ma_mon, che_do_hoc, muc_truy_cap, trang_thai"
            );
            $insStmt->bindValue(':ma_bai', $maBai);
            $insStmt->bindValue(':ma_chu_de', $resolvedTopicId);
            $insStmt->bindValue(':ten_bai', sprintf('Luyện lại câu sai (%d câu)', count($mistakeQuestions)));
            $insStmt->bindValue(':so_cau', count($mistakeQuestions), PDO::PARAM_INT);
            $insStmt->bindValue(':ma_mon', $resolvedSubjectId);
            $insStmt->bindValue(':che_do_hoc', $studyMode, PDO::PARAM_BOOL);
            $insStmt->bindValue(':created_by', $accountId);
            $insStmt->execute();
            $createdRow = self::normalizeExerciseRow($insStmt->fetch(PDO::FETCH_ASSOC) ?: []);

            return [
                'practice' => $createdRow,
                'questions' => $mistakeQuestions,
                'isMistakeRetry' => true,
                'requestedQuestionCount' => $questionCount,
                'availableQuestionCount' => count($mistakeQuestions),
                'criteria' => $criteriaMeta,
            ];
        }

        // 2. Standard practice by topic / criteria — Query question bank & randomize
        $params = [];
        $clauses = [
            "q.trang_thai = 'published'",
            "q.da_duyet = true",
            "c.trang_thai = 'published'",
            "m.trang_thai = 'published'",
            "(m.ma_khoa IS NULL OR k.trang_thai = 'published')",
            "(q.ma_ngan_hang IS NULL OR b.trang_thai = 'active')",
        ];

        if (!$isVip) {
            $clauses[] = "q.muc_truy_cap IN ('public', 'free')";
            $clauses[] = "(q.ma_ngan_hang IS NULL OR b.muc_truy_cap IN ('public', 'free'))";
        }
        if ($topicId) {
            $params[':topic_id'] = $topicId;
            $clauses[] = 'q.ma_chu_de = :topic_id';
        }
        if ($subjectId) {
            $params[':subj_id'] = $subjectId;
            $clauses[] = 'c.ma_mon = :subj_id';
        }
        if (is_array($levels) && count($levels) > 0 && count($levels) < 3) {
            $params[':levels'] = DatabaseConnection::toPgTextArray($levels);
            $clauses[] = 'q.muc_do = ANY(CAST(:levels AS text[]))';
        } elseif ($level && $level !== 'hon_hop') {
            $params[':level'] = $level;
            $clauses[] = 'q.muc_do = :level';
        }
        if (is_array($formats) && count($formats) > 0 && count($formats) < 3) {
            $params[':formats'] = DatabaseConnection::toPgTextArray($formats);
            $clauses[] = 'q.dinh_dang_cau = ANY(CAST(:formats AS text[]))';
        } elseif ($format && $format !== 'hon_hop') {
            $params[':format'] = $format;
            $clauses[] = 'q.dinh_dang_cau = :format';
        }

        $whereSql = implode(' AND ', $clauses);

        // Count total eligible questions in bank for these exact criteria
        $cntStmt = $this->pdo->prepare(
            "SELECT COUNT(*)::int AS cnt
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             WHERE {$whereSql}"
        );
        foreach ($params as $k => $v) {
            $cntStmt->bindValue($k, $v);
        }
        $cntStmt->execute();
        $availableBankCount = (int)($cntStmt->fetchColumn() ?: 0);

        if (!$allowPartial && $availableBankCount > 0 && $availableBankCount < $questionCount) {
            throw new BadRequestException(
                "Ngân hàng câu hỏi hiện chỉ có {$availableBankCount} câu phù hợp với tiêu chí đã chọn (yêu cầu {$questionCount} câu). Vui lòng giảm số lượng câu xuống tối đa {$availableBankCount} câu.",
                'INSUFFICIENT_QUESTIONS'
            );
        }

        // Randomly select unique questions matching criteria (`ORDER BY RANDOM() LIMIT :lim`)
        $qStmt = $this->pdo->prepare(
            "SELECT
               q.ma_cau_hoi, q.ma_ngan_hang, q.ma_chu_de, c.ten_chu_de, c.ma_mon, c.khoi_lop,
               q.noi_dung, q.dinh_dang_cau, q.muc_do, q.du_lieu_cau_hoi, q.dap_an_dung,
               q.loi_giai, q.sai_so_cho_phep, q.huong_dan_cham, q.the,
               CASE
                 WHEN b.muc_truy_cap = 'vip' OR q.muc_truy_cap = 'vip' THEN 'vip'
                 WHEN b.muc_truy_cap = 'free' OR q.muc_truy_cap = 'free' THEN 'free'
                 ELSE 'public'
               END AS muc_truy_cap,
               q.trang_thai, q.phien_ban
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             WHERE {$whereSql}
             ORDER BY RANDOM()
             LIMIT :lim"
        );
        foreach ($params as $k => $v) {
            $qStmt->bindValue($k, $v);
        }
        $qStmt->bindValue(':lim', $questionCount, PDO::PARAM_INT);
        $qStmt->execute();
        $questions = array_map([QuestionRepository::class, 'normalizeRow'], $qStmt->fetchAll(PDO::FETCH_ASSOC));

        $criteriaMeta = [
            'subjectId' => $subjectId,
            'topicId' => $topicId,
            'level' => $level,
            'levels' => $levels,
            'format' => $format,
            'formats' => $formats,
            'requestedCount' => $questionCount,
            'availableBankCount' => $availableBankCount,
            'selectedCount' => count($questions),
            'studyMode' => $studyMode,
            'retryMistakes' => false,
        ];

        if (count($questions) === 0) {
            return [
                'practice' => [
                    'ma_bai' => '',
                    'ma_chu_de' => $topicId ?? 'TOAN_KSHS',
                    'ten_bai' => '',
                    'so_cau' => 0,
                    'muc_do' => $level,
                    'dinh_dang_cau' => $format,
                    'ma_mon' => $subjectId,
                    'che_do_hoc' => $studyMode,
                    'muc_truy_cap' => 'free',
                    'trang_thai' => 'published',
                ],
                'questions' => [],
                'isMistakeRetry' => false,
                'requestedQuestionCount' => $questionCount,
                'availableQuestionCount' => 0,
                'criteria' => $criteriaMeta,
            ];
        }

        // Reuse or create a `bai_luyen_tap` header record (without overwriting shared question lists)
        if ($templateRow !== null) {
            $createdRow = self::normalizeExerciseRow($templateRow);
            $createdRow['so_cau'] = count($questions);
        } else {
            $resolvedTopicId = $topicId ?? (string)$questions[0]['ma_chu_de'];
            $topicName = $validatedTopicName ?? (string)($questions[0]['ten_chu_de'] ?? $resolvedTopicId);
            $resolvedSubjectId = $subjectId ?? (string)($questions[0]['ma_mon'] ?? 'TOAN');
            $nowMs = (int)round(microtime(true) * 1000);
            $maBai = sprintf('BLT_%s_%d_%d', $resolvedTopicId, $nowMs, random_int(10, 99));

            $tenBai = $topicId
                ? "Luyện tập: {$topicName}"
                : trim('Luyện tập tổng hợp ' . $resolvedSubjectId);

            $insStmt = $this->pdo->prepare(
                "INSERT INTO bai_luyen_tap (
                   ma_bai, ma_chu_de, ten_bai, so_cau, muc_do, dinh_dang_cau, ma_mon, che_do_hoc, muc_truy_cap, trang_thai, created_by
                 )
                 VALUES (:ma_bai, :ma_chu_de, :ten_bai, :so_cau, :muc_do, :dinh_dang_cau, :ma_mon, :che_do_hoc, 'free', 'published', :created_by)
                 RETURNING ma_bai, ma_chu_de, ten_bai, so_cau, muc_do, dinh_dang_cau, ma_mon, che_do_hoc, muc_truy_cap, trang_thai"
            );
            $insStmt->bindValue(':ma_bai', $maBai);
            $insStmt->bindValue(':ma_chu_de', $resolvedTopicId);
            $insStmt->bindValue(':ten_bai', $tenBai);
            $insStmt->bindValue(':so_cau', count($questions), PDO::PARAM_INT);
            $insStmt->bindValue(':muc_do', $level);
            $insStmt->bindValue(':dinh_dang_cau', $format);
            $insStmt->bindValue(':ma_mon', $resolvedSubjectId);
            $insStmt->bindValue(':che_do_hoc', $studyMode, PDO::PARAM_BOOL);
            $insStmt->bindValue(':created_by', $accountId);
            $insStmt->execute();
            $createdRow = self::normalizeExerciseRow($insStmt->fetch(PDO::FETCH_ASSOC) ?: []);
        }

        return [
            'practice' => $createdRow,
            'questions' => $questions,
            'isMistakeRetry' => false,
            'requestedQuestionCount' => $questionCount,
            'availableQuestionCount' => $availableBankCount,
            'criteria' => $criteriaMeta,
        ];
    }

    /**
     * Backward-compatible alias for `selectRandomPracticeQuestions`.
     *
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public function ensurePracticeExercise(array $input): array
    {
        return $this->selectRandomPracticeQuestions($input);
    }

    /**
     * Creates a new practice attempt (`bai_lam`) and persists the randomized question list
     * in BOTH `bai_luyen_tap_cau_hoi` (bound to `ma_bai_lam`) and `cau_tra_loi` (for draft answers & grading).
     *
     * @param array<int, array<string, mixed>> $questions
     * @param array<string, mixed> $criteria
     * @return array<string, mixed>
     */
    public function openOrResumePracticeAttempt(
        string $accountId,
        string $practiceId,
        array $questions,
        array $criteria = []
    ): array {
        $exStmt = $this->pdo->prepare(
            "SELECT ma_bai_lam, ma_tai_khoan, ma_bai_luyen_tap, thoi_gian_bat_dau, trang_thai, tieu_chi_luyen_tap
             FROM bai_lam
             WHERE ma_tai_khoan = :acc_id AND ma_bai_luyen_tap = :prac_id AND trang_thai = 'dang_lam'
             LIMIT 1"
        );
        $exStmt->execute([
            ':acc_id' => $accountId,
            ':prac_id' => $practiceId,
        ]);
        $existing = $exStmt->fetch(PDO::FETCH_ASSOC);
        if ($existing) {
            $existing['thoi_gian_bat_dau'] = DatabaseConnection::toIso8601((string)$existing['thoi_gian_bat_dau']) ?? (string)$existing['thoi_gian_bat_dau'];
            $existing['tieu_chi_luyen_tap'] = DatabaseConnection::decodeJson($existing['tieu_chi_luyen_tap'] ?? '{}', []);
            return $existing;
        }

        $nowMs = (int)round(microtime(true) * 1000);
        $maBaiLam = sprintf('BL_PRAC_%s_%d_%d', substr($accountId, 0, 8), $nowMs, random_int(10, 99));
        $criteriaJson = json_encode($criteria ?: new \stdClass(), JSON_UNESCAPED_UNICODE) ?: '{}';

        $insStmt = $this->pdo->prepare(
            "INSERT INTO bai_lam (
               ma_bai_lam, ma_tai_khoan, ma_bai_luyen_tap, trang_thai, che_do, tieu_chi_luyen_tap
             )
             VALUES (:ma_bai_lam, :acc_id, :prac_id, 'dang_lam', 'luyen_tap', CAST(:criteria AS jsonb))
             RETURNING ma_bai_lam, ma_tai_khoan, ma_bai_luyen_tap, thoi_gian_bat_dau, trang_thai, tieu_chi_luyen_tap"
        );
        $insStmt->execute([
            ':ma_bai_lam' => $maBaiLam,
            ':acc_id' => $accountId,
            ':prac_id' => $practiceId,
            ':criteria' => $criteriaJson,
        ]);
        $attempt = $insStmt->fetch(PDO::FETCH_ASSOC) ?: [];
        if (isset($attempt['thoi_gian_bat_dau'])) {
            $attempt['thoi_gian_bat_dau'] = DatabaseConnection::toIso8601((string)$attempt['thoi_gian_bat_dau']) ?? (string)$attempt['thoi_gian_bat_dau'];
        }
        $attempt['tieu_chi_luyen_tap'] = DatabaseConnection::decodeJson($attempt['tieu_chi_luyen_tap'] ?? '{}', []);

        // 1. Persist the randomized question set + full question snapshot into `bai_luyen_tap_cau_hoi` linked to `ma_bai_lam`
        $lqStmt = $this->pdo->prepare(
            'INSERT INTO bai_luyen_tap_cau_hoi (ma_bai, ma_bai_lam, ma_cau_hoi, thu_tu, diem_toi_da, snapshot_cau_hoi)
             VALUES (:ma_bai, :ma_bai_lam, :ma_cau_hoi, :thu_tu, :diem_toi_da, CAST(:snapshot AS jsonb))
             ON CONFLICT (ma_bai_lam, ma_cau_hoi) WHERE ma_bai_lam IS NOT NULL DO UPDATE SET
               snapshot_cau_hoi = CASE
                 WHEN bai_luyen_tap_cau_hoi.snapshot_cau_hoi = \'{}\'::jsonb OR bai_luyen_tap_cau_hoi.snapshot_cau_hoi IS NULL
                 THEN EXCLUDED.snapshot_cau_hoi
                 ELSE bai_luyen_tap_cau_hoi.snapshot_cau_hoi
               END'
        );

        // 2. Initialize corresponding answer slots in `cau_tra_loi` in the exact same order
        $ansStmt = $this->pdo->prepare(
            'INSERT INTO cau_tra_loi (ma_bai_lam, ma_cau_hoi, thu_tu_hien_thi, diem_toi_da)
             VALUES (:attempt_id, :question_id, :thu_tu, :diem_toi_da)
             ON CONFLICT (ma_bai_lam, ma_cau_hoi) DO NOTHING'
        );

        foreach ($questions as $idx => $q) {
            $fmt = (string)$q['dinh_dang_cau'];
            $maxPts = $fmt === 'dung_sai' ? 1.0 : ($fmt === 'tra_loi_ngan' ? 0.5 : 0.25);
            $order = $idx + 1;
            $snapshotPayload = [
                'ma_cau_hoi' => $q['ma_cau_hoi'] ?? '',
                'ma_ngan_hang' => $q['ma_ngan_hang'] ?? null,
                'ma_chu_de' => $q['ma_chu_de'] ?? '',
                'ten_chu_de' => $q['ten_chu_de'] ?? null,
                'ma_mon' => $q['ma_mon'] ?? null,
                'khoi_lop' => $q['khoi_lop'] ?? null,
                'noi_dung' => $q['noi_dung'] ?? '',
                'dinh_dang_cau' => $fmt,
                'muc_do' => $q['muc_do'] ?? 'biet',
                'du_lieu_cau_hoi' => $q['du_lieu_cau_hoi'] ?? new \stdClass(),
                'dap_an_dung' => $q['dap_an_dung'] ?? new \stdClass(),
                'loi_giai' => $q['loi_giai'] ?? null,
                'sai_so_cho_phep' => $q['sai_so_cho_phep'] ?? null,
                'huong_dan_cham' => $q['huong_dan_cham'] ?? null,
                'the' => $q['the'] ?? [],
                'muc_truy_cap' => $q['muc_truy_cap'] ?? 'free',
                'trang_thai' => $q['trang_thai'] ?? 'published',
                'phien_ban' => (int)($q['phien_ban'] ?? 1),
            ];
            $snapshotJson = json_encode($snapshotPayload, JSON_UNESCAPED_UNICODE) ?: '{}';

            $lqStmt->execute([
                ':ma_bai' => $practiceId,
                ':ma_bai_lam' => $maBaiLam,
                ':ma_cau_hoi' => $q['ma_cau_hoi'],
                ':thu_tu' => $order,
                ':diem_toi_da' => $maxPts,
                ':snapshot' => $snapshotJson,
            ]);

            $ansStmt->execute([
                ':attempt_id' => $maBaiLam,
                ':question_id' => $q['ma_cau_hoi'],
                ':thu_tu' => $order,
                ':diem_toi_da' => $maxPts,
            ]);
        }

        return $attempt;
    }

    /**
     * Loads the persisted questions of a practice attempt for server-side grading
     * (preferring `snapshot_cau_hoi` captured at attempt creation time).
     *
     * @return array<int, array<string, mixed>>
     */
    public function loadAttemptQuestionsForGrading(string $attemptId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT
               lq.ma_cau_hoi,
               q.ma_chu_de, c.ten_chu_de, c.ma_mon,
               q.noi_dung, q.dinh_dang_cau, q.muc_do,
               q.du_lieu_cau_hoi, q.dap_an_dung, q.sai_so_cho_phep,
               q.loi_giai, q.huong_dan_cham,
               COALESCE(lq.diem_toi_da, ctl.diem_toi_da, 0.25) AS diem_toi_da,
               COALESCE(lq.thu_tu, ctl.thu_tu_hien_thi, 0) AS thu_tu,
               lq.snapshot_cau_hoi
             FROM bai_luyen_tap_cau_hoi lq
             LEFT JOIN cau_hoi q ON q.ma_cau_hoi = lq.ma_cau_hoi
             LEFT JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             LEFT JOIN cau_tra_loi ctl ON ctl.ma_bai_lam = lq.ma_bai_lam AND ctl.ma_cau_hoi = lq.ma_cau_hoi
             WHERE lq.ma_bai_lam = :attempt_id
             ORDER BY lq.thu_tu ASC, lq.id ASC'
        );
        $stmt->execute([':attempt_id' => $attemptId]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if (count($rows) > 0) {
            return array_map([self::class, 'hydrateQuestionFromAttemptRow'], $rows);
        }

        // Fallback to cau_tra_loi if historical attempt has no rows in bai_luyen_tap_cau_hoi
        $fallbackStmt = $this->pdo->prepare(
            'SELECT
               q.ma_cau_hoi, q.ma_chu_de, c.ten_chu_de, c.ma_mon,
               q.noi_dung, q.dinh_dang_cau, q.muc_do,
               q.du_lieu_cau_hoi, q.dap_an_dung, q.sai_so_cho_phep,
               q.loi_giai, q.huong_dan_cham,
               ctl.diem_toi_da
             FROM cau_tra_loi ctl
             JOIN cau_hoi q ON q.ma_cau_hoi = ctl.ma_cau_hoi
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             WHERE ctl.ma_bai_lam = :attempt_id
             ORDER BY COALESCE(ctl.thu_tu_hien_thi, 0) ASC, q.ma_cau_hoi ASC'
        );
        $fallbackStmt->execute([':attempt_id' => $attemptId]);
        return array_map([QuestionRepository::class, 'normalizeRow'], $fallbackStmt->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * Merges draft answers into `cau_tra_loi.dap_an_da_luu` using PostgreSQL JSONB concatenation `||`.
     * Only updates questions that actually belong to this attempt (`WHERE ma_bai_lam = :attempt_id AND ma_cau_hoi = :question_id`).
     *
     * @param array<string, array<string, mixed>> $answers
     */
    public function saveDraftAnswers(string $attemptId, array $answers): void
    {
        $stmt = $this->pdo->prepare(
            "UPDATE cau_tra_loi
             SET dap_an_da_luu = COALESCE(dap_an_da_luu, '{}'::jsonb) || CAST(:payload AS jsonb),
                 danh_dau_xem_lai = COALESCE(CAST(:flagged AS boolean), danh_dau_xem_lai)
             WHERE ma_bai_lam = :attempt_id AND ma_cau_hoi = :question_id"
        );

        foreach ($answers as $questionId => $payload) {
            $jsonPayload = empty($payload) ? '{}' : (json_encode($payload, JSON_UNESCAPED_UNICODE) ?: '{}');
            $stmt->bindValue(':attempt_id', $attemptId);
            $stmt->bindValue(':question_id', (string)$questionId);
            $stmt->bindValue(':payload', $jsonPayload);
            if (array_key_exists('isFlagged', $payload) && is_bool($payload['isFlagged'])) {
                $stmt->bindValue(':flagged', $payload['isFlagged'], PDO::PARAM_BOOL);
            } else {
                $stmt->bindValue(':flagged', null, PDO::PARAM_NULL);
            }
            $stmt->execute();
        }
    }

    public function recordMistake(
        string $accountId,
        string $questionId,
        string $attemptId,
        ?int $mistakeBookLimit = null
    ): void {
        $exStmt = $this->pdo->prepare(
            'SELECT id FROM so_cau_sai WHERE ma_tai_khoan = :acc_id AND ma_cau_hoi = :q_id'
        );
        $exStmt->execute([
            ':acc_id' => $accountId,
            ':q_id' => $questionId,
        ]);
        $exists = $exStmt->fetch(PDO::FETCH_ASSOC);

        if (!$exists && $mistakeBookLimit !== null) {
            // Chỉ tính các câu sai đang khả dụng (published + da_duyet + chuỗi cha published + hợp lệ gói truy cập)
            // vào hạn mức 50 câu của tài khoản Free — câu đã archived hoặc khóa VIP không bao giờ chiếm quota.
            $isVip = $this->hasActiveVipEntitlement($accountId);
            $tierFilterSql = $isVip
                ? ''
                : " AND q.muc_truy_cap IN ('public', 'free') AND (q.ma_ngan_hang IS NULL OR b.muc_truy_cap IN ('public', 'free'))";

            $activeOpenSql = "SELECT COUNT(*)::int AS cnt
                 FROM so_cau_sai s
                 JOIN cau_hoi q ON q.ma_cau_hoi = s.ma_cau_hoi
                 JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
                 JOIN mon_hoc m ON m.ma_mon = c.ma_mon
                 LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
                 LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
                 WHERE s.ma_tai_khoan = :acc_id
                   AND s.da_khac_phuc = false
                   AND q.trang_thai = 'published'
                   AND q.da_duyet = true
                   AND c.trang_thai = 'published'
                   AND m.trang_thai = 'published'
                   AND (m.ma_khoa IS NULL OR k.trang_thai = 'published')
                   AND (q.ma_ngan_hang IS NULL OR b.trang_thai = 'active'){$tierFilterSql}";

            $cntStmt = $this->pdo->prepare($activeOpenSql);
            $cntStmt->execute([':acc_id' => $accountId]);
            $currentOpen = (int)($cntStmt->fetch(PDO::FETCH_ASSOC)['cnt'] ?? 0);

            if ($currentOpen >= $mistakeBookLimit) {
                $delStmt = $this->pdo->prepare(
                    'DELETE FROM so_cau_sai
                     WHERE id IN (
                       SELECT id FROM so_cau_sai
                       WHERE ma_tai_khoan = :acc_id AND da_khac_phuc = true
                       ORDER BY lan_sai_cuoi ASC LIMIT 1
                     )'
                );
                $delStmt->execute([':acc_id' => $accountId]);

                $recheckStmt = $this->pdo->prepare($activeOpenSql);
                $recheckStmt->execute([':acc_id' => $accountId]);
                $activeOpenAfter = (int)($recheckStmt->fetch(PDO::FETCH_ASSOC)['cnt'] ?? 0);
                if ($activeOpenAfter >= $mistakeBookLimit) {
                    return;
                }
            }
        }

        $upsertStmt = $this->pdo->prepare(
            'INSERT INTO so_cau_sai (
               ma_tai_khoan, ma_cau_hoi, ma_bai_lam, so_lan_sai,
               da_khac_phuc, streak_khac_phuc, lan_on_tiep_theo, lan_sai_cuoi
             )
             VALUES (:acc_id, :q_id, :attempt_id, 1, false, 0, NOW(), NOW())
             ON CONFLICT (ma_tai_khoan, ma_cau_hoi) DO UPDATE SET
               ma_bai_lam = EXCLUDED.ma_bai_lam,
               so_lan_sai = CASE
                 WHEN so_cau_sai.ma_bai_lam = EXCLUDED.ma_bai_lam AND so_cau_sai.da_khac_phuc = false
                   THEN so_cau_sai.so_lan_sai
                 ELSE so_cau_sai.so_lan_sai + 1
               END,
               da_khac_phuc = false,
               streak_khac_phuc = 0,
               lan_on_tiep_theo = NOW(),
               lan_sai_cuoi = NOW()'
        );
        $upsertStmt->execute([
            ':acc_id' => $accountId,
            ':q_id' => $questionId,
            ':attempt_id' => $attemptId,
        ]);
    }

    /**
     * Lặp lại ngắt quãng 2-Streak Graduation khi học sinh trả lời đúng 1 câu đang trong Sổ câu sai:
     * - Lần đúng 1 (`streak 0 -> 1`): chuyển sang trạng thái Đang củng cố (`da_khac_phuc = false`, hẹn ôn lại sau 24 giờ).
     * - Lần đúng 2 (`streak >= 1 -> 2`): tốt nghiệp Đã khắc phục (`da_khac_phuc = true`, `lan_on_tiep_theo = NULL`).
     */
    public function recordMistakeCorrectReview(string $accountId, string $questionId): int
    {
        $stmt = $this->pdo->prepare(
            "UPDATE so_cau_sai
             SET streak_khac_phuc = CASE
                   WHEN streak_khac_phuc >= 1 THEN 2
                   ELSE 1
                 END,
                 da_khac_phuc = CASE
                   WHEN streak_khac_phuc >= 1 THEN true
                   ELSE false
                 END,
                 lan_on_tiep_theo = CASE
                   WHEN streak_khac_phuc >= 1 THEN NULL
                   ELSE NOW() + INTERVAL '1 day'
                 END
             WHERE ma_tai_khoan = :acc_id
               AND ma_cau_hoi = :q_id
               AND da_khac_phuc = false"
        );
        $stmt->execute([
            ':acc_id' => $accountId,
            ':q_id' => $questionId,
        ]);
        return $stmt->rowCount();
    }

    public function markMistakeResolved(string $accountId, string $questionId): int
    {
        $stmt = $this->pdo->prepare(
            'UPDATE so_cau_sai
             SET da_khac_phuc = true,
                 streak_khac_phuc = GREATEST(streak_khac_phuc, 2),
                 lan_on_tiep_theo = NULL
             WHERE ma_tai_khoan = :acc_id AND ma_cau_hoi = :q_id'
        );
        $stmt->execute([
            ':acc_id' => $accountId,
            ':q_id' => $questionId,
        ]);
        return $stmt->rowCount();
    }

    /**
     * Đồng bộ `so_cau_sai` an toàn khi QTND phúc khảo nâng điểm 1 câu lên đúng trọn vẹn:
     * - Chỉ đánh dấu đã khắc phục (`da_khac_phuc = true`, `streak_khac_phuc >= 2`) nếu câu đó bị ghi sai duy nhất bởi CHÍNH bài thi đang phúc khảo (`ma_bai_lam = :attempt_id` và `so_lan_sai <= 1`).
     * - Nếu học sinh từng làm sai ở lần khác (`so_lan_sai > 1` với `ma_bai_lam = :attempt_id`), chỉ trừ 1 lượt sai mà KHÔNG phá tiến trình Spaced Repetition (`da_khac_phuc` giữ nguyên `false`).
     * - Nếu bản ghi hiện tại thuộc bài làm khác (`ma_bai_lam <> :attempt_id`), giữ nguyên tuyệt đối.
     */
    public function reconcileMistakeOnAttemptRegradeToCorrect(string $accountId, string $questionId, string $attemptId): int
    {
        $resolveStmt = $this->pdo->prepare(
            'UPDATE so_cau_sai
             SET da_khac_phuc = true,
                 streak_khac_phuc = GREATEST(streak_khac_phuc, 2),
                 lan_on_tiep_theo = NULL
             WHERE ma_tai_khoan = :acc_id
               AND ma_cau_hoi = :q_id
               AND ma_bai_lam = :attempt_id
               AND so_lan_sai <= 1
               AND da_khac_phuc = false'
        );
        $resolveStmt->execute([
            ':acc_id' => $accountId,
            ':q_id' => $questionId,
            ':attempt_id' => $attemptId,
        ]);
        if ($resolveStmt->rowCount() > 0) {
            return $resolveStmt->rowCount();
        }

        $decStmt = $this->pdo->prepare(
            'UPDATE so_cau_sai
             SET so_lan_sai = GREATEST(1, so_lan_sai - 1)
             WHERE ma_tai_khoan = :acc_id
               AND ma_cau_hoi = :q_id
               AND ma_bai_lam = :attempt_id
               AND so_lan_sai > 1
               AND da_khac_phuc = false'
        );
        $decStmt->execute([
            ':acc_id' => $accountId,
            ':q_id' => $questionId,
            ':attempt_id' => $attemptId,
        ]);
        return $decStmt->rowCount();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listMistakes(string $accountId, bool $includeResolved = false): array
    {
        $isVip = $this->hasActiveVipEntitlement($accountId);
        $tierFilterSql = $isVip
            ? ''
            : "\n               AND q.muc_truy_cap IN ('public', 'free')\n               AND (q.ma_ngan_hang IS NULL OR b.muc_truy_cap IN ('public', 'free'))";

        $stmt = $this->pdo->prepare(
            "SELECT
               s.id, s.ma_tai_khoan, s.ma_cau_hoi, s.ma_bai_lam,
               s.so_lan_sai, s.da_khac_phuc, s.streak_khac_phuc, s.lan_on_tiep_theo, s.lan_sai_cuoi,
               (s.da_khac_phuc = false AND (s.lan_on_tiep_theo IS NULL OR s.lan_on_tiep_theo <= NOW())) AS is_due,
               q.noi_dung, q.ma_chu_de, c.ten_chu_de, c.ma_mon, m.ten_mon,
               q.dinh_dang_cau, q.muc_do, q.du_lieu_cau_hoi, q.dap_an_dung, q.loi_giai,
               ctl.dap_an_da_luu
             FROM so_cau_sai s
             JOIN cau_hoi q ON q.ma_cau_hoi = s.ma_cau_hoi
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             LEFT JOIN cau_tra_loi ctl ON ctl.ma_bai_lam = s.ma_bai_lam AND ctl.ma_cau_hoi = s.ma_cau_hoi
             WHERE s.ma_tai_khoan = :acc_id
               AND q.trang_thai = 'published'
               AND q.da_duyet = true
               AND c.trang_thai = 'published'
               AND m.trang_thai = 'published'
               AND (m.ma_khoa IS NULL OR k.trang_thai = 'published')
               AND (q.ma_ngan_hang IS NULL OR b.trang_thai = 'active'){$tierFilterSql}
               AND (
                 CAST(:inc AS boolean)
                 OR (s.da_khac_phuc = false AND (s.lan_on_tiep_theo IS NULL OR s.lan_on_tiep_theo <= NOW()))
               )
             ORDER BY
               CASE
                 WHEN s.da_khac_phuc = false AND COALESCE(s.streak_khac_phuc, 0) = 0 THEN 0
                 WHEN s.da_khac_phuc = false AND (s.lan_on_tiep_theo IS NULL OR s.lan_on_tiep_theo <= NOW()) THEN 1
                 WHEN s.da_khac_phuc = false THEN 2
                 ELSE 3
               END ASC,
               s.lan_sai_cuoi DESC
             LIMIT 100"
        );
        $stmt->bindValue(':acc_id', $accountId);
        $stmt->bindValue(':inc', $includeResolved, PDO::PARAM_BOOL);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['id'] = (int)$r['id'];
            $r['so_lan_sai'] = (int)$r['so_lan_sai'];
            $r['da_khac_phuc'] = (bool)$r['da_khac_phuc'];
            $streak = (int)($r['streak_khac_phuc'] ?? ($r['da_khac_phuc'] ? 2 : 0));
            $r['streak_khac_phuc'] = $streak;
            $r['lan_on_tiep_theo'] = !empty($r['lan_on_tiep_theo'])
                ? (DatabaseConnection::toIso8601((string)$r['lan_on_tiep_theo']) ?? (string)$r['lan_on_tiep_theo'])
                : null;
            $r['is_due'] = (bool)($r['is_due'] ?? false);
            $r['srs_status'] = $r['da_khac_phuc'] || $streak >= 2
                ? 'mastered'
                : ($streak >= 1 ? 'consolidating' : 'urgent');
            $r['lan_sai_cuoi'] = DatabaseConnection::toIso8601((string)$r['lan_sai_cuoi']) ?? (string)$r['lan_sai_cuoi'];
            $r['du_lieu_cau_hoi'] = DatabaseConnection::decodeJson($r['du_lieu_cau_hoi'] ?? '{}', new \stdClass());
            $r['dap_an_dung'] = DatabaseConnection::decodeJson($r['dap_an_dung'] ?? '{}', new \stdClass());
            $r['dap_an_da_luu'] = isset($r['dap_an_da_luu']) ? DatabaseConnection::decodeJson($r['dap_an_da_luu'], null) : null;
        }
        unset($r);

        return $rows;
    }

    /**
     * Synchronizes `tien_do_chu_de` for the student's `ho_so_hoc_tap` after submitting a practice or exam attempt.
     *
     * @param string[] $topicIds
     */
    public function syncTopicMasteryForAccount(string $accountId, array $topicIds): void
    {
        if (count($topicIds) === 0) {
            return;
        }

        $maHoSoDefault = 'HS_' . str_replace('-', '', $accountId);
        $profStmt = $this->pdo->prepare(
            'INSERT INTO ho_so_hoc_tap (ma_ho_so, ma_tai_khoan, lop_dang_hoc, so_phut_hoc_moi_ngay)
             VALUES (:ma_ho_so, :acc_id, 12, 60)
             ON CONFLICT (ma_tai_khoan) DO UPDATE SET updated_at = NOW()
             RETURNING ma_ho_so'
        );
        $profStmt->execute([
            ':ma_ho_so' => $maHoSoDefault,
            ':acc_id' => $accountId,
        ]);
        $profRow = $profStmt->fetch(PDO::FETCH_ASSOC);
        $maHoSo = $profRow['ma_ho_so'] ?? null;
        if (!$maHoSo) {
            return;
        }

        $statsStmt = $this->pdo->prepare(
            "WITH recent_answers AS (
               SELECT ctl.*, q.ma_chu_de, q.muc_do,
                      ROW_NUMBER() OVER (
                        ORDER BY COALESCE(bl.thoi_gian_nop, bl.thoi_gian_bat_dau) DESC,
                                 ctl.ma_cau_tra_loi DESC
                      ) AS answer_rank
               FROM cau_tra_loi ctl
               JOIN bai_lam bl ON bl.ma_bai_lam = ctl.ma_bai_lam
               JOIN cau_hoi q ON q.ma_cau_hoi = ctl.ma_cau_hoi
               WHERE bl.ma_tai_khoan = :acc_id
                 AND bl.trang_thai IN ('da_nop', 'da_cham')
                 AND q.ma_chu_de = :topic_id
             )
             SELECT
               COUNT(*)::int AS total_q,
               COUNT(*) FILTER (WHERE diem_dat >= diem_toi_da AND diem_toi_da > 0)::int AS correct_q,
               COALESCE(SUM(GREATEST(0, COALESCE(diem_dat, 0))), 0)::float AS earned_score,
               COALESCE(SUM(CASE WHEN diem_toi_da > 0 THEN diem_toi_da ELSE 0 END), 0)::float AS max_score,
               COUNT(*) FILTER (WHERE muc_do = 'biet')::int AS biet_total,
               COUNT(*) FILTER (WHERE muc_do = 'biet' AND diem_dat >= diem_toi_da AND diem_toi_da > 0)::int AS biet_correct,
               COALESCE(SUM(GREATEST(0, COALESCE(diem_dat, 0))) FILTER (WHERE muc_do = 'biet'), 0)::float AS biet_earned,
               COALESCE(SUM(CASE WHEN diem_toi_da > 0 THEN diem_toi_da ELSE 0 END) FILTER (WHERE muc_do = 'biet'), 0)::float AS biet_max,
               COUNT(*) FILTER (WHERE muc_do = 'hieu')::int AS hieu_total,
               COUNT(*) FILTER (WHERE muc_do = 'hieu' AND diem_dat >= diem_toi_da AND diem_toi_da > 0)::int AS hieu_correct,
               COALESCE(SUM(GREATEST(0, COALESCE(diem_dat, 0))) FILTER (WHERE muc_do = 'hieu'), 0)::float AS hieu_earned,
               COALESCE(SUM(CASE WHEN diem_toi_da > 0 THEN diem_toi_da ELSE 0 END) FILTER (WHERE muc_do = 'hieu'), 0)::float AS hieu_max,
               COUNT(*) FILTER (WHERE muc_do = 'van_dung')::int AS vd_total,
               COUNT(*) FILTER (WHERE muc_do = 'van_dung' AND diem_dat >= diem_toi_da AND diem_toi_da > 0)::int AS vd_correct,
               COALESCE(SUM(GREATEST(0, COALESCE(diem_dat, 0))) FILTER (WHERE muc_do = 'van_dung'), 0)::float AS vd_earned,
               COALESCE(SUM(CASE WHEN diem_toi_da > 0 THEN diem_toi_da ELSE 0 END) FILTER (WHERE muc_do = 'van_dung'), 0)::float AS vd_max
             FROM recent_answers
             WHERE answer_rank <= 30"
        );

        $upsertStmt = $this->pdo->prepare(
            'INSERT INTO tien_do_chu_de (
               ma_ho_so, ma_chu_de, ti_le_dung_biet, ti_le_dung_hieu, ti_le_dung_van_dung,
               muc_thanh_thao, cap_do, so_cau_gan_nhat, cap_nhat_luc
             )
             VALUES (:ma_ho_so, :topic_id, :biet, :hieu, :vd, :mastery, :cap_do, :total_q, NOW())
             ON CONFLICT (ma_ho_so, ma_chu_de) DO UPDATE SET
               ti_le_dung_biet = EXCLUDED.ti_le_dung_biet,
               ti_le_dung_hieu = EXCLUDED.ti_le_dung_hieu,
               ti_le_dung_van_dung = EXCLUDED.ti_le_dung_van_dung,
               muc_thanh_thao = EXCLUDED.muc_thanh_thao,
               cap_do = EXCLUDED.cap_do,
               so_cau_gan_nhat = EXCLUDED.so_cau_gan_nhat,
               cap_nhat_luc = NOW()'
        );

        foreach (array_values(array_unique($topicIds)) as $topicId) {
            $statsStmt->execute([
                ':acc_id' => $accountId,
                ':topic_id' => $topicId,
            ]);
            $s = $statsStmt->fetch(PDO::FETCH_ASSOC);
            if (!$s || (int)$s['total_q'] === 0) {
                continue;
            }

            $totalQ = (int)$s['total_q'];
            $correctQ = (int)$s['correct_q'];
            $earnedScore = (float)($s['earned_score'] ?? 0.0);
            $maxScore = (float)($s['max_score'] ?? 0.0);
            $bietTotal = (int)$s['biet_total'];
            $bietCorrect = (int)$s['biet_correct'];
            $bietEarned = (float)($s['biet_earned'] ?? 0.0);
            $bietMax = (float)($s['biet_max'] ?? 0.0);
            $hieuTotal = (int)$s['hieu_total'];
            $hieuCorrect = (int)$s['hieu_correct'];
            $hieuEarned = (float)($s['hieu_earned'] ?? 0.0);
            $hieuMax = (float)($s['hieu_max'] ?? 0.0);
            $vdTotal = (int)$s['vd_total'];
            $vdCorrect = (int)$s['vd_correct'];
            $vdEarned = (float)($s['vd_earned'] ?? 0.0);
            $vdMax = (float)($s['vd_max'] ?? 0.0);

            $ratio = static fn (float $earned, float $max, int $cor, int $tot): float => $max > 0.0
                ? round(min($max, max(0.0, $earned)) / $max, 2)
                : ($tot > 0 ? round($cor / $tot, 2) : 0.0);

            $tiLeBiet = $ratio($bietEarned, $bietMax, $bietCorrect, $bietTotal);
            $tiLeHieu = $ratio($hieuEarned, $hieuMax, $hieuCorrect, $hieuTotal);
            $tiLeVd = $ratio($vdEarned, $vdMax, $vdCorrect, $vdTotal);
            $masteryResult = Mastery::classifyTopicMasteryByScore($earnedScore, $maxScore, $totalQ, $correctQ);

            $upsertStmt->execute([
                ':ma_ho_so' => $maHoSo,
                ':topic_id' => $topicId,
                ':biet' => $tiLeBiet,
                ':hieu' => $tiLeHieu,
                ':vd' => $tiLeVd,
                ':mastery' => $masteryResult['masteryRatio'],
                ':cap_do' => $masteryResult['level'],
                ':total_q' => $totalQ,
            ]);
        }
    }

    /**
     * Tìm môn học đã xuất bản (kèm khóa ôn luyện đã xuất bản hoặc không gán khóa).
     *
     * @return array{ma_mon: string, ten_mon: string}|null
     */
    public function findPublishedSubjectById(string $subjectId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT m.ma_mon, m.ten_mon
             FROM mon_hoc m
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             WHERE m.ma_mon = :id
               AND m.trang_thai = 'published'
               AND (m.ma_khoa IS NULL OR k.trang_thai = 'published')
             LIMIT 1"
        );
        $stmt->execute([':id' => $subjectId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        return [
            'ma_mon' => (string)$row['ma_mon'],
            'ten_mon' => (string)($row['ten_mon'] ?: $row['ma_mon']),
        ];
    }

    /**
     * Tuyển tối đa `$limit` (mặc định 10) câu hỏi trắc nghiệm thật (`nhieu_lua_chon`) cho bài đánh giá đầu vào:
     * - Bắt buộc `trang_thai = 'published'`, `da_duyet = true`, chuỗi cha (`chu_de`, `mon_hoc`, `khoa_on_luyen`) `published`,
     *   ngân hàng `active` (nếu có), và có tối thiểu 2 phương án.
     * - Phân tầng truy cập nghiêm ngặt: Free chỉ nhận `public`/`free`; VIP nhận thêm `vip`.
     * - Ưu tiên phân bổ theo độ khó Dễ → Khó (`biet`: 4, `hieu`: 3, `van_dung`: 3), bù phần thiếu từ cùng môn
     *   (nếu môn có ít hơn `$limit` câu thì trả đúng số câu hiện có, tuyệt đối không sinh câu giả).
     *
     * @return array<int, array<string, mixed>>
     */
    public function listPlacementChoiceQuestions(string $subjectId, bool $includeVip, int $limit = 10): array
    {
        $safeLimit = max(1, min(10, $limit));
        $tierSql = $includeVip
            ? ''
            : "AND q.muc_truy_cap IN ('public', 'free') AND (q.ma_ngan_hang IS NULL OR b.muc_truy_cap IN ('public', 'free'))";

        $stmt = $this->pdo->prepare(
            "SELECT
               q.ma_cau_hoi, q.ma_ngan_hang, q.ma_chu_de, c.ten_chu_de, c.ma_mon, c.khoi_lop,
               q.noi_dung, q.dinh_dang_cau, q.muc_do, q.du_lieu_cau_hoi, q.dap_an_dung,
               q.loi_giai, q.sai_so_cho_phep, q.huong_dan_cham, q.the,
               CASE
                 WHEN b.muc_truy_cap = 'vip' OR q.muc_truy_cap = 'vip' THEN 'vip'
                 WHEN b.muc_truy_cap = 'free' OR q.muc_truy_cap = 'free' THEN 'free'
                 ELSE 'public'
               END AS muc_truy_cap,
               q.trang_thai, q.phien_ban
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             WHERE c.ma_mon = :subject_id
               AND q.trang_thai = 'published'
               AND q.da_duyet = true
               AND q.dinh_dang_cau = 'nhieu_lua_chon'
               AND c.trang_thai = 'published'
               AND m.trang_thai = 'published'
               AND (m.ma_khoa IS NULL OR k.trang_thai = 'published')
               AND (q.ma_ngan_hang IS NULL OR b.trang_thai = 'active')
               AND jsonb_typeof(q.du_lieu_cau_hoi->'phuong_an') = 'array'
               AND jsonb_array_length(q.du_lieu_cau_hoi->'phuong_an') >= 2
               {$tierSql}
             ORDER BY RANDOM()
             LIMIT 60"
        );
        $stmt->execute([':subject_id' => $subjectId]);
        $pool = array_map([QuestionRepository::class, 'normalizeRow'], $stmt->fetchAll(PDO::FETCH_ASSOC));

        if ($pool === []) {
            return [];
        }

        $targets = ['biet' => 4, 'hieu' => 3, 'van_dung' => 3];
        $selected = [];
        $usedIds = [];

        foreach ($targets as $level => $quota) {
            $picked = 0;
            foreach ($pool as $row) {
                if ($picked >= $quota || count($selected) >= $safeLimit) {
                    break;
                }
                $qid = (string)$row['ma_cau_hoi'];
                if (!isset($usedIds[$qid]) && (string)($row['muc_do'] ?? '') === $level) {
                    $usedIds[$qid] = true;
                    $selected[] = $row;
                    $picked++;
                }
            }
        }

        if (count($selected) < $safeLimit) {
            foreach ($pool as $row) {
                if (count($selected) >= $safeLimit) {
                    break;
                }
                $qid = (string)$row['ma_cau_hoi'];
                if (!isset($usedIds[$qid])) {
                    $usedIds[$qid] = true;
                    $selected[] = $row;
                }
            }
        }

        $levelOrder = ['biet' => 1, 'hieu' => 2, 'van_dung' => 3];
        usort(
            $selected,
            static fn (array $a, array $b): int =>
                ($levelOrder[(string)($a['muc_do'] ?? 'hieu')] ?? 2)
                <=> ($levelOrder[(string)($b['muc_do'] ?? 'hieu')] ?? 2)
        );

        return array_slice($selected, 0, $safeLimit);
    }

    /**
     * Chỉ nạp các câu hỏi trắc nghiệm hợp lệ (đã xuất bản, đúng môn, đúng tầng Free/VIP) theo danh sách ID
     * để chấm bài đánh giá đầu vào phía server — chặn tuyệt đối dò đáp án VIP/draft qua ID giả mạo.
     *
     * @param string[] $questionIds
     * @return array<int, array<string, mixed>>
     */
    public function findEligiblePlacementQuestionsByIds(array $questionIds, string $subjectId, bool $includeVip): array
    {
        if ($questionIds === []) {
            return [];
        }
        $pgArr = DatabaseConnection::toPgTextArray(array_slice(array_values(array_unique($questionIds)), 0, 10));
        $tierSql = $includeVip
            ? ''
            : "AND q.muc_truy_cap IN ('public', 'free') AND (q.ma_ngan_hang IS NULL OR b.muc_truy_cap IN ('public', 'free'))";

        $stmt = $this->pdo->prepare(
            "SELECT
               q.ma_cau_hoi, q.ma_chu_de, c.ten_chu_de, c.ma_mon,
               q.noi_dung, q.dinh_dang_cau, q.muc_do, q.du_lieu_cau_hoi, q.dap_an_dung, q.loi_giai,
               CASE
                 WHEN b.muc_truy_cap = 'vip' OR q.muc_truy_cap = 'vip' THEN 'vip'
                 WHEN b.muc_truy_cap = 'free' OR q.muc_truy_cap = 'free' THEN 'free'
                 ELSE 'public'
               END AS muc_truy_cap,
               q.trang_thai, q.phien_ban
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             WHERE q.ma_cau_hoi = ANY(CAST(:ids AS text[]))
               AND c.ma_mon = :subject_id
               AND q.trang_thai = 'published'
               AND q.da_duyet = true
               AND q.dinh_dang_cau = 'nhieu_lua_chon'
               AND c.trang_thai = 'published'
               AND m.trang_thai = 'published'
               AND (m.ma_khoa IS NULL OR k.trang_thai = 'published')
               AND (q.ma_ngan_hang IS NULL OR b.trang_thai = 'active')
               {$tierSql}"
        );
        $stmt->execute([
            ':ids' => $pgArr,
            ':subject_id' => $subjectId,
        ]);

        return array_map([QuestionRepository::class, 'normalizeRow'], $stmt->fetchAll(PDO::FETCH_ASSOC));
    }
}
