<?php

declare(strict_types=1);

namespace Scholyx\Modules\Course\Services;

use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;
use Scholyx\Modules\Course\Repositories\CourseRepository;
use Scholyx\Modules\Course\Validators\CourseValidator;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Exceptions\NotFoundException;

final class CourseService
{
    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function listCatalog(array $query, ?string $accountId = null): array
    {
        $grade = CourseValidator::optionalGradeFilter($query['grade'] ?? null);
        $courseId = !empty($query['courseId']) ? CourseValidator::assertCourseId($query['courseId']) : null;
        $subjectId = CourseValidator::optionalSubjectId($query['subjectId'] ?? null);

        $repo = app(CourseRepository::class);
        return [
            'courses' => $repo->listCourses($grade),
            'subjects' => $repo->listSubjects($courseId),
            'topics' => $repo->listTopics($subjectId, $grade),
            'enrollments' => $accountId ? $repo->listEnrollmentsByAccount($accountId) : [],
        ];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function listCourses(mixed $rawGrade = null): array
    {
        $grade = CourseValidator::optionalGradeFilter($rawGrade);
        $items = app(CourseRepository::class)->listCourses($grade);
        return ['items' => $items];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function listSubjects(mixed $rawCourseId = null): array
    {
        $courseId = ($rawCourseId !== null && $rawCourseId !== '') ? CourseValidator::assertCourseId($rawCourseId) : null;
        $items = app(CourseRepository::class)->listSubjects($courseId);
        return ['items' => $items];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function listTopics(mixed $rawSubjectId = null, mixed $rawGrade = null): array
    {
        $subjectId = CourseValidator::optionalSubjectId($rawSubjectId);
        $grade = CourseValidator::optionalGradeFilter($rawGrade);
        $items = app(CourseRepository::class)->listTopics($subjectId, $grade);
        return ['items' => $items];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function listMyEnrollments(string $accountId): array
    {
        $items = app(CourseRepository::class)->listEnrollmentsByAccount($accountId);
        return ['items' => $items];
    }

    /**
     * @return array{ok: bool, enrollment: array<string, mixed>}
     */
    public function enroll(string $accountId, mixed $rawCourseId): array
    {
        $courseId = CourseValidator::assertCourseId($rawCourseId);

        return DB::connection('pgsql')->transaction(static function (Connection $connection) use ($accountId, $courseId): array {
            // Keep both writes on the transaction's PDO, including when nested.
            $pdo = $connection->getPdo();
            $repo = new CourseRepository($pdo);
            $course = $repo->findCourseById($courseId);
            if ($course === null || ($course['trang_thai'] ?? '') !== 'published') {
                throw new NotFoundException('Không tìm thấy khóa học hoặc khóa học chưa mở');
            }

            $enrollment = $repo->enrollCourse($accountId, $courseId);
            (new AuditLogRepository($pdo))->record($accountId, 'COURSE_ENROLLED', $courseId, [
                'enrollmentId' => $enrollment['ma_dang_ky'] ?? null,
            ]);

            return [
                'ok' => true,
                'enrollment' => $enrollment,
            ];
        });
    }
}
