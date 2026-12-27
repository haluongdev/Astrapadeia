<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Modules\Cms\Repositories\AssetRepository;
use Scholyx\Modules\Cms\Services\AssetUpload;
use Scholyx\Modules\Cms\Services\CmsStorage;
use Scholyx\Modules\Lesson\Repositories\LessonRepository;
use Scholyx\Modules\Lesson\Services\LessonService;
use Scholyx\Modules\Lesson\Validators\LessonValidator;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Exceptions\AppError;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Exceptions\UnauthorizedException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\ResponseHeaderBag;

final class CmsAssetApiController
{
    /** @var list<string> */
    public const PUBLIC_IMAGE_MIME_ALLOWLIST = [
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/gif',
    ];

    public function __construct(private readonly AssetUpload $upload)
    {
    }

    /**
     * @param array<string, mixed> $input
     * @param array<string, mixed> $rules
     * @return array<string, mixed>
     */
    private function validate(array $input, array $rules): array
    {
        $validator = Validator::make($input, $rules);
        if ($validator->fails()) {
            throw new BadRequestException('Dữ liệu tài nguyên không hợp lệ', 'VALIDATION_ERROR', $validator->errors()->toArray());
        }
        return $validator->validated();
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $this->validate($request->query(), [
            'search' => 'nullable|string|max:200',
            'type' => 'nullable|in:document,image,video',
            'format' => 'nullable|alpha_num|max:12',
            'status' => 'nullable|in:active,archived,all',
            'uploader' => 'nullable|uuid',
            'from' => 'nullable|date_format:Y-m-d',
            'to' => 'nullable|date_format:Y-m-d',
            'lesson' => 'nullable|string|max:120',
            'topic' => 'nullable|string|max:120',
            'subject' => 'nullable|string|max:120',
            'page' => 'nullable|integer|min:1|max:100000',
        ]);

        if (isset($filters['uploader']) && !DB::connection('pgsql')->table('accounts')->where('id', $filters['uploader'])->exists()) {
            throw new BadRequestException('Người tải không hợp lệ');
        }
        foreach (['lesson' => 'bai_giang', 'topic' => 'chu_de'] as $filter => $table) {
            if (isset($filters[$filter]) && !DB::connection('pgsql')->table($table)->where('ma_' . $table, $filters[$filter])->exists()) {
                throw new BadRequestException(ucfirst($filter) . ' không hợp lệ');
            }
        }
        if (isset($filters['subject']) && !DB::connection('pgsql')->table('mon_hoc')->where('ma_mon', $filters['subject'])->exists()) {
            throw new BadRequestException('Môn học không hợp lệ');
        }

        $query = AssetRepository::listQuery();
        $statusFilter = $filters['status'] ?? 'active';
        if ($statusFilter !== 'all') {
            $query->where('a.trang_thai', $statusFilter);
        }
        if (!empty($filters['search'])) {
            $value = addcslashes($filters['search'], '\\%_');
            $query->where('a.ten_tai_nguyen', 'ilike', '%' . $value . '%');
        }
        foreach (['type' => 'loai_tai_nguyen', 'format' => 'dinh_dang', 'uploader' => 'nguoi_tai_len'] as $filter => $field) {
            if (!empty($filters[$filter])) {
                $query->where('a.' . $field, $filters[$filter]);
            }
        }
        if (isset($filters['from'])) {
            $query->whereDate('a.created_at', '>=', $filters['from']);
        }
        if (isset($filters['to'])) {
            $query->whereDate('a.created_at', '<=', $filters['to']);
        }
        foreach (['lesson' => 'bai_giang', 'topic' => 'chu_de'] as $filter => $table) {
            if (isset($filters[$filter])) {
                $query->whereExists(
                    DB::connection('pgsql')->table($table . '_tai_nguyen')
                        ->selectRaw('1')
                        ->whereColumn('tai_nguyen_id', 'a.id')
                        ->where($table . '_id', $filters[$filter])
                );
            }
        }
        if (isset($filters['subject'])) {
            $subject = $filters['subject'];
            $query->where(static function ($q) use ($subject): void {
                $q->whereExists(
                    DB::connection('pgsql')->table('bai_giang_tai_nguyen as bl')
                        ->join('bai_giang as lesson', 'lesson.ma_bai_giang', '=', 'bl.bai_giang_id')
                        ->join('chu_de as topic', 'topic.ma_chu_de', '=', 'lesson.ma_chu_de')
                        ->selectRaw('1')
                        ->whereColumn('bl.tai_nguyen_id', 'a.id')
                        ->where('topic.ma_mon', $subject)
                )->orWhereExists(
                    DB::connection('pgsql')->table('chu_de_tai_nguyen as tl')
                        ->join('chu_de as topic', 'topic.ma_chu_de', '=', 'tl.chu_de_id')
                        ->selectRaw('1')
                        ->whereColumn('tl.tai_nguyen_id', 'a.id')
                        ->where('topic.ma_mon', $subject)
                );
            });
        }

        $rows = $query->orderByDesc('a.created_at')->orderBy('a.id')->simplePaginate(24, ['*'], 'page', (int) ($filters['page'] ?? 1));
        return ScholyxJsonResponse::noStore(['items' => $rows->items(), 'hasMore' => $rows->hasMorePages()]);
    }

    public function show(string $assetId): JsonResponse
    {
        $asset = AssetRepository::listQuery()->where('a.id', $assetId)->first();
        if (!$asset) {
            throw new NotFoundException('Không tìm thấy tài nguyên');
        }
        return ScholyxJsonResponse::noStore(['asset' => $asset]);
    }

    /**
     * @return array<string, mixed>
     */
    private function metadata(Request $request, bool $allowStatus = false): array
    {
        $rules = [
            'ten_tai_nguyen' => 'required|string|max:200',
            'mo_ta' => 'nullable|string|max:4000',
        ];
        $keys = ['ten_tai_nguyen', 'mo_ta'];
        if ($allowStatus) {
            $rules['trang_thai'] = 'sometimes|in:active,archived';
            $keys[] = 'trang_thai';
        }
        return $this->validate($request->only($keys), $rules);
    }

    public function store(Request $request): JsonResponse
    {
        $meta = $this->metadata($request);
        $source = $this->validate($request->only(['source', 'url']), [
            'source' => 'required|in:upload,youtube',
            'url' => 'required_if:source,youtube|nullable|string|max:2048',
        ]);
        $category = $this->validate($request->only('storage_category'), [
            'storage_category' => 'nullable|in:lesson',
        ])['storage_category'] ?? null;

        if ($category && $source['source'] !== 'upload') {
            throw new BadRequestException('Chỉ phân nhóm thư mục cho file upload');
        }

        $id = Str::uuid()->toString();
        $actor = ScholyxRequestInput::actorId($request);
        if ($source['source'] === 'youtube') {
            $video = AssetUpload::youtubeId((string) $source['url']);
            $file = [
                'nguon_tai_nguyen' => 'youtube',
                'loai_tai_nguyen' => 'video',
                'dinh_dang' => 'youtube',
                'video_id' => $video,
                'url_nguon' => 'https://www.youtube.com/watch?v=' . $video,
                'storage_disk' => CmsStorage::PRIVATE,
                'trang_thai' => 'active',
            ];
        } else {
            $this->validate($request->all(), ['file' => 'required|file']);
            $file = $this->upload->store($request->file('file'), $category === 'lesson') + ['trang_thai' => 'active'];
        }

        try {
            DB::connection('pgsql')->transaction(static function () use ($meta, $file, $id, $actor): void {
                DB::connection('pgsql')->table('cms_assets')->insert($meta + $file + [
                    'id' => $id,
                    'nguoi_tai_len' => $actor,
                ]);
                self::recordAudit($actor, 'CMS_ASSET_CREATE', 'cms_assets:' . $id, [
                    'source' => $file['nguon_tai_nguyen'],
                    'type' => $file['loai_tai_nguyen'],
                    'disk' => $file['storage_disk'],
                ]);
            });
        } catch (\Throwable $exception) {
            $this->cleanup($file['duong_dan'] ?? null, $file['storage_disk'] ?? null);
            throw $exception;
        }

        return $this->show($id);
    }

    public function presignUpload(Request $request): JsonResponse
    {
        $input = $this->validate($request->only(['filename', 'mime_type', 'size_bytes', 'storage_category']), [
            'filename' => 'required|string|max:240',
            'mime_type' => 'required|string|max:150',
            'size_bytes' => 'required|integer|min:1',
            'storage_category' => 'nullable|in:lesson',
        ]);

        try {
            $prepared = $this->upload->preparePresignedUpload(
                (string) $input['filename'],
                (string) $input['mime_type'],
                (int) $input['size_bytes'],
                ($input['storage_category'] ?? null) === 'lesson'
            );
        } catch (\RuntimeException $e) {
            throw new BadRequestException($e->getMessage(), 'PRESIGNED_UPLOAD_UNAVAILABLE');
        }

        return ScholyxJsonResponse::noStore($prepared);
    }

    public function completePresignedUpload(Request $request): JsonResponse
    {
        $meta = $this->metadata($request);
        $input = $this->validate($request->only(['object_key', 'original_filename', 'storage_disk']), [
            'object_key' => 'required|string|max:255',
            'original_filename' => 'required|string|max:240',
            'storage_disk' => 'nullable|in:cms_private,r2,s3',
        ]);

        $file = $this->upload->finalizePresignedUpload(
            (string) $input['object_key'],
            (string) $input['original_filename'],
            $input['storage_disk'] ?? null
        ) + ['trang_thai' => 'active'];

        $id = Str::uuid()->toString();
        $actor = ScholyxRequestInput::actorId($request);

        try {
            DB::connection('pgsql')->transaction(static function () use ($meta, $file, $id, $actor): void {
                DB::connection('pgsql')->table('cms_assets')->insert($meta + $file + [
                    'id' => $id,
                    'nguoi_tai_len' => $actor,
                ]);
                self::recordAudit($actor, 'CMS_ASSET_COMPLETE_PRESIGNED', 'cms_assets:' . $id, [
                    'type' => $file['loai_tai_nguyen'],
                    'disk' => $file['storage_disk'],
                ]);
            });
        } catch (\Throwable $exception) {
            $this->cleanup($file['duong_dan'], $file['storage_disk']);
            throw $exception;
        }

        return $this->show($id);
    }

    public function update(Request $request, string $assetId): JsonResponse
    {
        $data = $this->metadata($request, true);
        $actor = ScholyxRequestInput::actorId($request);
        $updated = DB::connection('pgsql')->transaction(static function () use ($assetId, $data, $actor): int {
            $count = DB::connection('pgsql')->table('cms_assets')
                ->where('id', $assetId)
                ->update($data + ['updated_at' => now()]);
            if ($count > 0) {
                self::recordAudit($actor, 'CMS_ASSET_UPDATE', 'cms_assets:' . $assetId, array_keys($data));
            }
            return $count;
        });
        if (!$updated) {
            throw new NotFoundException('Không tìm thấy tài nguyên');
        }
        return $this->show($assetId);
    }

    public function replace(Request $request, string $assetId): JsonResponse
    {
        $this->validate($request->all(), ['file' => 'required|file']);
        $existing = DB::connection('pgsql')->table('cms_assets')->where('id', $assetId)->first();
        if (!$existing) {
            throw new NotFoundException('Không tìm thấy tài nguyên');
        }
        $file = $this->upload->store($request->file('file'), str_starts_with((string) $existing->duong_dan, 'lessons/'));
        $actor = ScholyxRequestInput::actorId($request);

        try {
            $oldToClean = DB::connection('pgsql')->transaction(static function () use ($assetId, $file, $actor): ?array {
                $query = DB::connection('pgsql')->table('cms_assets')->where('id', $assetId);
                $asset = (clone $query)->lockForUpdate()->first();
                if (!$asset) {
                    throw new NotFoundException('Không tìm thấy tài nguyên');
                }
                if ($asset->nguon_tai_nguyen !== 'upload' || $asset->loai_tai_nguyen !== $file['loai_tai_nguyen']) {
                    throw new BadRequestException('Chỉ thay bằng file cùng loại cho tài nguyên upload');
                }
                if ($asset->loai_tai_nguyen === 'video') {
                    DB::connection('pgsql')->table('cms_video_versions')->insert([
                        'id' => pathinfo((string) $asset->ten_file_luu_tru, PATHINFO_FILENAME),
                        'asset_id' => $assetId,
                        'duong_dan' => $asset->duong_dan,
                        'storage_disk' => $asset->storage_disk ?? CmsStorage::PRIVATE,
                        'ten_file_goc' => $asset->ten_file_goc,
                        'dinh_dang' => $asset->dinh_dang,
                        'mime_type' => $asset->mime_type,
                        'expires_at' => now()->addDay(),
                    ]);
                }
                $query->update($file + ['updated_at' => now()]);
                self::recordAudit($actor, 'CMS_ASSET_REPLACE', 'cms_assets:' . $assetId, [
                    'disk' => $file['storage_disk'],
                    'type' => $file['loai_tai_nguyen'],
                ]);
                return $asset->loai_tai_nguyen === 'video'
                    ? null
                    : ['path' => $asset->duong_dan, 'disk' => $asset->storage_disk ?? CmsStorage::PRIVATE];
            });
        } catch (\Throwable $exception) {
            $this->cleanup($file['duong_dan'], $file['storage_disk']);
            throw $exception;
        }

        if ($oldToClean !== null) {
            $this->cleanup($oldToClean['path'], $oldToClean['disk']);
        }

        return $this->show($assetId);
    }

    public function remove(Request $request, string $assetId): JsonResponse
    {
        $actor = ScholyxRequestInput::actorId($request);
        $toClean = DB::connection('pgsql')->transaction(static function () use ($assetId, $actor): array {
            $query = DB::connection('pgsql')->table('cms_assets')->where('id', $assetId);
            $asset = (clone $query)->lockForUpdate()->first();
            if (!$asset) {
                throw new NotFoundException('Không tìm thấy tài nguyên');
            }
            $usageSources = [];
            if (DB::connection('pgsql')->table('bai_giang_tai_nguyen')->where('tai_nguyen_id', $assetId)->exists()) {
                $usageSources[] = 'bài giảng';
            }
            if (DB::connection('pgsql')->table('chu_de_tai_nguyen')->where('tai_nguyen_id', $assetId)->exists()) {
                $usageSources[] = 'chủ đề';
            }
            $cmsImageUrl = '/api/media/cms-images/' . $assetId;
            if (DB::connection('pgsql')->table('cau_hoi')->whereRaw("(du_lieu_cau_hoi->>'imageUrl') = ?", [$cmsImageUrl])->exists()) {
                $usageSources[] = 'câu hỏi';
            }
            if (
                DB::connection('pgsql')->table('bai_giang')
                    ->whereNotNull('cms_published_key_points')
                    ->whereRaw('cms_published_key_points::text LIKE ?', ['%' . $cmsImageUrl . '%'])
                    ->exists()
            ) {
                $usageSources[] = 'kiến thức trọng tâm bài giảng';
            }
            if (
                DB::connection('pgsql')->table('bai_giang')
                    ->where('og_image', $cmsImageUrl)
                    ->exists()
            ) {
                $usageSources[] = 'ảnh đại diện SEO (og_image) bài giảng';
            }
            if (
                DB::connection('pgsql')->table('de_thi')
                    ->where('og_image', $cmsImageUrl)
                    ->exists()
            ) {
                $usageSources[] = 'ảnh đại diện SEO (og_image) đề thi';
            }
            if (
                DB::connection('pgsql')->table('cms_lesson_revisions')
                    ->whereIn('state', \Scholyx\Modules\Cms\Services\LessonRevisionService::WORKING_STATES)
                    ->whereRaw('snapshot::text LIKE ?', ['%' . $assetId . '%'])
                    ->exists()
            ) {
                $usageSources[] = 'bản nháp/chờ duyệt/hẹn giờ revision bài giảng';
            }
            if ($usageSources !== []) {
                throw new AppError(
                    'Tài nguyên đang được sử dụng trong ' . implode(', ', $usageSources) . '; không thể xóa.',
                    409,
                    'ASSET_IN_USE',
                    ['sources' => $usageSources]
                );
            }
            $versions = DB::connection('pgsql')->table('cms_video_versions')
                ->where('asset_id', $assetId)
                ->get(['duong_dan', 'storage_disk'])
                ->all();
            $query->delete();
            self::recordAudit($actor, 'CMS_ASSET_DELETE', 'cms_assets:' . $assetId, [
                'type' => $asset->loai_tai_nguyen,
            ]);

            $items = [];
            foreach ($versions as $v) {
                $items[] = ['path' => $v->duong_dan, 'disk' => $v->storage_disk ?? CmsStorage::PRIVATE];
            }
            if ($asset->duong_dan !== null) {
                $items[] = ['path' => $asset->duong_dan, 'disk' => $asset->storage_disk ?? CmsStorage::PRIVATE];
            }
            return $items;
        });

        foreach ($toClean as $entry) {
            $this->cleanup($entry['path'], $entry['disk']);
        }

        return ScholyxJsonResponse::noStore(['ok' => true]);
    }

    private function parent(string $scope, string $id): string
    {
        $table = $scope === 'lessons' ? 'bai_giang' : 'chu_de';
        if (!DB::connection('pgsql')->table($table)->where('ma_' . $table, $id)->exists()) {
            throw new NotFoundException('Không tìm thấy bài giảng hoặc chủ đề');
        }
        return $table;
    }

    public function listLinks(string $scope, string $parentId): JsonResponse
    {
        return ScholyxJsonResponse::noStore([
            'items' => AssetRepository::links($this->parent($scope, $parentId), $parentId),
        ]);
    }

    public function saveLinks(Request $request, string $scope, string $parentId): JsonResponse
    {
        $table = $scope === 'lessons' ? 'bai_giang' : 'chu_de';
        $actor = ScholyxRequestInput::actorId($request);
        $payload = $request->all();

        DB::connection('pgsql')->transaction(function () use ($table, $parentId, $payload, $actor, $scope): void {
            if ($table === 'bai_giang') {
                $pdo = DB::connection('pgsql')->getPdo();
                \Scholyx\Shared\Database\UnitOfWork::acquireAdvisoryLock(
                    $pdo,
                    20261208,
                    \Scholyx\Shared\Database\UnitOfWork::hashStringToInt($parentId)
                );
                $hasOpenDraft = DB::connection('pgsql')
                    ->table('cms_lesson_revisions')
                    ->where('lesson_id', $parentId)
                    ->whereIn('state', \Scholyx\Modules\Cms\Services\LessonRevisionService::WORKING_STATES)
                    ->exists();
                if ($hasOpenDraft) {
                    throw new AppError(
                        'Bài giảng đang có bản revision đang mở (nháp/chờ duyệt/hẹn giờ). Vui lòng cập nhật tài nguyên bên trong revision.',
                        409,
                        'LESSON_HAS_OPEN_REVISION'
                    );
                }
            }
            AssetRepository::saveLinks($table, $parentId, $payload);
            self::recordAudit($actor, 'CMS_ASSET_LINKS_UPDATED', "{$scope}:{$parentId}", [
                'scope' => $scope,
                'count' => is_array($payload['items'] ?? null) ? count($payload['items']) : 0,
            ]);
        });

        return $this->listLinks($scope, $parentId);
    }

    public function adminFile(Request $request, string $assetId): Response
    {
        return $this->file($request, DB::connection('pgsql')->table('cms_assets')->where('id', $assetId)->first());
    }

    /**
     * Public read-only image endpoint (`/api/media/cms-images/{assetId}`) for question & KeyPoints illustrations.
     * Strictly allowlists raster image MIME types (`jpeg`, `png`, `webp`, `gif`), enforces `nosniff`,
     * and supports both local `cms_private` and cloud S3/R2 disks in `CmsStorage`.
     */
    public function publicImage(string $assetId): Response
    {
        if (!Str::isUuid($assetId)) {
            throw new NotFoundException('Không tìm thấy ảnh minh họa');
        }

        $asset = DB::connection('pgsql')->table('cms_assets')
            ->where('id', $assetId)
            ->where('trang_thai', 'active')
            ->where('nguon_tai_nguyen', 'upload')
            ->where('loai_tai_nguyen', 'image')
            ->first();

        if (!$asset) {
            throw new NotFoundException('Không tìm thấy ảnh minh họa');
        }

        $mime = strtolower(trim((string) ($asset->mime_type ?? '')));
        if (!in_array($mime, self::PUBLIC_IMAGE_MIME_ALLOWLIST, true)) {
            throw new NotFoundException('Định dạng ảnh không được phép phục vụ công khai');
        }

        if (!is_string($asset->duong_dan) || !CmsStorage::validKey($asset->duong_dan)) {
            throw new NotFoundException('Không tìm thấy ảnh minh họa');
        }

        $diskName = (string) ($asset->storage_disk ?? CmsStorage::PRIVATE);
        try {
            $disk = CmsStorage::disk($diskName);
            CmsStorage::assertContained($disk, $asset->duong_dan);
        } catch (\RuntimeException $error) {
            report($error);
            throw new NotFoundException('Không tìm thấy ảnh minh họa');
        }

        $fallbackName = 'image.' . (string) ($asset->dinh_dang ?: 'png');
        $safeName = preg_replace('/["\\\\\r\n]/', '_', (string) ($asset->ten_file_goc ?: $fallbackName)) ?: $fallbackName;

        if (!CmsStorage::isLocalAdapter($disk)) {
            $signedUrl = CmsStorage::signedDownloadUrl($asset->duong_dan, $diskName, null, [
                'ResponseContentType' => $mime,
                'ResponseContentDisposition' => sprintf('%s; filename="%s"', ResponseHeaderBag::DISPOSITION_INLINE, $safeName),
            ]);
            return new RedirectResponse($signedUrl, 302, [
                'Cache-Control' => 'private, max-age=60',
                'X-Content-Type-Options' => 'nosniff',
                'Cross-Origin-Resource-Policy' => 'cross-origin',
            ]);
        }

        if (!$disk->exists($asset->duong_dan)) {
            throw new NotFoundException('Không tìm thấy ảnh minh họa');
        }

        $response = new BinaryFileResponse($disk->path($asset->duong_dan), 200, [
            'Content-Type' => $mime,
            'Cache-Control' => 'public, max-age=31536000, immutable',
            'X-Content-Type-Options' => 'nosniff',
            'Cross-Origin-Resource-Policy' => 'cross-origin',
        ], true);
        $response->setEtag(hash('sha256', (string) ($asset->checksum_sha256 ?: $asset->duong_dan)));
        $response->setContentDisposition(ResponseHeaderBag::DISPOSITION_INLINE, $safeName, $fallbackName);
        return $response;
    }

    public function lessonFile(Request $request, string $lessonId, string $assetId): Response
    {
        $account = ScholyxRequestInput::account($request);
        $accountId = $account['id'] ?? null;

        if ($accountId !== null && $accountId !== '') {
            if (!app(AccountRepository::class)->hasPermission($accountId, 'content.published.view')) {
                throw new ForbiddenException('Bạn không có quyền truy cập tài nguyên bài giảng này', 'FORBIDDEN');
            }
            $lesson = (new LessonService())->requireVisibleLesson($lessonId, $accountId);
        } else {
            // Guest: chỉ được phép đọc/stream tài nguyên khi bài giảng thỏa chặt
            // trang_thai = 'published' (kèm chuỗi chủ đề/môn/khóa) AND muc_truy_cap = 'public'.
            // Mọi bài free/vip hoặc chưa xuất bản đều bị chặn 401 tuyệt đối với Guest.
            $validatedLessonId = LessonValidator::assertLessonId($lessonId);
            $lesson = (new LessonRepository(DatabaseConnection::getInstance()))->findById($validatedLessonId);
            if (
                !LessonService::isLessonHierarchyPublished($lesson)
                || (string) ($lesson['muc_truy_cap'] ?? '') !== 'public'
            ) {
                throw new UnauthorizedException('Vui lòng đăng nhập để truy cập tài nguyên bài giảng này', 'UNAUTHORIZED');
            }
        }

        $canonicalLessonId = (string) ($lesson['ma_bai_giang'] ?? $lessonId);
        $asset = AssetRepository::linked('bai_giang', $canonicalLessonId, true)->where('a.id', $assetId)->select('a.*')->first();
        if (
            !$asset
            && DB::connection('pgsql')->table('chu_de')->where('ma_chu_de', $lesson['ma_chu_de'])->where('trang_thai', 'published')->exists()
        ) {
            $asset = AssetRepository::linked('chu_de', $lesson['ma_chu_de'], true)->where('a.id', $assetId)->select('a.*')->first();
        }
        return $this->file($request, $asset);
    }

    private function file(Request $request, ?object $asset): Response
    {
        if (!$asset || $asset->nguon_tai_nguyen !== 'upload') {
            throw new NotFoundException('Không tìm thấy file');
        }

        $version = $request->query('v');
        if ($version !== null) {
            if ($asset->loai_tai_nguyen !== 'video' || !is_string($version) || !Str::isUuid($version)) {
                throw new NotFoundException('Không tìm thấy phiên bản file');
            }
            if ($version !== pathinfo((string) $asset->ten_file_luu_tru, PATHINFO_FILENAME)) {
                $prior = DB::connection('pgsql')->table('cms_video_versions')
                    ->where('asset_id', $asset->id)
                    ->where('id', $version)
                    ->where('expires_at', '>', now())
                    ->first();
                if (!$prior) {
                    throw new NotFoundException('Phiên bản video đã hết hạn; vui lòng mở lại bài giảng');
                }
                $asset = (object) ((array) $prior + (array) $asset);
            }
        }

        if (!is_string($asset->duong_dan) || !CmsStorage::validKey($asset->duong_dan)) {
            throw new NotFoundException('Không tìm thấy file');
        }

        $diskName = (string) ($asset->storage_disk ?? CmsStorage::PRIVATE);
        try {
            $disk = CmsStorage::disk($diskName);
            CmsStorage::assertContained($disk, $asset->duong_dan);
        } catch (\RuntimeException $error) {
            report($error);
            throw new NotFoundException('Không tìm thấy file');
        }

        $inline = !$request->boolean('download')
            && ($asset->loai_tai_nguyen !== 'document' || $asset->mime_type === 'application/pdf');
        $disposition = $inline ? ResponseHeaderBag::DISPOSITION_INLINE : ResponseHeaderBag::DISPOSITION_ATTACHMENT;

        if (!CmsStorage::isLocalAdapter($disk)) {
            $fallbackName = 'tai-nguyen.' . $asset->dinh_dang;
            $safeName = preg_replace('/["\\\\\r\n]/', '_', (string) $asset->ten_file_goc) ?: $fallbackName;
            $signedUrl = CmsStorage::signedDownloadUrl($asset->duong_dan, $diskName, null, [
                'ResponseContentType' => (string) $asset->mime_type,
                'ResponseContentDisposition' => sprintf('%s; filename="%s"', $disposition, $safeName),
            ]);
            return new RedirectResponse($signedUrl, 302, [
                'Cache-Control' => 'private, no-store',
                'X-Content-Type-Options' => 'nosniff',
            ]);
        }

        if (!$disk->exists($asset->duong_dan)) {
            throw new NotFoundException('Không tìm thấy file');
        }

        $response = new BinaryFileResponse($disk->path($asset->duong_dan), 200, [
            'Content-Type' => (string) $asset->mime_type,
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ], false);
        $response->setEtag(hash('sha256', $asset->duong_dan));
        $response->setContentDisposition($disposition, (string) $asset->ten_file_goc, 'tai-nguyen.' . $asset->dinh_dang);
        return $response;
    }

    private function cleanup(?string $path, ?string $diskName = null): void
    {
        if ($path === null || $path === '') {
            return;
        }
        try {
            CmsStorage::deleteSafely($path, $diskName);
        } catch (\Throwable $failure) {
            report($failure);
        }
    }

    /**
     * @param array<string|int, mixed> $details
     */
    private static function recordAudit(string $actorId, string $action, string $target, array $details): void
    {
        $pdo = DB::connection('pgsql')->getPdo();
        (new AuditLogRepository($pdo))->record($actorId, $action, $target, $details);
    }
}
