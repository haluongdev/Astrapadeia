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

            if ($input['answers'] !== null) {
                if (!empty($attempt['ma_de'])) {
                    $questions = (new ExamRepository($pdo))->loadGradeableQuestions((string)$attempt['ma_de']);
                } elseif (!empty($attempt['ma_bai_luyen_tap'])) {
                    $questions = (new PracticeRepository($pdo))->loadAttemptQuestionsForGrading($attemptId);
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
                    ? ($graded['maxScore'] > 0 ? round(($graded['totalScore'] / $graded['maxScore']) * 10, 2) : 0.0)
                    : (float)$graded['totalScore'];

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
                }

                $updateAttemptStmt = $pdo->prepare(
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
                $updateAttemptStmt->execute([
                    ':id' => $attemptId,
                    ':score' => $recalculatedScore,
                    ':status' => $graded['status'],
                    ':topics' => json_encode($graded['topicBreakdown'] ?: new \stdClass(), JSON_UNESCAPED_UNICODE) ?: '{}',
                    ':correct' => $graded['correctCount'],
                    ':wrong' => $graded['wrongCount'],
                    ':unanswered' => $graded['unansweredCount'],
                ]);
            } elseif ($input['questionId'] !== null && $recalculatedScore !== null) {
                $oldQuestionScore = $repo->getQuestionScore($attemptId, $input['questionId']);
                if ($oldQuestionScore === null) {
                    throw new NotFoundException('Không tìm thấy câu hỏi trong bài làm');
                }
                $repo->updateQuestionScore($attemptId, $input['questionId'], $recalculatedScore);
                $nextAttemptScore = round(($oldScore ?? 0.0) - $oldQuestionScore + $recalculatedScore, 2);
                $recalculatedScore = $nextAttemptScore;
                $repo->updateAttemptScore($attemptId, $nextAttemptScore);
            } elseif ($recalculatedScore !== null) {
                $repo->updateAttemptScore($attemptId, $recalculatedScore);
            }

            if ($recalculatedScore === null) {
                throw new BadRequestException('Không xác định được điểm chấm lại');
            }

            $finalScore = $recalculatedScore;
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
