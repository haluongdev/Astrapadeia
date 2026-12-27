<?php

declare(strict_types=1);

namespace Scholyx\Modules\Question\Services;

use Scholyx\Modules\Course\Validators\CourseValidator;
use Scholyx\Modules\Question\Repositories\QuestionRepository;
use Scholyx\Modules\Question\Validators\QuestionValidator;
use Scholyx\Shared\Validation\Guards;

final class QuestionService
{
    /**
     * @param array<string, mixed> $query
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function listQuestions(array $query, bool $canViewAnswers = false, bool $includeVip = false): array
    {
        $subjectId = CourseValidator::optionalSubjectId($query['subjectId'] ?? null);
        $topicId = Guards::optionalString($query['topicId'] ?? null, 80);
        $format = QuestionValidator::optionalQuestionFormat($query['format'] ?? null);
        $level = QuestionValidator::optionalQuestionLevel($query['level'] ?? null);
        $limit = QuestionValidator::parseQuestionLimit($query['limit'] ?? null, 30, 100);

        $repo = app(QuestionRepository::class);
        $rows = $repo->listPublished([
            'subjectId' => $subjectId,
            'topicId' => $topicId !== '' ? $topicId : null,
            'format' => $format,
            'level' => $level,
            'limit' => $limit,
            'includeVip' => $includeVip || $canViewAnswers,
        ]);

        $includeAnswers = isset($query['includeAnswers']) && (string)$query['includeAnswers'] === 'true';
        $items = ($canViewAnswers && $includeAnswers)
            ? $rows
            : array_map([QuestionRepository::class, 'sanitizeQuestionForAttempt'], $rows);

        return ['items' => $items];
    }

    /**
     * Trả danh sách câu hỏi trắc nghiệm `public` đã xuất bản cho Khách tham quan làm thử (tối đa 10 câu),
     * lược bỏ tuyệt đối đáp án chuẩn và lời giải, không bao giờ lộ câu `free`/`vip`/`draft`.
     *
     * @param array<string, mixed> $query
     * @return array{items: array<int, array<string, mixed>>, total: int}
     */
    public function listPublicTrialQuestions(array $query): array
    {
        $subjectId = CourseValidator::optionalSubjectId($query['subjectId'] ?? null);
        $limit = QuestionValidator::parseQuestionLimit($query['limit'] ?? 5, 5, 10);

        $repo = app(QuestionRepository::class);
        $rows = $repo->listPublicTrial($limit, $subjectId);
        $items = array_map([QuestionRepository::class, 'sanitizeQuestionForAttempt'], $rows);

        return [
            'items' => $items,
            'total' => count($items),
        ];
    }

    /**
     * Chấm điểm phía server CHỈ cho các câu hỏi thỏa đồng thời `published` + `public` + `nhieu_lua_chon`.
     * Mọi mã câu hỏi thuộc gói `free`/`vip`/`draft`/`archived` đều bị bỏ qua hoàn toàn để chống dò đáp án.
     *
     * @param array<string, mixed> $body
     * @return array{
     *   total: int,
     *   correctCount: int,
     *   items: array<int, array{
     *     questionId: string,
     *     isCorrect: bool,
     *     selectedOptionIndex: int|null,
     *     correctOptionIndex: int|null,
     *     explanation: string
     *   }>
     * }
     */
    public function gradePublicTrialAnswers(array $body): array
    {
        $rawAnswers = is_array($body['answers'] ?? null) ? $body['answers'] : [];
        $cleanAnswers = [];
        foreach ($rawAnswers as $qId => $val) {
            if (!is_string($qId) || trim($qId) === '' || count($cleanAnswers) >= 10) {
                continue;
            }
            $cleanId = trim($qId);
            if ($val === null || $val === '') {
                $cleanAnswers[$cleanId] = null;
            } elseif (is_numeric($val)) {
                $cleanAnswers[$cleanId] = (int)$val;
            }
        }

        if ($cleanAnswers === []) {
            return ['total' => 0, 'correctCount' => 0, 'items' => []];
        }

        $repo = app(QuestionRepository::class);
        $publicRows = $repo->findPublicTrialByIds(array_keys($cleanAnswers));
        $rowMap = [];
        foreach ($publicRows as $row) {
            $rowMap[(string)$row['ma_cau_hoi']] = $row;
        }

        $items = [];
        $correctCount = 0;
        foreach ($cleanAnswers as $qId => $selectedIdx) {
            if (!isset($rowMap[$qId])) {
                continue;
            }
            $row = $rowMap[$qId];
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

            $isCorrect = $selectedIdx !== null && $correctIdx !== null && $selectedIdx === $correctIdx;
            if ($isCorrect) {
                $correctCount += 1;
            }

            $items[] = [
                'questionId' => $qId,
                'isCorrect' => $isCorrect,
                'selectedOptionIndex' => $selectedIdx,
                'correctOptionIndex' => $correctIdx,
                'explanation' => (string)($row['loi_giai'] ?? ''),
            ];
        }

        return [
            'total' => count($items),
            'correctCount' => $correctCount,
            'items' => $items,
        ];
    }
}
