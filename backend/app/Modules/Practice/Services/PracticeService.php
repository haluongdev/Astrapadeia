<?php

declare(strict_types=1);

namespace Scholyx\Modules\Practice\Services;

use PDO;
use Scholyx\Modules\Course\Validators\CourseValidator;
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
 * PracticeService — Business logic for Practice by Topic, Quota enforcement,
 * Autosave, Session Recovery, Server-side Grading, and Mistake Notebook.
 *
 * Refactored per PHẦN IV & PHẦN XIII:
 * - Validates subject & topic criteria against Database.
 * - Randomly selects questions from the question bank only when creating a NEW practice session.
 * - Persists the selected question set in `bai_luyen_tap_cau_hoi` bound to `ma_bai_lam`.
 * - Never re-randomizes when resuming or reloading an existing session (`getActiveSession`, `getSessionById`, or `startSession` without `forceNew`).
 */
final class PracticeService
{
    /**
     * @param array<string, mixed> $query
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function listExercises(array $query): array
    {
        $rawSub = CourseValidator::optionalSubjectId($query['subjectId'] ?? null);
        $subjectId = $rawSub ? PracticeValidator::normalizeSubjectCode($rawSub) : null;
        $topicId = Guards::optionalString($query['topicId'] ?? null, 80);

        $repo = new PracticeRepository(DatabaseConnection::getInstance());
        $items = $repo->listPublishedExercises([
            'subjectId' => $subjectId,
            'topicId' => $topicId !== '' ? $topicId : null,
        ]);
        return ['items' => $items];
    }

    /**
     * @return array<string, mixed>
     */
    public function getQuota(string $accountId): array
    {
        return (new PracticeRepository(DatabaseConnection::getInstance()))->getAccountPracticeQuota($accountId);
    }

    /**
     * Retrieves the currently active (`dang_lam`) practice session for the student.
     * Never randomizes questions; strictly returns the persisted question list from `bai_luyen_tap_cau_hoi`.
     *
     * @return array<string, mixed>
     */
    public function getActiveSession(string $accountId): array
    {
        $repo = new PracticeRepository(DatabaseConnection::getInstance());
        $active = $repo->findOpenPracticeAttempt($accountId);
        $quota = $repo->getAccountPracticeQuota($accountId);

        if ($active === null || count($active['questions']) === 0) {
            return [
                'active' => false,
                'quota' => $quota,
            ];
        }

        $startedTs = strtotime((string)$active['attempt']['thoi_gian_bat_dau']) ?: time();
        $elapsedSeconds = max(0, time() - $startedTs);
        $savedAnswers = count($active['savedAnswers']) > 0 ? $active['savedAnswers'] : new \stdClass();

        return [
            'active' => true,
            'recovered' => true,
            'attemptId' => $active['attempt']['ma_bai_lam'],
            'practice' => $active['practice'],
            'startedAt' => $active['attempt']['thoi_gian_bat_dau'],
            'elapsedSeconds' => $elapsedSeconds,
            'status' => $active['attempt']['trang_thai'],
            'savedAnswers' => $savedAnswers,
            'questions' => array_map([QuestionRepository::class, 'sanitizeQuestionForAttempt'], $active['questions']),
            'quota' => $quota,
        ];
    }

    /**
     * Retrieves a specific practice session by `attemptId` without re-randomizing.
     *
     * @return array<string, mixed>
     */
    public function getSessionById(string $accountId, mixed $rawAttemptId): array
    {
        $attemptId = PracticeValidator::assertPracticeId($rawAttemptId);
        $repo = new PracticeRepository(DatabaseConnection::getInstance());
        $found = $repo->findPracticeAttemptByIdForAccount($accountId, $attemptId);
        $quota = $repo->getAccountPracticeQuota($accountId);

        $startedTs = strtotime((string)$found['attempt']['thoi_gian_bat_dau']) ?: time();
        $elapsedSeconds = max(0, time() - $startedTs);
        $savedAnswers = count($found['savedAnswers']) > 0 ? $found['savedAnswers'] : new \stdClass();

        return [
            'active' => ($found['attempt']['trang_thai'] ?? '') === 'dang_lam',
            'recovered' => true,
            'attemptId' => $found['attempt']['ma_bai_lam'],
            'practice' => $found['practice'],
            'startedAt' => $found['attempt']['thoi_gian_bat_dau'],
            'elapsedSeconds' => $elapsedSeconds,
            'status' => $found['attempt']['trang_thai'],
            'savedAnswers' => $savedAnswers,
            'questions' => array_map([QuestionRepository::class, 'sanitizeQuestionForAttempt'], $found['questions']),
            'quota' => $quota,
        ];
    }

    /**
     * @return array{ok: bool, abandonedCount: int, quota: array<string, mixed>}
     */
    public function abandonSession(string $accountId, mixed $rawAttemptId = null): array
    {
        $attemptId = is_string($rawAttemptId) && trim($rawAttemptId) !== ''
            ? PracticeValidator::assertPracticeId($rawAttemptId)
            : null;

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $attemptId): array {
            $repo = new PracticeRepository($pdo);
            $removed = $repo->abandonOpenPracticeAttempts($accountId, $attemptId);
            $quota = $repo->getAccountPracticeQuota($accountId);
            return [
                'ok' => true,
                'abandonedCount' => $removed,
                'quota' => $quota,
            ];
        });
    }

    /**
     * Starts or resumes a practice session with PostgreSQL Advisory Lock `[20261121, hashUuidToInt(accountId)]`.
     *
     * @return array<string, mixed>
     */
    public function startSession(string $accountId, mixed $rawBody): array
    {
        $input = PracticeValidator::validateCreatePracticeInput($rawBody);
        $lockKey = [UnitOfWork::LOCK_PRACTICE_SESSION_NAMESPACE, UnitOfWork::hashUuidToInt($accountId)];

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $input): array {
            $repo = new PracticeRepository($pdo);

            // If caller explicitly passed an `attemptId` to resume, load it directly without randomizing
            if ($input['attemptId'] !== null && !$input['forceNew']) {
                $existingById = $repo->findOpenPracticeAttempt($accountId, [
                    'attemptId' => $input['attemptId'],
                ]);
                if ($existingById !== null && count($existingById['questions']) > 0) {
                    $quota = $repo->getAccountPracticeQuota($accountId);
                    $startedTs = strtotime((string)$existingById['attempt']['thoi_gian_bat_dau']) ?: time();
                    $elapsedSeconds = max(0, time() - $startedTs);
                    $savedAnswers = count($existingById['savedAnswers']) > 0 ? $existingById['savedAnswers'] : new \stdClass();

                    return [
                        'recovered' => true,
                        'attemptId' => $existingById['attempt']['ma_bai_lam'],
                        'practice' => $existingById['practice'],
                        'startedAt' => $existingById['attempt']['thoi_gian_bat_dau'],
                        'elapsedSeconds' => $elapsedSeconds,
                        'status' => $existingById['attempt']['trang_thai'],
                        'savedAnswers' => $savedAnswers,
                        'questions' => array_map([QuestionRepository::class, 'sanitizeQuestionForAttempt'], $existingById['questions']),
                        'quota' => $quota,
                    ];
                }
            }

            if ($input['forceNew']) {
                $repo->abandonOpenPracticeAttempts($accountId);
            } else {
                $existingOpen = $repo->findOpenPracticeAttempt($accountId, [
                    'practiceId' => $input['practiceId'],
                    'subjectId' => $input['subjectId'],
                    'topicId' => $input['topicId'],
                    'level' => $input['level'],
                    'format' => $input['format'],
                ]);
                if (
                    $existingOpen !== null
                    && count($existingOpen['questions']) > 0
                    && !$input['retryMistakes']
                    && ($input['questionIds'] === null || count($input['questionIds']) === 0)
                ) {
                    $quota = $repo->getAccountPracticeQuota($accountId);
                    $startedTs = strtotime((string)$existingOpen['attempt']['thoi_gian_bat_dau']) ?: time();
                    $elapsedSeconds = max(0, time() - $startedTs);
                    $savedAnswers = count($existingOpen['savedAnswers']) > 0 ? $existingOpen['savedAnswers'] : new \stdClass();

                    return [
                        'recovered' => true,
                        'attemptId' => $existingOpen['attempt']['ma_bai_lam'],
                        'practice' => $existingOpen['practice'],
                        'startedAt' => $existingOpen['attempt']['thoi_gian_bat_dau'],
                        'elapsedSeconds' => $elapsedSeconds,
                        'status' => $existingOpen['attempt']['trang_thai'],
                        'savedAnswers' => $savedAnswers,
                        'questions' => array_map([QuestionRepository::class, 'sanitizeQuestionForAttempt'], $existingOpen['questions']),
                        'quota' => $quota,
                    ];
                }
            }

            $quotaBefore = $repo->getAccountPracticeQuota($accountId);
            // Không tin prefix practiceId từ client để miễn quota; chỉ miễn quota khi thực sự ôn lại sổ câu sai.
            $isMistakeRetry = $input['retryMistakes']
                || ($input['questionIds'] !== null && count($input['questionIds']) > 0);

            $allowedQuestionCount = $input['questionCount'];
            if (!$isMistakeRetry && $quotaBefore['dailyLimit'] !== null) {
                $remaining = (int)($quotaBefore['remainingToday'] ?? 0);
                $dailyLimit = (int)$quotaBefore['dailyLimit'];
                $usedToday = (int)$quotaBefore['usedToday'];

                if ($remaining <= 0) {
                    throw new ForbiddenException(
                        "Bạn đã sử dụng hết hạn mức {$dailyLimit} câu luyện tập miễn phí trong ngày hôm nay ({$usedToday}/{$dailyLimit} câu). Vui lòng nâng cấp tài khoản VIP/PRE để luyện tập không giới hạn hoặc quay lại vào ngày mai.",
                        'DAILY_QUOTA_EXCEEDED'
                    );
                }
                if ($allowedQuestionCount > $remaining) {
                    throw new ForbiddenException(
                        "Hạn mức miễn phí hôm nay của bạn chỉ còn {$remaining}/{$dailyLimit} câu (bạn đang chọn {$allowedQuestionCount} câu). Vui lòng giảm số lượng câu xuống tối đa {$remaining} câu hoặc nâng cấp gói VIP/PRE.",
                        'DAILY_QUOTA_EXCEEDED'
                    );
                }
            }

            // Abandon any other open practice attempt before creating a new one so unique index is satisfied cleanly
            $repo->abandonOpenPracticeAttempts($accountId);

            $ensured = $repo->selectRandomPracticeQuestions(array_merge($input, [
                'questionCount' => $allowedQuestionCount,
                'accountId' => $accountId,
                'isVip' => $quotaBefore['isVip'],
            ]));

            $practice = $ensured['practice'];
            $questions = $ensured['questions'];

            if (count($questions) === 0) {
                throw new BadRequestException(
                    $isMistakeRetry
                        ? 'Hiện tại bạn không có câu hỏi sai nào chưa khắc phục trong mục này để luyện tập lại'
                        : 'Chưa có câu hỏi phù hợp trong ngân hàng cho lựa chọn này'
                );
            }

            $attempt = $repo->openOrResumePracticeAttempt(
                $accountId,
                (string)$practice['ma_bai'],
                $questions,
                $ensured['criteria'] ?? []
            );
            $savedAnswers = $repo->loadSavedAnswers((string)$attempt['ma_bai_lam']);
            $quotaAfter = $repo->getAccountPracticeQuota($accountId);

            $startedTs = strtotime((string)$attempt['thoi_gian_bat_dau']) ?: time();
            $elapsedSeconds = max(0, time() - $startedTs);

            $notice = null;
            if (!$isMistakeRetry && count($questions) < $allowedQuestionCount) {
                $notice = sprintf(
                    'Ngân hàng câu hỏi hiện có %d/%d câu phù hợp với tiêu chí đã chọn. Hệ thống đã chọn toàn bộ %d câu hợp lệ.',
                    count($questions),
                    $allowedQuestionCount,
                    count($questions)
                );
            }

            $responsePayload = [
                'recovered' => count($savedAnswers) > 0,
                'attemptId' => $attempt['ma_bai_lam'],
                'practice' => $practice,
                'startedAt' => $attempt['thoi_gian_bat_dau'],
                'elapsedSeconds' => $elapsedSeconds,
                'status' => $attempt['trang_thai'],
                'savedAnswers' => count($savedAnswers) > 0 ? $savedAnswers : new \stdClass(),
                'questions' => array_map([QuestionRepository::class, 'sanitizeQuestionForAttempt'], $questions),
                'quota' => $quotaAfter,
                'requestedCount' => $allowedQuestionCount,
                'selectedCount' => count($questions),
            ];
            if ($notice !== null) {
                $responsePayload['notice'] = $notice;
            }

            return $responsePayload;
        }, $lockKey);
    }

    /**
     * Autosaves draft answers for an active practice session using row lock (`FOR UPDATE`).
     *
     * @return array<string, mixed>
     */
    public function saveAnswers(string $accountId, mixed $rawAttemptId, mixed $rawBody): array
    {
        $attemptId = PracticeValidator::assertPracticeId($rawAttemptId);
        $body = is_array($rawBody) ? $rawBody : [];
        $answersPayload = array_key_exists('answers', $body) ? $body['answers'] : $body;
        $answers = PracticeValidator::validateAnswerMap($answersPayload);

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $attemptId, $answers): array {
            $stmt = $pdo->prepare(
                'SELECT ma_tai_khoan, trang_thai FROM bai_lam WHERE ma_bai_lam = :id FOR UPDATE'
            );
            $stmt->execute([':id' => $attemptId]);
            $attempt = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$attempt) {
                throw new NotFoundException('Không tìm thấy phiên luyện tập');
            }
            if ((string)$attempt['ma_tai_khoan'] !== $accountId) {
                throw new ForbiddenException('Không có quyền truy cập bài làm của tài khoản khác');
            }
            if ((string)$attempt['trang_thai'] !== 'dang_lam') {
                throw new BadRequestException('Phiên luyện tập đã nộp, không thể cập nhật câu trả lời');
            }

            $repo = new PracticeRepository($pdo);
            $repo->saveDraftAnswers($attemptId, $answers);
            $savedAnswers = $repo->loadSavedAnswers($attemptId);

            return [
                'ok' => true,
                'attemptId' => $attemptId,
                'savedCount' => count($answers),
                'savedAt' => gmdate('Y-m-d\TH:i:s.v\Z'),
                'savedAnswers' => count($savedAnswers) > 0 ? $savedAnswers : new \stdClass(),
            ];
        });
    }

    /**
     * Submits a practice session and grades it strictly on the server.
     * Any `score` or `totalScore` sent by the client in `$rawBody` is completely ignored.
     *
     * @return array<string, mixed>
     */
    public function submitSession(string $accountId, mixed $rawAttemptId, mixed $rawBody): array
    {
        $attemptId = PracticeValidator::assertPracticeId($rawAttemptId);
        $body = is_array($rawBody) ? $rawBody : [];
        $incomingAnswers = isset($body['answers']) ? PracticeValidator::validateAnswerMap($body['answers']) : [];

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $attemptId, $incomingAnswers): array {
            $stmt = $pdo->prepare(
                'SELECT ma_bai_lam, ma_tai_khoan, ma_bai_luyen_tap, thoi_gian_bat_dau, trang_thai
                 FROM bai_lam WHERE ma_bai_lam = :id FOR UPDATE'
            );
            $stmt->execute([':id' => $attemptId]);
            $attempt = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$attempt) {
                throw new NotFoundException('Không tìm thấy phiên luyện tập');
            }
            if ((string)$attempt['ma_tai_khoan'] !== $accountId) {
                throw new ForbiddenException('Không có quyền truy cập bài làm của tài khoản khác');
            }
            if ((string)$attempt['trang_thai'] !== 'dang_lam') {
                throw new BadRequestException('Phiên luyện tập này đã được nộp trước đó');
            }

            $repo = new PracticeRepository($pdo);
            if (count($incomingAnswers) > 0) {
                $repo->saveDraftAnswers($attemptId, $incomingAnswers);
            }

            $storedStmt = $pdo->prepare(
                'SELECT ma_cau_hoi, dap_an_da_luu, danh_dau_xem_lai FROM cau_tra_loi WHERE ma_bai_lam = :id'
            );
            $storedStmt->execute([':id' => $attemptId]);
            $storedRows = $storedStmt->fetchAll(PDO::FETCH_ASSOC);

            $mergedAnswers = [];
            foreach ($storedRows as $row) {
                $qId = (string)$row['ma_cau_hoi'];
                $saved = DatabaseConnection::decodeJson($row['dap_an_da_luu'] ?? '{}', []);
                if (!is_array($saved)) {
                    $saved = [];
                }
                $saved['isFlagged'] = (bool)($row['danh_dau_xem_lai'] ?? false);
                $mergedAnswers[$qId] = $saved;
            }
            foreach ($incomingAnswers as $qId => $ans) {
                $mergedAnswers[$qId] = array_merge($mergedAnswers[$qId] ?? [], $ans);
            }

            $quota = $repo->getAccountPracticeQuota($accountId);
            $questions = $repo->loadAttemptQuestionsForGrading($attemptId);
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
                 WHERE ma_bai_lam = :attempt_id AND ma_cau_hoi = :question_id'
            );

            foreach ($graded['items'] as $item) {
                $updAnsStmt->execute([
                    ':score' => $item['earnedScore'],
                    ':props' => json_encode($item['propositionBreakdown'], JSON_UNESCAPED_UNICODE) ?: '{}',
                    ':attempt_id' => $attemptId,
                    ':question_id' => $item['questionId'],
                ]);

                if (!$item['isCorrect'] && !$item['isUnanswered'] && !$item['requiresManualGrading']) {
                    $repo->recordMistake($accountId, (string)$item['questionId'], $attemptId, $quota['mistakeBookLimit']);
                } elseif ($item['isCorrect']) {
                    $repo->recordMistakeCorrectReview($accountId, (string)$item['questionId']);
                }
            }

            $scaledScore10 = $graded['maxScore'] > 0
                ? round(($graded['totalScore'] / $graded['maxScore']) * 10, 2)
                : 0.0;

            $startedTs = strtotime((string)$attempt['thoi_gian_bat_dau']) ?: time();
            $elapsedSeconds = max(1, (int)round(microtime(true) - $startedTs));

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

            $updAttemptStmt = $pdo->prepare(
                'UPDATE bai_lam
                 SET thoi_gian_nop = NOW(),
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
                ':score' => $scaledScore10,
                ':status' => $graded['status'],
                ':topics' => json_encode($enrichedTopicBreakdown ?: new \stdClass(), JSON_UNESCAPED_UNICODE) ?: '{}',
                ':correct' => $graded['correctCount'],
                ':wrong' => $graded['wrongCount'],
                ':unanswered' => $graded['unansweredCount'],
                ':elapsed' => $elapsedSeconds,
            ]);

            $actStmt = $pdo->prepare(
                "INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, ma_bai_lam, thoi_luong_giay, diem_dat)
                 VALUES (:acc_id, 'luyen_tap', :attempt_id, :elapsed, :score)"
            );
            $actStmt->execute([
                ':acc_id' => $accountId,
                ':attempt_id' => $attemptId,
                ':elapsed' => $elapsedSeconds,
                ':score' => $scaledScore10,
            ]);

            $topicIds = array_map(static fn($q) => (string)$q['ma_chu_de'], $questions);
            $repo->syncTopicMasteryForAccount($accountId, $topicIds);

            $updatedQuota = $repo->getAccountPracticeQuota($accountId);

            $detailedItems = [];
            foreach ($graded['items'] as $item) {
                $qId = (string)$item['questionId'];
                $q = $questionMap[$qId] ?? [];
                $userAns = $mergedAnswers[$qId] ?? [];
                $detailedItems[] = array_merge($item, [
                    'topicName' => $q['ten_chu_de'] ?? $item['topicId'],
                    'subjectId' => $q['ma_mon'] ?? null,
                    'content' => $q['noi_dung'] ?? '',
                    'questionData' => $q['du_lieu_cau_hoi'] ?? new \stdClass(),
                    'correctAnswer' => $q['dap_an_dung'] ?? new \stdClass(),
                    'explanation' => $q['loi_giai'] ?? null,
                    'essayGuide' => $q['huong_dan_cham'] ?? null,
                    'userAnswer' => count($userAns) > 0 ? $userAns : new \stdClass(),
                    'userAnswerSummary' => GradingService::formatUserAnswerSummary((string)$item['format'], $userAns),
                ]);
            }

            $accuracyPercent = count($questions) > 0
                ? (int)round(($graded['correctCount'] / count($questions)) * 100)
                : 0;

            return [
                'attemptId' => $attemptId,
                'practiceId' => $attempt['ma_bai_luyen_tap'],
                'status' => $graded['status'],
                'score' => $scaledScore10,
                'rawScore' => $graded['totalScore'],
                'maxScore' => 10,
                'rawMaxScore' => $graded['maxScore'],
                'examScale' => 10,
                'accuracyPercent' => $accuracyPercent,
                'correctCount' => $graded['correctCount'],
                'wrongCount' => $graded['wrongCount'],
                'unansweredCount' => $graded['unansweredCount'],
                'durationSeconds' => $elapsedSeconds,
                'topicBreakdown' => count($enrichedTopicBreakdown) > 0 ? $enrichedTopicBreakdown : new \stdClass(),
                'items' => $detailedItems,
                'quota' => $updatedQuota,
            ];
        });
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, quota: array<string, mixed>}
     */
    public function listMistakes(string $accountId, bool $includeResolved): array
    {
        $repo = new PracticeRepository(DatabaseConnection::getInstance());
        $rows = $repo->listMistakes($accountId, $includeResolved);
        $quota = $repo->getAccountPracticeQuota($accountId);

        $items = [];
        foreach ($rows as $r) {
            $fmt = (string)($r['dinh_dang_cau'] ?? 'nhieu_lua_chon');
            $r['userLastAnswerSummary'] = GradingService::formatUserAnswerSummary($fmt, $r['dap_an_da_luu'] ?? null);
            $items[] = $r;
        }

        return [
            'items' => $items,
            'quota' => $quota,
        ];
    }

    /**
     * @return array{ok: bool, resolved: bool}
     */
    public function resolveMistake(string $accountId, mixed $rawQuestionId): array
    {
        $questionId = PracticeValidator::assertPracticeId($rawQuestionId);
        $updated = (new PracticeRepository(DatabaseConnection::getInstance()))->markMistakeResolved($accountId, $questionId);
        return [
            'ok' => true,
            'resolved' => $updated > 0,
        ];
    }

    /**
     * Trả bộ câu hỏi thật từ PostgreSQL (tối đa 10 câu, tuyệt đối ẩn `dap_an_dung` & `loi_giai`)
     * cho bài đánh giá năng lực đầu vào `#14`.
     *
     * @param array<string, mixed> $query
     * @return array{
     *   subjectId: string,
     *   subjectName: string,
     *   isVip: bool,
     *   total: int,
     *   items: array<int, array<string, mixed>>
     * }
     */
    public function getPlacementQuestions(string $accountId, array $query): array
    {
        $rawSubject = CourseValidator::optionalSubjectId($query['subjectId'] ?? null);
        if ($rawSubject === null || $rawSubject === '') {
            throw new BadRequestException('Vui lòng chọn môn học cần đánh giá đầu vào.');
        }
        $subjectCode = PracticeValidator::normalizeSubjectCode($rawSubject);
        $limit = isset($query['limit']) && is_numeric($query['limit'])
            ? max(1, min(10, (int)$query['limit']))
            : 10;

        $repo = new PracticeRepository(DatabaseConnection::getInstance());
        $subject = $repo->findPublishedSubjectById($subjectCode);
        if ($subject === null) {
            throw new NotFoundException("Môn học '{$subjectCode}' không tồn tại hoặc chưa được xuất bản.");
        }

        $isVip = $repo->hasActiveVipEntitlement($accountId);
        $rows = $repo->listPlacementChoiceQuestions($subject['ma_mon'], $isVip, $limit);
        $sanitized = array_map([QuestionRepository::class, 'sanitizeQuestionForAttempt'], $rows);

        return [
            'subjectId' => $subject['ma_mon'],
            'subjectName' => $subject['ten_mon'],
            'isVip' => $isVip,
            'total' => count($sanitized),
            'items' => $sanitized,
        ];
    }

    /**
     * Chấm điểm 100% phía server cho bài kiểm tra đánh giá năng lực đầu vào `#14`:
     * - Chỉ chấm các câu hỏi thật thỏa điều kiện `published` + `da_duyet` + đúng môn + đúng tầng Free/VIP.
     * - Câu bỏ trống (`null` / thiếu key) và câu chọn sai luôn đạt 0 điểm (tuyệt đối không có lỗi `undefined === undefined`).
     *
     * @return array<string, mixed>
     */
    public function gradePlacement(string $accountId, mixed $rawBody): array
    {
        if (!is_array($rawBody)) {
            throw new BadRequestException('Dữ liệu nộp bài đánh giá đầu vào không hợp lệ.');
        }

        $rawSubject = CourseValidator::optionalSubjectId($rawBody['subjectId'] ?? null);
        if ($rawSubject === null || $rawSubject === '') {
            throw new BadRequestException('Thiếu mã môn học khi chấm bài đánh giá đầu vào.');
        }
        $subjectCode = PracticeValidator::normalizeSubjectCode($rawSubject);

        $rawQuestionIds = is_array($rawBody['questionIds'] ?? null) ? $rawBody['questionIds'] : [];
        $rawAnswers = is_array($rawBody['answers'] ?? null) ? $rawBody['answers'] : [];

        $orderedIds = [];
        foreach ($rawQuestionIds as $qid) {
            if (is_string($qid) && trim($qid) !== '') {
                $clean = PracticeValidator::assertPracticeId($qid);
                if (!in_array($clean, $orderedIds, true)) {
                    $orderedIds[] = $clean;
                }
            }
            if (count($orderedIds) >= 10) {
                break;
            }
        }
        if ($orderedIds === [] && $rawAnswers !== []) {
            foreach (array_keys($rawAnswers) as $qid) {
                if (is_string($qid) && trim($qid) !== '') {
                    $clean = PracticeValidator::assertPracticeId($qid);
                    if (!in_array($clean, $orderedIds, true)) {
                        $orderedIds[] = $clean;
                    }
                }
                if (count($orderedIds) >= 10) {
                    break;
                }
            }
        }

        if ($orderedIds === []) {
            throw new BadRequestException('Cần cung cấp danh sách câu hỏi hợp lệ để chấm bài đánh giá đầu vào.');
        }

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $subjectCode, $orderedIds, $rawAnswers): array {
            $repo = new PracticeRepository($pdo);
            $subject = $repo->findPublishedSubjectById($subjectCode);
            if ($subject === null) {
                throw new NotFoundException("Môn học '{$subjectCode}' không tồn tại hoặc chưa được xuất bản.");
            }

            $isVip = $repo->hasActiveVipEntitlement($accountId);
            $eligibleRows = $repo->findEligiblePlacementQuestionsByIds($orderedIds, $subject['ma_mon'], $isVip);
            if ($eligibleRows === []) {
                throw new BadRequestException('Không có câu hỏi hợp lệ nào thuộc quyền truy cập của bạn để chấm điểm.');
            }

            $rowMap = [];
            foreach ($eligibleRows as $row) {
                $rowMap[(string)$row['ma_cau_hoi']] = $row;
            }

            $breakdown = [
                'nhan_biet' => ['total' => 0, 'correct' => 0],
                'thong_hieu' => ['total' => 0, 'correct' => 0],
                'van_dung' => ['total' => 0, 'correct' => 0],
                'van_dung_cao' => ['total' => 0, 'correct' => 0],
            ];
            $topicStats = [];
            $items = [];
            $correctCount = 0;
            $wrongCount = 0;
            $unansweredCount = 0;

            foreach ($orderedIds as $qid) {
                if (!isset($rowMap[$qid])) {
                    continue;
                }
                $row = $rowMap[$qid];

                $rawPicked = array_key_exists($qid, $rawAnswers) ? $rawAnswers[$qid] : null;
                $selectedIdx = null;
                if (is_int($rawPicked) && $rawPicked >= 0) {
                    $selectedIdx = $rawPicked;
                } elseif (is_string($rawPicked) && preg_match('/^\d+$/', trim($rawPicked))) {
                    $selectedIdx = (int)trim($rawPicked);
                }

                $ansObj = is_array($row['dap_an_dung'] ?? null) ? $row['dap_an_dung'] : [];
                $correctIdx = null;
                if (array_key_exists('index', $ansObj) && is_numeric($ansObj['index'])) {
                    $correctIdx = (int)$ansObj['index'];
                } elseif (array_key_exists('correctOptionIndex', $ansObj) && is_numeric($ansObj['correctOptionIndex'])) {
                    $correctIdx = (int)$ansObj['correctOptionIndex'];
                } elseif (isset($ansObj['dap_an']) && is_string($ansObj['dap_an'])) {
                    $letterMap = ['A' => 0, 'B' => 1, 'C' => 2, 'D' => 3];
                    $upper = strtoupper(trim($ansObj['dap_an']));
                    if (isset($letterMap[$upper])) {
                        $correctIdx = $letterMap[$upper];
                    }
                }

                $isUnanswered = ($selectedIdx === null);
                $isCorrect = (!$isUnanswered && $correctIdx !== null && $selectedIdx === $correctIdx);

                if ($isUnanswered) {
                    $unansweredCount++;
                } elseif ($isCorrect) {
                    $correctCount++;
                } else {
                    $wrongCount++;
                }

                $uiLevel = match ((string)($row['muc_do'] ?? 'hieu')) {
                    'biet' => 'nhan_biet',
                    'hieu' => 'thong_hieu',
                    'van_dung' => 'van_dung',
                    'van_dung_cao' => 'van_dung_cao',
                    default => 'thong_hieu',
                };
                $breakdown[$uiLevel]['total']++;
                if ($isCorrect) {
                    $breakdown[$uiLevel]['correct']++;
                }

                $topicName = trim((string)($row['ten_chu_de'] ?? '')) ?: (string)($row['ma_chu_de'] ?? $subject['ten_mon']);
                if (!isset($topicStats[$topicName])) {
                    $topicStats[$topicName] = ['total' => 0, 'correct' => 0];
                }
                $topicStats[$topicName]['total']++;
                if ($isCorrect) {
                    $topicStats[$topicName]['correct']++;
                }

                $items[] = [
                    'questionId' => $qid,
                    'topicId' => (string)$row['ma_chu_de'],
                    'topicName' => $topicName,
                    'level' => $uiLevel,
                    'isCorrect' => $isCorrect,
                    'isUnanswered' => $isUnanswered,
                    'selectedOptionIndex' => $selectedIdx,
                    'correctOptionIndex' => $correctIdx,
                    'explanation' => (string)($row['loi_giai'] ?? ''),
                ];
            }

            $totalQuestions = count($items);
            if ($totalQuestions === 0) {
                throw new BadRequestException('Không có câu hỏi hợp lệ nào để chấm điểm.');
            }

            $score10 = round(($correctCount / $totalQuestions) * 10, 1);
            $abilityLevel = $score10 >= 8.5
                ? 'gioi'
                : ($score10 >= 6.5 ? 'kha' : ($score10 >= 4.5 ? 'trung_binh' : 'co_ban'));

            $weakTopics = [];
            $strongTopics = [];
            foreach ($topicStats as $tName => $st) {
                $ratio = $st['total'] > 0 ? ($st['correct'] / $st['total']) : 0.0;
                if ($ratio < 0.6 && count($weakTopics) < 4) {
                    $weakTopics[] = $tName;
                } elseif ($ratio >= 0.75 && count($strongTopics) < 4) {
                    $strongTopics[] = $tName;
                }
            }

            $subName = $subject['ten_mon'];
            $weakHint = count($weakTopics) > 0 ? implode(', ', array_slice($weakTopics, 0, 2)) : $subName;
            $recommendedSteps = match ($abilityLevel) {
                'co_ban' => [
                    "Giai đoạn 1 (Tuần 1-2): Học chắc bài giảng nền tảng và Kiến thức trọng tâm các chuyên đề yếu ({$weakHint}).",
                    'Giai đoạn 2 (Tuần 3-4): Luyện bộ câu hỏi Nhận biết & Thông hiểu (tỷ lệ 70/30) đạt trên 80% độ chính xác.',
                    'Giai đoạn 3 (Tuần 5+): Làm đề thi thử chuẩn THPT và dùng Trợ lý AI giải thích từng lỗi sai.',
                ],
                'trung_binh' => [
                    "Giai đoạn 1 (Tuần 1-2): Lấp lỗ hổng các chuyên đề còn yếu ({$weakHint}).",
                    'Giai đoạn 2 (Tuần 3-4): Tăng tốc luyện bài tập Vận dụng theo từng chủ đề trọng tâm.',
                    'Giai đoạn 3 (Tuần 5+): Thi thử bấm giờ 1 đề/tuần để tối ưu tốc độ làm bài.',
                ],
                default => [
                    "Giai đoạn 1 (Tuần 1-2): Rà soát nhanh lỗi sai ở nhóm câu Vận dụng & chuyên đề cần củng cố ({$weakHint}).",
                    "Giai đoạn 2 (Tuần 3-4): Chuyên sâu bộ câu hỏi nâng cao và đề thi thử QĐ 764 môn {$subName}.",
                    'Giai đoạn 3 (Tuần 5+): Tối ưu chiến thuật đạt 9+ cùng Trợ lý AI phân tích chi tiết từng câu phân loại.',
                ],
            };

            $abilityLabel = match ($abilityLevel) {
                'gioi' => 'Giỏi',
                'kha' => 'Khá',
                'trung_binh' => 'Trung bình',
                default => 'Nền tảng',
            };
            $aiRoadmapSummary = "Đánh giá đầu vào môn {$subName}: {$correctCount}/{$totalQuestions} câu đúng ({$score10}/10 điểm). Hệ thống đã tự động thiết lập lộ trình 3 giai đoạn phù hợp trình độ {$abilityLabel}.";

            // Ghi nhận hoạt động đánh giá đầu vào vào lịch sử học tập
            $actStmt = $pdo->prepare(
                "INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, thoi_luong_giay, diem_dat)
                 VALUES (:acc_id, 'kiem_tra_dau_vao', 0, :score)"
            );
            $actStmt->execute([
                ':acc_id' => $accountId,
                ':score' => $score10,
            ]);

            return [
                'subjectId' => $subject['ma_mon'],
                'subjectName' => $subName,
                'completedAt' => gmdate('c'),
                'totalQuestions' => $totalQuestions,
                'correctCount' => $correctCount,
                'wrongCount' => $wrongCount,
                'unansweredCount' => $unansweredCount,
                'score10' => $score10,
                'abilityLevel' => $abilityLevel,
                'levelBreakdown' => $breakdown,
                'weakTopics' => $weakTopics,
                'strongTopics' => $strongTopics,
                'aiRoadmapSummary' => $aiRoadmapSummary,
                'recommendedSteps' => $recommendedSteps,
                'items' => $items,
            ];
        });
    }
}
