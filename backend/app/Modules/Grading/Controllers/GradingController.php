<?php

declare(strict_types=1);

namespace Scholyx\Modules\Grading\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;
use Scholyx\Modules\Exam\Repositories\ExamRepository;
use Scholyx\Modules\Grading\Repositories\GradingRepository;
use Scholyx\Modules\Grading\Services\GradingService;
use Scholyx\Modules\Grading\Validators\GradingValidator;
use Scholyx\Modules\Practice\Repositories\PracticeRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\NotFoundException;

final class GradingController
{
    public function listQueue(Request $req): JsonResponse
    {
        $items = (new GradingRepository(DatabaseConnection::getInstance()))->listPendingAttempts(100);
        return ScholyxJsonResponse::make(['items' => $items]);
    }

    public function history(Request $req): JsonResponse
    {
        $attemptId = GradingValidator::assertAttemptIdForGrading(ScholyxRequestInput::route($req, 'attemptId'));
        $items = (new GradingRepository(DatabaseConnection::getInstance()))->listRegradeHistory($attemptId);
        return ScholyxJsonResponse::make(['items' => $items]);
    }

    public function attemptAnswers(Request $req): JsonResponse
    {
        $attemptId = GradingValidator::assertAttemptIdForGrading(ScholyxRequestInput::route($req, 'attemptId'));
        $detail = (new GradingRepository(DatabaseConnection::getInstance()))->getAttemptAnswersForGrading($attemptId);
        if ($detail === null) {
            throw new NotFoundException('Không tìm thấy bài làm');
        }
        return ScholyxJsonResponse::noStore($detail);
    }

    public function regrade(Request $req): JsonResponse
    {
        $actor = ScholyxRequestInput::actorId($req);
        $attemptId = GradingValidator::assertAttemptIdForGrading(ScholyxRequestInput::route($req, 'attemptId'));
        $input = GradingValidator::validateRegradeInput(ScholyxRequestInput::body($req));

        $result = UnitOfWork::withTransaction(static function (PDO $pdo) use ($actor, $attemptId, $input): array {
            $repo = new GradingRepository($pdo);
            $attempt = $repo->findAttemptForUpdate($attemptId);
            if ($attempt === null) {
                throw new NotFoundException('Không tìm thấy bài làm');
            }

            $oldScore = $attempt['tong_diem'] === null ? null : (float)$attempt['tong_diem'];
            $recalculatedScore = $input['newScore'];
            $scaleMax = !empty($attempt['ma_de'])
                ? $repo->getExamScale((string)$attempt['ma_de'])
                : 10.0;
            $studentAccountId = (string)($attempt['ma_tai_khoan'] ?? '');
            $practiceRepo = new PracticeRepository($pdo);
            $quota = $studentAccountId !== '' ? $practiceRepo->getAccountPracticeQuota($studentAccountId) : null;
            $affectedTopicIds = [];

            if ($input['answers'] !== null) {
                if (!empty($attempt['ma_de'])) {
                    $questions = (new ExamRepository($pdo))->loadGradeableQuestions((string)$attempt['ma_de']);
                } elseif (!empty($attempt['ma_bai_luyen_tap'])) {
                    $questions = $practiceRepo->loadAttemptQuestionsForGrading($attemptId);
                } else {
                    throw new BadRequestException('Bài làm không gắn với đề thi hoặc bài luyện tập');
                }

                $questionIds = array_map(static fn($q) => (string)$q['ma_cau_hoi'], $questions);
                foreach (array_keys($input['answers']) as $ansQId) {
                    if (!in_array((string)$ansQId, $questionIds, true)) {
                        throw new NotFoundException("Câu hỏi {$ansQId} không thuộc bài làm");
                    }
                }

                foreach ($input['answers'] as $ansQId => $ans) {
                    $repo->updateQuestionAnswer($attemptId, (string)$ansQId, $ans);
                }

                $savedAnswers = $repo->loadSavedAnswers($attemptId);
                $gradingService = new GradingService();
                $graded = $gradingService->gradeAttempt($questions, $savedAnswers);

                $recalculatedScore = !empty($attempt['ma_bai_luyen_tap'])
                    ? ($graded['maxScore'] > 0 ? round(($graded['totalScore'] / $graded['maxScore']) * 10.0, 2) : 0.0)
                    : round((float)$graded['totalScore'], 2);
                $recalculatedScore = min($scaleMax, max(0.0, $recalculatedScore));

                $updateQStmt = $pdo->prepare(
                    'UPDATE cau_tra_loi
                     SET diem_dat = :score,
                         dung_sai_tung_y = CAST(:props AS jsonb)
                     WHERE ma_bai_lam = :attempt_id AND ma_cau_hoi = :question_id'
                );
                foreach ($graded['items'] as $item) {
                    $updateQStmt->execute([
                        ':score' => $item['earnedScore'],
                        ':props' => json_encode($item['propositionBreakdown'], JSON_UNESCAPED_UNICODE) ?: '{}',
                        ':attempt_id' => $attemptId,
                        ':question_id' => $item['questionId'],
                    ]);

                    if ($studentAccountId !== '') {
                        if (!$item['isCorrect'] && !$item['isUnanswered'] && !$item['requiresManualGrading']) {
                            $practiceRepo->recordMistake(
                                $studentAccountId,
                                (string)$item['questionId'],
                                $attemptId,
                                $quota['mistakeBookLimit'] ?? null
                            );
                        } elseif ($item['isCorrect']) {
                            $practiceRepo->reconcileMistakeOnAttemptRegradeToCorrect(
                                $studentAccountId,
                                (string)$item['questionId'],
                                $attemptId
                            );
                        }
                    }
                    if (!empty($item['topicId'])) {
                        $affectedTopicIds[] = (string)$item['topicId'];
                    }
                }

                $enrichedTopics = [];
                foreach ($graded['topicBreakdown'] as $topicId => $tb) {
                    $topicName = (string)$topicId;
                    foreach ($questions as $q) {
                        if ((string)($q['ma_chu_de'] ?? '') === (string)$topicId && !empty($q['ten_chu_de'])) {
                            $topicName = (string)$q['ten_chu_de'];
                            break;
                        }
                    }
                    $enrichedTopics[$topicId] = array_merge(['topicName' => $topicName], $tb);
                }

                $repo->updateAttemptStatsAndScore(
                    $attemptId,
                    $recalculatedScore,
                    $graded['status'],
                    $enrichedTopics,
                    $graded['correctCount'],
                    $graded['wrongCount'],
                    $graded['unansweredCount']
                );
            } elseif ($input['questionId'] !== null && ($recalculatedScore !== null || $input['propositionBreakdown'] !== null)) {
                $targetRow = $repo->getQuestionAnswerDetail($attemptId, $input['questionId']);
                if ($targetRow === null) {
                    throw new NotFoundException('Không tìm thấy câu hỏi trong bài làm');
                }
                $questionFormat = (string)($targetRow['dinh_dang_cau'] ?? 'nhieu_lua_chon');
                $questionMax = $targetRow['diem_toi_da'] !== null
                    ? round((float)$targetRow['diem_toi_da'], 2)
                    : ($questionFormat === 'dung_sai' ? 1.0 : 0.25);

                $propositionBreakdown = $input['propositionBreakdown'];
                if ($propositionBreakdown !== null && $recalculatedScore === null) {
                    // Tự động tính điểm lũy tiến QĐ 764 (0.10 / 0.25 / 0.50 / 1.00 * diem_toi_da) từ 4 mệnh đề đúng/sai
                    $correctProps = 0;
                    foreach ($propositionBreakdown as $isRight) {
                        if ($isRight === true) {
                            $correctProps++;
                        }
                    }
                    $ruleRatio = (float)(GradingService::DEFAULT_TRUE_FALSE_RULE[(string)$correctProps] ?? 0.0);
                    $recalculatedScore = round($ruleRatio * $questionMax, 2);
                }

                if ($recalculatedScore === null || $recalculatedScore < 0.0 || $recalculatedScore > $questionMax + 1e-6) {
                    throw new BadRequestException(
                        sprintf('Điểm của câu hỏi %s phải nằm trong khoảng 0 đến %.2f', $input['questionId'], $questionMax)
                    );
                }

                $repo->updateQuestionScore(
                    $attemptId,
                    $input['questionId'],
                    round($recalculatedScore, 2),
                    $questionFormat === 'dung_sai' ? $propositionBreakdown : null
                );

                // Tính lại toàn bộ tổng điểm, số câu đúng/sai/bỏ trống và phân tích theo chủ đề từ bảng cau_tra_loi
                $allRows = $repo->loadAttemptQuestionRows($attemptId);
                $sumEarned = 0.0;
                $sumMax = 0.0;
                $correctCount = 0;
                $wrongCount = 0;
                $unansweredCount = 0;
                $topicBreakdown = [];

                foreach ($allRows as $row) {
                    $qId = (string)$row['ma_cau_hoi'];
                    $format = (string)($row['dinh_dang_cau'] ?? 'nhieu_lua_chon');
                    $topicId = (string)($row['ma_chu_de'] ?? '');
                    $topicName = (string)($row['ten_chu_de'] ?? $topicId);
                    $maxQ = $row['diem_toi_da'] !== null
                        ? (float)$row['diem_toi_da']
                        : ($format === 'dung_sai' ? 1.0 : 0.25);
                    $earnedQ = $row['diem_dat'] !== null ? (float)$row['diem_dat'] : 0.0;
                    $savedAns = DatabaseConnection::decodeJson($row['dap_an_da_luu'] ?? '{}', []);

                    $isEmpty = GradingService::isAnswerEmpty($format, $savedAns);
                    $isUnanswered = $isEmpty && $earnedQ <= 0.0;
                    // Khớp 100% quy tắc GradingService::gradeQuestion(): chỉ tính đúng hoàn toàn khi đạt trọn diem_toi_da (kể cả p2_tf4/dung_sai).
                    $isFullCorrect = $maxQ > 0.0 && ($earnedQ + 1e-6 >= $maxQ);

                    if ($isUnanswered) {
                        $unansweredCount++;
                    } elseif ($isFullCorrect) {
                        $correctCount++;
                    } else {
                        $wrongCount++;
                    }

                    $sumEarned += $earnedQ;
                    $sumMax += $maxQ;

                    if ($topicId !== '') {
                        if (!isset($topicBreakdown[$topicId])) {
                            $topicBreakdown[$topicId] = [
                                'topicName' => $topicName,
                                'earned' => 0.0,
                                'max' => 0.0,
                                'correct' => 0,
                                'total' => 0,
                            ];
                        }
                        $topicBreakdown[$topicId]['earned'] = round($topicBreakdown[$topicId]['earned'] + $earnedQ, 2);
                        $topicBreakdown[$topicId]['max'] = round($topicBreakdown[$topicId]['max'] + $maxQ, 2);
                        $topicBreakdown[$topicId]['total'] += 1;
                        if ($isFullCorrect) {
                            $topicBreakdown[$topicId]['correct'] += 1;
                        }
                        $affectedTopicIds[] = $topicId;
                    }

                    if ($qId === $input['questionId'] && $studentAccountId !== '') {
                        if ($isFullCorrect) {
                            $practiceRepo->reconcileMistakeOnAttemptRegradeToCorrect($studentAccountId, $qId, $attemptId);
                        } elseif (!$isUnanswered) {
                            $practiceRepo->recordMistake(
                                $studentAccountId,
                                $qId,
                                $attemptId,
                                $quota['mistakeBookLimit'] ?? null
                            );
                        }
                    }
                }

                $nextAttemptScore = !empty($attempt['ma_bai_luyen_tap'])
                    ? ($sumMax > 0.0 ? round(($sumEarned / $sumMax) * 10.0, 2) : 0.0)
                    : round($sumEarned, 2);
                if ($nextAttemptScore > $scaleMax + 1e-6) {
                    throw new BadRequestException(
                        sprintf('Tổng điểm sau chấm lại (%.2f) vượt quá thang điểm tối đa (%.2f)', $nextAttemptScore, $scaleMax)
                    );
                }
                $recalculatedScore = min($scaleMax, max(0.0, $nextAttemptScore));

                $repo->updateAttemptStatsAndScore(
                    $attemptId,
                    $recalculatedScore,
                    'da_cham',
                    $topicBreakdown,
                    $correctCount,
                    $wrongCount,
                    $unansweredCount
                );
            } elseif ($recalculatedScore !== null) {
                if ($recalculatedScore < 0.0 || $recalculatedScore > $scaleMax + 1e-6) {
                    throw new BadRequestException(
                        sprintf('Điểm chấm lại phải nằm trong khoảng 0 đến %.2f', $scaleMax)
                    );
                }
                $recalculatedScore = round($recalculatedScore, 2);
                $repo->updateAttemptScore($attemptId, $recalculatedScore);
            }

            if ($recalculatedScore === null) {
                throw new BadRequestException('Không xác định được điểm chấm lại');
            }

            $finalScore = min($scaleMax, max(0.0, round($recalculatedScore, 2)));
            $repo->syncLearningActivityScore($attemptId, $finalScore);
            if ($studentAccountId !== '' && count($affectedTopicIds) > 0) {
                $practiceRepo->syncTopicMasteryForAccount($studentAccountId, array_values(array_unique($affectedTopicIds)));
            }
            $logEntry = $repo->recordRegrade($attemptId, $oldScore, $finalScore, $input['reason'], $actor);

            (new AuditLogRepository($pdo))->record($actor, 'ATTEMPT_REGRADED', $attemptId, [
                'oldScore' => $oldScore,
                'newScore' => $finalScore,
                'reason' => $input['reason'],
                'questionId' => $input['questionId'],
                'answersChanged' => $input['answers'] !== null,
            ]);

            return [
                'ok' => true,
                'attemptId' => $attemptId,
                'oldScore' => $oldScore,
                'newScore' => $finalScore,
                'regradeLog' => $logEntry,
            ];
        });

        return ScholyxJsonResponse::make($result);
    }
}
