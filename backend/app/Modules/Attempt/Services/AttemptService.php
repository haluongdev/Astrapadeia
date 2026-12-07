<?php

declare(strict_types=1);

namespace Scholyx\Modules\Attempt\Services;

use PDO;
use Scholyx\Modules\Attempt\Repositories\AttemptRepository;
use Scholyx\Modules\Attempt\Validators\AttemptValidator;
use Scholyx\Modules\Exam\Services\ExamService;
use Scholyx\Modules\Practice\Repositories\PracticeRepository;
use Scholyx\Modules\Practice\Services\PracticeService;
use Scholyx\Modules\Practice\Validators\PracticeValidator;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;

final class AttemptService
{
    /**
     * @return array<string, mixed>
     */
    public function listMyAttempts(string $accountId): array
    {
        (new ExamService())->finalizeExpiredExamAttempts(['accountId' => $accountId]);
        $items = (new AttemptRepository(DatabaseConnection::getInstance()))->listByAccount($accountId, 100);
        return [
            'items' => $items,
            'serverNow' => gmdate('Y-m-d\TH:i:s.v\Z'),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function getAttemptDetail(string $accountId, mixed $rawAttemptId, bool $canGrade = false): array
    {
        $attemptId = AttemptValidator::assertAttemptId($rawAttemptId);
        (new ExamService())->finalizeExpiredExamAttempts(['attemptId' => $attemptId]);

        $pdo = DatabaseConnection::getInstance();
        $repo = new AttemptRepository($pdo);
        $attempt = $repo->findById($attemptId);

        if ($attempt === null) {
            throw new NotFoundException('Không tìm thấy bài làm');
        }
        if ((string)$attempt['ma_tai_khoan'] !== $accountId && !$canGrade) {
            throw new ForbiddenException('Không có quyền truy cập bài làm của tài khoản khác');
        }

        $isSubmitted = (string)$attempt['trang_thai'] !== 'dang_lam';
        $allowSolutions = $isSubmitted || $canGrade;

        if ($isSubmitted && !$canGrade && !empty($attempt['ma_de'])) {
            $polStmt = $pdo->prepare('SELECT hien_dap_an, dong_luc FROM de_thi WHERE ma_de = :id');
            $polStmt->execute([':id' => $attempt['ma_de']]);
            $examPolicy = $polStmt->fetch(PDO::FETCH_ASSOC);
            if ($examPolicy) {
                if ($examPolicy['hien_dap_an'] === 'khong_hien') {
                    $allowSolutions = false;
                } elseif (
                    $examPolicy['hien_dap_an'] === 'sau_khi_dong'
                    && !empty($examPolicy['dong_luc'])
                    && strtotime((string)$examPolicy['dong_luc']) > time()
                ) {
                    $allowSolutions = false;
                }
            }
        }

        $answers = $repo->listAnswers($attemptId, $allowSolutions);
        $nowTs = time();
        $deadlineTs = !empty($attempt['han_nop_luc']) ? strtotime((string)$attempt['han_nop_luc']) : null;
        $remainingSeconds = ((string)$attempt['trang_thai'] === 'dang_lam' && $deadlineTs !== null)
            ? max(0, $deadlineTs - $nowTs)
            : 0;

        return [
            'attempt' => $attempt,
            'answers' => $answers,
            'serverNow' => gmdate('Y-m-d\TH:i:s.v\Z'),
            'remainingSeconds' => $remainingSeconds,
            'canShowSolutions' => $allowSolutions,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function saveAnswers(string $accountId, mixed $rawAttemptId, mixed $rawBody): array
    {
        $attemptId = AttemptValidator::assertAttemptId($rawAttemptId);
        $body = is_array($rawBody) ? $rawBody : [];
        $answersPayload = array_key_exists('answers', $body) ? $body['answers'] : $body;
        $answers = PracticeValidator::validateAnswerMap($answersPayload);

        $txResult = UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $attemptId, $answers): array {
            $stmt = $pdo->prepare(
                'SELECT ma_tai_khoan, ma_de, trang_thai, han_nop_luc, NOW() AS server_now
                 FROM bai_lam WHERE ma_bai_lam = :id FOR UPDATE'
            );
            $stmt->execute([':id' => $attemptId]);
            $attempt = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$attempt) {
                throw new NotFoundException('Không tìm thấy bài làm');
            }
            if ((string)$attempt['ma_tai_khoan'] !== $accountId) {
                throw new ForbiddenException('Không có quyền truy cập bài làm của tài khoản khác');
            }
            if ((string)$attempt['trang_thai'] !== 'dang_lam') {
                throw new BadRequestException('Bài làm đã nộp, không thể cập nhật câu trả lời');
            }

            $serverNowIso = DatabaseConnection::toIso8601((string)$attempt['server_now']) ?? gmdate('Y-m-d\TH:i:s.v\Z');
            $serverNowTs = strtotime($serverNowIso) ?: time();
            $deadlineTs = !empty($attempt['han_nop_luc']) ? strtotime((string)$attempt['han_nop_luc']) : null;

            if ($deadlineTs !== null && $deadlineTs <= $serverNowTs) {
                return [
                    'expired' => true,
                    'isExam' => !empty($attempt['ma_de']),
                ];
            }

            $practiceRepo = new PracticeRepository($pdo);
            $practiceRepo->saveDraftAnswers($attemptId, $answers);
            $savedAnswers = $practiceRepo->loadSavedAnswers($attemptId);
            $remainingSeconds = $deadlineTs !== null ? max(0, $deadlineTs - $serverNowTs) : null;

            return [
                'expired' => false,
                'ok' => true,
                'attemptId' => $attemptId,
                'savedCount' => count($answers),
                'savedAt' => $serverNowIso,
                'serverNow' => $serverNowIso,
                'remainingSeconds' => $remainingSeconds,
                'savedAnswers' => count($savedAnswers) > 0 ? $savedAnswers : new \stdClass(),
            ];
        });

        if (!empty($txResult['expired'])) {
            if (!empty($txResult['isExam'])) {
                (new ExamService())->finalizeExpiredExamAttempts(['accountId' => $accountId, 'attemptId' => $attemptId]);
            }
            throw new BadRequestException('Đã hết thời gian làm bài, hệ thống đã tự động khóa và nộp bài thi');
        }

        return $txResult;
    }

    /**
     * @return array<string, mixed>
     */
    public function submitAttempt(string $accountId, mixed $rawAttemptId, mixed $rawBody): array
    {
        $attemptId = AttemptValidator::assertAttemptId($rawAttemptId);
        $attempt = (new AttemptRepository(DatabaseConnection::getInstance()))->findById($attemptId);
        if ($attempt === null) {
            throw new NotFoundException('Không tìm thấy bài làm');
        }
        if ((string)$attempt['ma_tai_khoan'] !== $accountId) {
            throw new ForbiddenException('Không có quyền truy cập bài làm của tài khoản khác');
        }

        if (!empty($attempt['ma_de'])) {
            return (new ExamService())->submitAttempt($accountId, $attemptId, $rawBody);
        }
        return (new PracticeService())->submitSession($accountId, $attemptId, $rawBody);
    }
}
