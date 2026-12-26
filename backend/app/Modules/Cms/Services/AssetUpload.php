<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Scholyx\Shared\Exceptions\AppError;
use Scholyx\Shared\Exceptions\BadRequestException;
use Symfony\Component\Process\Process;
use ZipArchive;

/**
 * AssetUpload — Secure CMS file upload validation, SHA-256 checksumming,
 * multi-disk Flysystem persistence, rollback cleanup, and presigned upload orchestration.
 *
 * Adapted for Astrapadeia (PHP 8.4 local & Vercel Docker container):
 * - Image validation works without PHP `gd` (uses getimagesize + magic bytes + pixel limit, and GD decode if loaded).
 * - Video validation works without `ffprobe` (uses native MP4 box parser / WebM EBML header, and ffprobe if installed).
 */
final class AssetUpload
{
    public const MIMES = [
        'pdf' => ['application/pdf'],
        'txt' => ['text/plain'],
        'doc' => ['application/msword', 'application/x-ole-storage', 'application/cdfv2'],
        'xls' => ['application/vnd.ms-excel', 'application/x-ole-storage', 'application/cdfv2'],
        'ppt' => ['application/vnd.ms-powerpoint', 'application/x-ole-storage', 'application/cdfv2'],
        'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip'],
        'xlsx' => ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip'],
        'pptx' => ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip'],
        'jpg' => ['image/jpeg'],
        'jpeg' => ['image/jpeg'],
        'png' => ['image/png'],
        'webp' => ['image/webp'],
        'gif' => ['image/gif'],
        'mp4' => ['video/mp4'],
        'webm' => ['video/webm'],
    ];

    public const MAX_SIZES_BYTES = [
        'image' => 10 * 1024 * 1024,
        'document' => 30 * 1024 * 1024,
        'video' => 200 * 1024 * 1024,
    ];

    /** @var array<string, list<string>> */
    public const RAG_DOCUMENT_MIMES = [
        'pdf' => ['application/pdf'],
        'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip'],
        'pptx' => ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip'],
        'txt' => ['text/plain'],
        'csv' => [
            'text/csv',
            'text/plain',
            'application/csv',
            'text/x-comma-separated-values',
            'application/vnd.ms-excel',
        ],
    ];

    public const RAG_MAX_BYTES = 20 * 1024 * 1024;

    public static function youtubeId(string $url): string
    {
        $parts = parse_url($url);
        $host = strtolower($parts['host'] ?? '');
        $path = $parts['path'] ?? '';
        $id = null;
        if (
            in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)
            && !isset($parts['port']) && !isset($parts['user']) && !isset($parts['pass'])
        ) {
            if ($host === 'youtu.be' && preg_match('~^/([^/]+)/?$~D', $path, $m)) {
                $id = $m[1];
            } elseif (in_array($host, ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'], true)) {
                if ($path === '/watch' && $host !== 'www.youtube-nocookie.com') {
                    parse_str($parts['query'] ?? '', $q);
                    $id = $q['v'] ?? null;
                } elseif (preg_match('~^/(?:embed|shorts)/([^/]+)/?$~D', $path, $m)) {
                    $id = $m[1];
                }
            }
        }
        if (!is_string($id) || !preg_match('/\A[A-Za-z0-9_-]{11}\z/', $id)) {
            throw new BadRequestException('URL video YouTube không hợp lệ');
        }
        return $id;
    }

    public static function typeForExtension(string $ext): string
    {
        $ext = strtolower($ext);
        $canonicalMime = self::MIMES[$ext][0] ?? null;
        if ($canonicalMime === null) {
            throw new BadRequestException('Định dạng file không được hỗ trợ');
        }
        if (str_starts_with($canonicalMime, 'image/')) {
            return 'image';
        }
        if (str_starts_with($canonicalMime, 'video/')) {
            return 'video';
        }
        return 'document';
    }

    public static function sanitizeOriginalFilename(string $filename, string $fallback): string
    {
        $original = basename(str_replace('\\', '/', $filename));
        $original = mb_scrub($original, 'UTF-8');
        $original = preg_replace('/[\x00-\x1f\x7f]/', '_', $original) ?: $fallback;
        return mb_substr($original, 0, 240);
    }

    /**
     * Validates and persists an uploaded file to the active (or specified) CMS Flysystem disk.
     *
     * @return array{
     *   loai_tai_nguyen: string,
     *   nguon_tai_nguyen: 'upload',
     *   ten_file_goc: string,
     *   ten_file_luu_tru: string,
     *   duong_dan: string,
     *   dinh_dang: string,
     *   mime_type: string,
     *   dung_luong: int,
     *   storage_disk: string,
     *   checksum_sha256: string
     * }
     */
    public function store(?UploadedFile $file, bool $lessonResource = false, ?string $diskName = null): array
    {
        if (!$file?->isValid()) {
            throw new BadRequestException('Không nhận được file hợp lệ hoặc file vượt giới hạn máy chủ');
        }
        $ext = strtolower($file->getClientOriginalExtension());
        $path = $file->getRealPath();
        if (!is_string($path) || !is_file($path)) {
            throw new BadRequestException('Không thể đọc tệp tạm sau khi tải lên');
        }

        $mime = strtolower((string) (new \finfo(FILEINFO_MIME_TYPE))->file($path));
        if (!in_array($mime, self::MIMES[$ext] ?? [], true)) {
            throw new BadRequestException('Định dạng hoặc nội dung file không được hỗ trợ');
        }

        $type = self::typeForExtension($ext);
        $size = (int) $file->getSize();
        $max = self::MAX_SIZES_BYTES[$type];
        if ($size < 1 || $size > $max) {
            throw new BadRequestException('File vượt giới hạn dung lượng hoặc rỗng');
        }

        $head = (string) file_get_contents($path, false, null, 0, min($size, 4096));
        $valid = match ($ext) {
            'pdf' => $this->pdfEnvelope($path, $head, $size),
            'jpg', 'jpeg', 'png', 'webp', 'gif' => $this->validateImage($path, $head, $ext, $mime),
            'webm' => $this->validateWebm($path, $head),
            'mp4' => $this->validateMp4($path, $head, $size),
            'txt' => mb_check_encoding((string) file_get_contents($path), 'UTF-8') && !str_contains($head, "\0"),
            'docx', 'xlsx', 'pptx' => $this->officeZip($path, $ext),
            'doc', 'ppt', 'xls' => $this->legacyOffice($path, $head, $ext),
            default => false,
        };
        if (!$valid) {
            throw new BadRequestException('Nội dung file không khớp định dạng hoặc chứa thành phần bị chặn');
        }
        if ($lessonResource && $type !== 'document') {
            throw new BadRequestException('Nhóm lessons chỉ dành cho học liệu dạng tài liệu');
        }

        $folder = CmsStorage::folder($type, $lessonResource);
        $name = Str::uuid()->toString() . '.' . $ext;
        $key = $folder . '/' . $name;
        $original = self::sanitizeOriginalFilename($file->getClientOriginalName(), $name);
        $checksum = hash_file('sha256', $path);
        if ($checksum === false) {
            throw new AppError('Không thể tính mã kiểm tra toàn vẹn SHA-256 cho tệp', 500, 'CHECKSUM_FAILED');
        }

        $targetDisk = $diskName ?? CmsStorage::activeDiskName();
        $stored = false;
        try {
            $disk = CmsStorage::disk($targetDisk);
            $isLocal = CmsStorage::isLocalAdapter($disk);
            if ($isLocal) {
                CmsStorage::directory($disk, $folder);
                $stored = $disk->putFileAs($folder, $file, $name, ['visibility' => 'private']);
            } else {
                // Cloud S3/R2 buckets enforce bucket-level privacy; avoid x-amz-acl headers that break R2.
                $stored = $disk->putFileAs($folder, $file, $name);
            }
            if ($stored === false || !is_string($stored) || !CmsStorage::validKey($stored)) {
                throw new \RuntimeException('CMS storage write failed');
            }
        } catch (\Throwable $e) {
            try {
                CmsStorage::deleteSafely($key, $targetDisk);
            } catch (\Throwable $cleanup) {
                report($cleanup);
            }
            report($e);
            throw new AppError('Kho tệp riêng tư không thể ghi. Vui lòng thử lại hoặc liên hệ quản trị.', 503, 'CMS_STORAGE_UNAVAILABLE');
        }

        return [
            'loai_tai_nguyen' => $type,
            'nguon_tai_nguyen' => 'upload',
            'ten_file_goc' => $original,
            'ten_file_luu_tru' => $name,
            'duong_dan' => $stored,
            'dinh_dang' => $ext,
            'mime_type' => self::MIMES[$ext][0],
            'dung_luong' => $size,
            'storage_disk' => $targetDisk,
            'checksum_sha256' => $checksum,
        ];
    }

    /**
     * Validates and persists a physical RAG knowledge document (PDF/DOCX/PPTX/TXT/CSV)
     * into private `CmsStorage` (`documents/<uuid>.<ext>`), preventing path traversal & spoofed MIME types.
     *
     * @return array{
     *   duong_dan_tep: string,
     *   ten_tep_goc: string,
     *   loai_tep: string,
     *   mime_type: string,
     *   dung_luong: int,
     *   storage_disk: string,
     *   checksum_sha256: string
     * }
     */
    public function storeRagDocument(?UploadedFile $file, ?string $diskName = null): array
    {
        if (!$file?->isValid()) {
            throw new BadRequestException('Không nhận được tệp hợp lệ hoặc tệp vượt giới hạn máy chủ');
        }

        $ext = strtolower(trim($file->getClientOriginalExtension()));
        if (!array_key_exists($ext, self::RAG_DOCUMENT_MIMES)) {
            throw new BadRequestException('Chỉ hỗ trợ tệp tài liệu RAG định dạng PDF, DOCX, PPTX, TXT hoặc CSV.');
        }

        $path = $file->getRealPath();
        if (!is_string($path) || !is_file($path)) {
            throw new BadRequestException('Không thể đọc tệp tạm sau khi tải lên');
        }

        $size = (int) $file->getSize();
        if ($size < 1 || $size > self::RAG_MAX_BYTES) {
            throw new BadRequestException('Tệp tài liệu RAG phải từ 1 byte đến tối đa 20 MB.');
        }

        $mime = strtolower((string) (new \finfo(FILEINFO_MIME_TYPE))->file($path));
        if (!in_array($mime, self::RAG_DOCUMENT_MIMES[$ext], true)) {
            throw new BadRequestException('Loại MIME thực tế của tệp không khớp với định dạng cho phép.');
        }

        $head = (string) file_get_contents($path, false, null, 0, min($size, 4096));
        $valid = match ($ext) {
            'pdf' => $this->pdfEnvelope($path, $head, $size),
            'docx', 'pptx' => $this->officeZip($path, $ext),
            'txt', 'csv' => $this->validatePlainTextDocument($path, $head),
            default => false,
        };
        if (!$valid) {
            throw new BadRequestException('Nội dung tệp không hợp lệ, bị hỏng hoặc chứa thành phần bị chặn.');
        }

        $folder = CmsStorage::folder('document', false);
        $name = Str::uuid()->toString() . '.' . $ext;
        $key = $folder . '/' . $name;
        $original = self::sanitizeOriginalFilename($file->getClientOriginalName(), $name);
        $checksum = hash_file('sha256', $path);
        if ($checksum === false) {
            throw new AppError('Không thể tính mã kiểm tra toàn vẹn SHA-256 cho tệp', 500, 'CHECKSUM_FAILED');
        }

        $targetDisk = $diskName ?? CmsStorage::activeDiskName();
        try {
            $disk = CmsStorage::disk($targetDisk);
            $isLocal = CmsStorage::isLocalAdapter($disk);
            if ($isLocal) {
                CmsStorage::directory($disk, $folder);
                $stored = $disk->putFileAs($folder, $file, $name, ['visibility' => 'private']);
            } else {
                $stored = $disk->putFileAs($folder, $file, $name);
            }
            if ($stored === false || !is_string($stored) || !CmsStorage::validKey($stored)) {
                throw new \RuntimeException('CMS storage write failed for RAG document');
            }
            if ($isLocal) {
                CmsStorage::assertContained($disk, $stored);
            }
        } catch (\Throwable $e) {
            try {
                CmsStorage::deleteSafely($key, $targetDisk);
            } catch (\Throwable $cleanup) {
                report($cleanup);
            }
            report($e);
            throw new AppError('Kho tệp riêng tư không thể ghi tệp RAG. Vui lòng thử lại.', 503, 'CMS_STORAGE_UNAVAILABLE');
        }

        return [
            'duong_dan_tep' => $stored,
            'ten_tep_goc' => $original,
            'loai_tep' => $ext,
            'mime_type' => self::RAG_DOCUMENT_MIMES[$ext][0],
            'dung_luong' => $size,
            'storage_disk' => $targetDisk,
            'checksum_sha256' => $checksum,
        ];
    }

    private function validatePlainTextDocument(string $path, string $head): bool
    {
        if (str_contains($head, "\0")) {
            return false;
        }
        // Chặn tệp nhị phân hoặc mã thực thi ngụy trang đuôi .txt / .csv
        if (
            str_starts_with($head, '%PDF-')
            || str_starts_with($head, "PK\x03\x04")
            || str_starts_with($head, "\x7fELF")
            || str_starts_with($head, 'MZ')
            || preg_match('/\A\s*<\?(?:php|=)/i', $head) === 1
        ) {
            return false;
        }
        $contents = (string) file_get_contents($path);
        return trim($contents) !== '' && mb_check_encoding($contents, 'UTF-8');
    }

    /**
     * Validates metadata and issues a presigned PUT URL for direct-to-R2/S3 uploads (> Vercel limit).
     *
     * @return array{
     *   loai_tai_nguyen: string,
     *   nguon_tai_nguyen: 'upload',
     *   ten_file_goc: string,
     *   ten_file_luu_tru: string,
     *   duong_dan: string,
     *   dinh_dang: string,
     *   mime_type: string,
     *   dung_luong: int,
     *   storage_disk: string,
     *   upload: array{
     *     disk: string,
     *     key: string,
     *     method: 'PUT',
     *     url: string,
     *     headers: array<string, mixed>,
     *     expires_at: string,
     *     max_size: int
     *   }
     * }
     */
    public function preparePresignedUpload(
        string $originalFilename,
        string $mimeType,
        int $sizeBytes,
        bool $lessonResource = false,
        ?string $diskName = null,
    ): array {
        $ext = strtolower(pathinfo($originalFilename, PATHINFO_EXTENSION));
        $normalizedMime = strtolower(trim($mimeType));
        if ($ext === '' || !in_array($normalizedMime, self::MIMES[$ext] ?? [], true)) {
            throw new BadRequestException('Định dạng hoặc MIME file không được hỗ trợ cho tải lên trực tiếp');
        }

        $type = self::typeForExtension($ext);
        if ($lessonResource && $type !== 'document') {
            throw new BadRequestException('Nhóm lessons chỉ dành cho học liệu dạng tài liệu');
        }

        $max = self::MAX_SIZES_BYTES[$type];
        if ($sizeBytes < 1 || $sizeBytes > $max) {
            throw new BadRequestException('File vượt giới hạn dung lượng hoặc rỗng');
        }

        $folder = CmsStorage::folder($type, $lessonResource);
        $name = Str::uuid()->toString() . '.' . $ext;
        $key = $folder . '/' . $name;
        $targetDisk = $diskName ?? CmsStorage::activeDiskName();
        $canonicalMime = self::MIMES[$ext][0];

        $presigned = CmsStorage::createPresignedUploadUrl($key, $canonicalMime, $sizeBytes, $targetDisk);

        return [
            'loai_tai_nguyen' => $type,
            'nguon_tai_nguyen' => 'upload',
            'ten_file_goc' => self::sanitizeOriginalFilename($originalFilename, $name),
            'ten_file_luu_tru' => $name,
            'duong_dan' => $key,
            'dinh_dang' => $ext,
            'mime_type' => $canonicalMime,
            'dung_luong' => $sizeBytes,
            'storage_disk' => $targetDisk,
            'upload' => $presigned,
        ];
    }

    /**
     * Verifies a directly uploaded object exists on the target disk and returns finalized metadata + SHA-256.
     *
     * @return array{
     *   loai_tai_nguyen: string,
     *   nguon_tai_nguyen: 'upload',
     *   ten_file_goc: string,
     *   ten_file_luu_tru: string,
     *   duong_dan: string,
     *   dinh_dang: string,
     *   mime_type: string,
     *   dung_luong: int,
     *   storage_disk: string,
     *   checksum_sha256: string
     * }
     */
    public function finalizePresignedUpload(
        string $objectKey,
        string $originalFilename,
        ?string $diskName = null,
    ): array {
        if (!CmsStorage::validKey($objectKey)) {
            throw new BadRequestException('Khóa lưu trữ tệp không hợp lệ');
        }
        $ext = strtolower(pathinfo($objectKey, PATHINFO_EXTENSION));
        $type = self::typeForExtension($ext);
        $max = self::MAX_SIZES_BYTES[$type];
        $targetDisk = $diskName ?? CmsStorage::activeDiskName();

        try {
            $verified = CmsStorage::verifyUploadedObject($objectKey, $max, $targetDisk);
        } catch (\Throwable $e) {
            throw new BadRequestException('Không xác minh được tệp đã tải lên kho lưu trữ: ' . $e->getMessage());
        }

        $storedName = basename($objectKey);

        return [
            'loai_tai_nguyen' => $type,
            'nguon_tai_nguyen' => 'upload',
            'ten_file_goc' => self::sanitizeOriginalFilename($originalFilename, $storedName),
            'ten_file_luu_tru' => $storedName,
            'duong_dan' => $objectKey,
            'dinh_dang' => $ext,
            'mime_type' => self::MIMES[$ext][0],
            'dung_luong' => $verified['size'],
            'storage_disk' => $verified['disk'],
            'checksum_sha256' => $verified['checksum_sha256'],
        ];
    }

    private function pdfEnvelope(string $path, string $head, int $size): bool
    {
        if (!preg_match('/\A%PDF-[12]\.[0-9]/', $head)) {
            return false;
        }
        $tail = file_get_contents($path, false, null, max(0, $size - 4096));
        if (!is_string($tail) || !preg_match('/startxref\s+([0-9]{1,10})\s+%%EOF[\x00\t\n\r ]*\z/', $tail, $match)) {
            return false;
        }
        $offset = (int) $match[1];
        if ($offset >= $size) {
            return false;
        }
        return (bool) preg_match('/\A(?:xref\b|[0-9]+\s+[0-9]+\s+obj\b)/', file_get_contents($path, false, null, $offset, 64) ?: '');
    }

    private function validateImage(string $path, string $head, string $ext, string $mime): bool
    {
        $magicOk = match ($ext) {
            'jpg', 'jpeg' => str_starts_with($head, "\xFF\xD8\xFF"),
            'png' => str_starts_with($head, "\x89PNG\r\n\x1A\n"),
            'webp' => strlen($head) >= 12 && substr($head, 0, 4) === 'RIFF' && substr($head, 8, 4) === 'WEBP',
            'gif' => str_starts_with($head, 'GIF87a') || str_starts_with($head, 'GIF89a'),
            default => false,
        };
        if (!$magicOk) {
            return false;
        }

        $info = @getimagesize($path);
        if (!$info || ($info['mime'] ?? null) !== $mime || ($info[0] ?? 0) < 1 || ($info[1] ?? 0) < 1) {
            return false;
        }
        if ($info[0] * $info[1] > 20_000_000) {
            return false;
        }

        if (!extension_loaded('gd')) {
            return true;
        }

        $warned = false;
        set_error_handler(static function () use (&$warned) {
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

    private function validateMp4(string $path, string $head, int $size): bool
    {
        if (strlen($head) < 12 || substr($head, 4, 4) !== 'ftyp') {
            return false;
        }
        if (!$this->mp4Boxes($path, $size)) {
            return false;
        }
        return $this->probeVideoIfAvailable($path, 'mov');
    }

    private function validateWebm(string $path, string $head): bool
    {
        if (!str_starts_with($head, "\x1a\x45\xdf\xa3") || !str_contains(substr($head, 0, 256), 'webm')) {
            return false;
        }
        return $this->probeVideoIfAvailable($path, 'matroska');
    }

    private function mp4Boxes(string $path, int $size): bool
    {
        $file = fopen($path, 'rb');
        if (!$file) {
            return false;
        }
        $found = [];
        try {
            for ($offset = 0, $count = 0; $offset < $size && $count < 10000; $count++) {
                if (fseek($file, $offset) !== 0 || strlen($header = (string) fread($file, 8)) !== 8) {
                    return false;
                }
                $length = unpack('N', $header)[1];
                $min = 8;
                if ($length === 1) {
                    if (strlen($wide = (string) fread($file, 8)) !== 8) {
                        return false;
                    }
                    $words = unpack('Nhigh/Nlow', $wide);
                    if ($words['high'] !== 0) {
                        return false;
                    }
                    $length = $words['low'];
                    $min = 16;
                } elseif ($length === 0) {
                    $length = $size - $offset;
                }
                if ($length < $min || $offset + $length > $size) {
                    return false;
                }
                if ($length > $min) {
                    $found[substr($header, 4, 4)] = true;
                }
                $offset += $length;
            }
            return $offset === $size && isset($found['moov'], $found['mdat']);
        } finally {
            fclose($file);
        }
    }

    /**
     * Runs ffprobe stream inspection when the configured binary is available.
     * Falls back cleanly to native container validation when ffprobe is absent (e.g. Vercel container / local Windows).
     */
    private function probeVideoIfAvailable(string $path, string $container): bool
    {
        $binary = trim((string) config('scholyx.cms_ffprobe_binary', ''));
        if ($binary === '' || !is_file($binary) || !is_executable($binary)) {
            Log::info('CMS video upload validated using native container inspection (ffprobe unavailable).', [
                'container' => $container,
            ]);
            return true;
        }

        $process = new Process([
            $binary, '-v', 'error', '-protocol_whitelist', 'file', '-f', $container, '-i', $path,
            '-select_streams', 'V:0', '-show_entries', 'stream=width,height', '-of', 'json',
        ]);
        $process->setTimeout(8);
        try {
            $process->run();
        } catch (\Symfony\Component\Process\Exception\ProcessTimedOutException) {
            return false;
        }
        $stream = json_decode($process->getOutput(), true)['streams'][0] ?? [];
        return $process->isSuccessful() && trim($process->getErrorOutput()) === '' && ($stream['width'] ?? 0) > 0 && ($stream['height'] ?? 0) > 0;
    }

    private function officeZip(string $path, string $ext): bool
    {
        $zip = new ZipArchive();
        if ($zip->open($path, ZipArchive::RDONLY) !== true) {
            return false;
        }
        try {
            $main = ['docx' => 'word/document.xml', 'xlsx' => 'xl/workbook.xml', 'pptx' => 'ppt/presentation.xml'][$ext];
            if ($zip->locateName($main) === false || $zip->locateName('[Content_Types].xml') === false || $zip->numFiles > 10000) {
                return false;
            }
            $total = 0;
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $entry = $zip->statIndex($i);
                if (
                    $entry === false || ($entry['encryption_method'] ?? 0) !== 0
                    || preg_match('~(?:^/|\\\\|(?:^|/)\.\.(?:/|$)|vbaProject|/embeddings/|\.(?:exe|dll|js|vbs|php|bat|cmd|ps1)$)~i', $entry['name'])
                ) {
                    return false;
                }
                $total += $entry['size'];
                if ($total > 200 * 1024 * 1024) {
                    return false;
                }
            }
            return true;
        } finally {
            $zip->close();
        }
    }

    private function legacyOffice(string $path, string $head, string $ext): bool
    {
        if (!str_starts_with($head, "\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1")) {
            return false;
        }
        $contents = (string) file_get_contents($path);
        $markers = ['doc' => ['WordDocument'], 'xls' => ['Workbook', 'Book'], 'ppt' => ['PowerPoint Document']][$ext];
        foreach (['VBA', '_VBA_PROJECT', 'Macros', 'ObjectPool', 'EncryptedPackage'] as $blocked) {
            if (stripos($contents, mb_convert_encoding($blocked, 'UTF-16LE')) !== false) {
                return false;
            }
        }
        foreach ($markers as $marker) {
            if (str_contains($contents, mb_convert_encoding($marker . "\0", 'UTF-16LE'))) {
                return true;
            }
        }
        return false;
    }
}
