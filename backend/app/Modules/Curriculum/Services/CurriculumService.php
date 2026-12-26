<?php

declare(strict_types=1);

namespace Scholyx\Modules\Curriculum\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PDO;
use Scholyx\Modules\AI\Services\LessonRagSyncService;
use Scholyx\Modules\Lesson\Repositories\LessonRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\AppError;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\NotFoundException;

/**
 * CurriculumService — Nghiệp vụ quản lý & đồng bộ học liệu lớp 12 trên PostgreSQL:
 * kiến thức trọng tâm (`bai_giang.cms_published_key_points`), bình luận (`bai_giang_binh_luan`),
 * câu hỏi bài giảng 70/30 (`bai_giang_cau_hoi`) và bộ đề thi thật các năm.
 */
final class CurriculumService
{
    private string $storageDir;
    private bool $customStorage;

    public function __construct(?string $storageDir = null)
    {
        $this->customStorage = $storageDir !== null;
        $this->storageDir = $storageDir ?: dirname(__DIR__, 4) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'app' . DIRECTORY_SEPARATOR . 'curriculum';
        if (!is_dir($this->storageDir)) {
            @mkdir($this->storageDir, 0775, true);
        }
    }

    /** Đọc an toàn tệp JSON (dùng cho đề thi thật tĩnh hoặc test cô lập với $customStorage). */
    private function readJson(string $filename, array $default = []): array
    {
        $path = $this->storageDir . DIRECTORY_SEPARATOR . $filename;
        if (!is_file($path)) {
            return $default;
        }
        $raw = file_get_contents($path);
        if (!is_string($raw) || trim($raw) === '') {
            return $default;
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : $default;
    }

    /** Ghi nguyên tử cho trường hợp test cô lập với $customStorage. */
    private function writeJson(string $filename, array $data): void
    {
        $path = $this->storageDir . DIRECTORY_SEPARATOR . $filename;
        $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
        if ($encoded === false) {
            throw new BadRequestException('Không thể mã hóa dữ liệu JSON.');
        }
        file_put_contents($path, $encoded, LOCK_EX);
    }

    private function usesPublishedProjection(): bool
    {
        return !$this->customStorage && DB::connection('pgsql')
            ->getSchemaBuilder()->hasColumn('bai_giang', 'cms_published_key_points');
    }

    private function usesCommentsTable(): bool
    {
        return !$this->customStorage && DB::connection('pgsql')
            ->getSchemaBuilder()->hasTable('bai_giang_binh_luan');
    }

    private function usesQuestionsTable(): bool
    {
        return !$this->customStorage && DB::connection('pgsql')
            ->getSchemaBuilder()->hasTable('bai_giang_cau_hoi');
    }

    private function keyPointQuery(string $lessonId): \Illuminate\Database\Query\Builder
    {
        return DB::connection('pgsql')->table('bai_giang')->where('ma_bai_giang', $lessonId);
    }

    // -------------------------------------------------------------------------
    // 1. KIẾN THỨC TRỌNG TÂM & HÌNH ẢNH MINH HỌA (QTND quản lý -> đồng bộ HS)
    // -------------------------------------------------------------------------

    /** Lấy danh sách đầu mục kiến thức trọng tâm của một bài giảng. */
    public function getLessonKeyPoints(string $lessonId, ?string $accountId = null, bool $legacyOnly = false): array
    {
        if ($this->usesPublishedProjection()) {
            $row = $this->keyPointQuery($lessonId)->first();
            if ($row?->cms_published_key_points !== null) {
                if ($legacyOnly) {
                    return ['lessonId' => $lessonId, 'items' => [], 'version' => (int) ($row->phien_ban ?? 1)];
                }
                $visible = $row->trang_thai === 'published' && ($row->muc_truy_cap === 'public'
                    || ($accountId && ($row->muc_truy_cap === 'free'
                        || (new LessonRepository(DatabaseConnection::getInstance()))->hasActiveVipEntitlement($accountId)
                        || (new \Scholyx\Modules\Auth\Repositories\AccountRepository(DatabaseConnection::getInstance()))->hasPermission($accountId, 'cms.lessons'))));
                return [
                    'lessonId' => $lessonId,
                    'items' => $visible
                        ? json_decode($row->cms_published_key_points, true, flags: JSON_THROW_ON_ERROR)
                        : [],
                    'version' => (int) ($row->phien_ban ?? 1),
                ];
            }
        }
        return $this->legacyLessonKeyPoints($lessonId);
    }

    public function legacyLessonKeyPoints(string $lessonId): array
    {
        $all = $this->readJson('lesson_knowledge.json', []);
        return [
            'lessonId' => $lessonId,
            'items' => isset($all[$lessonId]) && is_array($all[$lessonId]) ? $all[$lessonId] : [],
        ];
    }

    /** QTND cập nhật kiến thức trọng tâm vào PostgreSQL (có khóa lạc quan expectedVersion & audit log). */
    public function saveLessonKeyPoints(
        string $lessonId,
        array $items,
        ?string $actorId = null,
        ?int $expectedVersion = null
    ): array {
        if (trim($lessonId) === '') {
            throw new BadRequestException('Thiếu mã bài giảng.');
        }
        if ($expectedVersion !== null && $expectedVersion < 1) {
            throw new BadRequestException('expectedVersion phải là số nguyên dương.');
        }
        $clean = self::normalizeLessonKeyPoints($lessonId, $items);

        if ($this->usesPublishedProjection()) {
            $result = UnitOfWork::withTransaction(function (PDO $pdo) use ($lessonId, $clean, $actorId, $expectedVersion): array {
                UnitOfWork::acquireAdvisoryLock($pdo, 20261208, UnitOfWork::hashStringToInt($lessonId));
                $row = $this->keyPointQuery($lessonId)->lockForUpdate()->first();
                if (!$row) {
                    throw new NotFoundException('Không tìm thấy bài giảng.');
                }

                $hasOpenDraft = DB::connection('pgsql')
                    ->table('cms_lesson_revisions')
                    ->where('lesson_id', $lessonId)
                    ->whereIn('state', \Scholyx\Modules\Cms\Services\LessonRevisionService::WORKING_STATES)
                    ->exists();
                if ($hasOpenDraft) {
                    throw new AppError(
                        'Bài giảng đang có bản revision đang mở (nháp/chờ duyệt/hẹn giờ). Vui lòng chỉnh sửa kiến thức trọng tâm bên trong revision.',
                        409,
                        'LESSON_HAS_OPEN_REVISION'
                    );
                }

                $currentVersion = (int) ($row->phien_ban ?? 1);
                if ($expectedVersion !== null && $expectedVersion !== $currentVersion) {
                    throw new AppError(
                        'Phiên bản bài giảng đã thay đổi. Vui lòng tải lại trước khi lưu kiến thức trọng tâm.',
                        409,
                        'LESSON_VERSION_CONFLICT',
                        ['currentVersion' => $currentVersion]
                    );
                }

                $updateData = [
                    'cms_published_key_points' => json_encode($clean, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                    'phien_ban' => DB::raw('phien_ban + 1'),
                    'updated_at' => now(),
                ];
                if ($actorId !== null && Str::isUuid($actorId)) {
                    $updateData['updated_by'] = $actorId;
                }
                $this->keyPointQuery($lessonId)->update($updateData);
                $nextVersion = $currentVersion + 1;

                if ($actorId !== null && trim($actorId) !== '') {
                    (new AuditLogRepository($pdo))->record($actorId, 'CMS_LESSON_KEY_POINTS_UPDATED', $lessonId, [
                        'count' => count($clean),
                        'previousVersion' => $currentVersion,
                        'version' => $nextVersion,
                    ]);
                }

                return [
                    'lessonId' => $lessonId,
                    'items' => $clean,
                    'version' => $nextVersion,
                    'updatedAt' => date('c'),
                ];
            });

            try {
                (new LessonRagSyncService())->syncLesson($lessonId, $actorId, triggerIndexing: true);
            } catch (\Throwable) {
                // Non-fatal: lưu kiến thức trọng tâm không bị chặn bởi AI service
            }

            return $result;
        }

        return $this->saveLegacyLessonKeyPoints($lessonId, $clean);
    }

    /** Called only after the lesson detail service authorizes this lesson, inside its read snapshot. */
    public function projectedKeyPoints(string $lessonId): ?array
    {
        if (!$this->usesPublishedProjection()) {
            return null;
        }
        $value = $this->keyPointQuery($lessonId)->value('cms_published_key_points');
        return $value === null ? null : json_decode($value, true, flags: JSON_THROW_ON_ERROR);
    }

    public static function normalizeLessonKeyPoints(string $lessonId, array $items): array
    {
        $clean = [];
        foreach (array_values($items) as $idx => $item) {
            if (!is_array($item)) {
                continue;
            }
            $title = trim(strip_tags((string)($item['title'] ?? '')));
            $content = trim((string)($item['content'] ?? ''));
            if ($title === '' || $content === '') {
                continue;
            }
            $entry = [
                'id' => trim((string)($item['id'] ?? "{$lessonId}_KP_" . ($idx + 1))),
                'order' => $idx + 1,
                'title' => $title,
                'category' => in_array($item['category'] ?? '', ['khai_niem', 'cong_thuc', 'phuong_phap', 'vi_du', 'luu_y'], true)
                    ? $item['category']
                    : 'khai_niem',
                'content' => $content,
                'videoTimestampSec' => max(0, (int)($item['videoTimestampSec'] ?? 0)),
            ];
            if (!empty($item['formulas']) && is_array($item['formulas'])) {
                $entry['formulas'] = array_values(array_filter(array_map('trim', $item['formulas'])));
            }
            if (!empty($item['image']) && is_array($item['image']) && !empty($item['image']['url'])) {
                $imgUrl = trim((string)$item['image']['url']);
                if (self::isAllowedKeyPointImageUrl($imgUrl)) {
                    $sourceUrl = trim((string)($item['image']['sourceUrl'] ?? ''));
                    $entry['image'] = [
                        'url' => $imgUrl,
                        'caption' => trim(strip_tags((string)($item['image']['caption'] ?? 'Hình minh họa kiến thức'))),
                        'sourceName' => trim(strip_tags((string)($item['image']['sourceName'] ?? (str_starts_with($imgUrl, '/api/media/') ? 'Kho Media CMS' : 'Nguồn Internet')))),
                        'sourceUrl' => $sourceUrl !== '' && self::isAllowedKeyPointImageUrl($sourceUrl) ? $sourceUrl : $imgUrl,
                    ];
                }
            }
            $clean[] = $entry;
        }

        return $clean;
    }

    public static function isAllowedKeyPointImageUrl(string $url): bool
    {
        $trimmed = trim($url);
        if ($trimmed === '' || strlen($trimmed) > 2048 || str_contains($trimmed, '..') || str_contains($trimmed, '\\')) {
            return false;
        }
        if (preg_match('/\A\/api\/media\/cms-images\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\z/i', $trimmed) === 1) {
            return true;
        }
        if (preg_match('/\A\/api\/media\/questions\/[A-Za-z0-9_-]{1,128}\.(?:jpg|jpeg|png|webp|gif)\z/i', $trimmed) === 1) {
            return true;
        }
        return preg_match('#^https?://#i', $trimmed) === 1 && filter_var($trimmed, FILTER_VALIDATE_URL) !== false;
    }

    private function saveLegacyLessonKeyPoints(string $lessonId, array $clean): array
    {
        $all = $this->readJson('lesson_knowledge.json', []);
        $all[$lessonId] = $clean;
        $this->writeJson('lesson_knowledge.json', $all);

        return [
            'lessonId' => $lessonId,
            'items' => $clean,
            'updatedAt' => date('c'),
        ];
    }

    // -------------------------------------------------------------------------
    // 2. BÌNH LUẬN BÀI GIẢNG (PostgreSQL `bai_giang_binh_luan`)
    // -------------------------------------------------------------------------

    public function listComments(string $lessonId): array
    {
        if ($this->usesCommentsTable()) {
            $rows = DB::connection('pgsql')
                ->table('bai_giang_binh_luan')
                ->where('ma_bai_giang', $lessonId)
                ->whereNull('deleted_at')
                ->orderByDesc('created_at')
                ->limit(200)
                ->get([
                    'id', 'ma_bai_giang', 'ma_tai_khoan', 'ten_nguoi_dung',
                    'vai_tro', 'noi_dung', 'parent_id', 'luot_thich', 'created_at',
                ]);

            $items = [];
            foreach ($rows as $r) {
                $items[] = [
                    'id' => (string) $r->id,
                    'lessonId' => (string) $r->ma_bai_giang,
                    'userId' => (string) ($r->ma_tai_khoan ?? 'user'),
                    'userName' => (string) $r->ten_nguoi_dung,
                    'userRole' => (string) $r->vai_tro,
                    'content' => (string) $r->noi_dung,
                    'createdAt' => $r->created_at ? date('Y-m-d H:i', strtotime((string) $r->created_at)) : date('Y-m-d H:i'),
                    'likes' => (int) ($r->luot_thich ?? 0),
                    'parentId' => $r->parent_id !== null ? (string) $r->parent_id : null,
                ];
            }

            return ['lessonId' => $lessonId, 'items' => $items];
        }

        $all = $this->readJson('lesson_comments.json', []);
        $items = isset($all[$lessonId]) && is_array($all[$lessonId]) ? $all[$lessonId] : [];
        return ['lessonId' => $lessonId, 'items' => $items];
    }

    public function addComment(string $lessonId, array $account, array $body): array
    {
        $content = trim(strip_tags((string)($body['content'] ?? '')));
        if ($content === '' || mb_strlen($content) > 1000) {
            throw new BadRequestException('Nội dung bình luận phải từ 1 đến 1000 ký tự.');
        }

        $commentId = 'CMT_' . bin2hex(random_bytes(6));
        $userId = (string)($account['id'] ?? 'user');
        $userName = (string)($account['full_name'] ?? $account['ho_ten'] ?? $account['name'] ?? $account['email'] ?? 'Học sinh');
        $userRole = (string)($account['role'] ?? $account['vai_tro'] ?? 'student');
        $parentId = isset($body['parentId']) && is_string($body['parentId']) && trim($body['parentId']) !== ''
            ? trim($body['parentId'])
            : null;

        $comment = [
            'id' => $commentId,
            'lessonId' => $lessonId,
            'userId' => $userId,
            'userName' => $userName,
            'userRole' => $userRole,
            'content' => $content,
            'createdAt' => date('Y-m-d H:i'),
            'likes' => 0,
            'parentId' => $parentId,
        ];

        if ($this->usesCommentsTable()) {
            UnitOfWork::withTransaction(static function (PDO $pdo) use ($lessonId, $commentId, $userId, $userName, $userRole, $content, $parentId): void {
                $existsStmt = $pdo->prepare('SELECT 1 FROM bai_giang WHERE ma_bai_giang = :lid LIMIT 1');
                $existsStmt->execute([':lid' => $lessonId]);
                if ($existsStmt->fetchColumn() === false) {
                    throw new NotFoundException('Không tìm thấy bài giảng.');
                }

                $validAccountUuid = Str::isUuid($userId) ? $userId : null;
                $ins = $pdo->prepare(
                    'INSERT INTO bai_giang_binh_luan (
                       id, ma_bai_giang, ma_tai_khoan, ten_nguoi_dung, vai_tro, noi_dung, parent_id, luot_thich
                     )
                     VALUES (:id, :lid, CAST(:uid AS uuid), :uname, :urole, :content, :parent_id, 0)'
                );
                $ins->execute([
                    ':id' => $commentId,
                    ':lid' => $lessonId,
                    ':uid' => $validAccountUuid,
                    ':uname' => $userName,
                    ':urole' => $userRole,
                    ':content' => $content,
                    ':parent_id' => $parentId,
                ]);
            });

            return ['comment' => $comment];
        }

        $all = $this->readJson('lesson_comments.json', []);
        if (!isset($all[$lessonId]) || !is_array($all[$lessonId])) {
            $all[$lessonId] = [];
        }
        array_unshift($all[$lessonId], $comment);
        $this->writeJson('lesson_comments.json', $all);

        return ['comment' => $comment];
    }

    public function deleteComment(string $lessonId, string $commentId, ?string $actorId = null): array
    {
        if ($this->usesCommentsTable()) {
            UnitOfWork::withTransaction(static function (PDO $pdo) use ($lessonId, $commentId, $actorId): void {
                $validActorUuid = ($actorId !== null && Str::isUuid($actorId)) ? $actorId : null;
                $upd = $pdo->prepare(
                    'UPDATE bai_giang_binh_luan
                     SET deleted_at = NOW(),
                         deleted_by = CAST(:actor AS uuid)
                     WHERE id = :cid
                       AND ma_bai_giang = :lid
                       AND deleted_at IS NULL'
                );
                $upd->execute([
                    ':actor' => $validActorUuid,
                    ':cid' => $commentId,
                    ':lid' => $lessonId,
                ]);
                if ($upd->rowCount() === 0) {
                    throw new NotFoundException('Không tìm thấy bình luận cần xóa.');
                }
                if ($actorId !== null && trim($actorId) !== '') {
                    (new AuditLogRepository($pdo))->record($actorId, 'CMS_LESSON_COMMENT_DELETED', "{$lessonId}:{$commentId}", [
                        'lessonId' => $lessonId,
                        'commentId' => $commentId,
                    ]);
                }
            });

            return ['ok' => true, 'deletedId' => $commentId];
        }

        $all = $this->readJson('lesson_comments.json', []);
        if (!isset($all[$lessonId]) || !is_array($all[$lessonId])) {
            throw new NotFoundException('Không tìm thấy bình luận.');
        }
        $before = count($all[$lessonId]);
        $all[$lessonId] = array_values(array_filter(
            $all[$lessonId],
            static fn (array $c): bool => ($c['id'] ?? '') !== $commentId
        ));
        if (count($all[$lessonId]) === $before) {
            throw new NotFoundException('Không tìm thấy bình luận cần xóa.');
        }
        $this->writeJson('lesson_comments.json', $all);
        return ['ok' => true, 'deletedId' => $commentId];
    }

    /**
     * Hàng đợi kiểm duyệt bình luận bài giảng toàn hệ thống cho QTND (`bai_giang_binh_luan`).
     *
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function listCommentsForModeration(array $query = []): array
    {
        $page = max(1, (int) ($query['page'] ?? 1));
        $limit = max(1, min(100, (int) ($query['limit'] ?? 30)));
        $offset = ($page - 1) * $limit;
        $status = trim((string) ($query['status'] ?? 'active'));
        if (!in_array($status, ['active', 'deleted', 'all'], true)) {
            $status = 'active';
        }

        if (!$this->usesCommentsTable()) {
            return ['items' => [], 'total' => 0, 'page' => $page, 'limit' => $limit, 'hasMore' => false];
        }

        $db = DB::connection('pgsql');
        $q = $db->table('bai_giang_binh_luan as c')
            ->leftJoin('bai_giang as l', 'l.ma_bai_giang', '=', 'c.ma_bai_giang')
            ->leftJoin('chu_de as t', 't.ma_chu_de', '=', 'l.ma_chu_de')
            ->leftJoin('mon_hoc as m', 'm.ma_mon', '=', 't.ma_mon')
            ->select(
                'c.id',
                'c.ma_bai_giang',
                'c.ma_tai_khoan',
                'c.ten_nguoi_dung',
                'c.vai_tro',
                'c.noi_dung',
                'c.parent_id',
                'c.luot_thich',
                'c.created_at',
                'c.deleted_at',
                'l.tieu_de as ten_bai_giang',
                't.ma_chu_de',
                't.ten_chu_de',
                't.ma_mon',
                'm.ten_mon'
            );

        if ($status === 'active') {
            $q->whereNull('c.deleted_at');
        } elseif ($status === 'deleted') {
            $q->whereNotNull('c.deleted_at');
        }

        $lessonId = trim((string) ($query['lessonId'] ?? ''));
        if ($lessonId !== '') {
            $q->where('c.ma_bai_giang', $lessonId);
        }

        $subjectId = trim((string) ($query['subjectId'] ?? ''));
        if ($subjectId !== '') {
            $q->where('t.ma_mon', $subjectId);
        }

        $search = trim((string) ($query['q'] ?? ''));
        if ($search !== '') {
            $like = '%' . addcslashes(mb_substr($search, 0, 120), '\\%_') . '%';
            $q->where(static function ($sub) use ($like): void {
                $sub->where('c.noi_dung', 'ilike', $like)
                    ->orWhere('c.ten_nguoi_dung', 'ilike', $like)
                    ->orWhere('l.tieu_de', 'ilike', $like);
            });
        }

        $total = (clone $q)->count('c.id');
        $rows = $q->orderByDesc('c.created_at')
            ->orderByDesc('c.id')
            ->offset($offset)
            ->limit($limit)
            ->get();

        $items = [];
        foreach ($rows as $r) {
            $items[] = [
                'id' => (string) $r->id,
                'lessonId' => (string) $r->ma_bai_giang,
                'lessonTitle' => $r->ten_bai_giang !== null ? (string) $r->ten_bai_giang : (string) $r->ma_bai_giang,
                'topicId' => $r->ma_chu_de !== null ? (string) $r->ma_chu_de : null,
                'topicTitle' => $r->ten_chu_de !== null ? (string) $r->ten_chu_de : null,
                'subjectId' => $r->ma_mon !== null ? (string) $r->ma_mon : null,
                'subjectName' => $r->ten_mon !== null ? (string) $r->ten_mon : null,
                'userId' => (string) ($r->ma_tai_khoan ?? 'user'),
                'userName' => (string) $r->ten_nguoi_dung,
                'userRole' => (string) $r->vai_tro,
                'content' => (string) $r->noi_dung,
                'parentId' => $r->parent_id !== null ? (string) $r->parent_id : null,
                'likes' => (int) ($r->luot_thich ?? 0),
                'createdAt' => $r->created_at ? date('Y-m-d H:i', strtotime((string) $r->created_at)) : null,
                'deletedAt' => $r->deleted_at ? date('Y-m-d H:i', strtotime((string) $r->deleted_at)) : null,
            ];
        }

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'hasMore' => ($offset + count($items)) < $total,
        ];
    }

    // -------------------------------------------------------------------------
    // 3. CÂU HỎI BÀI GIẢNG & SINH BỘ ĐỀ LUYỆN TẬP 70/30 (`bai_giang_cau_hoi`)
    // -------------------------------------------------------------------------

    public function getLessonQuestions(string $lessonId): array
    {
        if ($this->usesQuestionsTable()) {
            $rows = DB::connection('pgsql')
                ->table('bai_giang_cau_hoi')
                ->where('ma_bai_giang', $lessonId)
                ->where('trang_thai', '<>', 'archived')
                ->orderBy('id')
                ->get(['id', 'phien_ban', 'payload']);

            $matched = [];
            foreach ($rows as $row) {
                $item = json_decode((string) $row->payload, true);
                if (is_array($item)) {
                    $item['version'] = (int) ($row->phien_ban ?? 1);
                    $matched[] = $item;
                }
            }
            return ['lessonId' => $lessonId, 'total' => count($matched), 'items' => $matched];
        }

        $all = $this->readJson('lesson_questions.json', []);
        $matched = array_values(array_filter(
            $all,
            static fn (array $q): bool => ($q['lessonId'] ?? null) === $lessonId
        ));
        return ['lessonId' => $lessonId, 'total' => count($matched), 'items' => $matched];
    }

    /** Sinh bộ đề luyện tập ngẫu nhiên chuẩn 70% câu hỏi bài giảng + 30% mở rộng. */
    public function assemblePracticeSet7030(array $query): array
    {
        $subjectId = trim((string)($query['subjectId'] ?? ''));
        $chapterId = trim((string)($query['chapterId'] ?? ''));
        $lessonId = trim((string)($query['lessonId'] ?? ''));
        $count = max(5, min(50, (int)($query['count'] ?? 15)));

        if ($this->usesQuestionsTable()) {
            $qBuilder = DB::connection('pgsql')
                ->table('bai_giang_cau_hoi')
                ->where('trang_thai', 'published');

            if ($subjectId !== '') {
                $subjectAliases = self::subjectFilterCandidates($subjectId);
                $qBuilder->whereIn(DB::raw('LOWER(ma_mon)'), $subjectAliases);
            }
            if ($chapterId !== '') {
                $qBuilder->where('ma_chu_de', $chapterId);
            }
            if ($lessonId !== '') {
                $qBuilder->where(static function ($sub) use ($lessonId): void {
                    $sub->whereNull('ma_bai_giang')->orWhere('ma_bai_giang', $lessonId);
                });
            }

            $rows = $qBuilder->get(['payload', 'phien_ban']);
            $filtered = [];
            foreach ($rows as $row) {
                $item = json_decode((string) $row->payload, true);
                if (is_array($item)) {
                    $item['version'] = (int) ($row->phien_ban ?? 1);
                    $filtered[] = $item;
                }
            }
        } else {
            $all = $this->readJson('lesson_questions.json', []);
            $filtered = array_values(array_filter($all, static function (array $q) use ($subjectId, $chapterId, $lessonId): bool {
                if ($subjectId !== '' && ($q['subjectId'] ?? '') !== $subjectId) {
                    return false;
                }
                if ($chapterId !== '' && ($q['chapterId'] ?? '') !== $chapterId) {
                    return false;
                }
                if ($lessonId !== '' && !empty($q['lessonId']) && $q['lessonId'] !== $lessonId) {
                    return false;
                }
                return true;
            }));
        }

        $lessonPool = array_values(array_filter($filtered, static fn (array $q): bool => ($q['sourceType'] ?? 'lesson') !== 'extended'));
        $extendedPool = array_values(array_filter($filtered, static fn (array $q): bool => ($q['sourceType'] ?? '') === 'extended'));

        shuffle($lessonPool);
        shuffle($extendedPool);

        $lessonTarget = (int)round($count * 0.7);
        $extendedTarget = max(0, $count - $lessonTarget);

        $pickedLesson = array_slice($lessonPool, 0, $lessonTarget);
        $pickedExtended = array_slice($extendedPool, 0, $extendedTarget);
        $selected = array_merge($pickedLesson, $pickedExtended);

        if (count($selected) < $count) {
            $usedIds = array_column($selected, 'id');
            $rest = array_values(array_filter($filtered, static fn (array $q): bool => !in_array($q['id'] ?? '', $usedIds, true)));
            shuffle($rest);
            $selected = array_merge($selected, array_slice($rest, 0, $count - count($selected)));
        }

        shuffle($selected);

        return [
            'ratio' => ['lessonPercent' => 70, 'extendedPercent' => 30],
            'requestedCount' => $count,
            'lessonQuestionCount' => count($pickedLesson),
            'extendedQuestionCount' => count($pickedExtended),
            'items' => $selected,
        ];
    }

    /** QTND thêm/cập nhật câu hỏi bài giảng vào PostgreSQL (có expectedVersion & audit log). */
    public function upsertQuestion(array $body, ?string $actorId = null, ?int $expectedVersion = null): array
    {
        $content = trim((string)($body['content'] ?? ''));
        $subjectId = trim((string)($body['subjectId'] ?? ''));
        if ($content === '' || $subjectId === '') {
            throw new BadRequestException('Thiếu nội dung câu hỏi hoặc môn học.');
        }
        if ($expectedVersion !== null && $expectedVersion < 1) {
            throw new BadRequestException('expectedVersion phải là số nguyên dương.');
        }

        $type = in_array($body['type'] ?? '', ['choice', 'true_false', 'short_answer'], true)
            ? (string)$body['type']
            : 'choice';
        $options = is_array($body['options'] ?? null) ? array_values($body['options']) : null;
        if ($type === 'choice' && (!is_array($options) || count($options) < 2)) {
            throw new BadRequestException('Câu hỏi trắc nghiệm cần ít nhất 2 phương án trả lời.');
        }

        $grade = (int)($body['grade'] ?? 12);
        if (!in_array($grade, [10, 11, 12], true)) {
            throw new BadRequestException('Khối lớp không hợp lệ (chỉ nhận 10, 11, 12).');
        }
        $sourceType = in_array($body['sourceType'] ?? '', ['lesson', 'extended', 'past_exam'], true)
            ? (string)$body['sourceType']
            : 'lesson';
        $status = in_array($body['status'] ?? '', ['draft', 'published', 'archived'], true)
            ? (string)$body['status']
            : 'published';
        $lessonId = isset($body['lessonId']) && is_string($body['lessonId']) && trim($body['lessonId']) !== ''
            ? trim($body['lessonId'])
            : null;
        $chapterId = trim((string)($body['chapterId'] ?? ''));
        $id = trim((string)($body['id'] ?? ('Q_QTND_' . bin2hex(random_bytes(5)))));

        $question = [
            'id' => $id,
            'subjectId' => $subjectId,
            'grade' => $grade,
            'chapterId' => $chapterId,
            'lessonId' => $lessonId,
            'sourceType' => $sourceType,
            'topic' => trim((string)($body['topic'] ?? 'Tổng hợp')),
            'type' => $type,
            'level' => in_array($body['level'] ?? '', ['nhan_biet', 'thong_hieu', 'van_dung'], true) ? $body['level'] : 'thong_hieu',
            'content' => $content,
            'options' => $options,
            'correctOptionIndex' => isset($body['correctOptionIndex']) ? (int)$body['correctOptionIndex'] : null,
            'propositions' => is_array($body['propositions'] ?? null) ? array_values($body['propositions']) : null,
            'shortAnswerKey' => isset($body['shortAnswerKey']) ? (string)$body['shortAnswerKey'] : null,
            'explanation' => trim((string)($body['explanation'] ?? '')),
            'accessTier' => in_array($body['accessTier'] ?? '', ['public', 'free', 'vip'], true) ? (string)$body['accessTier'] : 'free',
            'status' => $status,
            'points' => (float)($body['points'] ?? 0.25),
            'tags' => is_array($body['tags'] ?? null) ? array_values($body['tags']) : [],
        ];

        if ($this->usesQuestionsTable()) {
            return UnitOfWork::withTransaction(static function (PDO $pdo) use ($id, $lessonId, $chapterId, $subjectId, $grade, $sourceType, $status, $question, $actorId, $expectedVersion): array {
                if ($lessonId !== null) {
                    $chkLesson = $pdo->prepare('SELECT 1 FROM bai_giang WHERE ma_bai_giang = :lid LIMIT 1');
                    $chkLesson->execute([':lid' => $lessonId]);
                    if ($chkLesson->fetchColumn() === false) {
                        throw new BadRequestException("Mã bài giảng không tồn tại: {$lessonId}");
                    }
                }

                $lockStmt = $pdo->prepare('SELECT phien_ban FROM bai_giang_cau_hoi WHERE id = :id FOR UPDATE');
                $lockStmt->execute([':id' => $id]);
                $existingRow = $lockStmt->fetch(PDO::FETCH_ASSOC);

                if (is_array($existingRow)) {
                    $currentVersion = (int) $existingRow['phien_ban'];
                    if ($expectedVersion !== null && $expectedVersion !== $currentVersion) {
                        throw new AppError(
                            'Phiên bản câu hỏi đã thay đổi. Vui lòng tải lại trước khi lưu.',
                            409,
                            'QUESTION_VERSION_CONFLICT',
                            ['currentVersion' => $currentVersion]
                        );
                    }
                    $nextVersion = $currentVersion + 1;
                } else {
                    $nextVersion = 1;
                }

                $validActorUuid = ($actorId !== null && Str::isUuid($actorId)) ? $actorId : null;
                $payloadJson = json_encode($question, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

                $upsert = $pdo->prepare(
                    'INSERT INTO bai_giang_cau_hoi (
                       id, ma_bai_giang, ma_chu_de, ma_mon, khoi_lop, source_type, trang_thai,
                       phien_ban, payload, created_by, updated_by
                     )
                     VALUES (
                       :id, :lid, :cid, :sid, :grade, :source_type, :status,
                       1, CAST(:payload AS jsonb), CAST(:actor AS uuid), CAST(:actor AS uuid)
                     )
                     ON CONFLICT (id) DO UPDATE SET
                       ma_bai_giang = EXCLUDED.ma_bai_giang,
                       ma_chu_de = EXCLUDED.ma_chu_de,
                       ma_mon = EXCLUDED.ma_mon,
                       khoi_lop = EXCLUDED.khoi_lop,
                       source_type = EXCLUDED.source_type,
                       trang_thai = EXCLUDED.trang_thai,
                       phien_ban = bai_giang_cau_hoi.phien_ban + 1,
                       payload = EXCLUDED.payload,
                       updated_by = EXCLUDED.updated_by,
                       updated_at = NOW()
                     RETURNING phien_ban'
                );
                $upsert->execute([
                    ':id' => $id,
                    ':lid' => $lessonId,
                    ':cid' => $chapterId !== '' ? $chapterId : null,
                    ':sid' => $subjectId,
                    ':grade' => $grade,
                    ':source_type' => $sourceType,
                    ':status' => $status,
                    ':payload' => $payloadJson,
                    ':actor' => $validActorUuid,
                ]);
                $savedVersion = (int) ($upsert->fetchColumn() ?: $nextVersion);

                $total = (int) $pdo->query("SELECT COUNT(*)::int FROM bai_giang_cau_hoi WHERE trang_thai <> 'archived'")->fetchColumn();

                if ($actorId !== null && trim($actorId) !== '') {
                    (new AuditLogRepository($pdo))->record($actorId, 'CMS_CURRICULUM_QUESTION_UPSERT', $id, [
                        'lessonId' => $lessonId,
                        'subjectId' => $subjectId,
                        'version' => $savedVersion,
                    ]);
                }

                $question['version'] = $savedVersion;
                return [
                    'question' => $question,
                    'version' => $savedVersion,
                    'totalQuestions' => $total,
                ];
            });
        }

        $all = $this->readJson('lesson_questions.json', []);
        $replaced = false;
        foreach ($all as $idx => $existing) {
            if (($existing['id'] ?? '') === $id) {
                $all[$idx] = $question;
                $replaced = true;
                break;
            }
        }
        if (!$replaced) {
            $all[] = $question;
        }
        $this->writeJson('lesson_questions.json', $all);

        return ['question' => $question, 'totalQuestions' => count($all)];
    }

    /**
     * @return list<string>
     */
    private static function subjectFilterCandidates(string $raw): array
    {
        $lower = strtolower(trim($raw));
        $groups = [
            ['toan'],
            ['ly', 'vat_li', 'vat_ly'],
            ['hoa', 'hoa_hoc'],
            ['sinh', 'sinh_hoc'],
            ['su', 'lich_su'],
            ['dia', 'dia_li'],
            ['anh', 'tieng_anh'],
        ];
        foreach ($groups as $g) {
            if (in_array($lower, $g, true)) {
                return $g;
            }
        }
        return [$lower];
    }

    // -------------------------------------------------------------------------
    // 4. ĐỀ THI THẬT CÁC NĂM (Dữ liệu tham khảo chỉ đọc)
    // -------------------------------------------------------------------------

    public function listPastNationalExams(?string $subjectId = null): array
    {
        $exams = $this->readJson('past_national_exams.json', []);
        if ($subjectId !== null && trim($subjectId) !== '') {
            $exams = array_values(array_filter($exams, static fn (array $e): bool => ($e['subjectId'] ?? '') === $subjectId));
        }
        return ['items' => $exams, 'total' => count($exams)];
    }
}
