<?php

declare(strict_types=1);

namespace Scholyx\Modules\Analytics\Services;

use Scholyx\Modules\Analytics\Repositories\AnalyticsRepository;
use Scholyx\Modules\Course\Validators\CourseValidator;
use Scholyx\Modules\Progress\Repositories\ProgressRepository;
use Scholyx\Shared\Database\DatabaseConnection;

final class AnalyticsService
{
    /**
     * @return array<string, mixed>
     */
    public function getStudentAnalytics(string $accountId, mixed $rawSubjectId = null): array
    {
        $subjectId = CourseValidator::optionalSubjectId($rawSubjectId);
        $pdo = DatabaseConnection::getInstance();
        $analyticsRepo = new AnalyticsRepository($pdo);
        $progressRepo = new ProgressRepository($pdo);

        $timeline = $analyticsRepo->getScoreTimeline($accountId, $subjectId);
        $cognitiveBreakdown = $analyticsRepo->getCognitiveLevelBreakdown($accountId, $subjectId);
        $topicMastery = $progressRepo->computeTopicMastery($accountId, $subjectId);

        $weakTopics = array_values(array_filter(
            $topicMastery,
            static fn(array $t): bool => $t['cap_do'] === 'yeu' || ($t['la_trong_tam'] && (float)$t['mastery_ratio'] < 0.65)
        ));
        usort($weakTopics, static fn(array $a, array $b): int => (float)$a['mastery_ratio'] <=> (float)$b['mastery_ratio']);

        return [
            'timeline' => $timeline,
            'cognitiveBreakdown' => $cognitiveBreakdown,
            'topicMastery' => $topicMastery,
            'weakTopics' => $weakTopics,
        ];
    }
}
