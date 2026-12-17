<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Filesystem\Filesystem;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Process\Process;

final class CmsStorageBootTest extends TestCase
{
    private string $root;

    protected function setUp(): void
    {
        $this->root = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'astrapadeia-cms-boot-' . bin2hex(random_bytes(8));
        mkdir($this->root, 0700, true);
    }

    protected function tearDown(): void
    {
        (new Filesystem())->deleteDirectory($this->root);
    }

    /**
     * @param array<string, mixed> $env
     */
    private function boot(array $env = []): void
    {
        $process = new Process(
            [PHP_BINARY, 'artisan', '--version'],
            dirname(__DIR__, 2),
            $env + [
                'LARAVEL_STORAGE_PATH' => $this->root,
                'CMS_STORAGE_DISK' => 'cms_private',
                'CMS_UPLOAD_ROOT' => false,
                'APP_CONFIG_CACHE' => $this->root . '/uncached.php',
                'LOG_CHANNEL' => 'single',
                'LOG_LEVEL' => 'debug',
            ]
        );
        $process->mustRun();
        self::assertStringContainsString('Laravel Framework', $process->getOutput());
    }

    public function testFirstAndSecondBootInitializeLocalPrivateDiskAndKeepExistingFiles(): void
    {
        $this->boot();
        foreach (['lessons', 'documents', 'videos', 'images'] as $folder) {
            $path = $this->root . '/app/private/uploads/' . $folder;
            self::assertDirectoryExists($path);
            file_put_contents($path . '/fixture.txt', 'private/' . $folder);
        }

        $this->boot();
        foreach (['lessons', 'documents', 'videos', 'images'] as $folder) {
            self::assertSame(
                'private/' . $folder,
                file_get_contents($this->root . '/app/private/uploads/' . $folder . '/fixture.txt')
            );
        }
    }

    public function testBlockedDirectoryDoesNotStopOtherFoldersOrBoot(): void
    {
        $root = $this->root . '/app/private/uploads';
        mkdir($root, 0700, true);
        file_put_contents($root . '/images', 'existing file blocking folder');

        $this->boot();

        self::assertSame('existing file blocking folder', file_get_contents($root . '/images'));
        self::assertDirectoryExists($root . '/documents');
        self::assertDirectoryExists($root . '/lessons');
        self::assertDirectoryExists($root . '/videos');
        self::assertStringContainsString(
            'CMS storage could not initialize a directory',
            (string) file_get_contents($this->root . '/logs/laravel.log')
        );
    }

    public function testPrivateDiskOverlappingPublicPathIsRejectedSafely(): void
    {
        $public = $this->root . '/app/public';
        mkdir($public, 0700, true);

        $this->boot(['CMS_UPLOAD_ROOT' => $public . '/forbidden']);

        self::assertDirectoryDoesNotExist($public . '/forbidden');
        self::assertStringContainsString(
            'overlaps a public path',
            (string) file_get_contents($this->root . '/logs/laravel.log')
        );
    }

    public function testCloudR2DiskSkipsLocalDirectoryInitializationOnBoot(): void
    {
        $this->boot([
            'CMS_STORAGE_DISK' => 'r2',
            'R2_ACCESS_KEY_ID' => 'test-key',
            'R2_SECRET_ACCESS_KEY' => 'test-secret',
            'R2_BUCKET' => 'test-bucket',
            'R2_ENDPOINT' => 'https://example-account.r2.cloudflarestorage.com',
        ]);

        self::assertDirectoryDoesNotExist($this->root . '/app/private/uploads/lessons');
    }
}
