<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Services;

use Carbon\CarbonImmutable;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

/**
 * CmsStorage — Multi-provider Laravel Flysystem abstraction for CMS assets.
 *
 * Supports:
 * - `cms_private`: Private local filesystem disk outside public/webroot (local dev & VPS).
 * - `r2`: Cloudflare R2 S3-compatible private bucket (recommended for Vercel production).
 * - `s3`: Amazon S3 / S3-compatible private bucket (alternative cloud provider).
 */
final class CmsStorage
{
    public const PRIVATE = 'cms_private';
    public const PUBLIC = 'public';
    public const R2 = 'r2';
    public const S3 = 's3';

    /** @var list<string> */
    public const FOLDERS = ['lessons', 'documents', 'videos', 'images'];

    /** @var list<string> */
    public const CMS_DISKS = [self::PRIVATE, self::R2, self::S3];

    public static function activeDiskName(): string
    {
        $configured = trim((string) config('scholyx.cms_storage_disk', self::PRIVATE));
        if ($configured === '') {
            $configured = self::PRIVATE;
        }
        if (!in_array($configured, self::CMS_DISKS, true)) {
            throw new RuntimeException('Unsupported CMS storage disk: ' . $configured);
        }

        return $configured;
    }

    public static function folder(string $type, bool $lessonResource = false): string
    {
        return match ($type) {
            'document' => $lessonResource ? 'lessons' : 'documents',
            'video' => 'videos',
            'image' => 'images',
            default => throw new RuntimeException('Unsupported CMS file type'),
        };
    }

    public static function validKey(string $key): bool
    {
        return preg_match('~\A(?:' . implode('|', self::FOLDERS) . ')/[0-9a-f-]{36}\.[a-z0-9]+\z~', $key) === 1;
    }

    public static function driver(?string $name = null): string
    {
        $diskName = $name ?? self::activeDiskName();
        $config = config('filesystems.disks.' . $diskName);
        if (!is_array($config) || !is_string($config['driver'] ?? null)) {
            throw new RuntimeException('CMS storage disk is not configured: ' . $diskName);
        }

        return $config['driver'];
    }

    public static function isLocalDisk(?string $name = null): bool
    {
        return self::driver($name) === 'local';
    }

    public static function isS3Disk(?string $name = null): bool
    {
        return self::driver($name) === 's3';
    }

    public static function disk(?string $name = null): FilesystemAdapter
    {
        $diskName = $name ?? self::activeDiskName();
        $allowed = [...self::CMS_DISKS, self::PUBLIC];
        $config = config('filesystems.disks.' . $diskName);

        if (!in_array($diskName, $allowed, true) || !is_array($config)) {
            throw new RuntimeException('CMS storage disk is not configured: ' . $diskName);
        }

        $driver = (string) ($config['driver'] ?? '');
        if (in_array($diskName, [self::R2, self::S3], true)) {
            $faked = self::resolvedFakeTestingDisk($diskName);
            if ($faked !== null) {
                return $faked;
            }
        }

        if ($driver === 'local') {
            if (!is_string($config['root'] ?? null) || trim($config['root']) === '') {
                throw new RuntimeException('CMS local disk requires a configured root path');
            }
            if ($diskName === self::PRIVATE) {
                if (($config['serve'] ?? false) || ($config['visibility'] ?? null) !== 'private') {
                    throw new RuntimeException('CMS private disk must not be publicly served');
                }
                $root = self::normalizedPath($config['root']);
                $public = self::normalizedPath((string) config('filesystems.disks.public.root', storage_path('app/public')));
                $web = self::normalizedPath(public_path());
                if (
                    self::within($root, $public) || self::within($public, $root)
                    || self::within($root, $web) || self::within($web, $root)
                ) {
                    throw new RuntimeException('CMS private disk overlaps a public path');
                }
            } elseif (in_array($diskName, [self::R2, self::S3], true)) {
                $root = self::normalizedPath($config['root']);
                $testingRoot = self::normalizedPath(storage_path('framework/testing'));
                $tempRoot = self::normalizedPath(sys_get_temp_dir());
                if (!self::within($root, $testingRoot) && !self::within($root, $tempRoot)) {
                    throw new RuntimeException('Cloud CMS disk cannot use a non-testing local root');
                }
            }
        } elseif ($driver === 's3') {
            if ($diskName === self::PUBLIC) {
                throw new RuntimeException('Public disk must not use private CMS S3 configuration');
            }
            $bucket = trim((string) ($config['bucket'] ?? ''));
            $key = trim((string) ($config['key'] ?? ''));
            $secret = trim((string) ($config['secret'] ?? ''));
            if ($bucket === '' || $key === '' || $secret === '') {
                throw new RuntimeException("CMS {$diskName} disk requires credentials and bucket configuration");
            }
            if ($diskName === self::R2 && trim((string) ($config['endpoint'] ?? '')) === '') {
                throw new RuntimeException('CMS r2 disk requires R2_ENDPOINT configuration');
            }
        } else {
            throw new RuntimeException('Unsupported CMS storage driver: ' . $driver);
        }

        return Storage::disk($diskName);
    }

    /**
     * Detects when Laravel's Storage::fake('r2'|'s3') has already bound a testing local disk
     * without changing the underlying filesystems.disks.<name> configuration.
     */
    private static function resolvedFakeTestingDisk(string $diskName): ?FilesystemAdapter
    {
        $manager = Storage::getFacadeRoot();
        if (!is_object($manager)) {
            return null;
        }
        $prop = new \ReflectionProperty($manager, 'disks');
        $disks = $prop->getValue($manager);
        if (!is_array($disks) || !isset($disks[$diskName]) || !($disks[$diskName] instanceof FilesystemAdapter)) {
            return null;
        }
        $candidate = $disks[$diskName];
        if (!($candidate instanceof \Illuminate\Filesystem\LocalFilesystemAdapter)) {
            return null;
        }
        $cfg = $candidate->getConfig();
        if (!is_string($cfg['root'] ?? null) || $cfg['root'] === '') {
            return null;
        }
        $root = self::normalizedPath($cfg['root']);
        $testingRoot = self::normalizedPath(storage_path('framework/testing'));
        return self::within($root, $testingRoot) ? $candidate : null;
    }

    public static function directory(FilesystemAdapter $disk, string $path): void
    {
        if (!self::isLocalAdapter($disk)) {
            return;
        }
        self::assertContained($disk, $path);
        if (!$disk->directoryExists($path) && !$disk->makeDirectory($path) && !$disk->directoryExists($path)) {
            throw new RuntimeException('Cannot create CMS storage directory');
        }
        clearstatcache(true, $disk->path($path));
        if (!is_writable($disk->path($path))) {
            throw new RuntimeException('CMS storage directory is not writable');
        }
    }

    public static function assertContained(FilesystemAdapter $disk, string $path): void
    {
        if (str_contains($path, '..') || str_contains($path, '\\') || str_starts_with($path, '/')) {
            throw new RuntimeException('CMS storage key contains forbidden path characters');
        }
        if (!self::isLocalAdapter($disk)) {
            return;
        }
        if (!self::within(self::normalizedPath($disk->path($path)), self::normalizedPath($disk->path('')))) {
            throw new RuntimeException('CMS storage entry resolves outside its disk');
        }
    }

    public static function checksumSha256(FilesystemAdapter $disk, string $key, ?string $localSourcePath = null): string
    {
        if (!self::validKey($key)) {
            throw new RuntimeException('Invalid CMS storage key for checksum');
        }
        if ($localSourcePath !== null && is_file($localSourcePath)) {
            $hash = hash_file('sha256', $localSourcePath);
            if ($hash === false) {
                throw new RuntimeException('Unable to compute SHA-256 checksum for local source file');
            }
            return $hash;
        }

        $stream = $disk->readStream($key);
        if (!is_resource($stream)) {
            throw new RuntimeException('Unable to open CMS object stream for SHA-256 checksum');
        }
        try {
            $ctx = hash_init('sha256');
            hash_update_stream($ctx, $stream);
            return hash_final($ctx);
        } finally {
            fclose($stream);
        }
    }

    /**
     * Generates a short-lived signed download URL for S3/R2 private objects.
     *
     * @param array<string, mixed> $responseOptions Optional S3 response overrides (e.g. ResponseContentDisposition)
     */
    public static function signedDownloadUrl(
        string $key,
        ?string $diskName = null,
        ?int $ttlSeconds = null,
        array $responseOptions = [],
    ): string {
        if (!self::validKey($key)) {
            throw new RuntimeException('Invalid CMS storage key');
        }
        $target = $diskName ?? self::activeDiskName();
        $disk = self::disk($target);
        if (!self::isS3Disk($target)) {
            throw new RuntimeException('Signed cloud download URLs require an S3-compatible disk (r2 or s3)');
        }
        $ttl = max(60, $ttlSeconds ?? (int) config('scholyx.cms_signed_url_ttl_seconds', 600));
        $expiresAt = CarbonImmutable::now()->addSeconds($ttl);

        return $disk->temporaryUrl($key, $expiresAt, $responseOptions);
    }

    /**
     * Creates a presigned direct PUT upload URL for large CMS files (> Vercel request limit) on R2/S3.
     *
     * @return array{
     *   disk: string,
     *   key: string,
     *   method: 'PUT',
     *   url: string,
     *   headers: array<string, mixed>,
     *   expires_at: string,
     *   max_size: int
     * }
     */
    public static function createPresignedUploadUrl(
        string $key,
        string $mimeType,
        int $maxSizeBytes,
        ?string $diskName = null,
        ?int $ttlSeconds = null,
    ): array {
        if (!self::validKey($key)) {
            throw new RuntimeException('Invalid CMS storage key');
        }
        if ($maxSizeBytes < 1) {
            throw new RuntimeException('Invalid max upload size');
        }
        $target = $diskName ?? self::activeDiskName();
        $disk = self::disk($target);
        if (!self::isS3Disk($target)) {
            throw new RuntimeException('Presigned direct upload requires an S3-compatible disk (r2 or s3)');
        }

        $ttl = max(60, $ttlSeconds ?? (int) config('scholyx.cms_presigned_upload_ttl_seconds', 900));
        $expiresAt = CarbonImmutable::now()->addSeconds($ttl);
        $signed = $disk->temporaryUploadUrl($key, $expiresAt, [
            'ContentType' => $mimeType,
        ]);

        return [
            'disk' => $target,
            'key' => $key,
            'method' => 'PUT',
            'url' => (string) $signed['url'],
            'headers' => is_array($signed['headers'] ?? null) ? $signed['headers'] : [],
            'expires_at' => $expiresAt->toIso8601String(),
            'max_size' => $maxSizeBytes,
        ];
    }

    /**
     * Verifies an uploaded object exists, fits within size constraints, and returns its size & SHA-256 checksum.
     *
     * @return array{disk: string, key: string, size: int, checksum_sha256: string}
     */
    public static function verifyUploadedObject(string $key, int $maxSizeBytes, ?string $diskName = null): array
    {
        if (!self::validKey($key)) {
            throw new RuntimeException('Invalid CMS storage key');
        }
        $target = $diskName ?? self::activeDiskName();
        $disk = self::disk($target);
        if (self::isLocalAdapter($disk)) {
            self::assertContained($disk, $key);
        }
        if (!$disk->exists($key)) {
            throw new RuntimeException('Uploaded CMS object not found on storage disk');
        }
        $size = (int) $disk->size($key);
        if ($size < 1 || $size > $maxSizeBytes) {
            self::deleteSafely($key, $target);
            throw new RuntimeException('Uploaded CMS object is empty or exceeds maximum allowed size');
        }

        return [
            'disk' => $target,
            'key' => $key,
            'size' => $size,
            'checksum_sha256' => self::checksumSha256($disk, $key),
        ];
    }

    /**
     * Safely removes a CMS object key from the specified (or active) disk.
     */
    public static function deleteSafely(?string $key, ?string $diskName = null): bool
    {
        if ($key === null || $key === '') {
            return false;
        }
        if (!self::validKey($key)) {
            throw new RuntimeException('Unexpected CMS storage key');
        }
        $target = $diskName ?? self::activeDiskName();
        $disk = self::disk($target);
        if (self::isLocalAdapter($disk)) {
            self::assertContained($disk, $key);
        }

        return $disk->delete($key);
    }

    public static function isLocalAdapter(FilesystemAdapter $disk): bool
    {
        return $disk instanceof \Illuminate\Filesystem\LocalFilesystemAdapter
            || ($disk->getConfig()['driver'] ?? null) === 'local';
    }

    private static function within(string $path, string $root): bool
    {
        return $path === $root || str_starts_with($path, $root . '/');
    }

    /** Resolve existing ancestors as well, including symlinks, before a child is created. */
    private static function normalizedPath(string $path): string
    {
        $path = rtrim($path, '/\\');
        $rest = [];
        while (($real = realpath($path)) === false) {
            $parent = dirname($path);
            if ($parent === $path || is_link($path)) {
                throw new RuntimeException('Cannot resolve CMS storage root');
            }
            array_unshift($rest, basename($path));
            $path = $parent;
        }
        $resolved = rtrim(str_replace('\\', '/', $real), '/');
        foreach ($rest as $segment) {
            if ($segment === '..') {
                $resolved = str_replace('\\', '/', dirname($resolved));
            } elseif ($segment !== '.') {
                $resolved .= '/' . $segment;
            }
        }
        return DIRECTORY_SEPARATOR === '\\' ? strtolower($resolved) : $resolved;
    }
}
