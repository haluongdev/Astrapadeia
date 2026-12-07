<?php

declare(strict_types=1);

namespace App\Services\Storage;

use Illuminate\Support\Facades\Storage;
use Scholyx\Shared\Config\Env;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Security\Hash;

/**
 * StorageService — Object Storage Abstraction over Laravel Filesystem (`local`, `public`, `s3`, `r2`).
 * Supports secure uploads, MIME/extension validation, and HMAC-signed temporary URLs with access control.
 */
final class StorageService
{
    private const ALLOWED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'pdf', 'mp4', 'json', 'txt', 'md'];
    private const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

    public function activeDisk(): string
    {
        return (string)config('filesystems.default', 'local');
    }

    /**
     * Stores content on the configured disk (`local`, `s3`, or `r2`) under a structured path.
     *
     * @return array{path: string, disk: string, sizeBytes: int, mimeType: string, signedUrl: string}
     */
    public function putContent(string $accountId, string $filename, string $content, string $visibility = 'private'): array
    {
        $cleanName = preg_replace('/[^A-Za-z0-9._-]/', '_', basename($filename)) ?: 'file.bin';
        $cleanName = preg_replace('/\.{2,}/', '.', $cleanName);
        $ext = strtolower(pathinfo($cleanName, PATHINFO_EXTENSION));
        if ($ext === '' || !in_array($ext, self::ALLOWED_EXTENSIONS, true)) {
            throw new BadRequestException('Định dạng tệp tải lên không được phép: ' . $ext, 'INVALID_FILE_TYPE');
        }

        $size = strlen($content);
        if ($size <= 0 || $size > self::MAX_SIZE_BYTES) {
            throw new BadRequestException('Kích thước tệp vượt quá giới hạn cho phép (tối đa 10MB)', 'FILE_TOO_LARGE');
        }

        $disk = $this->activeDisk();
        $relativePath = sprintf('%s/%s/%s_%s', $visibility === 'public' ? 'public' : 'private', $accountId, gmdate('Ymd_His'), $cleanName);

        if (!Storage::disk($disk)->put($relativePath, $content)) {
            throw new \RuntimeException('Không thể ghi tệp lên ổ lưu trữ đã cấu hình.');
        }

        return [
            'path' => $relativePath,
            'disk' => $disk,
            'sizeBytes' => $size,
            'visibility' => $visibility,
            'signedUrl' => $this->createSignedUrl($relativePath, $accountId, 3600),
        ];
    }

    public function createSignedUrl(string $path, string $accountId, int $ttlSeconds = 3600): string
    {
        $this->assertPrivatePathOwner($path, $accountId);
        $expires = time() + max(60, $ttlSeconds);
        $secret = Env::otpSecret();
        $payload = sprintf('%s|%s|%d', $path, $accountId, $expires);
        $sig = Hash::hmacSha256($payload, $secret);

        $baseUrl = rtrim((string)config('app.url', 'http://localhost:4000'), '/');
        return sprintf(
            '%s/api/storage/download?path=%s&uid=%s&expires=%d&signature=%s',
            $baseUrl,
             rawurlencode($path),
            rawurlencode($accountId),
            $expires,
            $sig
        );
    }

    private function assertPrivatePathOwner(string $path, string $accountId): void
    {
        // Validate the same canonical key that the filesystem adapter receives.
        if (!preg_match('~^(public|private)/[A-Za-z0-9_-]+/[A-Za-z0-9._-]+$~D', $path) || str_contains($path, '..')) {
            throw new ForbiddenException('Đường dẫn tệp không hợp lệ', 'INVALID_STORAGE_PATH');
        }
        if (str_starts_with($path, 'private/') && !str_starts_with($path, 'private/' . $accountId . '/')) {
            throw new ForbiddenException('Bạn không có quyền truy cập tệp riêng tư của tài khoản khác', 'FORBIDDEN');
        }
    }

    /**
     * Verifies a signed URL and returns the file contents.
     *
     * @return array{content: string, path: string}
     */
    public function readWithSignedParams(string $path, string $uid, int $expires, string $signature, ?string $currentAccountId = null, bool $isAdmin = false): array
    {
        if (str_contains($path, '..')) {
            throw new ForbiddenException('Đường dẫn tệp không hợp lệ', 'INVALID_STORAGE_PATH');
        }
        if ($expires < time()) {
            throw new ForbiddenException('Liên kết tải tệp đã hết hạn', 'SIGNED_URL_EXPIRED');
        }

        $secret = Env::otpSecret();
        $expected = Hash::hmacSha256(sprintf('%s|%s|%d', $path, $uid, $expires), $secret);
        if (!Hash::safeCompare($expected, $signature)) {
            throw new ForbiddenException('Chữ ký liên kết tải tệp không hợp lệ', 'INVALID_SIGNED_URL');
        }

        $this->assertPrivatePathOwner($path, $uid);
        if (str_starts_with($path, 'private/') && !$isAdmin && $currentAccountId !== null && $currentAccountId !== '' && $currentAccountId !== $uid) {
            throw new ForbiddenException('Bạn không có quyền truy cập tệp riêng tư của tài khoản khác', 'FORBIDDEN');
        }

        $disk = $this->activeDisk();
        if (!Storage::disk($disk)->exists($path)) {
            throw new NotFoundException('Không tìm thấy tệp lưu trữ', 'FILE_NOT_FOUND');
        }

        return [
            'content' => (string)Storage::disk($disk)->get($path),
            'path' => $path,
        ];
    }
}
