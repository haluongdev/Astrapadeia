<?php

declare(strict_types=1);

namespace Scholyx\Modules\Lesson\Services;

use PDO;
use Scholyx\Modules\Course\Validators\CourseValidator;
use Scholyx\Modules\Lesson\Repositories\LessonRepository;
use Scholyx\Modules\Lesson\Validators\LessonValidator;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Validation\Guards;

final class LessonService
{
    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function listLessons(array $query, ?string $accountId = null): array
    {
        $subjectId = CourseValidator::optionalSubjectId($query['subjectId'] ?? null);
        $topicId = Guards::optionalString($query['topicId'] ?? null, 80);
        $grade = CourseValidator::optionalGradeFilter($query['grade'] ?? null);
        $search = Guards::optionalString($query['search'] ?? null, 120);

        $repo = new LessonRepository(DatabaseConnection::getInstance());
        $allowedAccessTiers = ['public'];
        if ($accountId !== null && $accountId !== '') {
            $allowedAccessTiers = ['public', 'free'];
            if ($repo->hasActiveVipEntitlement($accountId)) {
                $allowedAccessTiers[] = 'vip';
            }
        }

        $lessons = $repo->listPublished([
            'subjectId' => $subjectId,
            'topicId' => $topicId !== '' ? $topicId : null,
            'grade' => $grade,
            'search' => $search !== '' ? $search : null,
            'allowedAccessTiers' => $allowedAccessTiers,
        ]);
        $progress = ($accountId !== null && $accountId !== '') ? $repo->listProgressByAccount($accountId) : [];

        return [
            'items' => $lessons,
            'progress' => $progress,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function getLessonDetail(mixed $rawLessonId, ?string $accountId = null): array
    {
        $lessonId = LessonValidator::assertLessonId($rawLessonId);
        $repo = new LessonRepository(DatabaseConnection::getInstance());
        $lesson = $repo->findById($lessonId);

        if ($lesson === null || ($lesson['trang_thai'] ?? '') !== 'published') {
            throw new NotFoundException('Không tìm thấy bài giảng');
        }
        if (($lesson['muc_truy_cap'] ?? '') !== 'public' && !$accountId) {
            throw new ForbiddenException('Vui lòng đăng nhập để xem bài giảng này');
        }
        if (($lesson['muc_truy_cap'] ?? '') === 'vip') {
            if (!$accountId) {
                throw new ForbiddenException('Bài giảng này dành riêng cho thành viên VIP');
            }
            if (!$repo->hasActiveVipEntitlement($accountId)) {
                throw new ForbiddenException('Bài giảng này dành riêng cho thành viên VIP/PRE');
            }
        }

        $progressList = $accountId ? $repo->listProgressByAccount($accountId) : [];
        $progress = null;
        foreach ($progressList as $p) {
            if (($p['ma_bai_giang'] ?? '') === $lessonId) {
                $progress = $p;
                break;
            }
        }

        return [
            'lesson' => $lesson,
            'progress' => $progress,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function saveProgress(string $accountId, mixed $rawLessonId, mixed $rawBody): array
    {
        $lessonId = LessonValidator::assertLessonId($rawLessonId);
        $patch = LessonValidator::validateLessonProgressInput($rawBody);

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($accountId, $lessonId, $patch): array {
            $repo = new LessonRepository($pdo);
            $lesson = $repo->findById($lessonId);
            if ($lesson === null || ($lesson['trang_thai'] ?? '') !== 'published') {
                throw new NotFoundException('Không tìm thấy bài giảng');
            }
            if (($lesson['muc_truy_cap'] ?? '') === 'vip' && !$repo->hasActiveVipEntitlement($accountId)) {
                throw new ForbiddenException('Bài giảng này dành riêng cho thành viên VIP/PRE');
            }

            $progress = $repo->upsertProgress($accountId, $lessonId, $patch);
            return [
                'ok' => true,
                'progress' => $progress,
            ];
        });
    }

    /**
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function listMyProgress(string $accountId): array
    {
        $items = (new LessonRepository(DatabaseConnection::getInstance()))->listProgressByAccount($accountId);
        return ['items' => $items];
    }

    /**
     * @return array{lesson: array<string, mixed>|null}
     */
    public function getContinueLearning(string $accountId): array
    {
        $repo = new LessonRepository(DatabaseConnection::getInstance());
        $lesson = $repo->getContinueLearning($accountId);
        if ($lesson === null) {
            return ['lesson' => null];
        }
        if (($lesson['muc_truy_cap'] ?? '') === 'vip' && !$repo->hasActiveVipEntitlement($accountId)) {
            return ['lesson' => null];
        }
        return ['lesson' => $lesson];
    }
}
