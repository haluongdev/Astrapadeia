<?php

declare(strict_types=1);

namespace Scholyx\Modules\Question\Services;

use Scholyx\Modules\Course\Validators\CourseValidator;
use Scholyx\Modules\Question\Repositories\QuestionRepository;
use Scholyx\Modules\Question\Validators\QuestionValidator;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Validation\Guards;

final class QuestionService
{
    /**
     * @param array<string, mixed> $query
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function listQuestions(array $query, bool $canViewAnswers = false): array
    {
        $subjectId = CourseValidator::optionalSubjectId($query['subjectId'] ?? null);
        $topicId = Guards::optionalString($query['topicId'] ?? null, 80);
        $format = QuestionValidator::optionalQuestionFormat($query['format'] ?? null);
        $level = QuestionValidator::optionalQuestionLevel($query['level'] ?? null);
        $limit = QuestionValidator::parseQuestionLimit($query['limit'] ?? null, 30, 100);

        $repo = new QuestionRepository(DatabaseConnection::getInstance());
        $rows = $repo->listPublished([
            'subjectId' => $subjectId,
            'topicId' => $topicId !== '' ? $topicId : null,
            'format' => $format,
            'level' => $level,
            'limit' => $limit,
        ]);

        $includeAnswers = isset($query['includeAnswers']) && (string)$query['includeAnswers'] === 'true';
        $items = ($canViewAnswers && $includeAnswers)
            ? $rows
            : array_map([QuestionRepository::class, 'sanitizeQuestionForAttempt'], $rows);

        return ['items' => $items];
    }
}
