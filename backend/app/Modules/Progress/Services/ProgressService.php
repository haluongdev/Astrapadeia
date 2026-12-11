<?php

declare(strict_types=1);

namespace Scholyx\Modules\Progress\Services;

use Scholyx\Modules\Course\Validators\CourseValidator;
use Scholyx\Modules\Progress\Repositories\ProgressRepository;
use Scholyx\Shared\Database\DatabaseConnection;

final class ProgressService
{
    public function recordActivity(string $accountId, string $type, int $durationSeconds): void
    {
        $pdo = DatabaseConnection::getInstance();
        $stmt = $pdo->prepare(
            'INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, thoi_luong_giay)
             VALUES (:acc_id, :type, :duration)'
        );
        $stmt->execute([
            ':acc_id' => $accountId,
            ':type' => $type,
            ':duration' => $durationSeconds,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function getDashboard(string $accountId, mixed $rawSubjectId = null): array
    {
        $subjectId = CourseValidator::optionalSubjectId($rawSubjectId);
        $repo = new ProgressRepository(DatabaseConnection::getInstance());

        $overview = $repo->getOverview($accountId);
        $topics = $repo->computeTopicMastery($accountId, $subjectId);

        $weakTopics = array_values(array_filter(
            $topics,
            static fn(array $t): bool => $t['cap_do'] === 'yeu' || ($t['la_trong_tam'] && (float)$t['mastery_ratio'] < 0.6)
        ));

        return [
            'overview' => $overview,
            'topics' => $topics,
            'weakTopics' => $weakTopics,
        ];
    }
}
