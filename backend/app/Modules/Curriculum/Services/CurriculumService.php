<?php

declare(strict_types=1);

namespace Scholyx\Modules\Curriculum\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PDO;
use Scholyx\Modules\AI\Services\LessonRagSyncService;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Modules\Billing\Services\VipEntitlementService;
use Scholyx\Modules\Lesson\Repositories\LessonRepository;
use Scholyx\Modules\Practice\Repositories\PracticeRepository;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\AppError;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Exceptions\UnauthorizedException;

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

    /**
     * Xác thực quyền truy cập bài giảng cho Khách / Học sinh Free / Học sinh VIP / QTND (`cms.lessons`).
     * Chặn hoàn toàn bài chưa xuất bản (`draft`/`in_review`/`scheduled`/`archived`), bài thuộc chủ đề/môn đã lưu trữ,
     * và khóa phân tầng `public` / `free` / `vip`.
     *
     * @return array{
     *   canonicalLessonId: string,
     *   lesson: array<string, mixed>,
     *   isCmsEditor: bool,
     *   isVip: bool
     * }
     */
    private function assertLessonReadAccess(string $lessonIdOrSlug, ?string $accountId = null): array
    {
        $pdo = DatabaseConnection::getInstance();
        $stmt = $pdo->prepare(
            "SELECT
               b.ma_bai_giang, b.ma_chu_de, b.trang_thai, b.muc_truy_cap, b.phien_ban, b.cms_published_key_points,
               c.ten_chu_de, c.ma_mon, c.khoi_lop,
               c.trang_thai AS topic_status,
               m.trang_thai AS subject_status,
               k.trang_thai AS course_status
             FROM bai_giang b
             JOIN chu_de c ON c.ma_chu_de = b.ma_chu_de
             JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             WHERE b.ma_bai_giang = :id
                OR (b.slug IS NOT NULL AND lower(b.slug) = lower(:slug))
             LIMIT 1"
        );
        $stmt->execute([':id' => $lessonIdOrSlug, ':slug' => $lessonIdOrSlug]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            throw new NotFoundException('Không tìm thấy bài giảng.');
        }

        $isCmsEditor = $accountId !== null
            && $accountId !== ''
            && (new AccountRepository($pdo))->hasPermission($accountId, 'cms.lessons');

        $isVip = $isCmsEditor || (
            $accountId !== null
            && $accountId !== ''
            && VipEntitlementService::hasActiveVip($pdo, $accountId)
        );

        if (!$isCmsEditor) {
            $lessonPublished = (string) ($row['trang_thai'] ?? '') === 'published'
                && (string) ($row['topic_status'] ?? 'published') === 'published'
                && (string) ($row['subject_status'] ?? 'published') === 'published'
                && ($row['course_status'] === null || (string) $row['course_status'] === 'published');

            if (!$lessonPublished) {
                throw new NotFoundException('Bài giảng chưa được xuất bản hoặc đã lưu trữ.');
            }

            $tier = (string) ($row['muc_truy_cap'] ?? 'free');
            if ($tier === 'free' && ($accountId === null || $accountId === '')) {
                throw new UnauthorizedException('Vui lòng đăng nhập để truy cập bài giảng này.');
            }
            if ($tier !== 'public' && $accountId !== null && $accountId !== '') {
                if (!(new AccountRepository($pdo))->hasPermission($accountId, 'content.published.view')) {
                    throw new ForbiddenException(
                        'Tài khoản của bạn hiện không có quyền xem học liệu đã xuất bản (content.published.view).',
                        'FORBIDDEN'
                    );
                }
            }
            if ($tier === 'vip') {
                if ($accountId === null || $accountId === '') {
                    throw new UnauthorizedException('Vui lòng đăng nhập tài khoản VIP để truy cập bài giảng này.');
                }
                if (!$isVip) {
                    throw new ForbiddenException(
                        'Bài giảng này thuộc học liệu gói VIP/PRE. Vui lòng nâng cấp để truy cập.',
                        'VIP_REQUIRED'
                    );
                }
            }
        }

        return [
            'canonicalLessonId' => (string) $row['ma_bai_giang'],
            'lesson' => $row,
            'isCmsEditor' => $isCmsEditor,
            'isVip' => $isVip,
        ];
    }

    /**
     * Loại bỏ đáp án chuẩn và lời giải khỏi câu hỏi trước khi trả ra công khai / bộ đề luyện tập.
     *
     * @param array<string, mixed> $item
     * @return array<string, mixed>
     */
    private static function stripQuestionAnswerKeys(array $item): array
    {
        unset($item['correctOptionIndex'], $item['shortAnswerKey'], $item['explanation']);
        if (isset($item['propositions']) && is_array($item['propositions'])) {
            $sanitizedProps = [];
            foreach ($item['propositions'] as $prop) {
                if (is_array($prop)) {
                    unset($prop['isCorrect']);
                    $sanitizedProps[] = $prop;
                }
            }
            $item['propositions'] = $sanitizedProps;
        }
        return $item;
    }

    // -------------------------------------------------------------------------
    // 1. KIẾN THỨC TRỌNG TÂM & HÌNH ẢNH MINH HỌA (QTND quản lý -> đồng bộ HS)
    // -------------------------------------------------------------------------

    /** Lấy danh sách đầu mục kiến thức trọng tâm của một bài giảng. */
    public function getLessonKeyPoints(string $lessonId, ?string $accountId = null, bool $legacyOnly = false): array
    {
        if ($this->usesPublishedProjection()) {
            $access = $this->assertLessonReadAccess($lessonId, $accountId);
            $row = $access['lesson'];
            $canonicalId = $access['canonicalLessonId'];
            if ($row['cms_published_key_points'] !== null) {
                if ($legacyOnly) {
                    return ['lessonId' => $canonicalId, 'items' => [], 'version' => (int) ($row['phien_ban'] ?? 1)];
                }
                return [
                    'lessonId' => $canonicalId,
                    'items' => json_decode((string) $row['cms_published_key_points'], true, flags: JSON_THROW_ON_ERROR),
                    'version' => (int) ($row['phien_ban'] ?? 1),
                ];
            }
            // Chỉ rơi về legacy JSON khi người gọi đã vượt qua kiểm tra quyền xem bài giảng ở trên
            return $this->legacyLessonKeyPoints($canonicalId);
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

    public function listComments(string $lessonId, ?string $accountId = null): array
    {
        if ($this->usesCommentsTable()) {
            $access = $this->assertLessonReadAccess($lessonId, $accountId);
            $canonicalId = $access['canonicalLessonId'];
            $rows = DB::connection('pgsql')
                ->table('bai_giang_binh_luan as c')
                ->leftJoin('bai_giang_binh_luan as p', 'p.id', '=', 'c.parent_id')
                ->where('c.ma_bai_giang', $canonicalId)
                ->whereNull('c.deleted_at')
                ->where(static function ($q): void {
                    $q->whereNull('c.parent_id')->orWhereNull('p.deleted_at');
                })
                ->orderByDesc('c.created_at')
                ->limit(200)
                ->get([
                    'c.id', 'c.ma_bai_giang', 'c.ma_tai_khoan', 'c.ten_nguoi_dung',
                    'c.vai_tro', 'c.noi_dung', 'c.parent_id', 'c.luot_thich', 'c.created_at',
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

            return ['lessonId' => $canonicalId, 'items' => $items];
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

        if ($this->usesCommentsTable()) {
            $access = $this->assertLessonReadAccess($lessonId, $userId);
            $canonicalId = $access['canonicalLessonId'];

            $comment = [
                'id' => $commentId,
                'lessonId' => $canonicalId,
                'userId' => $userId,
                'userName' => $userName,
                'userRole' => $userRole,
                'content' => $content,
                'createdAt' => date('Y-m-d H:i'),
                'likes' => 0,
                'parentId' => $parentId,
            ];

            UnitOfWork::withTransaction(static function (PDO $pdo) use ($canonicalId, $commentId, $userId, $userName, $userRole, $content, $parentId): void {
                if ($parentId !== null) {
                    $parentStmt = $pdo->prepare(
                        'SELECT 1 FROM bai_giang_binh_luan
                         WHERE id = :pid AND ma_bai_giang = :lid AND deleted_at IS NULL
                         LIMIT 1'
                    );
                    $parentStmt->execute([':pid' => $parentId, ':lid' => $canonicalId]);
                    if ($parentStmt->fetchColumn() === false) {
                        throw new BadRequestException('Bình luận cha không tồn tại trong bài giảng này.');
                    }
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
                    ':lid' => $canonicalId,
                    ':uid' => $validAccountUuid,
                    ':uname' => $userName,
                    ':urole' => $userRole,
                    ':content' => $content,
                    ':parent_id' => $parentId,
                ]);
            });

            return ['comment' => $comment];
        }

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
            $deletedCount = 0;
            UnitOfWork::withTransaction(static function (PDO $pdo) use ($lessonId, $commentId, $actorId, &$deletedCount): void {
                $validActorUuid = ($actorId !== null && Str::isUuid($actorId)) ? $actorId : null;
                // Xóa mềm đệ quy bình luận gốc cùng toàn bộ các reply con (`parent_id`) để không bao giờ còn reply mồ côi
                $upd = $pdo->prepare(
                    'WITH RECURSIVE target_tree AS (
                       SELECT id
                       FROM bai_giang_binh_luan
                       WHERE id = :cid
                         AND ma_bai_giang = :lid
                         AND deleted_at IS NULL
                       UNION ALL
                       SELECT c.id
                       FROM bai_giang_binh_luan c
                       JOIN target_tree t ON c.parent_id = t.id
                       WHERE c.ma_bai_giang = :lid_child
                         AND c.deleted_at IS NULL
                     )
                     UPDATE bai_giang_binh_luan
                     SET deleted_at = NOW(),
                         deleted_by = CAST(:actor AS uuid)
                     WHERE id IN (SELECT id FROM target_tree)'
                );
                $upd->execute([
                    ':actor' => $validActorUuid,
                    ':cid' => $commentId,
                    ':lid' => $lessonId,
                    ':lid_child' => $lessonId,
                ]);
                $deletedCount = $upd->rowCount();
                if ($deletedCount === 0) {
                    throw new NotFoundException('Không tìm thấy bình luận cần xóa.');
                }
                if ($actorId !== null && trim($actorId) !== '') {
                    (new AuditLogRepository($pdo))->record($actorId, 'CMS_LESSON_COMMENT_DELETED', "{$lessonId}:{$commentId}", [
                        'lessonId' => $lessonId,
                        'commentId' => $commentId,
                        'deletedCount' => $deletedCount,
                    ]);
                }
            });

            return ['ok' => true, 'deletedId' => $commentId, 'deletedCount' => $deletedCount];
        }

        $all = $this->readJson('lesson_comments.json', []);
        if (!isset($all[$lessonId]) || !is_array($all[$lessonId])) {
            throw new NotFoundException('Không tìm thấy bình luận.');
        }
        $before = count($all[$lessonId]);
        $toDelete = [$commentId => true];
        do {
            $added = false;
            foreach ($all[$lessonId] as $c) {
                $cid = (string) ($c['id'] ?? '');
                $pid = (string) ($c['parentId'] ?? '');
                if ($cid !== '' && $pid !== '' && isset($toDelete[$pid]) && !isset($toDelete[$cid])) {
                    $toDelete[$cid] = true;
                    $added = true;
                }
            }
        } while ($added);
        $all[$lessonId] = array_values(array_filter(
            $all[$lessonId],
            static fn (array $c): bool => !isset($toDelete[(string) ($c['id'] ?? '')])
        ));
        $deletedCount = $before - count($all[$lessonId]);
        if ($deletedCount === 0) {
            throw new NotFoundException('Không tìm thấy bình luận cần xóa.');
        }
        $this->writeJson('lesson_comments.json', $all);
        return ['ok' => true, 'deletedId' => $commentId, 'deletedCount' => $deletedCount];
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

    public function getLessonQuestions(string $lessonId, ?string $accountId = null): array
    {
        if ($this->usesQuestionsTable()) {
            $access = $this->assertLessonReadAccess($lessonId, $accountId);
            $canonicalId = $access['canonicalLessonId'];
            $isCmsEditor = $access['isCmsEditor'];
            $isVip = $access['isVip'];
            $isGuest = ($accountId === null || $accountId === '');

            $qb = DB::connection('pgsql')
                ->table('bai_giang_cau_hoi')
                ->where('ma_bai_giang', $canonicalId);

            if ($isCmsEditor) {
                $qb->where('trang_thai', '<>', 'archived');
            } else {
                $qb->where('trang_thai', 'published');
            }

            $rows = $qb->orderBy('id')->get(['id', 'phien_ban', 'payload']);

            $matched = [];
            foreach ($rows as $row) {
                $item = json_decode((string) $row->payload, true);
                if (!is_array($item)) {
                    continue;
                }
                if (!$isCmsEditor && !$isVip && (string) ($item['accessTier'] ?? 'free') === 'vip') {
                    continue;
                }
                $item['version'] = (int) ($row->phien_ban ?? 1);
                if ($isGuest) {
                    $item = self::stripQuestionAnswerKeys($item);
                }
                $matched[] = $item;
            }

            $source = 'lesson_questions';
            if (count($matched) === 0) {
                $topicId = (string) ($access['lesson']['ma_chu_de'] ?? '');
                if ($topicId !== '') {
                    $matched = $this->fallbackTopicQuestionsForLesson(
                        $canonicalId,
                        $topicId,
                        $isGuest,
                        $isVip,
                        $isCmsEditor
                    );
                    $source = 'topic_question_bank';
                }
            }

            return [
                'lessonId' => $canonicalId,
                'source' => $source,
                'total' => count($matched),
                'items' => $matched,
            ];
        }

        $all = $this->readJson('lesson_questions.json', []);
        $matched = array_values(array_filter(
            $all,
            static fn (array $q): bool => ($q['lessonId'] ?? null) === $lessonId
        ));
        return ['lessonId' => $lessonId, 'source' => 'legacy_json', 'total' => count($matched), 'items' => $matched];
    }

    /**
     * Fallback: lấy tối đa 20 câu hỏi thật đã xuất bản + đã duyệt (`cau_hoi`) thuộc cùng `ma_chu_de`
     * khi bài giảng chưa có câu hỏi riêng trong `bai_giang_cau_hoi`.
     * Tuân thủ chặt chẽ trạng thái chuỗi phân cấp (`published`), trạng thái ngân hàng (`active`),
     * phân tầng `public` / `free` / `vip` và ẩn đáp án chuẩn với Khách.
     *
     * @return list<array<string, mixed>>
     */
    private function fallbackTopicQuestionsForLesson(
        string $canonicalLessonId,
        string $topicId,
        bool $isGuest,
        bool $isVip,
        bool $isCmsEditor
    ): array {
        $pdo = DatabaseConnection::getInstance();
        $clauses = [
            'q.ma_chu_de = :topic_id',
            "q.trang_thai = 'published'",
            'q.da_duyet = true',
            "c.trang_thai = 'published'",
            "m.trang_thai = 'published'",
            "(m.ma_khoa IS NULL OR k.trang_thai = 'published')",
            "(q.ma_ngan_hang IS NULL OR b.trang_thai = 'active')",
        ];

        if (!$isCmsEditor) {
            if ($isGuest) {
                $clauses[] = "q.muc_truy_cap = 'public'";
                $clauses[] = "(q.ma_ngan_hang IS NULL OR b.muc_truy_cap = 'public')";
            } elseif (!$isVip) {
                $clauses[] = "q.muc_truy_cap IN ('public', 'free')";
                $clauses[] = "(q.ma_ngan_hang IS NULL OR b.muc_truy_cap IN ('public', 'free'))";
            }
        }

        $whereSql = implode(' AND ', $clauses);
        $stmt = $pdo->prepare(
            "SELECT
               q.ma_cau_hoi, q.ma_chu_de, q.noi_dung, q.dinh_dang_cau, q.muc_do,
               q.du_lieu_cau_hoi, q.dap_an_dung, q.loi_giai, q.muc_truy_cap, q.phien_ban, q.the,
               c.ten_chu_de, c.ma_mon, c.khoi_lop
             FROM cau_hoi q
             JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
             JOIN mon_hoc m ON m.ma_mon = c.ma_mon
             LEFT JOIN khoa_on_luyen k ON k.ma_khoa = m.ma_khoa
             LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
             WHERE {$whereSql}
             ORDER BY
               CASE q.muc_do WHEN 'biet' THEN 1 WHEN 'hieu' THEN 2 WHEN 'van_dung' THEN 3 ELSE 4 END ASC,
               q.created_at ASC,
               q.ma_cau_hoi ASC
             LIMIT 20"
        );
        $stmt->execute([':topic_id' => $topicId]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $subjectUiMap = [
            'TOAN' => 'toan',
            'VAT_LI' => 'ly',
            'HOA_HOC' => 'hoa',
            'SINH_HOC' => 'sinh',
            'LICH_SU' => 'su',
            'DIA_LI' => 'dia',
            'TIENG_ANH' => 'anh',
        ];
        $formatMap = [
            'nhieu_lua_chon' => 'choice',
            'dung_sai' => 'true_false',
            'tra_loi_ngan' => 'short_answer',
        ];
        $levelMap = [
            'biet' => 'nhan_biet',
            'hieu' => 'thong_hieu',
            'van_dung' => 'van_dung',
        ];

        $items = [];
        foreach ($rows as $r) {
            $data = DatabaseConnection::decodeJson($r['du_lieu_cau_hoi'] ?? null, []);
            $answer = DatabaseConnection::decodeJson($r['dap_an_dung'] ?? null, []);
            $data = is_array($data) ? $data : [];
            $answer = is_array($answer) ? $answer : [];

            $rawSubject = strtoupper(trim((string) ($r['ma_mon'] ?? '')));
            $uiSubjectId = $subjectUiMap[$rawSubject] ?? ($rawSubject !== '' ? $rawSubject : 'toan');
            $rawFormat = (string) ($r['dinh_dang_cau'] ?? 'nhieu_lua_chon');
            $uiType = $formatMap[$rawFormat] ?? 'choice';
            $uiLevel = $levelMap[(string) ($r['muc_do'] ?? 'biet')] ?? 'nhan_biet';

            $item = [
                'id' => (string) $r['ma_cau_hoi'],
                'subjectId' => $uiSubjectId,
                'grade' => (int) ($r['khoi_lop'] ?? 12),
                'chapterId' => (string) $r['ma_chu_de'],
                'lessonId' => $canonicalLessonId,
                'topic' => (string) ($r['ten_chu_de'] ?? $r['ma_chu_de']),
                'type' => $uiType,
                'level' => $uiLevel,
                'content' => (string) ($r['noi_dung'] ?? ''),
                'explanation' => (string) ($r['loi_giai'] ?? ''),
                'accessTier' => (string) ($r['muc_truy_cap'] ?? 'free'),
                'status' => 'published',
                'points' => $uiType === 'true_false' ? 1.0 : ($uiType === 'short_answer' ? 0.5 : 0.25),
                'sourceType' => 'bank',
                'version' => (int) ($r['phien_ban'] ?? 1),
            ];

            if (isset($data['imageUrl']) && is_string($data['imageUrl']) && trim($data['imageUrl']) !== '') {
                $item['imageUrl'] = trim($data['imageUrl']);
            }

            if ($uiType === 'choice' && isset($data['phuong_an']) && is_array($data['phuong_an'])) {
                $item['options'] = array_values(array_map('strval', $data['phuong_an']));
                if (isset($answer['index']) && is_numeric($answer['index'])) {
                    $item['correctOptionIndex'] = (int) $answer['index'];
                } elseif (isset($answer['dap_an']) && is_string($answer['dap_an'])) {
                    $letterIdx = ['A' => 0, 'B' => 1, 'C' => 2, 'D' => 3][strtoupper(trim($answer['dap_an']))] ?? null;
                    if ($letterIdx !== null) {
                        $item['correctOptionIndex'] = $letterIdx;
                    }
                }
            } elseif ($uiType === 'true_false' && isset($data['menh_de']) && is_array($data['menh_de'])) {
                $keyMap = is_array($answer['menh_de'] ?? null) ? $answer['menh_de'] : [];
                $props = [];
                foreach (array_values($data['menh_de']) as $idx => $m) {
                    if (!is_array($m)) {
                        continue;
                    }
                    $propId = (string) ($m['id'] ?? (['a', 'b', 'c', 'd'][$idx] ?? ('p' . ($idx + 1))));
                    $props[] = [
                        'id' => $propId,
                        'text' => (string) ($m['text'] ?? $m['noi_dung'] ?? ''),
                        'isCorrect' => (bool) ($keyMap[$propId] ?? false),
                    ];
                }
                $item['propositions'] = $props;
            } elseif ($uiType === 'short_answer' && array_key_exists('gia_tri', $answer) && $answer['gia_tri'] !== null) {
                $item['shortAnswerKey'] = (string) $answer['gia_tri'];
            }

            if ($isGuest) {
                $item = self::stripQuestionAnswerKeys($item);
            }
            $items[] = $item;
        }

        return $items;
    }

    /** Sinh bộ đề luyện tập ngẫu nhiên chuẩn 70% câu hỏi bài giảng + 30% mở rộng (bắt buộc đăng nhập + tôn trọng quota & VIP). */
    public function assemblePracticeSet7030(array $query, string $accountId): array
    {
        $subjectId = trim((string)($query['subjectId'] ?? ''));
        $chapterId = trim((string)($query['chapterId'] ?? ''));
        $lessonId = trim((string)($query['lessonId'] ?? ''));
        $count = max(5, min(50, (int)($query['count'] ?? 15)));

        $pdo = DatabaseConnection::getInstance();
        $practiceRepo = new PracticeRepository($pdo);
        $quota = $practiceRepo->getAccountPracticeQuota($accountId);
        $isVip = (bool) $quota['isVip'];

        if (!$isVip && $quota['dailyLimit'] !== null) {
            $remaining = (int) ($quota['remainingToday'] ?? 0);
            $dailyLimit = (int) $quota['dailyLimit'];
            if ($remaining <= 0 || $count > $remaining) {
                throw new ForbiddenException(
                    "Hạn mức luyện tập miễn phí hôm nay chỉ còn {$remaining}/{$dailyLimit} câu. Vui lòng giảm số câu hoặc nâng cấp gói VIP/PRE.",
                    'DAILY_QUOTA_EXCEEDED'
                );
            }
        }

        if ($lessonId !== '') {
            $lessonAccess = $this->assertLessonReadAccess($lessonId, $accountId);
            $lessonId = $lessonAccess['canonicalLessonId'];
        }

        if ($this->usesQuestionsTable()) {
            $qBuilder = DB::connection('pgsql')
                ->table('bai_giang_cau_hoi AS q')
                ->leftJoin('bai_giang AS b', 'b.ma_bai_giang', '=', 'q.ma_bai_giang')
                ->where('q.trang_thai', 'published')
                ->where(static function ($sub): void {
                    $sub->whereNull('q.ma_bai_giang')->orWhere('b.trang_thai', 'published');
                });

            if (!$isVip) {
                $qBuilder->where(static function ($sub): void {
                    $sub->whereNull('q.ma_bai_giang')
                        ->orWhereIn('b.muc_truy_cap', ['public', 'free']);
                });
            }

            if ($subjectId !== '') {
                $subjectAliases = self::subjectFilterCandidates($subjectId);
                $qBuilder->whereIn(DB::raw('LOWER(q.ma_mon)'), $subjectAliases);
            }
            if ($chapterId !== '') {
                $qBuilder->where('q.ma_chu_de', $chapterId);
            }
            if ($lessonId !== '') {
                $qBuilder->where(static function ($sub) use ($lessonId): void {
                    $sub->whereNull('q.ma_bai_giang')->orWhere('q.ma_bai_giang', $lessonId);
                });
            }

            $rows = $qBuilder->get(['q.payload', 'q.phien_ban']);
            $filtered = [];
            foreach ($rows as $row) {
                $item = json_decode((string) $row->payload, true);
                if (!is_array($item)) {
                    continue;
                }
                if (!$isVip && (string) ($item['accessTier'] ?? 'free') === 'vip') {
                    continue;
                }
                $item['version'] = (int) ($row->phien_ban ?? 1);
                $filtered[] = self::stripQuestionAnswerKeys($item);
            }
        } else {
            $all = $this->readJson('lesson_questions.json', []);
            $filtered = array_values(array_map(
                [self::class, 'stripQuestionAnswerKeys'],
                array_filter($all, static function (array $q) use ($subjectId, $chapterId, $lessonId, $isVip): bool {
                    if (!$isVip && (string) ($q['accessTier'] ?? 'free') === 'vip') {
                        return false;
                    }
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
                })
            ));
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
            ['dia', 'dia_li', 'dia_ly'],
            ['anh', 'tieng_anh'],
            ['van', 'ngu_van'],
            ['tin', 'tin_hoc'],
            ['ktpl', 'gdktpl'],
            ['cong_nghe'],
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
