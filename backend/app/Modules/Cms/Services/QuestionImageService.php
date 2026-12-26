<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Exceptions\AppError;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\NotFoundException;

/**
 * QuestionImageService — Secure upload & public serving of QTND question illustration images.
 *
 * - Stores validated raster images (`jpg`, `jpeg`, `png`, `webp`, `gif`, max 5MB) on the `public` disk
 *   under `question-images/` using random UUID filenames (no DB schema changes required).
 * - Rejects `.svg`, spoofed extensions, non-image payloads, decompression bombs, and path traversal.
 * - Serves files directly via `/api/media/questions/{filename}` without relying on `php artisan storage:link`.
 */
final class QuestionImageService
{
    public const PUBLIC_SUBDIR = 'question-images';
    public const URL_PREFIX = '/api/media/questions/';
    public const CMS_IMAGE_URL_PREFIX = '/api/media/cms-images/';
    public const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
    private const MAX_PIXELS = 25_000_000;

    /** @var array<string, string> */
    public const EXTENSION_MIMES = [
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'png' => 'image/png',
        'webp' => 'image/webp',
        'gif' => 'image/gif',
    ];

    /** @var array<string, string> */
    private const MIME_TO_CANONICAL_EXT = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];

    private const FILENAME_REGEX = '/\A[A-Za-z0-9_-]{1,128}\.(?:jpg|jpeg|png|webp|gif)\z/i';

    public static function isValidFilename(string $filename): bool
    {
        return $filename !== ''
            && !str_contains($filename, '..')
            && !str_contains($filename, '/')
            && !str_contains($filename, '\\')
            && !str_contains($filename, "\0")
            && preg_match(self::FILENAME_REGEX, $filename) === 1;
    }

    /**
     * Validates a question `imageUrl` value:
     * - Accepts internal uploaded image URLs (`/api/media/questions/{safeFilename}`)
     * - Keeps backward compatibility with legacy `https://...` URLs
     * - Blocks `javascript:`, `data:`, `file:`, `http:`, `..` path traversal, and control/whitespace chars
     */
    public static function isValidImageUrl(string $url): bool
    {
        $trimmed = trim($url);
        if ($trimmed === '' || strlen($trimmed) > 2048) {
            return false;
        }
        if (preg_match('/[\x00-\x1F\x7F\s]/', $trimmed) === 1) {
            return false;
        }
        if (str_contains($trimmed, '..') || str_contains($trimmed, '\\')) {
            return false;
        }

        // Case 0: Unified CMS Asset image route (`/api/media/cms-images/{uuid}`)
        if (str_starts_with($trimmed, self::CMS_IMAGE_URL_PREFIX)) {
            $assetId = substr($trimmed, strlen(self::CMS_IMAGE_URL_PREFIX));
            return Str::isUuid($assetId);
        }

        // Case 1: Legacy uploaded question image route (`/api/media/questions/{safeFilename}`)
        if (str_starts_with($trimmed, self::URL_PREFIX)) {
            $filename = substr($trimmed, strlen(self::URL_PREFIX));
            return self::isValidFilename($filename);
        }

        // Case 2: Backward-compatible external HTTPS URL
        if (preg_match('/\Ahttps:\/\/.+/i', $trimmed) !== 1) {
            return false;
        }
        if (filter_var($trimmed, FILTER_VALIDATE_URL) === false) {
            return false;
        }
        $parts = parse_url($trimmed);
        if (!is_array($parts)) {
            return false;
        }
        if (strtolower((string) ($parts['scheme'] ?? '')) !== 'https') {
            return false;
        }
        if (empty($parts['host'])) {
            return false;
        }
        if (str_contains((string) ($parts['path'] ?? ''), '..')) {
            return false;
        }

        return true;
    }

    /**
     * Validates and stores an uploaded illustration image for a QTND question.
     *
     * @return array{url: string, filename: string, size: int, mimeType: string}
     */
    public function store(string $actor, ?UploadedFile $file): array
    {
        if ($file === null) {
            throw new BadRequestException(
                'Vui lòng chọn tệp ảnh minh họa cần tải lên.',
                'VALIDATION_ERROR',
                ['image' => ['Thiếu tệp ảnh minh họa (field image).']]
            );
        }

        if (!$file->isValid()) {
            $errCode = $file->getError();
            if ($errCode === UPLOAD_ERR_INI_SIZE || $errCode === UPLOAD_ERR_FORM_SIZE) {
                throw new AppError(
                    'Ảnh vượt quá giới hạn dung lượng cho phép (tối đa 5MB).',
                    413,
                    'UPLOAD_TOO_LARGE',
                    ['image' => ['Dung lượng ảnh vượt quá giới hạn máy chủ (tối đa 5MB).']]
                );
            }
            throw new BadRequestException(
                'Không nhận được tệp ảnh hợp lệ. Vui lòng thử lại.',
                'VALIDATION_ERROR',
                ['image' => ['Tệp ảnh tải lên không hợp lệ.']]
            );
        }

        $path = $file->getRealPath();
        if (!is_string($path) || !is_file($path)) {
            throw new BadRequestException(
                'Không thể đọc tệp ảnh tạm sau khi tải lên.',
                'VALIDATION_ERROR',
                ['image' => ['Không đọc được tệp tạm.']]
            );
        }

        $size = (int) $file->getSize();
        if ($size < 1) {
            throw new BadRequestException(
                'Tệp ảnh rỗng hoặc không hợp lệ.',
                'VALIDATION_ERROR',
                ['image' => ['Tệp ảnh không được rỗng.']]
            );
        }
        if ($size > self::MAX_SIZE_BYTES) {
            throw new BadRequestException(
                'Ảnh vượt quá dung lượng tối đa 5MB.',
                'VALIDATION_ERROR',
                ['image' => ['Dung lượng ảnh tối đa là 5MB.']]
            );
        }

        $clientExt = strtolower((string) $file->getClientOriginalExtension());
        if ($clientExt === 'svg') {
            throw new BadRequestException(
                'Định dạng SVG không được phép vì lý do bảo mật. Vui lòng chọn ảnh JPG, PNG, WEBP hoặc GIF.',
                'VALIDATION_ERROR',
                ['image' => ['Không chấp nhận tệp .svg.']]
            );
        }
        if ($clientExt !== '' && !array_key_exists($clientExt, self::EXTENSION_MIMES)) {
            throw new BadRequestException(
                'Định dạng tệp không được hỗ trợ. Chỉ chấp nhận ảnh JPG, JPEG, PNG, WEBP hoặc GIF.',
                'VALIDATION_ERROR',
                ['image' => ['Chỉ hỗ trợ ảnh jpg, jpeg, png, webp, gif.']]
            );
        }

        $detectedMime = strtolower((string) (new \finfo(FILEINFO_MIME_TYPE))->file($path));
        if (!array_key_exists($detectedMime, self::MIME_TO_CANONICAL_EXT)) {
            throw new BadRequestException(
                'Nội dung tệp không phải định dạng ảnh hợp lệ (chỉ hỗ trợ JPG, PNG, WEBP, GIF).',
                'VALIDATION_ERROR',
                ['image' => ['MIME thực tế không được hỗ trợ.']]
            );
        }
        if ($clientExt !== '' && self::EXTENSION_MIMES[$clientExt] !== $detectedMime) {
            throw new BadRequestException(
                'Phần mở rộng tệp không khớp với định dạng ảnh thực tế.',
                'VALIDATION_ERROR',
                ['image' => ['Phần mở rộng tệp không khớp nội dung ảnh thực tế.']]
            );
        }

        if (!$this->validateRealImage($path, $detectedMime)) {
            throw new BadRequestException(
                'Tệp ảnh bị hỏng hoặc nội dung không hợp lệ.',
                'VALIDATION_ERROR',
                ['image' => ['Không thể xác thực dữ liệu ảnh thật.']]
            );
        }

        $canonicalExt = self::MIME_TO_CANONICAL_EXT[$detectedMime];
        $assetId = Str::uuid()->toString();
        $storedName = Str::uuid()->toString() . '.' . $canonicalExt;
        $folder = CmsStorage::folder('image', false);
        $objectKey = $folder . '/' . $storedName;
        $checksum = hash_file('sha256', $path);
        if ($checksum === false) {
            throw new AppError('Không thể tính mã kiểm tra toàn vẹn SHA-256 cho ảnh.', 500, 'CHECKSUM_FAILED');
        }

        $targetDisk = CmsStorage::activeDiskName();
        $originalName = AssetUpload::sanitizeOriginalFilename($file->getClientOriginalName(), $storedName);
        $displayTitle = mb_substr(pathinfo($originalName, PATHINFO_FILENAME) ?: ('Ảnh câu hỏi ' . substr($assetId, 0, 8)), 0, 200);

        try {
            $disk = CmsStorage::disk($targetDisk);
            $isLocal = CmsStorage::isLocalAdapter($disk);
            if ($isLocal) {
                CmsStorage::directory($disk, $folder);
                $stored = $disk->putFileAs($folder, $file, $storedName, ['visibility' => 'private']);
            } else {
                $stored = $disk->putFileAs($folder, $file, $storedName);
            }
            if ($stored === false || !is_string($stored) || !CmsStorage::validKey($stored)) {
                throw new \RuntimeException('Failed to persist question image to CmsStorage.');
            }
        } catch (\Throwable $e) {
            try {
                CmsStorage::deleteSafely($objectKey, $targetDisk);
            } catch (\Throwable $cleanup) {
                report($cleanup);
            }
            report($e);
            throw new AppError(
                'Không thể lưu ảnh minh họa lên kho lưu trữ. Vui lòng thử lại sau.',
                503,
                'MEDIA_STORAGE_UNAVAILABLE'
            );
        }

        try {
            DB::connection('pgsql')->transaction(static function () use (
                $assetId,
                $displayTitle,
                $originalName,
                $storedName,
                $stored,
                $canonicalExt,
                $detectedMime,
                $size,
                $targetDisk,
                $checksum,
                $actor
            ): void {
                $uploaderUuid = Str::isUuid($actor) ? $actor : null;
                DB::connection('pgsql')->table('cms_assets')->insert([
                    'id' => $assetId,
                    'ten_tai_nguyen' => $displayTitle,
                    'mo_ta' => 'Ảnh minh họa tải lên từ trình biên soạn câu hỏi / kiến thức trọng tâm',
                    'loai_tai_nguyen' => 'image',
                    'nguon_tai_nguyen' => 'upload',
                    'ten_file_goc' => $originalName,
                    'ten_file_luu_tru' => $storedName,
                    'duong_dan' => $stored,
                    'dinh_dang' => $canonicalExt,
                    'mime_type' => $detectedMime,
                    'dung_luong' => $size,
                    'storage_disk' => $targetDisk,
                    'checksum_sha256' => $checksum,
                    'trang_thai' => 'active',
                    'nguoi_tai_len' => $uploaderUuid,
                ]);

                if ($actor !== '') {
                    $pdo = DB::connection('pgsql')->getPdo();
                    (new AuditLogRepository($pdo))->record($actor, 'CMS_QUESTION_IMAGE_UPLOAD', 'cms_assets:' . $assetId, [
                        'assetId' => $assetId,
                        'mimeType' => $detectedMime,
                        'size' => $size,
                        'disk' => $targetDisk,
                    ]);
                }
            });
        } catch (\Throwable $dbErr) {
            try {
                CmsStorage::deleteSafely($stored, $targetDisk);
            } catch (\Throwable $cleanup) {
                report($cleanup);
            }
            throw $dbErr;
        }

        return [
            'url' => self::CMS_IMAGE_URL_PREFIX . $assetId,
            'assetId' => $assetId,
            'filename' => $storedName,
            'size' => $size,
            'mimeType' => $detectedMime,
        ];
    }

    /**
     * Resolves a stored question image safely from `storage/app/public/question-images/`.
     *
     * @return array{path: string, mimeType: string, filename: string}
     */
    public function resolvePublicFile(string $rawFilename, ?string $decodedFilename = null): array
    {
        if (
            !self::isValidFilename($rawFilename)
            || ($decodedFilename !== null && $decodedFilename !== $rawFilename)
        ) {
            throw new NotFoundException('Không tìm thấy ảnh minh họa');
        }

        $disk = Storage::disk('public');
        $relativePath = self::PUBLIC_SUBDIR . '/' . $rawFilename;
        if (!$disk->exists($relativePath)) {
            throw new NotFoundException('Không tìm thấy ảnh minh họa');
        }

        $baseDir = realpath($disk->path(self::PUBLIC_SUBDIR));
        $fullPath = realpath($disk->path($relativePath));
        if ($baseDir === false || $fullPath === false || !is_file($fullPath)) {
            throw new NotFoundException('Không tìm thấy ảnh minh họa');
        }

        $normalizedBase = rtrim(str_replace('\\', '/', $baseDir), '/') . '/';
        $normalizedFull = str_replace('\\', '/', $fullPath);
        if (!str_starts_with($normalizedFull, $normalizedBase)) {
            throw new NotFoundException('Không tìm thấy ảnh minh họa');
        }

        $ext = strtolower(pathinfo($rawFilename, PATHINFO_EXTENSION));
        $mime = self::EXTENSION_MIMES[$ext] ?? null;
        if ($mime === null) {
            throw new NotFoundException('Không tìm thấy ảnh minh họa');
        }

        return [
            'path' => $fullPath,
            'mimeType' => $mime,
            'filename' => $rawFilename,
        ];
    }

    private function validateRealImage(string $path, string $mime): bool
    {
        $head = (string) file_get_contents($path, false, null, 0, 64);
        $magicOk = match ($mime) {
            'image/jpeg' => str_starts_with($head, "\xFF\xD8\xFF"),
            'image/png' => str_starts_with($head, "\x89PNG\r\n\x1A\n"),
            'image/webp' => strlen($head) >= 12 && substr($head, 0, 4) === 'RIFF' && substr($head, 8, 4) === 'WEBP',
            'image/gif' => str_starts_with($head, 'GIF87a') || str_starts_with($head, 'GIF89a'),
            default => false,
        };
        if (!$magicOk) {
            return false;
        }

        $info = @getimagesize($path);
        if (!$info || ($info['mime'] ?? null) !== $mime || ($info[0] ?? 0) < 1 || ($info[1] ?? 0) < 1) {
            return false;
        }
        if (((int) $info[0]) * ((int) $info[1]) > self::MAX_PIXELS) {
            return false;
        }

        if (!extension_loaded('gd')) {
            return true;
        }

        $warned = false;
        set_error_handler(static function () use (&$warned): bool {
            $warned = true;
            return true;
        });
        try {
            $image = imagecreatefromstring((string) file_get_contents($path));
        } finally {
            restore_error_handler();
        }
        return !$warned && $image !== false;
    }
}
