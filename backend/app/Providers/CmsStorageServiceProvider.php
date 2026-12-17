<?php

declare(strict_types=1);

namespace App\Providers;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\ServiceProvider;
use Scholyx\Modules\Cms\Services\CmsStorage;
use Throwable;

/**
 * CmsStorageServiceProvider — Initializes private local CMS upload directories on boot
 * when the active CMS disk is a local filesystem disk. Skips directory creation when using
 * cloud S3/R2 storage (e.g. Vercel serverless containers).
 */
final class CmsStorageServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        try {
            $activeDiskName = CmsStorage::activeDiskName();
        } catch (Throwable $failure) {
            $this->warn('cms_storage_disk', null, $failure);
            return;
        }

        // Only initialize local filesystem folders when running on a local private disk.
        if (!CmsStorage::isLocalDisk($activeDiskName)) {
            return;
        }

        try {
            $disk = CmsStorage::disk($activeDiskName);
        } catch (Throwable $failure) {
            $this->warn($activeDiskName, null, $failure);
            return;
        }

        foreach (CmsStorage::FOLDERS as $folder) {
            try {
                CmsStorage::directory($disk, $folder);
            } catch (Throwable $failure) {
                $this->warn($activeDiskName, $folder, $failure);
            }
        }
    }

    private function warn(string $disk, ?string $directory, Throwable $failure): void
    {
        try {
            Log::warning('CMS storage could not initialize a directory', [
                'disk' => $disk,
                'directory' => $directory,
                'reason' => $failure->getMessage(),
            ]);
        } catch (Throwable) {
            // A broken log volume must not prevent unrelated features from booting.
            error_log('CMS storage initialization failed for ' . $disk . '/' . ($directory ?? '[root]'));
        }
    }
}
