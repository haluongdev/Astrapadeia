<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PDO;
use Scholyx\Modules\AI\Services\LessonRagSyncService;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\UnitOfWork;

/**
 * ScheduledPublishService — Tự động xuất bản bài giảng (`cms_lesson_revisions` / `bai_giang`)
 * và đề thi (`de_thi`) đã đến thời điểm `scheduled_publish_at <= NOW()`.
 *
 * Nguyên tắc an toàn:
 * - Luôn chọn UUID hợp lệ cho `$actorId` từ `updated_by` / `created_by` (hoặc `null`) để không bao giờ
 *   lỗi khóa ngoại `accounts(id)` khi chạy nền qua Artisan Scheduler.
 * - Mỗi bản ghi xử lý trong transaction riêng kèm advisory lock để đảm bảo idempotent và cô lập lỗi.
 * - Kích hoạt `LessonRagSyncService::syncLesson()` & ghi `audit_logs` đầy đủ cho mọi lượt xuất bản.
 */
final class ScheduledPublishService
{
    /**
     * @return array{
     *   dryRun: bool,
     *   publishedLessonRevisions: list<string>,
     *   publishedStandaloneLessons: list<string>,
     *   publishedExams: list<string>,
     *   pausedActorLocked: list<array{type: string, id: string, actorId: string, actorStatus: string}>,
     *   pausedActorUnauthorized: list<array{type: string, id: string, actorId: string, requiredPermission: string}>,
     *   failed: list<array{type: string, id: string, reason: string}>
     * }
     */
    public function publishDue(bool $dryRun = false): array
    {
        $db = DB::connection('pgsql');
        $accountRepo = new AccountRepository($db->getPdo());
        $summary = [
            'dryRun' => $dryRun,
            'publishedLessonRevisions' => [],
            'publishedStandaloneLessons' => [],
            'publishedExams' => [],
            'pausedActorLocked' => [],
            'pausedActorUnauthorized' => [],
            'failed' => [],
        ];

        // 1. Các revision bài giảng đang ở trạng thái `scheduled` đã đến hạn
        $dueRevisions = $db->table('cms_lesson_revisions')
            ->where('state', 'scheduled')
            ->whereNotNull('scheduled_publish_at')
            ->where('scheduled_publish_at', '<=', $db->raw('NOW()'))
            ->orderBy('scheduled_publish_at')
            ->get(['id', 'lesson_id', 'version', 'updated_by', 'created_by']);

        $revisionService = new LessonRevisionService();
        foreach ($dueRevisions as $rev) {
            $lessonId = (string) $rev->lesson_id;
            $actor = self::resolveSafeActor($rev->updated_by ?? null, $rev->created_by ?? null);
            $actorStatus = self::resolveActorAccountStatus($db, $actor);
            if ($actor !== null && $actorStatus !== null && $actorStatus !== 'active') {
                if (!$dryRun) {
                    $this->pauseScheduledRevisionForLockedActor((string) $rev->id, $lessonId, $actor, $actorStatus);
                }
                $summary['pausedActorLocked'][] = [
                    'type' => 'lesson_revision',
                    'id' => $lessonId,
                    'actorId' => $actor,
                    'actorStatus' => $actorStatus,
                ];
                continue;
            }
            if ($actor !== null && !$accountRepo->hasPermission($actor, 'cms.lessons')) {
                if (!$dryRun) {
                    $this->pauseScheduledRevisionForUnauthorizedActor((string) $rev->id, $lessonId, $actor, 'cms.lessons');
                }
                $summary['pausedActorUnauthorized'][] = [
                    'type' => 'lesson_revision',
                    'id' => $lessonId,
                    'actorId' => $actor,
                    'requiredPermission' => 'cms.lessons',
                ];
                continue;
            }
            if ($dryRun) {
                $summary['publishedLessonRevisions'][] = $lessonId;
                continue;
            }
            try {
                $revisionService->run('publish', $lessonId, $actor, [
                    'draftId' => (string) $rev->id,
                    'expectedVersion' => (int) $rev->version,
                    '_scheduledRun' => true,
                ]);
                $summary['publishedLessonRevisions'][] = $lessonId;
            } catch (\Throwable $e) {
                $reason = $e->getMessage();
                $summary['failed'][] = [
                    'type' => 'lesson_revision',
                    'id' => $lessonId,
                    'reason' => $reason,
                ];
                $this->revertFailedScheduledRevision((string) $rev->id, $lessonId, $actor, $reason);
            }
        }

        // 2. Các bài giảng độc lập (`bai_giang.trang_thai = 'scheduled'`) không có open revision
        $dueLessons = $db->table('bai_giang as b')
            ->where('b.trang_thai', 'scheduled')
            ->whereNotNull('b.scheduled_publish_at')
            ->where('b.scheduled_publish_at', '<=', $db->raw('NOW()'))
            ->whereNotExists(static function ($sub): void {
                $sub->selectRaw('1')
                    ->from('cms_lesson_revisions as r')
                    ->whereColumn('r.lesson_id', 'b.ma_bai_giang')
                    ->whereIn('r.state', LessonRevisionService::WORKING_STATES);
            })
            ->orderBy('b.scheduled_publish_at')
            ->get(['b.ma_bai_giang', 'b.updated_by', 'b.created_by']);

        foreach ($dueLessons as $lesson) {
            $lessonId = (string) $lesson->ma_bai_giang;
            $actor = self::resolveSafeActor($lesson->updated_by ?? null, $lesson->created_by ?? null);
            $actorStatus = self::resolveActorAccountStatus($db, $actor);
            if ($actor !== null && $actorStatus !== null && $actorStatus !== 'active') {
                if (!$dryRun) {
                    $this->pauseScheduledStandaloneLessonForLockedActor($lessonId, $actor, $actorStatus);
                }
                $summary['pausedActorLocked'][] = [
                    'type' => 'lesson',
                    'id' => $lessonId,
                    'actorId' => $actor,
                    'actorStatus' => $actorStatus,
                ];
                continue;
            }
            if ($actor !== null && !$accountRepo->hasPermission($actor, 'cms.lessons')) {
                if (!$dryRun) {
                    $this->pauseScheduledStandaloneLessonForUnauthorizedActor($lessonId, $actor, 'cms.lessons');
                }
                $summary['pausedActorUnauthorized'][] = [
                    'type' => 'lesson',
                    'id' => $lessonId,
                    'actorId' => $actor,
                    'requiredPermission' => 'cms.lessons',
                ];
                continue;
            }
            if ($dryRun) {
                $summary['publishedStandaloneLessons'][] = $lessonId;
                continue;
            }
            try {
                $didPublish = UnitOfWork::withTransaction(static function (PDO $pdo) use ($db, $lessonId, $actor): bool {
                    UnitOfWork::acquireAdvisoryLock($pdo, 20261208, UnitOfWork::hashStringToInt($lessonId));
                    $row = $db->table('bai_giang')->where('ma_bai_giang', $lessonId)->lockForUpdate()->first();
                    if (
                        !$row
                        || (string) $row->trang_thai !== 'scheduled'
                        || $row->scheduled_publish_at === null
                        || strtotime((string) $row->scheduled_publish_at) > time()
                    ) {
                        return false;
                    }
                    $hasAssets = $db->table('bai_giang_tai_nguyen')->where('bai_giang_id', $lessonId)->exists();
                    if (trim((string) ($row->noi_dung ?? '')) === '' && !$hasAssets) {
                        $db->table('bai_giang')->where('ma_bai_giang', $lessonId)->update([
                            'trang_thai' => 'in_review',
                            'scheduled_publish_at' => null,
                            'phien_ban' => DB::raw('phien_ban + 1'),
                            'updated_at' => now(),
                        ]);
                        (new AuditLogRepository($pdo))->record($actor, 'CMS_SCHEDULED_PUBLISH_FAILED', $lessonId, [
                            'type' => 'lesson',
                            'reason' => 'Bài giảng chưa có nội dung hoặc tài nguyên để tự động xuất bản.',
                        ]);
                        throw new \RuntimeException('Bài giảng chưa có nội dung hoặc tài nguyên để tự động xuất bản.');
                    }
                    $db->table('bai_giang')->where('ma_bai_giang', $lessonId)->update([
                        'trang_thai' => 'published',
                        'scheduled_publish_at' => null,
                        'phien_ban' => DB::raw('phien_ban + 1'),
                        'updated_at' => now(),
                    ]);
                    (new AuditLogRepository($pdo))->record($actor, 'CMS_SCHEDULED_PUBLISH_LESSON', $lessonId, [
                        'mode' => 'standalone',
                        'publishedVersion' => (int) $row->phien_ban + 1,
                    ]);
                    return true;
                });

                if ($didPublish) {
                    $summary['publishedStandaloneLessons'][] = $lessonId;
                    try {
                        (new LessonRagSyncService())->syncLesson($lessonId, $actor, triggerIndexing: true);
                    } catch (\Throwable) {
                        // Non-fatal: RAG sync không chặn quá trình xuất bản
                    }
                }
            } catch (\Throwable $e) {
                $summary['failed'][] = [
                    'type' => 'lesson',
                    'id' => $lessonId,
                    'reason' => $e->getMessage(),
                ];
            }
        }

        // 3. Các đề thi (`de_thi.trang_thai = 'scheduled'`) đã đến hạn
        $dueExams = $db->table('de_thi')
            ->where('trang_thai', 'scheduled')
            ->whereNotNull('scheduled_publish_at')
            ->where('scheduled_publish_at', '<=', $db->raw('NOW()'))
            ->orderBy('scheduled_publish_at')
            ->get(['ma_de', 'muc_truy_cap', 'updated_by', 'created_by']);

        $examService = new QtndExamService(new QuestionBankService());
        foreach ($dueExams as $exam) {
            $examId = (string) $exam->ma_de;
            $actor = self::resolveSafeActor($exam->updated_by ?? null, $exam->created_by ?? null);
            $actorStatus = self::resolveActorAccountStatus($db, $actor);
            if ($actor !== null && $actorStatus !== null && $actorStatus !== 'active') {
                if (!$dryRun) {
                    $this->pauseScheduledExamForLockedActor($examId, $actor, $actorStatus);
                }
                $summary['pausedActorLocked'][] = [
                    'type' => 'exam',
                    'id' => $examId,
                    'actorId' => $actor,
                    'actorStatus' => $actorStatus,
                ];
                continue;
            }
            if ($actor !== null && !$accountRepo->hasPermission($actor, 'cms.questions')) {
                if (!$dryRun) {
                    $this->pauseScheduledExamForUnauthorizedActor($examId, $actor, 'cms.questions');
                }
                $summary['pausedActorUnauthorized'][] = [
                    'type' => 'exam',
                    'id' => $examId,
                    'actorId' => $actor,
                    'requiredPermission' => 'cms.questions',
                ];
                continue;
            }
            if ($dryRun) {
                $summary['publishedExams'][] = $examId;
                continue;
            }
            try {
                $statusOutcome = UnitOfWork::withTransaction(static function (PDO $pdo) use ($db, $examService, $examId, $actor): array {
                    UnitOfWork::acquireAdvisoryLock($pdo, 20261222, UnitOfWork::hashStringToInt($examId));
                    $row = $db->table('de_thi')->where('ma_de', $examId)->lockForUpdate()->first();
                    if (
                        !$row
                        || (string) $row->trang_thai !== 'scheduled'
                        || $row->scheduled_publish_at === null
                        || strtotime((string) $row->scheduled_publish_at) > time()
                    ) {
                        return ['status' => 'skipped'];
                    }

                    $issues = $examService->evaluateIntegrityForScheduledPublish($examId, (string) $row->muc_truy_cap);
                    if ($issues !== []) {
                        $reason = implode(' ', $issues);
                        $db->table('de_thi')->where('ma_de', $examId)->update([
                            'trang_thai' => 'in_review',
                            'scheduled_publish_at' => null,
                            'phien_ban' => (int) $row->phien_ban + 1,
                            'updated_at' => $db->raw('NOW()'),
                        ]);
                        (new AuditLogRepository($pdo))->record($actor, 'CMS_SCHEDULED_PUBLISH_FAILED', $examId, [
                            'type' => 'exam',
                            'issues' => $issues,
                        ]);
                        return ['status' => 'failed', 'reason' => $reason];
                    }

                    $db->table('de_thi')->where('ma_de', $examId)->update([
                        'trang_thai' => 'published',
                        'scheduled_publish_at' => null,
                        'phien_ban' => (int) $row->phien_ban + 1,
                        'updated_at' => $db->raw('NOW()'),
                    ]);
                    (new AuditLogRepository($pdo))->record($actor, 'CMS_SCHEDULED_PUBLISH_EXAM', $examId, [
                        'publishedVersion' => (int) $row->phien_ban + 1,
                    ]);
                    return ['status' => 'published'];
                });

                if ($statusOutcome['status'] === 'published') {
                    $summary['publishedExams'][] = $examId;
                } elseif ($statusOutcome['status'] === 'failed') {
                    $summary['failed'][] = [
                        'type' => 'exam',
                        'id' => $examId,
                        'reason' => (string) ($statusOutcome['reason'] ?? 'Đề thi không đạt điều kiện toàn vẹn.'),
                    ];
                }
            } catch (\Throwable $e) {
                $summary['failed'][] = [
                    'type' => 'exam',
                    'id' => $examId,
                    'reason' => $e->getMessage(),
                ];
            }
        }

        return $summary;
    }

    private function pauseScheduledRevisionForLockedActor(string $revisionId, string $lessonId, string $actorId, string $actorStatus): void
    {
        try {
            UnitOfWork::withTransaction(static function (PDO $pdo) use ($revisionId, $lessonId, $actorId, $actorStatus): void {
                UnitOfWork::acquireAdvisoryLock($pdo, 20261208, UnitOfWork::hashStringToInt($lessonId));
                DB::connection('pgsql')->table('cms_lesson_revisions')
                    ->where('id', $revisionId)
                    ->where('state', 'scheduled')
                    ->update([
                        'state' => 'in_review',
                        'scheduled_publish_at' => null,
                        'version' => DB::raw('version + 1'),
                        'updated_at' => now(),
                    ]);
                (new AuditLogRepository($pdo))->record($actorId, 'CMS_SCHEDULED_PUBLISH_PAUSED_ACTOR_LOCKED', $lessonId, [
                    'type' => 'lesson_revision',
                    'revisionId' => $revisionId,
                    'lockedActorId' => $actorId,
                    'actorStatus' => $actorStatus,
                    'reason' => 'Tài khoản lên lịch không còn hoạt động; tạm dừng xuất bản về trạng thái Chờ duyệt (in_review) để QTND khác kiểm tra.',
                ]);
            });
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private function pauseScheduledStandaloneLessonForLockedActor(string $lessonId, string $actorId, string $actorStatus): void
    {
        try {
            UnitOfWork::withTransaction(static function (PDO $pdo) use ($lessonId, $actorId, $actorStatus): void {
                UnitOfWork::acquireAdvisoryLock($pdo, 20261208, UnitOfWork::hashStringToInt($lessonId));
                DB::connection('pgsql')->table('bai_giang')
                    ->where('ma_bai_giang', $lessonId)
                    ->where('trang_thai', 'scheduled')
                    ->update([
                        'trang_thai' => 'in_review',
                        'scheduled_publish_at' => null,
                        'phien_ban' => DB::raw('phien_ban + 1'),
                        'updated_at' => now(),
                    ]);
                (new AuditLogRepository($pdo))->record($actorId, 'CMS_SCHEDULED_PUBLISH_PAUSED_ACTOR_LOCKED', $lessonId, [
                    'type' => 'lesson',
                    'lockedActorId' => $actorId,
                    'actorStatus' => $actorStatus,
                    'reason' => 'Tài khoản lên lịch không còn hoạt động; tạm dừng xuất bản về trạng thái Chờ duyệt (in_review) để QTND khác kiểm tra.',
                ]);
            });
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private function pauseScheduledExamForLockedActor(string $examId, string $actorId, string $actorStatus): void
    {
        try {
            UnitOfWork::withTransaction(static function (PDO $pdo) use ($examId, $actorId, $actorStatus): void {
                UnitOfWork::acquireAdvisoryLock($pdo, 20261222, UnitOfWork::hashStringToInt($examId));
                DB::connection('pgsql')->table('de_thi')
                    ->where('ma_de', $examId)
                    ->where('trang_thai', 'scheduled')
                    ->update([
                        'trang_thai' => 'in_review',
                        'scheduled_publish_at' => null,
                        'phien_ban' => DB::raw('phien_ban + 1'),
                        'updated_at' => DB::raw('NOW()'),
                    ]);
                (new AuditLogRepository($pdo))->record($actorId, 'CMS_SCHEDULED_PUBLISH_PAUSED_ACTOR_LOCKED', $examId, [
                    'type' => 'exam',
                    'lockedActorId' => $actorId,
                    'actorStatus' => $actorStatus,
                    'reason' => 'Tài khoản lên lịch không còn hoạt động; tạm dừng xuất bản về trạng thái Chờ duyệt (in_review) để QTND khác kiểm tra.',
                ]);
            });
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private function pauseScheduledRevisionForUnauthorizedActor(string $revisionId, string $lessonId, string $actorId, string $requiredPermission): void
    {
        try {
            UnitOfWork::withTransaction(static function (PDO $pdo) use ($revisionId, $lessonId, $actorId, $requiredPermission): void {
                UnitOfWork::acquireAdvisoryLock($pdo, 20261208, UnitOfWork::hashStringToInt($lessonId));
                DB::connection('pgsql')->table('cms_lesson_revisions')
                    ->where('id', $revisionId)
                    ->where('state', 'scheduled')
                    ->update([
                        'state' => 'in_review',
                        'scheduled_publish_at' => null,
                        'version' => DB::raw('version + 1'),
                        'updated_at' => now(),
                    ]);
                (new AuditLogRepository($pdo))->record($actorId, 'CMS_SCHEDULED_PUBLISH_PAUSED_ACTOR_UNAUTHORIZED', $lessonId, [
                    'type' => 'lesson_revision',
                    'revisionId' => $revisionId,
                    'unauthorizedActorId' => $actorId,
                    'requiredPermission' => $requiredPermission,
                    'reason' => "Tài khoản lên lịch không còn quyền biên tập ({$requiredPermission}); tạm dừng xuất bản về trạng thái Chờ duyệt (in_review) để QTND khác tiếp quản.",
                ]);
            });
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private function pauseScheduledStandaloneLessonForUnauthorizedActor(string $lessonId, string $actorId, string $requiredPermission): void
    {
        try {
            UnitOfWork::withTransaction(static function (PDO $pdo) use ($lessonId, $actorId, $requiredPermission): void {
                UnitOfWork::acquireAdvisoryLock($pdo, 20261208, UnitOfWork::hashStringToInt($lessonId));
                DB::connection('pgsql')->table('bai_giang')
                    ->where('ma_bai_giang', $lessonId)
                    ->where('trang_thai', 'scheduled')
                    ->update([
                        'trang_thai' => 'in_review',
                        'scheduled_publish_at' => null,
                        'phien_ban' => DB::raw('phien_ban + 1'),
                        'updated_at' => now(),
                    ]);
                (new AuditLogRepository($pdo))->record($actorId, 'CMS_SCHEDULED_PUBLISH_PAUSED_ACTOR_UNAUTHORIZED', $lessonId, [
                    'type' => 'lesson',
                    'unauthorizedActorId' => $actorId,
                    'requiredPermission' => $requiredPermission,
                    'reason' => "Tài khoản lên lịch không còn quyền biên tập ({$requiredPermission}); tạm dừng xuất bản về trạng thái Chờ duyệt (in_review) để QTND khác tiếp quản.",
                ]);
            });
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private function pauseScheduledExamForUnauthorizedActor(string $examId, string $actorId, string $requiredPermission): void
    {
        try {
            UnitOfWork::withTransaction(static function (PDO $pdo) use ($examId, $actorId, $requiredPermission): void {
                UnitOfWork::acquireAdvisoryLock($pdo, 20261222, UnitOfWork::hashStringToInt($examId));
                DB::connection('pgsql')->table('de_thi')
                    ->where('ma_de', $examId)
                    ->where('trang_thai', 'scheduled')
                    ->update([
                        'trang_thai' => 'in_review',
                        'scheduled_publish_at' => null,
                        'phien_ban' => DB::raw('phien_ban + 1'),
                        'updated_at' => DB::raw('NOW()'),
                    ]);
                (new AuditLogRepository($pdo))->record($actorId, 'CMS_SCHEDULED_PUBLISH_PAUSED_ACTOR_UNAUTHORIZED', $examId, [
                    'type' => 'exam',
                    'unauthorizedActorId' => $actorId,
                    'requiredPermission' => $requiredPermission,
                    'reason' => "Tài khoản lên lịch không còn quyền biên tập ({$requiredPermission}); tạm dừng xuất bản về trạng thái Chờ duyệt (in_review) để QTND khác tiếp quản.",
                ]);
            });
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private static function resolveActorAccountStatus(\Illuminate\Database\Connection $db, ?string $actorId): ?string
    {
        if ($actorId === null) {
            return null;
        }
        $status = $db->table('accounts')->where('id', $actorId)->value('status');
        return is_string($status) && $status !== '' ? $status : null;
    }

    private function revertFailedScheduledRevision(string $revisionId, string $lessonId, ?string $actor, string $reason): void
    {
        try {
            UnitOfWork::withTransaction(static function (PDO $pdo) use ($revisionId, $lessonId, $actor, $reason): void {
                DB::connection('pgsql')->table('cms_lesson_revisions')
                    ->where('id', $revisionId)
                    ->where('state', 'scheduled')
                    ->update([
                        'state' => 'in_review',
                        'scheduled_publish_at' => null,
                        'updated_at' => now(),
                    ]);
                (new AuditLogRepository($pdo))->record($actor, 'CMS_SCHEDULED_PUBLISH_FAILED', $lessonId, [
                    'type' => 'lesson_revision',
                    'revisionId' => $revisionId,
                    'reason' => $reason,
                ]);
            });
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private static function resolveSafeActor(mixed ...$candidates): ?string
    {
        foreach ($candidates as $candidate) {
            if (is_string($candidate) && trim($candidate) !== '' && Str::isUuid(trim($candidate))) {
                return trim($candidate);
            }
        }
        return null;
    }
}
