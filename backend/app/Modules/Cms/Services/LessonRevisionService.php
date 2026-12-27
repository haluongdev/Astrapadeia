<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use PDO;
use Scholyx\Modules\AI\Services\LessonRagSyncService;
use Scholyx\Modules\Cms\Repositories\AssetRepository;
use Scholyx\Modules\Cms\Repositories\CmsRepository;
use Scholyx\Modules\Curriculum\Services\CurriculumService;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\AppError;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\NotFoundException;

final class LessonRevisionService
{
    /** @var list<string> */
    public const WORKING_STATES = ['draft', 'in_review', 'scheduled'];

    private const DOCUMENT = [
        'id', 'title', 'content', 'subjectId', 'chapterId', 'description',
        'durationMinutes', 'displayOrder', 'accessTier',
        'slug', 'metaTitle', 'metaDescription', 'ogImage',
    ];

    public function run(string $action, string $id, ?string $actor, array $input = []): array
    {
        if (!preg_match('/^[a-zA-Z0-9_-]{1,120}$/D', $id)) {
            throw new BadRequestException('Mã bài giảng không hợp lệ');
        }
        $validActor = ($actor !== null && Str::isUuid($actor)) ? $actor : null;

        $result = UnitOfWork::withTransaction(function (PDO $pdo) use ($action, $id, $validActor, $input): array {
            $db = DB::connection('pgsql');
            UnitOfWork::acquireAdvisoryLock($pdo, 20261208, UnitOfWork::hashStringToInt($id));
            $lessonQuery = $db->table('bai_giang')->where('ma_bai_giang', $id);
            $lesson = (clone $lessonQuery)->lockForUpdate()->first([
                'ma_bai_giang', 'trang_thai', 'phien_ban', 'updated_at', 'created_by', 'updated_by',
                'cms_published_key_points', 'scheduled_publish_at',
            ]);
            if (!$lesson) {
                throw new NotFoundException('Không tìm thấy bài giảng');
            }
            $base = (int) $lesson->phien_ban;
            $query = $db->table('cms_lesson_revisions')->where('lesson_id', $id);
            $draft = (clone $query)->whereIn('state', self::WORKING_STATES)->first();
            if ($action === 'read') {
                return ['draft' => $this->response($draft), 'publishedVersion' => $base];
            }
            if ($action === 'show') {
                $revisionId = $input['revisionId'] ?? '';
                if (!Str::isUuid($revisionId)) {
                    throw new BadRequestException('Revision không hợp lệ');
                }
                $historic = (clone $query)->where('id', $revisionId)->whereNotIn('state', self::WORKING_STATES)->first();
                if (!$historic) {
                    throw new NotFoundException('Không tìm thấy revision của bài');
                }
                return ['revision' => $this->response($historic)];
            }
            if ($action === 'history') {
                return ['items' => (clone $query)->whereNotIn('state', self::WORKING_STATES)->orderByDesc('updated_at')->orderByDesc('id')
                    ->limit(50)->get(['id', 'state', 'version', 'base_version', 'published_version', 'updated_by', 'updated_at', 'published_at'])];
            }
            if ($action === 'compare') {
                $repo = new CmsRepository($pdo);
                $leftRef = trim((string) ($input['left'] ?? 'published'));
                $rightRef = trim((string) ($input['right'] ?? 'draft'));
                return [
                    'left' => $this->resolveCompareSnapshot($repo, $lesson, $query, $draft, $id, $leftRef),
                    'right' => $this->resolveCompareSnapshot($repo, $lesson, $query, $draft, $id, $rightRef),
                    'publishedVersion' => $base,
                ];
            }
            $audit = new AuditLogRepository($pdo);
            $expected = $input['expectedVersion'] ?? null;
            if (!is_int($expected) || $expected < 1) {
                throw new BadRequestException('Cần expectedVersion nguyên dương');
            }
            $repo = new CmsRepository($pdo);
            if ($action === 'create' || $action === 'restore') {
                if ($draft || $base !== $expected) {
                    $this->conflict($base, $draft);
                }
                if ($action === 'restore') {
                    $sourceId = $input['revisionId'] ?? null;
                    if (!is_string($sourceId) || !Str::isUuid($sourceId)) {
                        throw new BadRequestException('Revision không hợp lệ');
                    }
                    $source = (clone $query)->where('id', $sourceId)->whereNotIn('state', self::WORKING_STATES)->first();
                    if (!$source) {
                        throw new NotFoundException('Không tìm thấy revision của bài');
                    }
                    $snapshot = json_decode($source->snapshot, true, flags: JSON_THROW_ON_ERROR);
                    $current = $this->checkAssets($snapshot['assetLinks']);
                    if ($current !== $snapshot['assetTokens']) {
                        throw new AppError('Tài nguyên lịch sử đã thay đổi; không thể khôi phục nguyên trạng.', 409, 'REVISION_ASSET_CHANGED');
                    }
                } else {
                    $snapshot = $this->capture($repo, $lesson, $id, false);
                }
                $revId = (string) Str::uuid();
                $db->table('cms_lesson_revisions')->insert([
                    'id' => $revId, 'lesson_id' => $id, 'base_version' => $base, 'state' => 'draft',
                    'snapshot' => $this->json($snapshot), 'created_by' => $validActor, 'updated_by' => $validActor,
                ]);
                $audit->record($validActor, 'CMS_REVISION_' . strtoupper($action), $id, ['revisionId' => $revId]);
                return ['draft' => $this->response((clone $query)->where('id', $revId)->first()), 'publishedVersion' => $base];
            }
            if (!$draft || $draft->id !== ($input['draftId'] ?? null) || (int) $draft->version !== $expected
                || ($action !== 'cancel' && (int) $draft->base_version !== $base)) {
                $this->conflict($base, $draft);
            }
            $row = (clone $query)->where('id', $draft->id);
            $snapshot = json_decode($draft->snapshot, true, flags: JSON_THROW_ON_ERROR);
            if ($action === 'save') {
                if ((string) $draft->state === 'scheduled') {
                    throw new AppError(
                        'Bản revision đang được hẹn giờ xuất bản; vui lòng trả về nháp trước khi chỉnh sửa.',
                        409,
                        'REVISION_SCHEDULED_LOCKED'
                    );
                }
                $snapshot = $this->edit($snapshot, $input, $id);
                $row->update(['snapshot' => $this->json($snapshot), 'version' => $expected + 1, 'updated_by' => $validActor, 'updated_at' => now()]);
                return ['draft' => $this->response($row->first()), 'publishedVersion' => $base];
            }
            if ($action === 'submit_review') {
                if ((string) $draft->state !== 'draft') {
                    throw new BadRequestException('Chỉ có thể gửi duyệt từ trạng thái Bản nháp.');
                }
                $row->update([
                    'state' => 'in_review',
                    'scheduled_publish_at' => null,
                    'version' => $expected + 1,
                    'updated_by' => $validActor,
                    'updated_at' => now(),
                ]);
                $audit->record($validActor, 'CMS_REVISION_SUBMIT_REVIEW', $id, ['revisionId' => $draft->id]);
                return ['draft' => $this->response($row->first()), 'publishedVersion' => $base];
            }
            if ($action === 'return_draft') {
                if (!in_array((string) $draft->state, ['in_review', 'scheduled'], true)) {
                    throw new BadRequestException('Chỉ có thể trả về nháp từ trạng thái Chờ duyệt hoặc Hẹn giờ.');
                }
                $row->update([
                    'state' => 'draft',
                    'scheduled_publish_at' => null,
                    'version' => $expected + 1,
                    'updated_by' => $validActor,
                    'updated_at' => now(),
                ]);
                $audit->record($validActor, 'CMS_REVISION_RETURN_DRAFT', $id, [
                    'revisionId' => $draft->id,
                    'from' => $draft->state,
                ]);
                return ['draft' => $this->response($row->first()), 'publishedVersion' => $base];
            }
            if ($action === 'schedule') {
                $rawScheduledAt = $input['scheduledPublishAt'] ?? null;
                if (!is_string($rawScheduledAt) || trim($rawScheduledAt) === '') {
                    throw new BadRequestException('Vui lòng chọn thời điểm hẹn giờ xuất bản hợp lệ.', 'INVALID_SCHEDULE_TIME');
                }
                $scheduledTs = strtotime($rawScheduledAt);
                if ($scheduledTs === false || $scheduledTs <= time()) {
                    throw new BadRequestException('Thời điểm hẹn giờ xuất bản phải nằm trong tương lai.', 'INVALID_SCHEDULE_TIME');
                }
                if ($this->checkAssets($snapshot['assetLinks']) !== $snapshot['assetTokens']) {
                    throw new AppError('Tài nguyên đã thay đổi từ lúc lưu nháp.', 409, 'REVISION_ASSET_CHANGED');
                }
                $doc = $snapshot['document'];
                if (!trim((string) ($doc['content'] ?? '')) && empty($snapshot['assetLinks'])) {
                    throw new BadRequestException('Cần có nội dung hoặc tài nguyên để hẹn giờ xuất bản.');
                }
                $scheduledIso = date('c', $scheduledTs);
                $row->update([
                    'state' => 'scheduled',
                    'scheduled_publish_at' => $scheduledIso,
                    'version' => $expected + 1,
                    'updated_by' => $validActor,
                    'updated_at' => now(),
                ]);
                $audit->record($validActor, 'CMS_REVISION_SCHEDULE', $id, [
                    'revisionId' => $draft->id,
                    'scheduledPublishAt' => $scheduledIso,
                ]);
                return ['draft' => $this->response($row->first()), 'publishedVersion' => $base];
            }
            if ($action === 'cancel') {
                $row->update(['state' => 'archived', 'scheduled_publish_at' => null, 'updated_by' => $validActor, 'updated_at' => now()]);
            } elseif ($action === 'publish') {
                if ($this->checkAssets($snapshot['assetLinks']) !== $snapshot['assetTokens']) {
                    throw new AppError('Tài nguyên đã thay đổi từ lúc lưu nháp.', 409, 'REVISION_ASSET_CHANGED');
                }
                $doc = $snapshot['document'];
                if (!trim($doc['content']) && !$snapshot['assetLinks']) {
                    throw new BadRequestException('Cần có nội dung hoặc tài nguyên để xuất bản');
                }
                if ($lesson->trang_thai === 'published' && !(clone $query)->where('published_version', $base)->exists()) {
                    $before = $this->capture($repo, $lesson, $id, false);
                    $db->table('cms_lesson_revisions')->insert([
                        'id' => (string) Str::uuid(), 'lesson_id' => $id, 'state' => 'published', 'base_version' => $base,
                        'published_version' => $base, 'published_at' => $lesson->updated_at ?? now(),
                        'snapshot' => $this->json($before), 'created_by' => $lesson->created_by, 'updated_by' => $lesson->updated_by,
                    ]);
                }
                // Tắt syncLessonRag ở lời gọi lồng bên trong; chỉ đồng bộ 1 lần duy nhất SAU KHI lưu cms_published_key_points & commit xong.
                (new CmsService())->upsert(
                    $validActor,
                    'lessons',
                    $id,
                    $doc + ['status' => 'published', 'scheduledPublishAt' => null, 'expectedVersion' => $base, 'assetLinks' => $snapshot['assetLinks']],
                    syncLessonRag: false,
                    fromRevisionPublish: true
                );
                $lessonQuery->update([
                    'cms_published_key_points' => $this->json($snapshot['keyPoints']),
                    'scheduled_publish_at' => null,
                ]);
                $actual = (int) $lessonQuery->value('phien_ban');
                if ($actual !== $base + 1) {
                    throw new \LogicException('Unexpected Published projection version');
                }
                $base = $actual;
                $row->update([
                    'state' => 'published',
                    'scheduled_publish_at' => null,
                    'published_version' => $base,
                    'published_at' => now(),
                    'updated_by' => $validActor,
                    'updated_at' => now(),
                ]);
            } else {
                throw new \LogicException('Unknown revision action');
            }
            $auditAction = !empty($input['_scheduledRun']) ? 'CMS_SCHEDULED_PUBLISH_LESSON' : ('CMS_REVISION_' . strtoupper($action));
            $audit->record($validActor, $auditAction, $id, ['revisionId' => $draft->id, 'publishedVersion' => $base]);
            return ['draft' => null, 'publishedVersion' => $base];
        });

        if ($action === 'publish') {
            try {
                (new LessonRagSyncService())->syncLesson($id, $validActor, triggerIndexing: true);
            } catch (\Throwable) {
                // Non-fatal: xuất bản bài giảng đã commit xong, không để lỗi AI service chặn publish
            }
        }

        return $result;
    }

    private function resolveCompareSnapshot(
        CmsRepository $repo,
        object $lesson,
        \Illuminate\Database\Query\Builder $query,
        ?object $openDraft,
        string $lessonId,
        string $ref
    ): array {
        if ($ref === 'published') {
            $snap = $this->capture($repo, $lesson, $lessonId, false);
            unset($snap['assetTokens']);
            return $snap + [
                'id' => 'published',
                'label' => 'Bản hiện hành (v' . (int) $lesson->phien_ban . ')',
                'state' => (string) $lesson->trang_thai,
                'version' => (int) $lesson->phien_ban,
                'updatedAt' => $lesson->updated_at ? DatabaseConnection::toIso8601((string) $lesson->updated_at) : null,
            ];
        }
        if ($ref === 'draft') {
            if (!$openDraft) {
                throw new NotFoundException('Bài giảng hiện không có bản nháp đang mở để so sánh.');
            }
            return $this->response($openDraft) + ['label' => 'Bản đang chỉnh sửa (' . $openDraft->state . ' v' . (int) $openDraft->version . ')'];
        }
        if (!Str::isUuid($ref)) {
            throw new BadRequestException("Tham chiếu revision '{$ref}' không hợp lệ.");
        }
        $revRow = (clone $query)->where('id', $ref)->first();
        if (!$revRow) {
            throw new NotFoundException('Không tìm thấy revision cần so sánh.');
        }
        $label = $revRow->published_version
            ? ('Bản lịch sử v' . (int) $revRow->published_version)
            : ('Revision ' . substr((string) $revRow->id, 0, 8) . ' (' . $revRow->state . ')');
        return $this->response($revRow) + ['label' => $label];
    }

    private function capture(CmsRepository $repo, object $lesson, string $id, bool $strict = true): array
    {
        $doc = array_intersect_key($repo->lessons([], $id)['items'][0]['payload'], array_flip(self::DOCUMENT));
        $links = array_map(static fn (object $a): array => ['id' => $a->id, 'vai_tro' => $a->vai_tro, 'ghi_chu' => $a->ghi_chu], AssetRepository::links('bai_giang', $id));
        return [
            'document' => $doc, 'assetLinks' => $links, 'assetTokens' => $this->checkAssets($links, $strict),
            'keyPoints' => $lesson->cms_published_key_points === null
                ? (new CurriculumService())->legacyLessonKeyPoints($id)['items']
                : json_decode($lesson->cms_published_key_points, true, flags: JSON_THROW_ON_ERROR),
        ];
    }

    private function edit(array $snapshot, array $input, string $id): array
    {
        $validator = Validator::make($input, [
            'document' => 'required|array:' . implode(',', self::DOCUMENT), 'document.id' => 'required|string|in:' . $id,
            'document.title' => 'required|string|max:250', 'document.content' => 'present|string',
            'document.subjectId' => 'required|string|max:120', 'document.chapterId' => 'required|string|max:120',
            'document.description' => 'nullable|string|max:4000', 'document.durationMinutes' => 'nullable|integer|min:0|max:100000',
            'document.displayOrder' => 'required|integer|min:0|max:1000000', 'document.accessTier' => 'required|in:public,free,vip',
            'document.slug' => ['nullable', 'string', 'max:160', 'regex:/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/'],
            'document.metaTitle' => 'nullable|string|max:160',
            'document.metaDescription' => 'nullable|string|max:320',
            'document.ogImage' => [
                'nullable', 'string', 'max:2048',
                static function (string $attribute, mixed $value, \Closure $fail): void {
                    if (is_string($value) && trim($value) !== '' && !CurriculumService::isAllowedKeyPointImageUrl($value)) {
                        $fail('Ảnh đại diện SEO (ogImage) phải là URL https:// hoặc ảnh từ Kho Media CMS.');
                    }
                },
            ],
            'assetLinks' => 'present|array|list|max:100', 'assetLinks.*' => 'array:id,vai_tro,ghi_chu',
            'assetLinks.*.id' => 'required|uuid|distinct:ignore_case', 'assetLinks.*.vai_tro' => 'required|in:attachment,document,image,video,cover',
            'assetLinks.*.ghi_chu' => 'nullable|string|max:1000',
            'keyPoints' => 'present|array|list|max:100', 'keyPoints.*' => 'array:id,title,content,category,order,videoTimestampSec,formulas,image',
            'keyPoints.*.id' => 'required|string|max:160|distinct', 'keyPoints.*.title' => 'required|string|max:250',
            'keyPoints.*.content' => 'required|string', 'keyPoints.*.category' => 'required|in:khai_niem,cong_thuc,phuong_phap,vi_du,luu_y',
            'keyPoints.*.videoTimestampSec' => 'nullable|integer|min:0', 'keyPoints.*.formulas' => 'nullable|array|list|max:50',
            'keyPoints.*.formulas.*' => 'string', 'keyPoints.*.image' => 'nullable|array:url,caption,sourceName,sourceUrl',
            'keyPoints.*.image.url' => [
                'required_with:keyPoints.*.image',
                'string',
                'max:2048',
                static function (string $attribute, mixed $value, \Closure $fail): void {
                    if (!is_string($value) || !CurriculumService::isAllowedKeyPointImageUrl($value)) {
                        $fail('Đường dẫn ảnh minh họa phải là URL https:// hoặc ảnh từ Kho Media CMS.');
                    }
                },
            ],
            'keyPoints.*.image.caption' => 'nullable|string', 'keyPoints.*.image.sourceName' => 'nullable|string',
            'keyPoints.*.image.sourceUrl' => [
                'nullable',
                'string',
                'max:2048',
                static function (string $attribute, mixed $value, \Closure $fail): void {
                    if (is_string($value) && trim($value) !== '' && !CurriculumService::isAllowedKeyPointImageUrl($value)) {
                        $fail('Đường dẫn nguồn ảnh không hợp lệ.');
                    }
                },
            ],
        ]);
        if ($validator->fails()) {
            throw new BadRequestException('Bản nháp không hợp lệ', 'VALIDATION_ERROR', $validator->errors()->toArray());
        }
        $doc = $input['document'];
        $doc['slug'] = isset($doc['slug']) && trim((string) $doc['slug']) !== '' ? strtolower(trim((string) $doc['slug'])) : null;
        $doc['metaTitle'] = isset($doc['metaTitle']) && trim((string) $doc['metaTitle']) !== '' ? trim((string) $doc['metaTitle']) : null;
        $doc['metaDescription'] = isset($doc['metaDescription']) && trim((string) $doc['metaDescription']) !== '' ? trim((string) $doc['metaDescription']) : null;
        $doc['ogImage'] = isset($doc['ogImage']) && trim((string) $doc['ogImage']) !== '' ? trim((string) $doc['ogImage']) : null;
        if ($doc['slug'] !== null) {
            $slugTaken = DB::connection('pgsql')->table('bai_giang')
                ->whereRaw('lower(slug) = ?', [$doc['slug']])
                ->where('ma_bai_giang', '<>', $id)
                ->exists();
            if ($slugTaken) {
                throw new AppError("Slug '{$doc['slug']}' đã được sử dụng bởi bài giảng khác.", 409, 'SLUG_EXISTS');
            }
        }
        $topic = DB::connection('pgsql')->table('chu_de')->where('ma_chu_de', $doc['chapterId'])->sharedLock()->first();
        $normalizedDocSubject = \Scholyx\Modules\Course\Validators\CourseValidator::optionalSubjectId((string) $doc['subjectId'])
            ?? strtoupper(trim((string) $doc['subjectId']));
        if (!$topic || strcasecmp($normalizedDocSubject, (string) $topic->ma_mon) !== 0) {
            throw new BadRequestException('Chủ đề không thuộc môn đã chọn');
        }
        $doc['subjectId'] = (string) $topic->ma_mon;
        $snapshot['document'] = $doc;
        $tokens = $this->checkAssets($input['assetLinks']);
        $existing = array_combine(array_map('strtolower', array_column($snapshot['assetLinks'], 'id')), $snapshot['assetTokens']);
        foreach ($input['assetLinks'] as $index => $link) {
            $previous = $existing[strtolower($link['id'])] ?? null;
            if ($previous !== null && $previous !== $tokens[$index]) {
                throw new AppError('Tài nguyên đã đổi. Gỡ liên kết đã đổi và lưu trước khi thêm lại.', 409, 'REVISION_ASSET_CHANGED');
            }
        }
        $snapshot['assetLinks'] = $input['assetLinks'];
        $snapshot['assetTokens'] = $tokens;
        $snapshot['keyPoints'] = CurriculumService::normalizeLessonKeyPoints($id, $input['keyPoints']);
        if (count($snapshot['keyPoints']) !== count($input['keyPoints'])) {
            throw new BadRequestException('Kiến thức trọng tâm không hợp lệ');
        }
        if (strlen($this->json($snapshot)) > CmsService::MAX_DOCUMENT_BYTES) {
            throw new BadRequestException('Bản nháp vượt 200.000 byte; không lưu một phần', 'REVISION_TOO_LARGE');
        }
        return $snapshot;
    }

    private function checkAssets(array $links, bool $strict = true): array
    {
        if ($strict && count(array_filter($links, static fn ($link) => $link['vai_tro'] === 'cover')) > 1) {
            throw new BadRequestException('Chỉ được chọn một ảnh bìa');
        }
        $ids = array_map(static fn ($l) => strtolower($l['id']), $links);
        $assets = DB::connection('pgsql')->table('cms_assets')->whereIn('id', $ids)->orderBy('id')->sharedLock()
            ->get(['id', 'loai_tai_nguyen', 'trang_thai', 'updated_at', 'checksum_sha256', 'duong_dan', 'video_id'])->keyBy('id');
        $tokens = [];
        foreach ($links as $i => $link) {
            $asset = $assets->get($ids[$i]);
            $role = $link['vai_tro'] === 'cover' ? 'image' : $link['vai_tro'];
            if ($strict && (!$asset || $asset->trang_thai !== 'active' || ($role !== 'attachment' && $role !== $asset->loai_tai_nguyen))) {
                throw new AppError('Tài nguyên của revision không còn khả dụng hoặc sai loại.', 409, 'REVISION_ASSET_CHANGED');
            }
            $tokens[] = hash('sha256', $this->json($asset));
        }
        return $tokens;
    }

    private function response(?object $row): ?array
    {
        if (!$row) return null;
        $data = json_decode($row->snapshot, true, flags: JSON_THROW_ON_ERROR);
        unset($data['assetTokens'], $data['legacyAttachmentsJson']);
        return $data + [
            'id' => $row->id,
            'version' => (int) $row->version,
            'baseVersion' => (int) $row->base_version,
            'updatedAt' => $row->updated_at,
            'state' => $row->state,
            'scheduledPublishAt' => isset($row->scheduled_publish_at) && $row->scheduled_publish_at !== null
                ? DatabaseConnection::toIso8601((string) $row->scheduled_publish_at)
                : null,
            'createdAt' => $row->created_at,
            'createdBy' => $row->created_by,
            'updatedBy' => $row->updated_by,
            'publishedVersion' => $row->published_version,
            'publishedAt' => $row->published_at,
        ];
    }

    private function conflict(int $base, ?object $draft): never
    {
        throw new AppError('Phiên bản đã thay đổi. Không ghi đè dữ liệu.', 409, 'LESSON_REVISION_CONFLICT', [
            'publishedVersion' => $base, 'draftVersion' => $draft ? (int) $draft->version : null,
        ]);
    }

    private function json(mixed $value): string
    {
        return json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    }
}
