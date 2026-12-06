<?php

declare(strict_types=1);

namespace Scholyx\Modules\PersonalizedLearning\Validators;

use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Validation\Guards;

final class PersonalizedLearningValidator
{
    private const VALID_ID = '/^[A-Za-z0-9_-]{1,120}$/';

    /**
     * @return array{
     *   grade: int,
     *   targetExamDate: string|null,
     *   dailyStudyMinutes: int,
     *   allowAiPersonalization: bool,
     *   subjectGoals: array<int, array{subjectId: string, targetScore: float, isGraduationSubject: bool, priority: int}>
     * }
     */
    public static function validateGenerateRoadmapInput(mixed $body): array
    {
        $b = is_array($body) ? $body : [];

        $grade = array_key_exists('grade', $b) ? (int)$b['grade'] : 12;
        if (!Guards::isGrade($grade)) {
            throw new BadRequestException('Khối lớp không hợp lệ');
        }

        $targetExamDate = isset($b['targetExamDate']) && is_string($b['targetExamDate']) && trim($b['targetExamDate']) !== ''
            ? trim($b['targetExamDate'])
            : null;
        if ($targetExamDate !== null && !Guards::isIsoDate($targetExamDate)) {
            throw new BadRequestException('Ngày thi mục tiêu không hợp lệ (YYYY-MM-DD)');
        }

        $dailyStudyMinutes = array_key_exists('dailyStudyMinutes', $b) ? (int)$b['dailyStudyMinutes'] : 60;
        if ($dailyStudyMinutes < 15 || $dailyStudyMinutes > 720) {
            throw new BadRequestException('Số phút học mỗi ngày phải từ 15 đến 720');
        }

        $allowAiPersonalization = ($b['allowAiPersonalization'] ?? true) !== false;

        $rawGoals = isset($b['subjectGoals']) && is_array($b['subjectGoals']) ? $b['subjectGoals'] : [];
        $subjectGoals = [];
        foreach ($rawGoals as $g) {
            if (!is_array($g)) {
                continue;
            }
            $subjectId = isset($g['subjectId']) && is_string($g['subjectId'])
                ? (\Scholyx\Modules\Course\Validators\CourseValidator::optionalSubjectId($g['subjectId']) ?? '')
                : '';
            if ($subjectId === '' || !preg_match(self::VALID_ID, $subjectId)) {
                continue;
            }
            $targetScore = isset($g['targetScore']) && is_numeric($g['targetScore']) ? (float)$g['targetScore'] : 8.0;
            if (!is_finite($targetScore) || $targetScore < 0.0 || $targetScore > 10.0) {
                throw new BadRequestException('Điểm mục tiêu môn học phải từ 0 đến 10');
            }
            $priorityNum = isset($g['priority']) ? (int)$g['priority'] : 2;
            $priority = ($priorityNum === 1 || $priorityNum === 3) ? $priorityNum : 2;

            $subjectGoals[] = [
                'subjectId' => $subjectId,
                'targetScore' => $targetScore,
                'isGraduationSubject' => ($g['isGraduationSubject'] ?? false) === true,
                'priority' => $priority,
            ];
        }

        return [
            'grade' => $grade,
            'targetExamDate' => $targetExamDate,
            'dailyStudyMinutes' => $dailyStudyMinutes,
            'allowAiPersonalization' => $allowAiPersonalization,
            'subjectGoals' => $subjectGoals,
        ];
    }

    public static function assertTaskId(mixed $raw): string
    {
        if (!is_string($raw) || !preg_match(self::VALID_ID, trim($raw))) {
            throw new BadRequestException('Mã nhiệm vụ học tập không hợp lệ');
        }
        return trim($raw);
    }
}
