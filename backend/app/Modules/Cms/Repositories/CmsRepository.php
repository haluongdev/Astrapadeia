<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Repositories;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use PDO;
use Scholyx\Modules\Cms\Services\LessonRevisionService;
use Scholyx\Modules\Cms\Services\QuestionBankService;
use Scholyx\Modules\Curriculum\Services\CurriculumService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\AppError;
use Scholyx\Shared\Exceptions\BadRequestException;

/**
 * CmsRepository — Persistence for `cms_documents` and synchronization with domain tables
 * (`bai_giang`, `cau_hoi`, `de_thi`, `tai_lieu_tri_thuc`).
 */
final class CmsRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @param array<string, mixed> $filters
     * @return array{hasMore: bool, items: array<int, array{id: string, payload: array<string, mixed>, updated_at: mixed}>}
     */
    public function lessons(array $filters, ?string $id = null): array
    {
        $query = DB::connection('pgsql')
            ->table('bai_giang as b')
            ->join('chu_de as c', 'c.ma_chu_de', '=', 'b.ma_chu_de')
            ->leftJoin('cms_documents as d', static function ($join): void {
                $join->on('d.content_id', '=', 'b.ma_bai_giang')->where('d.kind', 'lessons');
            })
            ->leftJoin('accounts as u', 'u.id', '=', 'b.updated_by')
            ->select(
                'b.ma_bai_giang',
                'b.ma_chu_de',
                'b.tieu_de',
                'b.noi_dung',
                'b.trang_thai',
                'b.muc_truy_cap',
                'b.mo_ta',
                'b.thoi_luong_phut',
                'b.thu_tu',
                'b.phien_ban',
                'b.scheduled_publish_at',
                'b.slug',
                'b.meta_title',
                'b.meta_description',
                'b.og_image',
                'b.created_by',
                'b.updated_by',
                'u.full_name as updated_by_name',
                'u.email as updated_by_email',
                'b.created_at',
                'b.updated_at',
                'c.ma_mon',
                'c.khoi_lop',
                'c.ten_chu_de',
                'd.payload'
            );

        if ($id !== null) {
            $query->where('b.ma_bai_giang', $id);
        }
        foreach (['subjectId' => 'c.ma_mon', 'topicId' => 'b.ma_chu_de', 'status' => 'b.trang_thai'] as $filter => $field) {
            if (is_string($filters[$filter] ?? null) && $filters[$filter] !== '') {
                $query->where($field, $filters[$filter]);
            }
        }
        if (is_string($filters['search'] ?? null) && $filters['search'] !== '') {
            $query->where('b.tieu_de', 'ilike', '%' . addcslashes(mb_substr($filters['search'], 0, 120), '\\%_') . '%');
        }

        $page = is_scalar($filters['page'] ?? null) ? max(1, min(100000, (int) $filters['page'])) : 1;
        $rows = $query->orderByDesc('b.updated_at')->orderBy('b.ma_bai_giang')->simplePaginate(40, ['*'], 'page', $page);

        return [
            'hasMore' => $rows->hasMorePages(),
            'items' => array_map(static function ($row): array {
                $legacy = DatabaseConnection::decodeJson($row->payload, []);
                if (!is_array($legacy)) {
                    $legacy = [];
                }
                $payload = [
                    'id' => $row->ma_bai_giang,
                    'title' => $row->tieu_de,
                    'content' => $row->noi_dung,
                    'chapterId' => $row->ma_chu_de,
                    'subjectId' => $row->ma_mon,
                    'topic' => $row->ten_chu_de,
                    'grade' => $row->khoi_lop,
                    'status' => $row->trang_thai,
                    'accessTier' => $row->muc_truy_cap,
                    'description' => $row->mo_ta ?? ($legacy['description'] ?? null),
                    'durationMinutes' => $row->thoi_luong_phut,
                    'displayOrder' => $row->thu_tu,
                    'scheduledPublishAt' => isset($row->scheduled_publish_at) && $row->scheduled_publish_at !== null
                        ? DatabaseConnection::toIso8601((string) $row->scheduled_publish_at)
                        : null,
                    'slug' => $row->slug ?? null,
                    'metaTitle' => $row->meta_title ?? null,
                    'metaDescription' => $row->meta_description ?? null,
                    'ogImage' => $row->og_image ?? null,
                    'createdBy' => $row->created_by,
                    'updatedBy' => $row->updated_by,
                    'updatedByName' => $row->updated_by_name ?: ($row->updated_by_email ?: null),
                    'version' => (int) $row->phien_ban,
                    'updatedBy' => $row->updated_by,
                    'createdAt' => $row->created_at,
                ] + $legacy;

                return [
                    'id' => $row->ma_bai_giang,
                    'payload' => $payload,
                    'updated_at' => $row->updated_at,
                ];
            }, $rows->items()),
        ];
    }

    /**
     * @return array<int, array{id: string, payload: array<string, mixed>, updated_at: mixed}>
     */
    public function listByKind(string $kind, int $limit = 500): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT content_id AS id, payload, updated_at
             FROM public.cms_documents
             WHERE kind = :kind
             ORDER BY updated_at DESC
             LIMIT :lim'
        );
        $stmt->bindValue(':kind', $kind);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        return array_map(static function (array $r): array {
            $payload = DatabaseConnection::decodeJson($r['payload'] ?? '{}', []);
            return [
                'id' => (string)$r['id'],
                'payload' => is_array($payload) ? $payload : [],
                'updated_at' => $r['updated_at'],
            ];
        }, $rows);
    }

    public function upsertDocument(string $kind, string $id, string $payloadJson, string $actorId): void
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO public.cms_documents(kind, content_id, payload, updated_by)
             VALUES (:kind, :id, CAST(:payload AS jsonb), :actor)
             ON CONFLICT (kind, content_id) DO UPDATE SET
               payload = EXCLUDED.payload,
               updated_by = EXCLUDED.updated_by,
               updated_at = NOW()'
        );
        $stmt->execute([
            ':kind' => $kind,
            ':id' => $id,
            ':payload' => $payloadJson,
            ':actor' => $actorId,
        ]);
    }

    /** Retain unknown legacy keys when the compatibility client sends only changed fields. */
    public function mergeLessonDocument(string $id, string $payloadJson, ?string $actorId): void
    {
        $validActor = ($actorId !== null && Str::isUuid($actorId)) ? $actorId : null;
        $stmt = $this->pdo->prepare(
            "INSERT INTO public.cms_documents(kind, content_id, payload, updated_by)
             VALUES ('lessons', :id, CAST(:payload AS jsonb), :actor)
             ON CONFLICT (kind, content_id) DO UPDATE SET
               payload = public.cms_documents.payload || EXCLUDED.payload,
               updated_by = EXCLUDED.updated_by,
               updated_at = NOW()"
        );
        $stmt->execute([':id' => $id, ':payload' => $payloadJson, ':actor' => $validActor]);
    }

    public function deleteDocument(string $kind, string $id): int
    {
        if ($kind === 'lessons') {
            UnitOfWork::acquireAdvisoryLock($this->pdo, 20261208, UnitOfWork::hashStringToInt($id));
            $hasOpenDraft = DB::connection('pgsql')
                ->table('cms_lesson_revisions')
                ->where('lesson_id', $id)
                ->whereIn('state', LessonRevisionService::WORKING_STATES)
                ->exists();
            if ($hasOpenDraft) {
                throw new AppError(
                    'Bài giảng đang có bản revision chưa xuất bản (nháp/chờ duyệt/hẹn giờ). Vui lòng xử lý bản revision trước khi ẩn bài giảng.',
                    409,
                    'LESSON_HAS_OPEN_REVISION'
                );
            }

            return DB::connection('pgsql')
                ->table('bai_giang')
                ->where('ma_bai_giang', $id)
                ->update([
                    'trang_thai' => 'archived',
                    'scheduled_publish_at' => null,
                    'updated_at' => now(),
                    'phien_ban' => DB::raw('phien_ban + 1'),
                ]);
        }

        if ($kind === 'questions') {
            $inPublishedExam = $this->pdo->prepare(
                "SELECT 1
                 FROM cau_hoi_trong_de ctd
                 JOIN de_thi d ON d.ma_de = ctd.ma_de
                 WHERE ctd.ma_cau_hoi = :id
                   AND d.trang_thai = 'published'
                 LIMIT 1"
            );
            $inPublishedExam->execute([':id' => $id]);
            if ($inPublishedExam->fetchColumn() !== false) {
                throw new AppError(
                    'Không thể xóa/lưu trữ câu hỏi đang nằm trong đề thi đã xuất bản.',
                    409,
                    'QUESTION_IN_PUBLISHED_EXAM'
                );
            }

            $stmt = $this->pdo->prepare('DELETE FROM public.cms_documents WHERE kind = :kind AND content_id = :id');
            $stmt->execute([':kind' => $kind, ':id' => $id]);
            $deleted = $stmt->rowCount();

            $arch = $this->pdo->prepare(
                "UPDATE cau_hoi
                 SET trang_thai = 'archived',
                     phien_ban = phien_ban + 1,
                     updated_at = NOW()
                 WHERE ma_cau_hoi = :id"
            );
            $arch->execute([':id' => $id]);
            return max($deleted, $arch->rowCount());
        }

        $stmt = $this->pdo->prepare('DELETE FROM public.cms_documents WHERE kind = :kind AND content_id = :id');
        $stmt->execute([':kind' => $kind, ':id' => $id]);
        $deleted = $stmt->rowCount();

        if ($kind === 'exams') {
            $arch = $this->pdo->prepare("UPDATE de_thi SET trang_thai = 'archived', phien_ban = phien_ban + 1, updated_at = NOW() WHERE ma_de = :id");
            $arch->execute([':id' => $id]);
        } elseif ($kind === 'rag') {
            $chk = $this->pdo->prepare("SELECT COALESCE(nguon_loai, 'manual') FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id LIMIT 1");
            $chk->execute([':id' => $id]);
            if ($chk->fetchColumn() === 'lesson_sync') {
                throw new AppError(
                    'Không thể xóa/lưu trữ tài liệu đồng bộ từ Bài giảng qua mục RAG thủ công; hãy ẩn hoặc lưu trữ Bài giảng nguồn.',
                    409,
                    'RAG_LESSON_SYNC_READONLY'
                );
            }
            $arch = $this->pdo->prepare("UPDATE tai_lieu_tri_thuc SET trang_thai = 'archived', da_duyet = false, updated_at = NOW() WHERE ma_tai_lieu = :id");
            $arch->execute([':id' => $id]);
        }

        return $deleted;
    }

    /**
     * @param array<string, mixed> $doc
     */
    public function syncToDomainTables(
        string $kind,
        string $id,
        array $doc,
        ?string $actorId,
        bool $legacyLesson = false,
        ?int $expectedVersion = null,
        bool $fromRevisionPublish = false
    ): void {
        $validActor = ($actorId !== null && Str::isUuid($actorId)) ? $actorId : null;
        if ($kind === 'lessons') {
            UnitOfWork::acquireAdvisoryLock($this->pdo, 20261208, UnitOfWork::hashStringToInt($id));
            $existing = DB::connection('pgsql')->table('bai_giang')->where('ma_bai_giang', $id)->lockForUpdate()->first();
            $version = (int) ($existing->phien_ban ?? 0);

            if (!$fromRevisionPublish && $existing) {
                $hasOpenDraft = DB::connection('pgsql')
                    ->table('cms_lesson_revisions')
                    ->where('lesson_id', $id)
                    ->whereIn('state', LessonRevisionService::WORKING_STATES)
                    ->exists();
                if ($hasOpenDraft) {
                    throw new AppError(
                        'Bài giảng đang có bản revision đang mở (nháp/chờ duyệt/hẹn giờ). Vui lòng chỉnh sửa và xuất bản trong revision để tránh xung đột phiên bản.',
                        409,
                        'LESSON_HAS_OPEN_REVISION'
                    );
                }
            }

            if (
                ($expectedVersion !== null && $expectedVersion !== $version)
                || ($existing && !$legacyLesson && $expectedVersion === null)
            ) {
                throw new AppError('Bài giảng đã thay đổi hoặc thiếu phiên bản. Hãy tải lại trước khi lưu.', 409, 'LESSON_VERSION_CONFLICT');
            }

            $rawTopic = array_key_exists('chapterId', $doc)
                ? $doc['chapterId']
                : (array_key_exists('ma_chu_de', $doc) ? $doc['ma_chu_de'] : ($existing->ma_chu_de ?? null));
            $topicId = is_string($rawTopic) && trim($rawTopic) !== ''
                ? $this->resolveTopicId(trim($rawTopic))
                : null;

            $rawSlug = array_key_exists('slug', $doc) ? $doc['slug'] : ($existing->slug ?? null);
            $normSlug = is_string($rawSlug) && trim($rawSlug) !== '' ? strtolower(trim($rawSlug)) : null;
            $rawMetaTitle = array_key_exists('metaTitle', $doc)
                ? $doc['metaTitle']
                : (array_key_exists('meta_title', $doc) ? $doc['meta_title'] : ($existing->meta_title ?? null));
            $rawMetaDesc = array_key_exists('metaDescription', $doc)
                ? $doc['metaDescription']
                : (array_key_exists('meta_description', $doc) ? $doc['meta_description'] : ($existing->meta_description ?? null));
            $rawOgImage = array_key_exists('ogImage', $doc)
                ? $doc['ogImage']
                : (array_key_exists('og_image', $doc) ? $doc['og_image'] : ($existing->og_image ?? null));
            $rawScheduled = array_key_exists('scheduledPublishAt', $doc)
                ? $doc['scheduledPublishAt']
                : (array_key_exists('scheduled_publish_at', $doc) ? $doc['scheduled_publish_at'] : ($existing->scheduled_publish_at ?? null));
            $normStatus = (string) ($doc['status'] ?? $existing->trang_thai ?? 'draft');
            $normScheduled = ($normStatus === 'scheduled' && is_string($rawScheduled) && trim($rawScheduled) !== '')
                ? trim($rawScheduled)
                : null;

            $input = [
                'topic' => $topicId,
                'title' => trim((string) ($doc['title'] ?? $doc['tieu_de'] ?? $existing->tieu_de ?? $id)),
                'content' => (string) ($doc['content'] ?? $doc['noi_dung'] ?? $existing->noi_dung ?? ''),
                'status' => $normStatus,
                'tier' => (string) ($doc['accessTier'] ?? $existing->muc_truy_cap ?? 'free'),
                'description' => array_key_exists('description', $doc) ? $doc['description'] : ($existing->mo_ta ?? null),
                'duration' => array_key_exists('durationMinutes', $doc) ? $doc['durationMinutes'] : ($existing->thoi_luong_phut ?? null),
                'ordering' => $doc['displayOrder'] ?? $existing->thu_tu ?? 0,
                'scheduledPublishAt' => $normScheduled,
                'slug' => $normSlug,
                'metaTitle' => is_string($rawMetaTitle) && trim($rawMetaTitle) !== '' ? trim($rawMetaTitle) : null,
                'metaDescription' => is_string($rawMetaDesc) && trim($rawMetaDesc) !== '' ? trim($rawMetaDesc) : null,
                'ogImage' => is_string($rawOgImage) && trim($rawOgImage) !== '' ? trim($rawOgImage) : null,
            ];

            $validator = Validator::make($input, [
                'topic' => 'required|string|max:120',
                'title' => 'required|string|max:250',
                'content' => 'string',
                'status' => 'required|in:draft,in_review,scheduled,published,archived',
                'tier' => 'required|in:public,free,vip',
                'description' => 'nullable|string|max:4000',
                'duration' => 'nullable|integer|min:0|max:100000',
                'ordering' => 'integer|min:0|max:1000000',
                'scheduledPublishAt' => 'nullable|date',
                'slug' => ['nullable', 'string', 'max:160', 'regex:/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/'],
                'metaTitle' => 'nullable|string|max:160',
                'metaDescription' => 'nullable|string|max:320',
                'ogImage' => [
                    'nullable', 'string', 'max:2048',
                    static function (string $attribute, mixed $value, \Closure $fail): void {
                        if (is_string($value) && trim($value) !== '' && !CurriculumService::isAllowedKeyPointImageUrl($value)) {
                            $fail('Ảnh đại diện SEO (ogImage) không hợp lệ.');
                        }
                    },
                ],
            ]);
            if ($validator->fails()) {
                throw new BadRequestException('Thông tin bài giảng không hợp lệ', 'VALIDATION_ERROR', $validator->errors()->toArray());
            }

            if ($input['status'] === 'scheduled') {
                if ($input['scheduledPublishAt'] === null) {
                    throw new BadRequestException('Vui lòng chọn thời điểm hẹn giờ xuất bản cho bài giảng.', 'INVALID_SCHEDULE_TIME');
                }
                $schedTs = strtotime((string) $input['scheduledPublishAt']);
                if ($schedTs === false || $schedTs <= time()) {
                    throw new BadRequestException('Thời điểm hẹn giờ xuất bản phải nằm trong tương lai.', 'INVALID_SCHEDULE_TIME');
                }
                $input['scheduledPublishAt'] = date('c', $schedTs);
            }

            if ($input['slug'] !== null) {
                $slugConflict = DB::connection('pgsql')->table('bai_giang')
                    ->whereRaw('lower(slug) = ?', [$input['slug']])
                    ->where('ma_bai_giang', '<>', $id)
                    ->exists();
                if ($slugConflict) {
                    throw new AppError("Slug '{$input['slug']}' đã tồn tại ở bài giảng khác.", 409, 'SLUG_EXISTS');
                }
            }

            $topic = DB::connection('pgsql')->table('chu_de')->where('ma_chu_de', $input['topic'])->sharedLock()->first();
            if (!$topic || (isset($doc['subjectId']) && strcasecmp((string) $doc['subjectId'], (string) $topic->ma_mon) !== 0)) {
                throw new BadRequestException('Chủ đề không tồn tại hoặc không thuộc môn đã chọn');
            }

            $stmt = $this->pdo->prepare(
                'INSERT INTO bai_giang (
                   ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap,
                   mo_ta, thoi_luong_phut, thu_tu, scheduled_publish_at, slug, meta_title, meta_description, og_image,
                   created_by, updated_by
                 )
                 VALUES (
                   :id, :topic, :title, :content, :status, :tier,
                   :description, :duration, :ordering, :scheduled_at, :slug, :meta_title, :meta_description, :og_image,
                   :creator, :updater
                 )
                 ON CONFLICT (ma_bai_giang) DO UPDATE SET
                   ma_chu_de = EXCLUDED.ma_chu_de,
                   tieu_de = EXCLUDED.tieu_de,
                   noi_dung = EXCLUDED.noi_dung,
                   trang_thai = EXCLUDED.trang_thai,
                   muc_truy_cap = EXCLUDED.muc_truy_cap,
                   mo_ta = EXCLUDED.mo_ta,
                   thoi_luong_phut = EXCLUDED.thoi_luong_phut,
                   thu_tu = EXCLUDED.thu_tu,
                   scheduled_publish_at = EXCLUDED.scheduled_publish_at,
                   slug = EXCLUDED.slug,
                   meta_title = EXCLUDED.meta_title,
                   meta_description = EXCLUDED.meta_description,
                   og_image = EXCLUDED.og_image,
                   updated_by = EXCLUDED.updated_by,
                   updated_at = NOW(),
                   phien_ban = bai_giang.phien_ban + 1'
            );
            $stmt->execute([
                ':id' => $id,
                ':topic' => $input['topic'],
                ':title' => $input['title'],
                ':content' => $input['content'],
                ':status' => $input['status'],
                ':tier' => $input['tier'],
                ':description' => $input['description'],
                ':duration' => $input['duration'],
                ':ordering' => $input['ordering'],
                ':scheduled_at' => $input['scheduledPublishAt'],
                ':slug' => $input['slug'],
                ':meta_title' => $input['metaTitle'],
                ':meta_description' => $input['metaDescription'],
                ':og_image' => $input['ogImage'],
                ':creator' => $validActor,
                ':updater' => $validActor,
            ]);
            return;
        }

        if ($kind === 'rag') {
            $chk = $this->pdo->prepare("SELECT COALESCE(nguon_loai, 'manual') FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id LIMIT 1");
            $chk->execute([':id' => $id]);
            if ($chk->fetchColumn() === 'lesson_sync') {
                throw new AppError(
                    'Tài liệu này được đồng bộ một chiều từ Bài giảng hệ thống; vui lòng chỉnh sửa tại Quản lý Bài giảng.',
                    409,
                    'RAG_LESSON_SYNC_READONLY'
                );
            }
            $tenTaiLieu = trim((string)($doc['title'] ?? $doc['ten_tai_lieu'] ?? $id));
            $noiDung = (string)($doc['contentSnippet'] ?? $doc['content'] ?? $doc['noi_dung'] ?? '');
            $rawSubject = isset($doc['subjectId'])
                ? (string)$doc['subjectId']
                : (isset($doc['ma_mon']) ? (string)$doc['ma_mon'] : null);
            $maMon = $this->resolveSubjectId($rawSubject);
            $approved = ($doc['status'] ?? null) === 'approved' || ($doc['da_duyet'] ?? null) === true;
            $trangThai = $approved ? 'approved' : (($doc['status'] ?? null) === 'revoked' ? 'revoked' : 'draft');
            $rawTier = strtolower(trim((string)($doc['accessTier'] ?? $doc['muc_truy_cap'] ?? 'free')));
            $mucTruyCap = in_array($rawTier, ['public', 'free', 'vip'], true) ? $rawTier : 'free';

            $stmt = $this->pdo->prepare(
                'INSERT INTO tai_lieu_tri_thuc (
                   ma_tai_lieu, ten_tai_lieu, noi_dung, ma_mon, nguon, giay_phep, trang_thai, da_duyet, muc_truy_cap, created_by
                 )
                 VALUES (:id, :title, :content, :subject, :source, :license, :status, CAST(:approved AS boolean), :tier, :actor)
                 ON CONFLICT (ma_tai_lieu) DO UPDATE SET
                   ten_tai_lieu = EXCLUDED.ten_tai_lieu,
                   noi_dung = EXCLUDED.noi_dung,
                   ma_mon = EXCLUDED.ma_mon,
                   nguon = COALESCE(EXCLUDED.nguon, tai_lieu_tri_thuc.nguon),
                   giay_phep = COALESCE(EXCLUDED.giay_phep, tai_lieu_tri_thuc.giay_phep),
                   trang_thai = EXCLUDED.trang_thai,
                   da_duyet = EXCLUDED.da_duyet,
                   muc_truy_cap = EXCLUDED.muc_truy_cap,
                   updated_at = NOW()'
            );
            $stmt->execute([
                ':id' => $id,
                ':title' => $tenTaiLieu,
                ':content' => $noiDung,
                ':subject' => $maMon,
                ':source' => $doc['source'] ?? null,
                ':license' => $doc['license'] ?? null,
                ':status' => $trangThai,
                ':approved' => $approved ? 'true' : 'false',
                ':tier' => $mucTruyCap,
                ':actor' => $actorId,
            ]);
            return;
        }

        if ($kind === 'exams') {
            $rawSubject = isset($doc['subjectId'])
                ? (string)$doc['subjectId']
                : (isset($doc['ma_mon']) ? (string)$doc['ma_mon'] : null);
            $maMon = $this->resolveSubjectId($rawSubject);
            $tieuDe = trim((string)($doc['title'] ?? $doc['tieu_de'] ?? $id));
            $thoiGian = max(5, (int)($doc['durationMinutes'] ?? $doc['thoi_gian_phut'] ?? 50));
            $status = (string)($doc['status'] ?? '');
            $trangThai = in_array($status, ['draft', 'published', 'archived'], true) ? $status : 'draft';
            $tier = (string)($doc['accessTier'] ?? '');
            $mucTruyCap = in_array($tier, ['public', 'free', 'vip'], true) ? $tier : 'free';

            // Kiểm tra bảo vệ tính toàn vẹn của đề thi hiện có (chống rò rỉ câu VIP & hạ trạng thái đề đã có lượt thi)
            $existingStmt = $this->pdo->prepare('SELECT trang_thai, muc_truy_cap FROM de_thi WHERE ma_de = :id LIMIT 1');
            $existingStmt->execute([':id' => $id]);
            $existingExam = $existingStmt->fetch(PDO::FETCH_ASSOC);

            if (is_array($existingExam)) {
                if ($trangThai === 'draft') {
                    $attStmt = $this->pdo->prepare('SELECT COUNT(*)::int FROM bai_lam WHERE ma_de = :id');
                    $attStmt->execute([':id' => $id]);
                    if ((int)$attStmt->fetchColumn() > 0) {
                        throw new AppError(
                            'Đề thi đã có học sinh làm bài, không thể hạ về Bản nháp.',
                            409,
                            'EXAM_IN_USE'
                        );
                    }
                }

                $qStmt = $this->pdo->prepare(
                    'SELECT q.trang_thai, q.da_duyet, q.muc_truy_cap, q.ma_ngan_hang,
                            t.trang_thai AS topic_trang_thai,
                            b.trang_thai AS bank_trang_thai, b.muc_truy_cap AS bank_muc_truy_cap
                     FROM cau_hoi_trong_de ctd
                     JOIN cau_hoi q ON q.ma_cau_hoi = ctd.ma_cau_hoi
                     JOIN chu_de t ON t.ma_chu_de = q.ma_chu_de
                     LEFT JOIN ngan_hang_cau_hoi b ON b.ma_ngan_hang = q.ma_ngan_hang
                     WHERE ctd.ma_de = :id'
                );
                $qStmt->execute([':id' => $id]);
                $examQuestions = $qStmt->fetchAll(PDO::FETCH_ASSOC);

                if ($trangThai === 'published' && $examQuestions === []) {
                    throw new BadRequestException('Đề thi phải có ít nhất 1 câu hỏi trước khi xuất bản.');
                }

                $targetTierRank = QuestionBankService::tierRank($mucTruyCap);
                foreach ($examQuestions as $eq) {
                    $effTier = QuestionBankService::effectiveTier(
                        isset($eq['bank_muc_truy_cap']) ? (string)$eq['bank_muc_truy_cap'] : null,
                        (string)$eq['muc_truy_cap']
                    );
                    if (QuestionBankService::tierRank($effTier) > $targetTierRank) {
                        throw new BadRequestException(
                            "Không thể đặt gói truy cập đề là '{$mucTruyCap}' vì đề chứa câu hỏi có mức truy cập hiệu lực '{$effTier}'."
                        );
                    }
                    if ($trangThai === 'published') {
                        if (
                            (string)$eq['trang_thai'] !== 'published'
                            || !(bool)$eq['da_duyet']
                            || (string)($eq['topic_trang_thai'] ?? 'published') !== 'published'
                            || ($eq['ma_ngan_hang'] !== null && (string)($eq['bank_trang_thai'] ?? '') !== 'active')
                        ) {
                            throw new BadRequestException(
                                'Không thể xuất bản đề vì còn câu hỏi chưa duyệt/xuất bản hoặc thuộc ngân hàng đã lưu trữ.'
                            );
                        }
                    }
                }
            }

            $stmt = $this->pdo->prepare(
                "INSERT INTO de_thi (
                   ma_de, ma_mon, tieu_de, ten_de, loai_de, thoi_gian_phut, trang_thai, muc_truy_cap, created_by
                 )
                 VALUES (:id, :subject, :title, :title, 'thi_thu', :duration, :status, :tier, :actor)
                 ON CONFLICT (ma_de) DO UPDATE SET
                   ma_mon = EXCLUDED.ma_mon,
                   tieu_de = EXCLUDED.tieu_de,
                   ten_de = EXCLUDED.ten_de,
                   thoi_gian_phut = EXCLUDED.thoi_gian_phut,
                   trang_thai = EXCLUDED.trang_thai,
                   muc_truy_cap = EXCLUDED.muc_truy_cap,
                   phien_ban = de_thi.phien_ban + 1,
                   updated_at = NOW()"
            );
            $stmt->execute([
                ':id' => $id,
                ':subject' => $maMon,
                ':title' => $tieuDe,
                ':duration' => $thoiGian,
                ':status' => $trangThai,
                ':tier' => $mucTruyCap,
                ':actor' => $actorId,
            ]);
        }
    }

    private function resolveTopicId(?string $rawTopicId): string
    {
        $trimmed = $rawTopicId !== null ? trim($rawTopicId) : '';
        if ($trimmed === '') {
            throw new BadRequestException('Thiếu mã chủ đề hợp lệ.');
        }
        $check = $this->pdo->prepare('SELECT ma_chu_de FROM chu_de WHERE ma_chu_de = :id LIMIT 1');
        $check->execute([':id' => $trimmed]);
        $found = $check->fetchColumn();
        if (is_string($found) && $found !== '') {
            return $found;
        }
        throw new BadRequestException("Mã chủ đề không tồn tại: {$trimmed}");
    }

    private function resolveSubjectId(?string $rawSubjectId): string
    {
        $trimmed = $rawSubjectId !== null ? trim($rawSubjectId) : '';
        if ($trimmed === '') {
            throw new BadRequestException('Thiếu mã môn học hợp lệ.');
        }
        $map = [
            'toan' => 'TOAN',
            'ly' => 'VAT_LI',
            'vat_ly' => 'VAT_LI',
            'vat_li' => 'VAT_LI',
            'hoa' => 'HOA_HOC',
            'hoa_hoc' => 'HOA_HOC',
            'sinh' => 'SINH_HOC',
            'sinh_hoc' => 'SINH_HOC',
            'su' => 'LICH_SU',
            'lich_su' => 'LICH_SU',
            'dia' => 'DIA_LI',
            'dia_li' => 'DIA_LI',
            'anh' => 'TIENG_ANH',
            'tieng_anh' => 'TIENG_ANH',
        ];
        $lower = strtolower($trimmed);
        $candidate = $map[$lower] ?? strtoupper($trimmed);

        $check = $this->pdo->prepare('SELECT ma_mon FROM mon_hoc WHERE ma_mon = :id LIMIT 1');
        $check->execute([':id' => $candidate]);
        $found = $check->fetchColumn();
        if (is_string($found) && $found !== '') {
            return $found;
        }
        throw new BadRequestException("Mã môn học không tồn tại: {$trimmed}");
    }
}
