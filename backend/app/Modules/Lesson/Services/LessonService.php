<?php

declare(strict_types=1);

namespace Scholyx\Modules\Lesson\Services;

use PDO;
use Illuminate\Support\Facades\DB;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Modules\Curriculum\Services\CurriculumService;
use Scholyx\Modules\Cms\Repositories\AssetRepository;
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
    public static function isLessonHierarchyPublished(?array $lesson): bool
    {
        if ($lesson === null || (string)($lesson['trang_thai'] ?? '') !== 'published') {
            return false;
        }
        if (isset($lesson['topic_status']) && (string)$lesson['topic_status'] !== 'published') {
            return false;
        }
        if (isset($lesson['subject_status']) && (string)$lesson['subject_status'] !== 'published') {
            return false;
        }
        if (isset($lesson['course_status']) && $lesson['course_status'] !== null && (string)$lesson['course_status'] !== 'published') {
            return false;
        }
        return true;
    }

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

        $pdo = DatabaseConnection::getInstance();
        $repo = new LessonRepository($pdo);
        $allowedAccessTiers = ['public'];
        $canViewPublished = false;
        if ($accountId !== null && $accountId !== '') {
            $accountRepo = new AccountRepository($pdo);
            $canViewPublished = $accountRepo->hasPermission($accountId, 'content.published.view')
                || $accountRepo->hasPermission($accountId, 'cms.lessons');
            if ($canViewPublished) {
                $allowedAccessTiers = ['public', 'free'];
                if ($repo->hasActiveVipEntitlement($accountId)) {
                    $allowedAccessTiers[] = 'vip';
                }
            }
        }

        // Trả đầy đủ danh mục bài giảng đã xuất bản (kèm cờ `is_locked`), lược bỏ toàn bộ nội dung/tài nguyên nhạy cảm của bài bị khóa
        $lessons = $repo->listPublished([
            'subjectId' => $subjectId,
            'topicId' => $topicId !== '' ? $topicId : null,
            'grade' => $grade,
            'search' => $search !== '' ? $search : null,
        ]);

        $unlockedLessons = [];
        foreach ($lessons as $lessonRow) {
            $tier = (string)($lessonRow['muc_truy_cap'] ?? 'free');
            if (in_array($tier, $allowedAccessTiers, true)) {
                $unlockedLessons[] = $lessonRow;
            }
        }
        $videoMetaByLesson = AssetRepository::primaryPublicYoutubeMetadataByLessons($unlockedLessons);

        foreach ($lessons as &$lessonRow) {
            $tier = (string)($lessonRow['muc_truy_cap'] ?? 'free');
            $isLocked = !in_array($tier, $allowedAccessTiers, true);
            $lessonRow['is_locked'] = $isLocked;

            if ($isLocked) {
                // Chống rò rỉ nội dung, link video, tài liệu đính kèm và KeyPoints của bài bị khóa
                $lessonRow['noi_dung'] = '';
                $lessonRow['video_url'] = null;
                $lessonRow['tep_dinh_kem'] = [];
                $lessonRow['key_formulas'] = [];
                unset($lessonRow['cms_published_key_points'], $lessonRow['assets'], $lessonRow['published_key_points']);
            } else {
                $lid = (string)($lessonRow['ma_bai_giang'] ?? '');
                if ($lid !== '' && isset($videoMetaByLesson[$lid])) {
                    $lessonRow = array_merge($lessonRow, $videoMetaByLesson[$lid]);
                }
                $rawKp = $lessonRow['cms_published_key_points'] ?? null;
                $decodedKp = is_array($rawKp)
                    ? $rawKp
                    : (is_string($rawKp) && trim($rawKp) !== '' ? DatabaseConnection::decodeJson($rawKp, []) : []);
                if (is_array($decodedKp) && $decodedKp !== []) {
                    $lessonRow['published_key_points'] = array_values($decodedKp);
                    $lessonRow['key_formulas'] = self::extractKeyFormulas($lessonRow['published_key_points']);
                } else {
                    $lessonRow['key_formulas'] = [];
                }
                unset($lessonRow['cms_published_key_points']);
            }
        }
        unset($lessonRow);

        $progress = ($accountId !== null && $accountId !== '' && $canViewPublished) ? $repo->listProgressByAccount($accountId) : [];

        return [
            'items' => $lessons,
            'progress' => $progress,
        ];
    }

    /**
     * Validates lesson visibility using Astrapadeia's existing student/free/VIP access rules.
     *
     * @return array<string, mixed>
     */
    public function requireVisibleLesson(mixed $rawLessonId, ?string $accountId = null): array
    {
        $lessonId = LessonValidator::assertLessonId($rawLessonId);
        $pdo = DatabaseConnection::getInstance();
        $repo = new LessonRepository($pdo);
        $lesson = $repo->findById($lessonId);

        if (!self::isLessonHierarchyPublished($lesson)) {
            throw new NotFoundException('Không tìm thấy bài giảng');
        }
        $tier = (string)($lesson['muc_truy_cap'] ?? 'free');
        if ($tier !== 'public' && !$accountId) {
            throw new ForbiddenException('Vui lòng đăng nhập để xem bài giảng này');
        }
        if ($tier !== 'public' && $accountId) {
            $accountRepo = new AccountRepository($pdo);
            if (
                !$accountRepo->hasPermission($accountId, 'content.published.view')
                && !$accountRepo->hasPermission($accountId, 'cms.lessons')
            ) {
                throw new ForbiddenException(
                    'Tài khoản của bạn hiện không có quyền xem học liệu đã xuất bản (content.published.view).',
                    'FORBIDDEN'
                );
            }
        }
        if ($tier === 'vip') {
            if (!$accountId) {
                throw new ForbiddenException('Bài giảng này dành riêng cho thành viên VIP');
            }
            if (!$repo->hasActiveVipEntitlement($accountId)) {
                throw new ForbiddenException('Bài giảng này dành riêng cho thành viên VIP/PRE');
            }
        }

        unset($lesson['topic_status'], $lesson['subject_status'], $lesson['course_status']);
        return $lesson;
    }

    /**
     * @return array<string, mixed>
     */
    public function getLessonDetail(mixed $rawLessonId, ?string $accountId = null, bool $includeAssets = false, bool $includeKeyPoints = false): array
    {
        $db = DB::connection('pgsql');
        if ($db->transactionLevel() > 0) {
            return $this->readLessonDetail($rawLessonId, $accountId, $includeAssets, $includeKeyPoints);
        }
        return $db->transaction(function () use ($db, $rawLessonId, $accountId, $includeAssets, $includeKeyPoints): array {
            $db->statement('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
            return $this->readLessonDetail($rawLessonId, $accountId, $includeAssets, $includeKeyPoints);
        });
    }

    private function readLessonDetail(mixed $rawLessonId, ?string $accountId, bool $includeAssets, bool $includeKeyPoints): array
    {
        $lesson = $this->requireVisibleLesson($rawLessonId, $accountId);
        $lessonId = (string) $lesson['ma_bai_giang'];
        $repo = new LessonRepository(DatabaseConnection::getInstance());

        // Lesson resources come exclusively from `cms_assets` + `bai_giang_tai_nguyen` (and published `chu_de_tai_nguyen`).
        // Authenticated users with `content.published.view` and Guests on strictly `published` + `public` lessons receive linked assets.
        if (
            ($includeAssets && $accountId)
            || (!$accountId && ($lesson['muc_truy_cap'] ?? '') === 'public')
        ) {
            $assets = AssetRepository::lessonLinks($lessonId, (string) $lesson['ma_chu_de']);
            $lesson['assets'] = $assets;
            $lesson = array_merge($lesson, AssetRepository::primaryVideoMetadata($assets));
        } elseif (($lesson['muc_truy_cap'] ?? '') === 'public') {
            $publicMeta = AssetRepository::primaryPublicYoutubeMetadataByLessons([$lesson])[$lessonId] ?? null;
            if ($publicMeta !== null) {
                $lesson = array_merge($lesson, $publicMeta);
            }
        }

        $curriculum = new CurriculumService();
        $projectedKeyPoints = $includeKeyPoints ? $curriculum->projectedKeyPoints($lessonId) : null;
        if ($includeKeyPoints) {
            $lesson['published_key_points'] = $projectedKeyPoints;
        }
        $keyPointItems = $projectedKeyPoints !== null
            ? $projectedKeyPoints
            : ($curriculum->getLessonKeyPoints($lessonId, $accountId)['items'] ?? []);
        $lesson['key_formulas'] = self::extractKeyFormulas($keyPointItems);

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
            if (!self::isLessonHierarchyPublished($lesson)) {
                throw new NotFoundException('Không tìm thấy bài giảng');
            }
            if (($lesson['muc_truy_cap'] ?? '') === 'vip' && !$repo->hasActiveVipEntitlement($accountId)) {
                throw new ForbiddenException('Bài giảng này dành riêng cho thành viên VIP/PRE');
            }

            $canonicalLessonId = (string)$lesson['ma_bai_giang'];
            $progress = $repo->upsertProgress($accountId, $canonicalLessonId, $patch);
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
        $lid = (string) ($lesson['ma_bai_giang'] ?? '');
        $videoMeta = $lid !== '' ? (AssetRepository::primaryPublicYoutubeMetadataByLessons([$lesson])[$lid] ?? null) : null;
        if ($videoMeta !== null) {
            $lesson = array_merge($lesson, $videoMeta);
        }
        return ['lesson' => $lesson];
    }

    /**
     * @param array<int, mixed> $keyPoints
     * @return list<string>
     */
    private static function extractKeyFormulas(array $keyPoints): array
    {
        $formulas = [];
        foreach ($keyPoints as $point) {
            if (!is_array($point) || empty($point['formulas']) || !is_array($point['formulas'])) {
                continue;
            }
            foreach ($point['formulas'] as $formula) {
                $trimmed = trim((string) $formula);
                if ($trimmed !== '') {
                    $formulas[] = $trimmed;
                }
            }
        }
        return array_values(array_unique($formulas));
    }
}
