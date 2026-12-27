<?php

declare(strict_types=1);

namespace Scholyx\Modules\Exam\Services;

use PDO;
use Scholyx\Modules\Course\Validators\CourseValidator;
use Scholyx\Modules\Exam\Repositories\ExamRepository;
use Scholyx\Modules\Exam\Validators\ExamValidator;
use Scholyx\Modules\Grading\Services\GradingService;
use Scholyx\Modules\Practice\Repositories\PracticeRepository;
use Scholyx\Modules\Practice\Validators\PracticeValidator;
use Scholyx\Modules\Question\Repositories\QuestionRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Validation\Guards;

/**
 * ExamService — Mock exam catalog, detail, session start/recovery, submission, auto-expiry grading,
 * score distribution statistics (Phổ điểm), and anonymized leaderboard.
 * Exact port of `backend/src/modules/exam/services/exam.service.ts`.
 */
final class ExamService
{
    /**
     * @param array{accountId?: string|null, examId?: string|null, attemptId?: string|null} $filter
     * @return string[]
     */
    public function finalizeExpiredExamAttempts(array $filter = []): array
    {
        $pdo = DatabaseConnection::getInstance();
        $params = [];
        $clauses = [
            "trang_thai = 'dang_lam'",
            'ma_de IS NOT NULL',
            'han_nop_luc IS NOT NULL',
            'han_nop_luc <= NOW()',
        ];

        if (!empty($filter['accountId'])) {
            $params[':acc_id'] = $filter['accountId'];
            $clauses[] = 'ma_tai_khoan = :acc_id';
        }
        if (!empty($filter['examId'])) {
            $params[':exam_id'] = $filter['examId'];
            $clauses[] = 'ma_de = :exam_id';
        }
        if (!empty($filter['attemptId'])) {
            $params[':attempt_id'] = $filter['attemptId'];
            $clauses[] = 'ma_bai_lam = :attempt_id';
        }

        $whereSql = implode(' AND ', $clauses);
        $stmt = $pdo->prepare(
            "SELECT ma_bai_lam, ma_tai_khoan
             FROM bai_lam
             WHERE {$whereSql}
             ORDER BY han_nop_luc ASC
             LIMIT 25"
        );
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $finalized = [];
        foreach ($rows as $row) {
            try {
                $this->submitAttempt((string)$row['ma_tai_khoan'], (string)$row['ma_bai_lam'], [], ['autoExpired' => true]);
                $finalized[] = (string)$row['ma_bai_lam'];
            } catch (\Throwable) {
                // Ignore if concurrently submitted
            }
        }
        return $finalized;
    }

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function listExams(array $query): array
    {
        $this->finalizeExpiredExamAttempts();
        $subjectId = CourseValidator::optionalSubjectId($query['subjectId'] ?? null);
        $examType = ExamValidator::optionalExamType($query['examType'] ?? null);
        $year = ExamValidator::optionalExamYear($query['year'] ?? null);
        $difficulty = ExamValidator::optionalExamDifficulty($query['difficulty'] ?? null);
        $search = ExamValidator::optionalSearchQuery($query['search'] ?? null);

        $rawTier = isset($query['accessTier']) && is_string($query['accessTier']) ? trim($query['accessTier']) : '';
        $accessTier = in_array($rawTier, ['free', 'vip', 'public'], true) ? $rawTier : null;

        $pagination = Guards::parsePagination($query['page'] ?? null, $query['pageSize'] ?? null, [
            'defaultLimit' => 50,
            'maxLimit' => 200,
        ]);

        $repo = new ExamRepository(DatabaseConnection::getInstance());
        $res = $repo->listPublished([
            'subjectId' => $subjectId,
            'examType' => $examType,
            'year' => $year,
            'difficulty' => $difficulty,
            'search' => $search,
            'accessTier' => $accessTier,
            'limit' => $pagination['limit'],
            'offset' => $pagination['offset'],
        ]);

        return [
            'items' => $res['items'],
            'total' => $res['total'],
            'page' => $pagination['page'],
            'pageSize' => $pagination['limit'],
            'serverNow' => gmdate('Y-m-d\TH:i:s.v\Z'),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function getExamDetail(mixed $rawExamId, ?string $accountId = null): array
    {
        $examId = ExamValidator::assertExamId($rawExamId);

        $pdo = DatabaseConnection::getInstance();
        $repo = new ExamRepository($pdo);
        $exam = $repo->findById($examId);
        if (!ExamRepository::isExamHierarchyPublished($exam)) {
            throw new NotFoundException('Không tìm thấy đề thi');
        }
        unset($exam['subject_status'], $exam['course_status']);
        $canonicalExamId = (string)$exam['ma_de'];
        $this->finalizeExpiredExamAttempts(['examId' => $canonicalExamId]);
        $sections = $repo->listSections($canonicalExamId);

        $studentStatus = null;
        if ($accountId !== null && $accountId !== '') {
            $practiceRepo = new PracticeRepository($pdo);
            $quota = $practiceRepo->getAccountPracticeQuota($accountId);
            $completedAttempts = $repo->countCompletedAttempts($accountId, $canonicalExamId);

            $openStmt = $pdo->prepare(
                "SELECT ma_bai_lam FROM bai_lam WHERE ma_tai_khoan = :acc_id AND ma_de = :exam_id AND trang_thai = 'dang_lam' LIMIT 1"
            );
            $openStmt->execute([
                ':acc_id' => $accountId,
                ':exam_id' => $canonicalExamId,
            ]);
            $openRow = $openStmt->fetch(PDO::FETCH_ASSOC);

            $now = time();
            $canStart = true;
            $blockedReason = null;

            if (($exam['muc_truy_cap'] ?? '') === 'vip' && !$quota['isVip']) {
                $canStart = false;
                $blockedReason = 'Đề thi này dành riêng cho thành viên gói VIP/PRE. Vui lòng nâng cấp tài khoản để tham gia.';
            } elseif (!empty($exam['mo_luc']) && strtotime((string)$exam['mo_luc']) > $now) {
                $canStart = false;
                $blockedReason = 'Đề thi chưa đến thời gian mở';
            } elseif (!empty($exam['dong_luc']) && strtotime((string)$exam['dong_luc']) < $now) {
                $canStart = false;
                $blockedReason = 'Đề thi đã kết thúc thời gian làm bài';
            } elseif (
                !$openRow
                && $exam['so_lan_lam_toi_da'] !== null
                && $completedAttempts >= (int)$exam['so_lan_lam_toi_da']
            ) {
                $maxAtt = (int)$exam['so_lan_lam_toi_da'];
                $canStart = false;
                $blockedReason = "Bạn đã sử dụng hết số lượt thi tối đa ({$maxAtt} lần) của đề thi này";
            }

            $maxAttempts = $exam['so_lan_lam_toi_da'] === null ? null : (int)$exam['so_lan_lam_toi_da'];
            $studentStatus = [
                'completedAttempts' => $completedAttempts,
                'maxAttempts' => $maxAttempts,
                'remainingAttempts' => $maxAttempts === null ? null : max(0, $maxAttempts - $completedAttempts),
                'hasOpenAttempt' => (bool)$openRow,
                'openAttemptId' => $openRow ? (string)$openRow['ma_bai_lam'] : null,
                'canStart' => $canStart,
                'blockedReason' => $blockedReason,
                'isVipAccount' => $quota['isVip'],
            ];
        }

        return [
            'exam' => $exam,
            'sections' => $sections,
            'studentStatus' => $studentStatus,
            'serverNow' => gmdate('Y-m-d\TH:i:s.v\Z'),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function getActiveExamSession(string $accountId, mixed $rawExamId = null): array
    {
        $examIdFilter = ($rawExamId !== null && $rawExamId !== '') ? ExamValidator::assertExamId($rawExamId) : null;

        $pdo = DatabaseConnection::getInstance();
        if ($examIdFilter !== null) {
            $resolvedExam = (new ExamRepository($pdo))->findById($examIdFilter);
            if ($resolvedExam !== null) {
                $examIdFilter = (string)$resolvedExam['ma_de'];
            }
        }
        $this->finalizeExpiredExamAttempts(['accountId' => $accountId, 'examId' => $examIdFilter]);
        $params = [':acc_id' => $accountId];
        $clauses = [
            'bl.ma_tai_khoan = :acc_id',
            "bl.trang_thai = 'dang_lam'",
            'bl.ma_de IS NOT NULL',
        ];
        if ($examIdFilter !== null) {
            $params[':exam_id'] = $examIdFilter;
            $clauses[] = 'bl.ma_de = :exam_id';
        }

        $whereSql = implode(' AND ', $clauses);
        $stmt = $pdo->prepare(
            "SELECT bl.ma_bai_lam, bl.ma_de, bl.thoi_gian_bat_dau, bl.han_nop_luc, bl.trang_thai
             FROM bai_lam bl
             WHERE {$whereSql}
             ORDER BY bl.thoi_gian_bat_dau DESC
             LIMIT 1"
        );
        $stmt->execute($params);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$row) {
            return [
                'active' => false,
                'serverNow' => gmdate('Y-m-d\TH:i:s.v\Z'),
            ];
        }

        $recovered = $this->startOrRecoverAttempt($accountId, (string)$row['ma_de']);
        return array_merge(['active' => true], $recovered);
    }

    /**
     * @return array<string, mixed>
     */
    public function startOrRecoverAttempt(string $accountId, mixed $rawExamId): array
    {
        $examId = ExamValidator::assertExamId($rawExamId);
        $resolvedForFinalize = (new ExamRepository(DatabaseConnection::getInstance()))->findById($examId);
        $finalizeExamId = $resolvedForFinalize !== null ? (string)$resolvedForFinalize['ma_de'] : $examId;
        $this->finalizeExpiredExamAttempts(['accountId' => $accountId, 'examId' => $finalizeExamId]);

        return UnitOfWork::withTransaction(function (PDO $pdo) use ($accountId, $examId): array {
            $examRepo = new ExamRepository($pdo);
            $practiceRepo = new PracticeRepository($pdo);
            $exam = $examRepo->findById($examId);

            if (!ExamRepository::isExamHierarchyPublished($exam)) {
                throw new NotFoundException('Không tìm thấy đề thi hoặc đề chưa được xuất bản');
            }
            unset($exam['subject_status'], $exam['course_status']);
            $examId = (string)$exam['ma_de'];

            $clockStmt = $pdo->query('SELECT NOW() AS now');
            $clockRow = $clockStmt ? $clockStmt->fetch(PDO::FETCH_ASSOC) : [];
            $nowIso = DatabaseConnection::toIso8601((string)($clockRow['now'] ?? '')) ?? gmdate('Y-m-d\TH:i:s.v\Z');
            $nowTs = strtotime($nowIso) ?: time();

            if (!empty($exam['mo_luc']) && strtotime((string)$exam['mo_luc']) > $nowTs) {
                throw new BadRequestException('Đề thi chưa đến thời gian mở');
            }
            if (!empty($exam['dong_luc']) && strtotime((string)$exam['dong_luc']) < $nowTs) {
                throw new BadRequestException('Đề thi đã đóng');
            }

            $quota = $practiceRepo->getAccountPracticeQuota($accountId);
            if (($exam['muc_truy_cap'] ?? '') === 'vip' && !$quota['isVip']) {
                throw new ForbiddenException(
                    'Đề thi này dành riêng cho học sinh gói VIP/PRE. Vui lòng nâng cấp tài khoản để tham gia.',
                    'VIP_REQUIRED'
                );
            }

            $sections = $examRepo->listSections($examId);
            $questions = $examRepo->listQuestionsInExam($examId);
            if (count($questions) === 0) {
                throw new BadRequestException('Đề thi chưa có câu hỏi hợp lệ');
            }

            $openStmt = $pdo->prepare(
                "SELECT ma_bai_lam, thoi_gian_bat_dau, han_nop_luc, trang_thai, phien_ban_de
                 FROM bai_lam
                 WHERE ma_tai_khoan = :acc_id AND ma_de = :exam_id AND trang_thai = 'dang_lam'
                 FOR UPDATE"
            );
            $openStmt->execute([
                ':acc_id' => $accountId,
                ':exam_id' => $examId,
            ]);
            $openAttempt = $openStmt->fetch(PDO::FETCH_ASSOC);

            $sanitizedQuestions = array_map(static function (array $q): array {
                return array_merge(QuestionRepository::sanitizeQuestionForAttempt($q), [
                    'phan_thi' => $q['phan_thi'],
                    'thu_tu_trong_de' => (int)$q['thu_tu_trong_de'],
                    'diem_toi_da' => (float)$q['diem_toi_da'],
                ]);
            }, $questions);

            if ($openAttempt) {
                $deadlineIso = !empty($openAttempt['han_nop_luc'])
                    ? DatabaseConnection::toIso8601((string)$openAttempt['han_nop_luc'])
                    : null;
                $deadlineTs = $deadlineIso ? strtotime($deadlineIso) : null;

                if ($deadlineTs === null || $deadlineTs > $nowTs) {
                    $openAttemptId = (string)$openAttempt['ma_bai_lam'];
                    $savedAnswers = $practiceRepo->loadSavedAnswers($openAttemptId);
                    $orderedForOpen = self::applyStoredDisplayOrder($pdo, $openAttemptId, $sanitizedQuestions);
                    $remainingSeconds = $deadlineTs !== null
                        ? max(0, $deadlineTs - $nowTs)
                        : ((int)$exam['thoi_gian_phut'] * 60);

                    return [
                        'recovered' => true,
                        'attemptId' => $openAttemptId,
                        'exam' => $exam,
                        'sections' => $sections,
                        'startedAt' => DatabaseConnection::toIso8601((string)$openAttempt['thoi_gian_bat_dau']),
                        'deadlineAt' => $deadlineIso,
                        'serverNow' => $nowIso,
                        'remainingSeconds' => $remainingSeconds,
                        'savedAnswers' => count($savedAnswers) > 0 ? $savedAnswers : new \stdClass(),
                        'questions' => $orderedForOpen,
                    ];
                }

                $this->gradeAndPersistAttemptInTransaction($pdo, $accountId, (string)$openAttempt['ma_bai_lam'], [], true);
            }

            if ($exam['so_lan_lam_toi_da'] !== null) {
                $completedCount = $examRepo->countCompletedAttempts($accountId, $examId);
                $maxAtt = (int)$exam['so_lan_lam_toi_da'];
                if ($completedCount >= $maxAtt) {
                    throw new BadRequestException("Bạn đã hết số lượt làm bài tối đa ({$maxAtt} lần) cho đề thi này");
                }
            }

            $nowMs = (int)round(microtime(true) * 1000);
            $maBaiLam = sprintf('BL_EXAM_%s_%s_%d', $examId, substr($accountId, 0, 8), $nowMs);
            $mode = ($exam['loai_de'] ?? '') === 'kiem_tra_dau_vao' ? 'kiem_tra_dau_vao' : 'thi_thu';
            $durationMins = (int)$exam['thoi_gian_phut'];

            $orderedQuestions = !empty($exam['xao_tron_cau'])
                ? self::shuffleQuestionsWithinSections($questions, $maBaiLam)
                : $questions;
            $orderedSanitized = !empty($exam['xao_tron_cau'])
                ? self::shuffleQuestionsWithinSections($sanitizedQuestions, $maBaiLam)
                : $sanitizedQuestions;

            $insStmt = $pdo->prepare(
                "INSERT INTO bai_lam (
                   ma_bai_lam, ma_tai_khoan, ma_de, trang_thai,
                   thoi_gian_bat_dau, han_nop_luc, phien_ban_de, che_do
                 )
                 VALUES (
                   :id, :acc_id, :exam_id, 'dang_lam',
                   NOW(), NOW() + (CAST(:mins AS int) * INTERVAL '1 minute'), :ver, :mode
                 )
                 RETURNING ma_bai_lam, thoi_gian_bat_dau, han_nop_luc, trang_thai, NOW() AS server_now"
            );
            $insStmt->bindValue(':id', $maBaiLam);
            $insStmt->bindValue(':acc_id', $accountId);
            $insStmt->bindValue(':exam_id', $examId);
            $insStmt->bindValue(':mins', $durationMins, PDO::PARAM_INT);
            $insStmt->bindValue(':ver', (int)$exam['phien_ban'], PDO::PARAM_INT);
            $insStmt->bindValue(':mode', $mode);
            $insStmt->execute();
            $created = $insStmt->fetch(PDO::FETCH_ASSOC) ?: [];

            $qInsStmt = $pdo->prepare(
                'INSERT INTO cau_tra_loi (ma_bai_lam, ma_cau_hoi, thu_tu_hien_thi, diem_toi_da)
                 VALUES (:attempt_id, :q_id, :thu_tu, :diem_toi_da)
                 ON CONFLICT (ma_bai_lam, ma_cau_hoi) DO NOTHING'
            );
            foreach ($orderedQuestions as $idx => $q) {
                $displayOrder = !empty($exam['xao_tron_cau']) ? ($idx + 1) : (int)$q['thu_tu_trong_de'];
                $qInsStmt->execute([
                    ':attempt_id' => $maBaiLam,
                    ':q_id' => $q['ma_cau_hoi'],
                    ':thu_tu' => $displayOrder,
                    ':diem_toi_da' => $q['diem_toi_da'],
                ]);
            }

            $serverNowIso = DatabaseConnection::toIso8601((string)$created['server_now']) ?? gmdate('Y-m-d\TH:i:s.v\Z');
            $deadlineIso = DatabaseConnection::toIso8601((string)$created['han_nop_luc']) ?? gmdate('Y-m-d\TH:i:s.v\Z');
            $remainingSeconds = max(0, (strtotime($deadlineIso) ?: time()) - (strtotime($serverNowIso) ?: time()));

            return [
                'recovered' => false,
                'attemptId' => $maBaiLam,
                'exam' => $exam,
                'sections' => $sections,
                'startedAt' => DatabaseConnection::toIso8601((string)$created['thoi_gian_bat_dau']),
                'deadlineAt' => $deadlineIso,
                'serverNow' => $serverNowIso,
                'remainingSeconds' => $remainingSeconds,
                'savedAnswers' => new \stdClass(),
                'questions' => $orderedSanitized,
            ];
        });
    }

    /**
     * Xáo trộn câu hỏi tất định theo `ma_bai_lam` trong từng phần thi (`phan_I`, `phan_II`, `phan_III`),
     * giữ nguyên thứ tự các phần và cập nhật `thu_tu_trong_de` liên tục từ 1.
     *
     * @param array<int, array<string, mixed>> $questions
     * @return array<int, array<string, mixed>>
     */
    private static function shuffleQuestionsWithinSections(array $questions, string $attemptSeed): array
    {
        $partPriority = ['phan_I' => 1, 'phan_II' => 2, 'phan_III' => 3];
        $grouped = [];
        foreach ($questions as $q) {
            $part = (string)($q['phan_thi'] ?? 'phan_I');
            $grouped[$part][] = $q;
        }
        uksort($grouped, static fn (string $a, string $b): int => ($partPriority[$a] ?? 99) <=> ($partPriority[$b] ?? 99));

        $result = [];
        $order = 1;
        foreach ($grouped as $items) {
            usort($items, static function (array $a, array $b) use ($attemptSeed): int {
                $ha = hash('sha256', $attemptSeed . ':' . (string)($a['ma_cau_hoi'] ?? ''));
                $hb = hash('sha256', $attemptSeed . ':' . (string)($b['ma_cau_hoi'] ?? ''));
                return strcmp($ha, $hb);
            });
            foreach ($items as $item) {
                $item['thu_tu_trong_de'] = $order++;
                $result[] = $item;
            }
        }
        return $result;
    }

    /**
     * Khôi phục đúng thứ tự hiển thị (`thu_tu_hien_thi`) đã chốt trong `cau_tra_loi` của phiên làm bài.
     *
     * @param array<int, array<string, mixed>> $questions
     * @return array<int, array<string, mixed>>
     */
    private static function applyStoredDisplayOrder(PDO $pdo, string $attemptId, array $questions): array
    {
        $stmt = $pdo->prepare('SELECT ma_cau_hoi, thu_tu_hien_thi FROM cau_tra_loi WHERE ma_bai_lam = :id');
        $stmt->execute([':id' => $attemptId]);
        $orderMap = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $r) {
            if ($r['thu_tu_hien_thi'] !== null) {
                $orderMap[(string)$r['ma_cau_hoi']] = (int)$r['thu_tu_hien_thi'];
            }
        }
        if ($orderMap === []) {
            return $questions;
        }
        foreach ($questions as &$q) {
            $qid = (string)($q['ma_cau_hoi'] ?? '');
            if (isset($orderMap[$qid])) {
                $q['thu_tu_trong_de'] = $orderMap[$qid];
            }
        }
        unset($q);
        usort($questions, static fn (array $a, array $b): int => ((int)($a['thu_tu_trong_de'] ?? 0)) <=> ((int)($b['thu_tu_trong_de'] ?? 0)));
        return $questions;
    }

    /**
     * @param array<string, mixed> $exam
     */
    private function canShowExamSolutions(array $exam, int $nowTs): bool
    {
        $policy = (string)($exam['hien_dap_an'] ?? 'sau_khi_nop');
        if ($policy === 'khong_hien') {
            return false;
        }
        if ($policy === 'sau_khi_dong') {
            if (empty($exam['dong_luc'])) {
                return true;
            }
            $dongTs = strtotime((string)$exam['dong_luc']);
            return $dongTs !== false && $dongTs <= $nowTs;
        }
        return true;
    }

    /**
     * @param array<string, array<string, mixed>> $incomingAnswers
     * @return array<string, mixed>
     */
    private function gradeAndPersistAttemptInTransaction(
        PDO $pdo,
        string $accountId,
        string $attemptId,
        array $incomingAnswers,
        bool $forceAutoExpired = false
    ): array {
        $stmt = $pdo->prepare(
            'SELECT
               ma_bai_lam, ma_tai_khoan, ma_de, thoi_gian_bat_dau, thoi_gian_nop,
               han_nop_luc, trang_thai, che_do, tong_diem,
               so_cau_dung, so_cau_sai, so_cau_bo_trong, thoi_gian_lam_giay, diem_theo_chu_de,
               NOW() AS server_now
             FROM bai_lam WHERE ma_bai_lam = :id FOR UPDATE'
        );
        $stmt->execute([':id' => $attemptId]);
        $attempt = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$attempt || empty($attempt['ma_de'])) {
            throw new NotFoundException('Không tìm thấy phiên thi');
        }
        if ((string)$attempt['ma_tai_khoan'] !== $accountId) {
            throw new ForbiddenException('Không có quyền truy cập bài thi của tài khoản khác');
        }

        $examRepo = new ExamRepository($pdo);
        $exam = $examRepo->findById((string)$attempt['ma_de']);
        if ($exam === null) {
            throw new NotFoundException('Không tìm thấy đề thi');
        }
        $sections = $examRepo->listSections((string)$attempt['ma_de']);
        $questions = $examRepo->loadGradeableQuestions((string)$attempt['ma_de']);

        if ((string)$attempt['trang_thai'] !== 'dang_lam') {
            return $this->buildSubmittedExamResultPayload($pdo, $attempt, $exam, $sections, $questions, true);
        }

        $serverNowTs = strtotime((string)$attempt['server_now']) ?: time();
        $deadlineTs = !empty($attempt['han_nop_luc']) ? strtotime((string)$attempt['han_nop_luc']) : null;
        $isPastDeadline = $forceAutoExpired || ($deadlineTs !== null && $serverNowTs > ($deadlineTs + 3));

        $practiceRepo = new PracticeRepository($pdo);
        if (!$isPastDeadline && count($incomingAnswers) > 0) {
            $practiceRepo->saveDraftAnswers($attemptId, $incomingAnswers);
        }

        $storedStmt = $pdo->prepare(
            'SELECT ma_cau_hoi, dap_an_da_luu, danh_dau_xem_lai, thu_tu_hien_thi FROM cau_tra_loi WHERE ma_bai_lam = :id'
        );
        $storedStmt->execute([':id' => $attemptId]);
        $storedRows = $storedStmt->fetchAll(PDO::FETCH_ASSOC);

        $mergedAnswers = [];
        $displayOrderMap = [];
        foreach ($storedRows as $row) {
            $qId = (string)$row['ma_cau_hoi'];
            if ($row['thu_tu_hien_thi'] !== null) {
                $displayOrderMap[$qId] = (int)$row['thu_tu_hien_thi'];
            }
            $saved = DatabaseConnection::decodeJson($row['dap_an_da_luu'] ?? '{}', []);
            if (!is_array($saved)) {
                $saved = [];
            }
            $saved['isFlagged'] = (bool)($row['danh_dau_xem_lai'] ?? false);
            $mergedAnswers[$qId] = $saved;
        }
        if (!$isPastDeadline) {
            foreach ($incomingAnswers as $qId => $ans) {
                $mergedAnswers[$qId] = array_merge($mergedAnswers[$qId] ?? [], $ans);
            }
        }

        $quota = $practiceRepo->getAccountPracticeQuota($accountId);
        $gradingService = new GradingService();
        $graded = $gradingService->gradeAttempt($questions, $mergedAnswers);

        $questionMap = [];
        foreach ($questions as $q) {
            $questionMap[(string)$q['ma_cau_hoi']] = $q;
        }

        $updAnsStmt = $pdo->prepare(
            'UPDATE cau_tra_loi
             SET diem_dat = :score,
                 dung_sai_tung_y = CAST(:props AS jsonb)
             WHERE ma_bai_lam = :attempt_id AND ma_cau_hoi = :q_id'
        );
        foreach ($graded['items'] as $item) {
            $updAnsStmt->execute([
                ':score' => $item['earnedScore'],
                ':props' => json_encode($item['propositionBreakdown'], JSON_UNESCAPED_UNICODE) ?: '{}',
                ':attempt_id' => $attemptId,
                ':q_id' => $item['questionId'],
            ]);

            if (!$item['isCorrect'] && !$item['isUnanswered'] && !$item['requiresManualGrading']) {
                $practiceRepo->recordMistake($accountId, (string)$item['questionId'], $attemptId, $quota['mistakeBookLimit']);
            } elseif ($item['isCorrect']) {
                $practiceRepo->recordMistakeCorrectReview($accountId, (string)$item['questionId']);
            }
        }

        $finalTotalScore = round((float)$graded['totalScore'], 2);

        $submittedAtTs = ($isPastDeadline && $deadlineTs !== null && $deadlineTs < $serverNowTs)
            ? $deadlineTs
            : $serverNowTs;
        $submittedAtIso = gmdate('Y-m-d\TH:i:s.000\Z', $submittedAtTs);

        $maxDurationSeconds = (int)$exam['thoi_gian_phut'] * 60;
        $startedTs = strtotime((string)$attempt['thoi_gian_bat_dau']) ?: $serverNowTs;
        $rawElapsedSeconds = max(1, $submittedAtTs - $startedTs);
        $elapsedSeconds = min($rawElapsedSeconds, $maxDurationSeconds);

        $enrichedTopicBreakdown = [];
        foreach ($graded['topicBreakdown'] as $topicId => $tb) {
            $topicName = $topicId;
            foreach ($questions as $q) {
                if ((string)$q['ma_chu_de'] === (string)$topicId && !empty($q['ten_chu_de'])) {
                    $topicName = (string)$q['ten_chu_de'];
                    break;
                }
            }
            $enrichedTopicBreakdown[$topicId] = array_merge(['topicName' => $topicName], $tb);
        }

        $sectionBreakdown = [];
        foreach ($sections as $sec) {
            $secKey = (string)$sec['phan_thi'];
            $sectionBreakdown[$secKey] = [
                'sectionId' => $secKey,
                'sectionName' => (string)$sec['ten_phan'],
                'earned' => 0.0,
                'max' => 0.0,
                'correct' => 0,
                'total' => 0,
            ];
        }
        foreach ($graded['items'] as $item) {
            $q = $questionMap[(string)$item['questionId']] ?? [];
            $secKey = (string)($q['phan_thi'] ?? 'phan_I');
            if (!isset($sectionBreakdown[$secKey])) {
                $sectionBreakdown[$secKey] = [
                    'sectionId' => $secKey,
                    'sectionName' => $secKey,
                    'earned' => 0.0,
                    'max' => 0.0,
                    'correct' => 0,
                    'total' => 0,
                ];
            }
            $sectionBreakdown[$secKey]['earned'] = round($sectionBreakdown[$secKey]['earned'] + (float)$item['earnedScore'], 2);
            $sectionBreakdown[$secKey]['max'] = round($sectionBreakdown[$secKey]['max'] + (float)$item['maxScore'], 2);
            $sectionBreakdown[$secKey]['total'] += 1;
            if ($item['isCorrect']) {
                $sectionBreakdown[$secKey]['correct'] += 1;
            }
        }

        $updAttemptStmt = $pdo->prepare(
            'UPDATE bai_lam
             SET thoi_gian_nop = :submitted_at,
                 tong_diem = :score,
                 diem_tam_tinh = :score,
                 trang_thai = :status,
                 diem_theo_chu_de = CAST(:topics AS jsonb),
                 so_cau_dung = :correct,
                 so_cau_sai = :wrong,
                 so_cau_bo_trong = :unanswered,
                 thoi_gian_lam_giay = :elapsed
             WHERE ma_bai_lam = :id'
        );
        $updAttemptStmt->execute([
            ':id' => $attemptId,
            ':submitted_at' => $submittedAtIso,
            ':score' => $finalTotalScore,
            ':status' => $graded['status'],
            ':topics' => json_encode($enrichedTopicBreakdown ?: new \stdClass(), JSON_UNESCAPED_UNICODE) ?: '{}',
            ':correct' => $graded['correctCount'],
            ':wrong' => $graded['wrongCount'],
            ':unanswered' => $graded['unansweredCount'],
            ':elapsed' => $elapsedSeconds,
        ]);

        $activityType = ((string)($attempt['che_do'] ?? '')) === 'kiem_tra_dau_vao' ? 'kiem_tra_dau_vao' : 'thi_thu';
        $exActStmt = $pdo->prepare('SELECT id FROM hoat_dong_hoc_tap WHERE ma_bai_lam = :id LIMIT 1');
        $exActStmt->execute([':id' => $attemptId]);
        if (!$exActStmt->fetch(PDO::FETCH_ASSOC)) {
            $insActStmt = $pdo->prepare(
                'INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, ma_bai_lam, thoi_luong_giay, diem_dat)
                 VALUES (:acc_id, :type, :attempt_id, :elapsed, :score)'
            );
            $insActStmt->execute([
                ':acc_id' => $accountId,
                ':type' => $activityType,
                ':attempt_id' => $attemptId,
                ':elapsed' => $elapsedSeconds,
                ':score' => $finalTotalScore,
            ]);
        }

        $topicIds = array_map(static fn($q) => (string)$q['ma_chu_de'], $questions);
        $practiceRepo->syncTopicMasteryForAccount($accountId, $topicIds);

        $canShowSolutions = $this->canShowExamSolutions($exam, $serverNowTs);

        $detailedItems = [];
        foreach ($graded['items'] as $item) {
            $qId = (string)$item['questionId'];
            $q = $questionMap[$qId] ?? [];
            $userAns = $mergedAnswers[$qId] ?? [];
            $rowItem = array_merge($item, [
                'sectionId' => $q['phan_thi'] ?? 'phan_I',
                'orderInExam' => (int)($displayOrderMap[$qId] ?? $q['thu_tu_trong_de'] ?? 0),
                'topicName' => $q['ten_chu_de'] ?? $item['topicId'],
                'subjectId' => $q['ma_mon'] ?? $exam['ma_mon'],
                'content' => $q['noi_dung'] ?? '',
                'questionData' => $q['du_lieu_cau_hoi'] ?? new \stdClass(),
                'explanation' => $canShowSolutions ? ($q['loi_giai'] ?? null) : null,
                'userAnswer' => count($userAns) > 0 ? $userAns : new \stdClass(),
                'userAnswerSummary' => GradingService::formatUserAnswerSummary((string)$item['format'], $userAns),
            ]);
            if ($canShowSolutions) {
                $rowItem['correctAnswer'] = $q['dap_an_dung'] ?? new \stdClass();
            }
            $detailedItems[] = $rowItem;
        }
        usort($detailedItems, static fn (array $a, array $b): int => ((int)($a['orderInExam'] ?? 0)) <=> ((int)($b['orderInExam'] ?? 0)));

        $weakTopics = [];
        foreach ($enrichedTopicBreakdown as $topicId => $tb) {
            if ($tb['max'] > 0 && ($tb['earned'] / $tb['max']) < 0.6) {
                $weakTopics[] = [
                    'topicId' => $topicId,
                    'topicName' => $tb['topicName'],
                    'earned' => $tb['earned'],
                    'max' => $tb['max'],
                    'correct' => $tb['correct'],
                    'total' => $tb['total'],
                    'accuracyPercent' => (int)round(($tb['earned'] / $tb['max']) * 100),
                ];
            }
        }

        $passThreshold = (float)($exam['nguong_dat'] ?? 5);

        return [
            'attemptId' => $attemptId,
            'examId' => $attempt['ma_de'],
            'examTitle' => $exam['tieu_de'],
            'subjectId' => $exam['ma_mon'],
            'subjectName' => $exam['ten_mon'] ?? $exam['ma_mon'],
            'shuffleOptions' => (bool)($exam['xao_tron_phuong_an'] ?? false),
            'shuffleQuestions' => (bool)($exam['xao_tron_cau'] ?? false),
            'status' => $graded['status'],
            'autoSubmitted' => $isPastDeadline,
            'alreadySubmitted' => false,
            'startedAt' => DatabaseConnection::toIso8601((string)$attempt['thoi_gian_bat_dau']),
            'submittedAt' => $submittedAtIso,
            'score' => $finalTotalScore,
            'maxScore' => $graded['maxScore'],
            'examScale' => (float)($exam['thang_diem'] ?? 10),
            'passThreshold' => $passThreshold,
            'passed' => $finalTotalScore >= $passThreshold,
            'correctCount' => $graded['correctCount'],
            'wrongCount' => $graded['wrongCount'],
            'unansweredCount' => $graded['unansweredCount'],
            'durationSeconds' => $elapsedSeconds,
            'showSolutionsPolicy' => $exam['hien_dap_an'],
            'canShowSolutions' => $canShowSolutions,
            'sectionBreakdown' => count($sectionBreakdown) > 0 ? $sectionBreakdown : new \stdClass(),
            'topicBreakdown' => count($enrichedTopicBreakdown) > 0 ? $enrichedTopicBreakdown : new \stdClass(),
            'weakTopics' => $weakTopics,
            'items' => $detailedItems,
        ];
    }

    /**
     * @param array<string, mixed> $attempt
     * @param array<string, mixed> $exam
     * @param array<int, array<string, mixed>> $sections
     * @param array<int, array<string, mixed>> $questions
     * @return array<string, mixed>
     */
    private function buildSubmittedExamResultPayload(
        PDO $pdo,
        array $attempt,
        array $exam,
        array $sections,
        array $questions,
        bool $alreadySubmitted
    ): array {
        $attemptId = (string)$attempt['ma_bai_lam'];
        $storedStmt = $pdo->prepare(
            'SELECT ma_cau_hoi, dap_an_da_luu, diem_dat, diem_toi_da, dung_sai_tung_y, danh_dau_xem_lai, thu_tu_hien_thi
             FROM cau_tra_loi WHERE ma_bai_lam = :id'
        );
        $storedStmt->execute([':id' => $attemptId]);
        $storedRows = $storedStmt->fetchAll(PDO::FETCH_ASSOC);

        $mergedAnswers = [];
        $storedByQuestion = [];
        $displayOrderMap = [];
        foreach ($storedRows as $row) {
            $qId = (string)$row['ma_cau_hoi'];
            $storedByQuestion[$qId] = $row;
            if (isset($row['thu_tu_hien_thi']) && $row['thu_tu_hien_thi'] !== null) {
                $displayOrderMap[$qId] = (int)$row['thu_tu_hien_thi'];
            }
            $saved = DatabaseConnection::decodeJson($row['dap_an_da_luu'] ?? '{}', []);
            if (!is_array($saved)) {
                $saved = [];
            }
            $saved['isFlagged'] = (bool)($row['danh_dau_xem_lai'] ?? false);
            $mergedAnswers[$qId] = $saved;
        }

        $gradingService = new GradingService();
        $graded = $gradingService->gradeAttempt($questions, $mergedAnswers);

        $questionMap = [];
        foreach ($questions as $q) {
            $questionMap[(string)$q['ma_cau_hoi']] = $q;
        }

        // Tôn trọng điểm thực tế đã lưu trong `cau_tra_loi` (bao gồm kết quả chấm phúc khảo `regrade` của QTND)
        $effectiveItems = [];
        $effectiveTopicBreakdown = [];
        foreach ($graded['items'] as $item) {
            $qId = (string)$item['questionId'];
            $stored = $storedByQuestion[$qId] ?? null;
            if ($stored !== null && $stored['diem_dat'] !== null) {
                $persistedEarned = round((float)$stored['diem_dat'], 2);
                $persistedMax = ($stored['diem_toi_da'] !== null && (float)$stored['diem_toi_da'] > 0)
                    ? round((float)$stored['diem_toi_da'], 2)
                    : round((float)$item['maxScore'], 2);
                $item['earnedScore'] = $persistedEarned;
                $item['maxScore'] = $persistedMax;
                if ($persistedEarned > 0) {
                    $item['isUnanswered'] = false;
                }
                $item['isCorrect'] = $persistedMax > 0 && $persistedEarned >= ($persistedMax - 0.0001);

                if (isset($stored['dung_sai_tung_y']) && $stored['dung_sai_tung_y'] !== null) {
                    $decodedProps = DatabaseConnection::decodeJson($stored['dung_sai_tung_y'], null);
                    if (is_array($decodedProps)) {
                        $item['propositionBreakdown'] = $decodedProps;
                    }
                }
            }
            $effectiveItems[] = $item;

            $tId = (string)($item['topicId'] ?? '');
            if ($tId !== '') {
                if (!isset($effectiveTopicBreakdown[$tId])) {
                    $effectiveTopicBreakdown[$tId] = [
                        'earned' => 0.0,
                        'max' => 0.0,
                        'correct' => 0,
                        'total' => 0,
                    ];
                }
                $effectiveTopicBreakdown[$tId]['earned'] = round($effectiveTopicBreakdown[$tId]['earned'] + (float)$item['earnedScore'], 2);
                $effectiveTopicBreakdown[$tId]['max'] = round($effectiveTopicBreakdown[$tId]['max'] + (float)$item['maxScore'], 2);
                $effectiveTopicBreakdown[$tId]['total'] += 1;
                if (!empty($item['isCorrect'])) {
                    $effectiveTopicBreakdown[$tId]['correct'] += 1;
                }
            }
        }

        $serverNowTs = strtotime((string)($attempt['server_now'] ?? '')) ?: time();
        $canShowSolutions = $this->canShowExamSolutions($exam, $serverNowTs);

        $enrichedTopicBreakdown = [];
        foreach ($effectiveTopicBreakdown as $topicId => $tb) {
            $topicName = $topicId;
            foreach ($questions as $q) {
                if ((string)$q['ma_chu_de'] === (string)$topicId && !empty($q['ten_chu_de'])) {
                    $topicName = (string)$q['ten_chu_de'];
                    break;
                }
            }
            $enrichedTopicBreakdown[$topicId] = array_merge(['topicName' => $topicName], $tb);
        }

        $sectionBreakdown = [];
        foreach ($sections as $sec) {
            $secKey = (string)$sec['phan_thi'];
            $sectionBreakdown[$secKey] = [
                'sectionId' => $secKey,
                'sectionName' => (string)$sec['ten_phan'],
                'earned' => 0.0,
                'max' => 0.0,
                'correct' => 0,
                'total' => 0,
            ];
        }
        foreach ($effectiveItems as $item) {
            $q = $questionMap[(string)$item['questionId']] ?? [];
            $secKey = (string)($q['phan_thi'] ?? 'phan_I');
            if (!isset($sectionBreakdown[$secKey])) {
                $sectionBreakdown[$secKey] = [
                    'sectionId' => $secKey,
                    'sectionName' => $secKey,
                    'earned' => 0.0,
                    'max' => 0.0,
                    'correct' => 0,
                    'total' => 0,
                ];
            }
            $sectionBreakdown[$secKey]['earned'] = round($sectionBreakdown[$secKey]['earned'] + (float)$item['earnedScore'], 2);
            $sectionBreakdown[$secKey]['max'] = round($sectionBreakdown[$secKey]['max'] + (float)$item['maxScore'], 2);
            $sectionBreakdown[$secKey]['total'] += 1;
            if ($item['isCorrect']) {
                $sectionBreakdown[$secKey]['correct'] += 1;
            }
        }

        $detailedItems = [];
        foreach ($effectiveItems as $item) {
            $qId = (string)$item['questionId'];
            $q = $questionMap[$qId] ?? [];
            $userAns = $mergedAnswers[$qId] ?? [];
            $rowItem = array_merge($item, [
                'sectionId' => $q['phan_thi'] ?? 'phan_I',
                'orderInExam' => (int)($displayOrderMap[$qId] ?? $q['thu_tu_trong_de'] ?? 0),
                'topicName' => $q['ten_chu_de'] ?? $item['topicId'],
                'subjectId' => $q['ma_mon'] ?? $exam['ma_mon'],
                'content' => $q['noi_dung'] ?? '',
                'questionData' => $q['du_lieu_cau_hoi'] ?? new \stdClass(),
                'explanation' => $canShowSolutions ? ($q['loi_giai'] ?? null) : null,
                'userAnswer' => count($userAns) > 0 ? $userAns : new \stdClass(),
                'userAnswerSummary' => GradingService::formatUserAnswerSummary((string)$item['format'], $userAns),
            ]);
            if ($canShowSolutions) {
                $rowItem['correctAnswer'] = $q['dap_an_dung'] ?? new \stdClass();
            }
            $detailedItems[] = $rowItem;
        }
        usort($detailedItems, static fn (array $a, array $b): int => ((int)($a['orderInExam'] ?? 0)) <=> ((int)($b['orderInExam'] ?? 0)));

        $weakTopics = [];
        foreach ($enrichedTopicBreakdown as $topicId => $tb) {
            if ($tb['max'] > 0 && ($tb['earned'] / $tb['max']) < 0.6) {
                $weakTopics[] = [
                    'topicId' => $topicId,
                    'topicName' => $tb['topicName'],
                    'earned' => $tb['earned'],
                    'max' => $tb['max'],
                    'correct' => $tb['correct'],
                    'total' => $tb['total'],
                    'accuracyPercent' => (int)round(($tb['earned'] / $tb['max']) * 100),
                ];
            }
        }

        $score = $attempt['tong_diem'] !== null ? (float)$attempt['tong_diem'] : (float)$graded['totalScore'];
        $durationSeconds = (int)($attempt['thoi_gian_lam_giay'] ?? 1);
        $passThreshold = (float)($exam['nguong_dat'] ?? 5);

        return [
            'attemptId' => $attemptId,
            'examId' => $attempt['ma_de'],
            'examTitle' => $exam['tieu_de'],
            'subjectId' => $exam['ma_mon'],
            'subjectName' => $exam['ten_mon'] ?? $exam['ma_mon'],
            'shuffleOptions' => (bool)($exam['xao_tron_phuong_an'] ?? false),
            'shuffleQuestions' => (bool)($exam['xao_tron_cau'] ?? false),
            'status' => $attempt['trang_thai'],
            'autoSubmitted' => false,
            'alreadySubmitted' => $alreadySubmitted,
            'startedAt' => DatabaseConnection::toIso8601((string)$attempt['thoi_gian_bat_dau']),
            'submittedAt' => !empty($attempt['thoi_gian_nop'])
                ? DatabaseConnection::toIso8601((string)$attempt['thoi_gian_nop'])
                : gmdate('Y-m-d\TH:i:s.000\Z', $serverNowTs),
            'score' => $score,
            'maxScore' => $graded['maxScore'],
            'examScale' => (float)($exam['thang_diem'] ?? 10),
            'passThreshold' => $passThreshold,
            'passed' => $score >= $passThreshold,
            'correctCount' => (int)($attempt['so_cau_dung'] ?? 0),
            'wrongCount' => (int)($attempt['so_cau_sai'] ?? 0),
            'unansweredCount' => (int)($attempt['so_cau_bo_trong'] ?? 0),
            'durationSeconds' => $durationSeconds,
            'showSolutionsPolicy' => $exam['hien_dap_an'],
            'canShowSolutions' => $canShowSolutions,
            'sectionBreakdown' => count($sectionBreakdown) > 0 ? $sectionBreakdown : new \stdClass(),
            'topicBreakdown' => count($enrichedTopicBreakdown) > 0 ? $enrichedTopicBreakdown : new \stdClass(),
            'weakTopics' => $weakTopics,
            'items' => $detailedItems,
        ];
    }

    /**
     * @param array{autoExpired?: bool, rejectIfAlreadySubmitted?: bool} $options
     * @return array<string, mixed>
     */
    public function submitAttempt(
        string $accountId,
        mixed $rawAttemptId,
        mixed $rawBody,
        array $options = []
    ): array {
        $attemptId = ExamValidator::assertExamId($rawAttemptId);
        $body = is_array($rawBody) ? $rawBody : [];
        $incomingAnswers = isset($body['answers']) ? PracticeValidator::validateAnswerMap($body['answers']) : [];
        $lockKey = [UnitOfWork::LOCK_EXAM_SUBMIT_NAMESPACE, UnitOfWork::hashStringToInt($attemptId)];

        return UnitOfWork::withTransaction(function (PDO $pdo) use ($accountId, $attemptId, $incomingAnswers, $options): array {
            if (!empty($options['rejectIfAlreadySubmitted'])) {
                $chkStmt = $pdo->prepare('SELECT trang_thai, ma_tai_khoan FROM bai_lam WHERE ma_bai_lam = :id FOR UPDATE');
                $chkStmt->execute([':id' => $attemptId]);
                $chkRow = $chkStmt->fetch(PDO::FETCH_ASSOC);
                if (!$chkRow) {
                    throw new NotFoundException('Không tìm thấy phiên thi');
                }
                if ((string)$chkRow['ma_tai_khoan'] !== $accountId) {
                    throw new ForbiddenException('Không có quyền truy cập bài thi của tài khoản khác');
                }
                if ((string)$chkRow['trang_thai'] !== 'dang_lam') {
                    throw new BadRequestException('Bài thi này đã được nộp trước đó');
                }
            }

            return $this->gradeAndPersistAttemptInTransaction(
                $pdo,
                $accountId,
                $attemptId,
                $incomingAnswers,
                !empty($options['autoExpired'])
            );
        }, $lockKey);
    }

    /**
     * @return array<string, mixed>
     */
    public function getExamAttemptResult(string $accountId, mixed $rawAttemptId): array
    {
        $attemptId = ExamValidator::assertExamId($rawAttemptId);
        $this->finalizeExpiredExamAttempts(['accountId' => $accountId, 'attemptId' => $attemptId]);

        return UnitOfWork::withTransaction(function (PDO $pdo) use ($accountId, $attemptId): array {
            $stmt = $pdo->prepare(
                'SELECT
                   ma_bai_lam, ma_tai_khoan, ma_de, thoi_gian_bat_dau, thoi_gian_nop,
                   han_nop_luc, trang_thai, che_do, tong_diem,
                   so_cau_dung, so_cau_sai, so_cau_bo_trong, thoi_gian_lam_giay, diem_theo_chu_de,
                   NOW() AS server_now
                 FROM bai_lam WHERE ma_bai_lam = :id'
            );
            $stmt->execute([':id' => $attemptId]);
            $attempt = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$attempt || empty($attempt['ma_de'])) {
                throw new NotFoundException('Không tìm thấy kết quả bài thi');
            }
            if ((string)$attempt['ma_tai_khoan'] !== $accountId) {
                throw new ForbiddenException('Không có quyền truy cập bài thi của tài khoản khác');
            }
            if ((string)$attempt['trang_thai'] === 'dang_lam') {
                throw new BadRequestException('Phiên thi vẫn đang trong thời gian làm bài, chưa có kết quả');
            }

            $examRepo = new ExamRepository($pdo);
            $exam = $examRepo->findById((string)$attempt['ma_de']);
            if ($exam === null) {
                throw new NotFoundException('Không tìm thấy đề thi');
            }
            $sections = $examRepo->listSections((string)$attempt['ma_de']);
            $questions = $examRepo->loadGradeableQuestions((string)$attempt['ma_de']);

            return $this->buildSubmittedExamResultPayload($pdo, $attempt, $exam, $sections, $questions, true);
        });
    }

    /**
     * @return array<string, mixed>
     */
    public function getExamStatistics(mixed $rawExamId, ?string $accountId = null, mixed $rawAttemptId = null): array
    {
        $examId = ExamValidator::assertExamId($rawExamId);

        $repo = new ExamRepository(DatabaseConnection::getInstance());
        $exam = $repo->findById($examId);
        if (!ExamRepository::isExamHierarchyPublished($exam)) {
            throw new NotFoundException('Không tìm thấy đề thi');
        }
        unset($exam['subject_status'], $exam['course_status']);
        $canonicalExamId = (string)$exam['ma_de'];
        $this->finalizeExpiredExamAttempts(['examId' => $canonicalExamId]);

        $validAttempts = $repo->listValidExamAttemptsForStats($canonicalExamId);
        $validAttemptsCount = count($validAttempts);
        $minimumRequiredAttempts = 30;
        $unlocked = $validAttemptsCount >= $minimumRequiredAttempts;

        $lockedMessage = 'Đề thi cần tối thiểu 30 lượt thi hợp lệ để mở khóa chức năng phổ điểm và xếp hạng.';

        if (!$unlocked) {
            return [
                'examId' => $exam['ma_de'],
                'examTitle' => $exam['tieu_de'],
                'unlocked' => false,
                'minimumRequiredAttempts' => $minimumRequiredAttempts,
                'validAttemptsCount' => $validAttemptsCount,
                'remainingToUnlock' => max(0, $minimumRequiredAttempts - $validAttemptsCount),
                'message' => $lockedMessage,
                'distribution' => null,
                'summary' => null,
                'myRanking' => null,
            ];
        }

        $scores = array_map(static fn($a) => (float)$a['tong_diem'], $validAttempts);
        $sum = array_sum($scores);
        $averageScore = round($sum / $validAttemptsCount, 2);
        $highestScore = round(max($scores), 2);
        $lowestScore = round(min($scores), 2);

        $sortedAsc = $scores;
        sort($sortedAsc, SORT_NUMERIC);
        $mid = intdiv(count($sortedAsc), 2);
        $medianScore = (count($sortedAsc) % 2 !== 0)
            ? round($sortedAsc[$mid], 2)
            : round(($sortedAsc[$mid - 1] + $sortedAsc[$mid]) / 2, 2);

        $buckets = [];
        for ($idx = 0; $idx < 10; $idx++) {
            $min = $idx;
            $max = $idx + 1;
            $label = $idx === 9 ? '9 - 10' : "{$min} - <{$max}";
            $count = 0;
            foreach ($validAttempts as $a) {
                $sc = (float)$a['tong_diem'];
                if ($idx === 9 ? ($sc >= 9 && $sc <= 10.001) : ($sc >= $min && $sc < $max)) {
                    $count++;
                }
            }
            $percentage = round(($count / $validAttemptsCount) * 100, 1);
            $buckets[] = [
                'bucketIndex' => $idx,
                'label' => $label,
                'minScore' => $min,
                'maxScore' => $max,
                'count' => $count,
                'percentage' => $percentage,
            ];
        }

        $rawRanges = [
            ['id' => 'duoi_5', 'label' => 'Dưới 5.0 điểm (Cần cố gắng)', 'min' => 0, 'max' => 5],
            ['id' => 'tu_5_den_7', 'label' => 'Từ 5.0 đến cận 7.0 điểm (Đạt yêu cầu)', 'min' => 5, 'max' => 7],
            ['id' => 'tu_7_den_8_5', 'label' => 'Từ 7.0 đến cận 8.5 điểm (Khá - Giỏi)', 'min' => 7, 'max' => 8.5],
            ['id' => 'tren_8_5', 'label' => 'Từ 8.5 đến 10.0 điểm (Xuất sắc)', 'min' => 8.5, 'max' => 10],
        ];
        $scoreRanges = [];
        foreach ($rawRanges as $r) {
            $cnt = 0;
            foreach ($validAttempts as $a) {
                $sc = (float)$a['tong_diem'];
                if ($r['id'] === 'duoi_5' && $sc < 5) {
                    $cnt++;
                } elseif ($r['id'] === 'tu_5_den_7' && $sc >= 5 && $sc < 7) {
                    $cnt++;
                } elseif ($r['id'] === 'tu_7_den_8_5' && $sc >= 7 && $sc < 8.5) {
                    $cnt++;
                } elseif ($r['id'] === 'tren_8_5' && $sc >= 8.5) {
                    $cnt++;
                }
            }
            $scoreRanges[] = [
                'id' => $r['id'],
                'label' => $r['label'],
                'min' => $r['min'],
                'max' => $r['max'],
                'count' => $cnt,
                'percentage' => round(($cnt / $validAttemptsCount) * 100, 1),
            ];
        }

        $myRanking = null;
        if ($accountId !== null && $accountId !== '') {
            $targetAttemptId = is_string($rawAttemptId) && trim($rawAttemptId) !== '' ? trim($rawAttemptId) : null;
            $myEntry = null;
            foreach ($validAttempts as $a) {
                if ($targetAttemptId !== null) {
                    if ($a['ma_bai_lam'] === $targetAttemptId && $a['ma_tai_khoan'] === $accountId) {
                        $myEntry = $a;
                        break;
                    }
                } elseif ($a['ma_tai_khoan'] === $accountId) {
                    $myEntry = $a;
                    break;
                }
            }

            if ($myEntry !== null) {
                $myScore = (float)$myEntry['tong_diem'];
                $strictlyHigherCount = 0;
                $lessOrEqualCount = 0;
                foreach ($validAttempts as $a) {
                    if ((float)$a['tong_diem'] > $myScore) {
                        $strictlyHigherCount++;
                    }
                    if ((float)$a['tong_diem'] <= $myScore) {
                        $lessOrEqualCount++;
                    }
                }
                $rank = $strictlyHigherCount + 1;
                $percentileLessOrEqual = round(($lessOrEqualCount / $validAttemptsCount) * 100, 1);
                $bucketIndex = min(9, max(0, (int)floor($myScore)));

                $myRanking = [
                    'attemptId' => $myEntry['ma_bai_lam'],
                    'score' => $myScore,
                    'durationSeconds' => $myEntry['thoi_gian_lam_giay'],
                    'rank' => $rank,
                    'totalAttempts' => $validAttemptsCount,
                    'percentileLessOrEqual' => $percentileLessOrEqual,
                    'bucketIndex' => $bucketIndex,
                ];
            }
        }

        $passThreshold = (float)($exam['nguong_dat'] ?? 5);
        $passCount = count(array_filter($validAttempts, static fn($a) => (float)$a['tong_diem'] >= $passThreshold));

        return [
            'examId' => $exam['ma_de'],
            'examTitle' => $exam['tieu_de'],
            'unlocked' => true,
            'minimumRequiredAttempts' => $minimumRequiredAttempts,
            'validAttemptsCount' => $validAttemptsCount,
            'remainingToUnlock' => 0,
            'message' => null,
            'summary' => [
                'averageScore' => $averageScore,
                'medianScore' => $medianScore,
                'highestScore' => $highestScore,
                'lowestScore' => $lowestScore,
                'validAttemptsCount' => $validAttemptsCount,
                'passCount' => $passCount,
                'passRatePercent' => round(($passCount / $validAttemptsCount) * 100, 1),
            ],
            'distribution' => $buckets,
            'scoreRanges' => $scoreRanges,
            'myRanking' => $myRanking,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function getExamLeaderboard(mixed $rawExamId, ?string $accountId = null): array
    {
        $stats = $this->getExamStatistics($rawExamId, $accountId);
        if (!$stats['unlocked']) {
            return [
                'examId' => $stats['examId'],
                'examTitle' => $stats['examTitle'],
                'unlocked' => false,
                'minimumRequiredAttempts' => $stats['minimumRequiredAttempts'],
                'validAttemptsCount' => $stats['validAttemptsCount'],
                'message' => $stats['message'],
                'entries' => [],
                'myRanking' => null,
            ];
        }

        $repo = new ExamRepository(DatabaseConnection::getInstance());
        $validAttempts = $repo->listValidExamAttemptsForStats((string)$stats['examId']);

        $entries = [];
        foreach (array_slice($validAttempts, 0, 50) as $idx => $row) {
            $rowScore = (float)$row['tong_diem'];
            $strictlyHigher = count(array_filter($validAttempts, static fn($a) => (float)$a['tong_diem'] > $rowScore));
            $isMe = $accountId !== null && $row['ma_tai_khoan'] === $accountId;
            $maskedCode = strtoupper(substr((string)$row['ma_bai_lam'], -6));
            $entries[] = [
                'rank' => $strictlyHigher + 1,
                'orderIndex' => $idx + 1,
                'displayLabel' => $isMe ? 'Bạn (Bài thi của bạn)' : "Thí sinh #{$maskedCode}",
                'isCurrentUser' => $isMe,
                'score' => $rowScore,
                'correctCount' => $row['so_cau_dung'],
                'durationSeconds' => $row['thoi_gian_lam_giay'] ?? 0,
                'submittedAt' => $row['thoi_gian_nop'],
            ];
        }

        return [
            'examId' => $stats['examId'],
            'examTitle' => $stats['examTitle'],
            'unlocked' => true,
            'minimumRequiredAttempts' => $stats['minimumRequiredAttempts'],
            'validAttemptsCount' => $stats['validAttemptsCount'],
            'message' => null,
            'entries' => $entries,
            'myRanking' => $stats['myRanking'],
        ];
    }
}
