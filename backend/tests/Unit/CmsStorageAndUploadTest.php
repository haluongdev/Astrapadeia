<?php

declare(strict_types=1);

namespace Scholyx\Tests\Unit;

use App\Services\Storage\StorageService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Scholyx\Modules\Cms\Services\AssetUpload;
use Scholyx\Modules\Cms\Services\CmsStorage;
use Scholyx\Shared\Exceptions\AppError;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Tests\TestCaseHelper;
use ZipArchive;

final class CmsStorageAndUploadTest extends TestCaseHelper
{
    /** @var list<string> */
    private array $tempFiles = [];

    protected function setUp(): void
    {
        parent::setUp();
        Config::set('scholyx.cms_storage_disk', CmsStorage::PRIVATE);
        Config::set('scholyx.cms_ffprobe_binary', '');
        Storage::fake(CmsStorage::PRIVATE);
    }

    protected function tearDown(): void
    {
        foreach ($this->tempFiles as $file) {
            if (is_file($file)) {
                @unlink($file);
            }
        }
        $this->tempFiles = [];
        parent::tearDown();
    }

    private function createTempFile(string $contents, string $ext): string
    {
        $path = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'cms-g1-' . bin2hex(random_bytes(8)) . '.' . $ext;
        file_put_contents($path, $contents);
        $this->tempFiles[] = $path;
        return $path;
    }

    private function makeUploadedFile(string $contents, string $originalName, string $mime): UploadedFile
    {
        $ext = pathinfo($originalName, PATHINFO_EXTENSION) ?: 'bin';
        $path = $this->createTempFile($contents, $ext);
        return new UploadedFile($path, $originalName, $mime, UPLOAD_ERR_OK, true);
    }

    private function validPdfBytes(): string
    {
        $body = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n";
        $xrefOffset = strlen($body);
        $xref = "xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \n"
            . "trailer\n<< /Size 2 /Root 1 0 R >>\nstartxref\n{$xrefOffset}\n%%EOF\n";
        return $body . $xref;
    }

    private function validPngBytes(): string
    {
        // Minimal valid 1x1 transparent PNG.
        return base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
            true
        ) ?: '';
    }

    private function validMp4Bytes(): string
    {
        // Minimal valid ISO BMFF MP4 with ftyp, moov, and mdat boxes.
        $ftyp = pack('N', 20) . 'ftypisom' . pack('N', 512) . 'isom';
        $moov = pack('N', 16) . 'moov' . str_repeat("\0", 8);
        $mdat = pack('N', 16) . 'mdat' . str_repeat("\0", 8);
        return $ftyp . $moov . $mdat;
    }

    private function createDocxFile(array $entries): string
    {
        $path = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'cms-g1-' . bin2hex(random_bytes(8)) . '.docx';
        $zip = new ZipArchive();
        self::assertTrue($zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE));
        foreach ($entries as $name => $content) {
            $zip->addFromString($name, $content);
        }
        $zip->close();
        $this->tempFiles[] = $path;
        return $path;
    }

    public function testValidPdfUploadStoresFileAndComputesSha256Checksum(): void
    {
        $pdf = $this->validPdfBytes();
        $file = $this->makeUploadedFile($pdf, 'Bai_Giang_Toan_12.pdf', 'application/pdf');

        $result = (new AssetUpload())->store($file, false);

        self::assertSame('document', $result['loai_tai_nguyen']);
        self::assertSame('upload', $result['nguon_tai_nguyen']);
        self::assertSame('pdf', $result['dinh_dang']);
        self::assertSame('application/pdf', $result['mime_type']);
        self::assertSame(CmsStorage::PRIVATE, $result['storage_disk']);
        self::assertSame(hash('sha256', $pdf), $result['checksum_sha256']);
        self::assertStringStartsWith('documents/', $result['duong_dan']);
        self::assertTrue(CmsStorage::validKey($result['duong_dan']));
        self::assertTrue(Storage::disk(CmsStorage::PRIVATE)->exists($result['duong_dan']));
        self::assertSame(
            $result['checksum_sha256'],
            CmsStorage::checksumSha256(CmsStorage::disk(CmsStorage::PRIVATE), $result['duong_dan'])
        );
    }

    public function testLessonResourceDocumentRoutesToLessonsFolder(): void
    {
        $file = $this->makeUploadedFile($this->validPdfBytes(), 'de-cuong.pdf', 'application/pdf');
        $result = (new AssetUpload())->store($file, true);

        self::assertStringStartsWith('lessons/', $result['duong_dan']);
        self::assertTrue(Storage::disk(CmsStorage::PRIVATE)->exists($result['duong_dan']));
    }

    public function testValidImageUploadWorksWithoutPhpGdExtension(): void
    {
        $png = $this->validPngBytes();
        $file = $this->makeUploadedFile($png, 'do-thi-ham-so.png', 'image/png');

        $result = (new AssetUpload())->store($file, false);

        self::assertSame('image', $result['loai_tai_nguyen']);
        self::assertSame('png', $result['dinh_dang']);
        self::assertStringStartsWith('images/', $result['duong_dan']);
        self::assertSame(hash('sha256', $png), $result['checksum_sha256']);
        self::assertTrue(Storage::disk(CmsStorage::PRIVATE)->exists($result['duong_dan']));
    }

    public function testValidMp4UploadWorksWithoutFfprobeBinary(): void
    {
        $mp4 = $this->validMp4Bytes();
        $file = $this->makeUploadedFile($mp4, 'bai-giang-demo.mp4', 'video/mp4');

        $result = (new AssetUpload())->store($file, false);

        self::assertSame('video', $result['loai_tai_nguyen']);
        self::assertSame('mp4', $result['dinh_dang']);
        self::assertStringStartsWith('videos/', $result['duong_dan']);
        self::assertSame(hash('sha256', $mp4), $result['checksum_sha256']);
        self::assertTrue(Storage::disk(CmsStorage::PRIVATE)->exists($result['duong_dan']));
    }

    public function testValidDocxAndMacroBlockedDocx(): void
    {
        $cleanPath = $this->createDocxFile([
            '[Content_Types].xml' => '<Types></Types>',
            'word/document.xml' => '<w:document></w:document>',
        ]);
        $cleanFile = new UploadedFile($cleanPath, 'tai-lieu.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', UPLOAD_ERR_OK, true);
        $stored = (new AssetUpload())->store($cleanFile, false);
        self::assertSame('docx', $stored['dinh_dang']);
        self::assertTrue(Storage::disk(CmsStorage::PRIVATE)->exists($stored['duong_dan']));

        $macroPath = $this->createDocxFile([
            '[Content_Types].xml' => '<Types></Types>',
            'word/document.xml' => '<w:document></w:document>',
            'word/vbaProject.bin' => 'malicious-macro',
        ]);
        $macroFile = new UploadedFile($macroPath, 'doc-macro.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', UPLOAD_ERR_OK, true);

        $this->expectException(BadRequestException::class);
        (new AssetUpload())->store($macroFile, false);
    }

    public function testRejectsSpoofedMimeCorruptPdfAndForbiddenExtension(): void
    {
        $uploader = new AssetUpload();

        $spoofedPdf = $this->makeUploadedFile('<?php echo 1; ?>', 'shell.pdf', 'application/pdf');
        try {
            $uploader->store($spoofedPdf);
            self::fail('Expected spoofed PDF to be rejected');
        } catch (BadRequestException $e) {
            self::assertSame(400, $e->statusCode);
        }

        $corruptPdf = $this->makeUploadedFile("%PDF-1.4\nno eof marker", 'broken.pdf', 'application/pdf');
        try {
            $uploader->store($corruptPdf);
            self::fail('Expected corrupt PDF to be rejected');
        } catch (BadRequestException $e) {
            self::assertSame(400, $e->statusCode);
        }

        $phpScript = $this->makeUploadedFile('<?php phpinfo();', 'evil.php', 'text/plain');
        try {
            $uploader->store($phpScript);
            self::fail('Expected .php extension to be rejected');
        } catch (BadRequestException $e) {
            self::assertSame(400, $e->statusCode);
        }

        $nonDocLesson = $this->makeUploadedFile($this->validPngBytes(), 'cover.png', 'image/png');
        try {
            $uploader->store($nonDocLesson, true);
            self::fail('Expected image in lessonResource group to be rejected');
        } catch (BadRequestException $e) {
            self::assertSame(400, $e->statusCode);
        }
    }

    public function testYoutubeUrlValidationAcceptsStandardUrlsAndRejectsInvalid(): void
    {
        self::assertSame('2FqKmebYY1E', AssetUpload::youtubeId('https://www.youtube.com/watch?v=2FqKmebYY1E'));
        self::assertSame('2FqKmebYY1E', AssetUpload::youtubeId('https://youtu.be/2FqKmebYY1E'));
        self::assertSame('2FqKmebYY1E', AssetUpload::youtubeId('https://www.youtube-nocookie.com/embed/2FqKmebYY1E'));
        self::assertSame('2FqKmebYY1E', AssetUpload::youtubeId('https://youtube.com/shorts/2FqKmebYY1E'));

        $this->expectException(BadRequestException::class);
        AssetUpload::youtubeId('https://evil.example.com/watch?v=2FqKmebYY1E');
    }

    public function testPrivateDiskSecurityAndKeyTraversalGuards(): void
    {
        self::assertTrue(CmsStorage::validKey('documents/11111111-2222-3333-4444-555555555555.pdf'));
        self::assertFalse(CmsStorage::validKey('../secret.pdf'));
        self::assertFalse(CmsStorage::validKey('uploads/documents/11111111-2222-3333-4444-555555555555.pdf'));
        self::assertFalse(CmsStorage::validKey('documents/not-a-uuid.pdf'));
        self::assertFalse(CmsStorage::validKey("documents\\11111111-2222-3333-4444-555555555555.pdf"));

        $originalServe = config('filesystems.disks.cms_private.serve');
        Config::set('filesystems.disks.cms_private.serve', true);
        try {
            CmsStorage::disk(CmsStorage::PRIVATE);
            self::fail('Expected publicly served cms_private disk to be rejected');
        } catch (RuntimeException $e) {
            self::assertStringContainsString('must not be publicly served', $e->getMessage());
        } finally {
            Config::set('filesystems.disks.cms_private.serve', $originalServe);
        }

        try {
            CmsStorage::deleteSafely('../escape.pdf');
            self::fail('Expected traversal key delete to be rejected');
        } catch (RuntimeException $e) {
            self::assertStringContainsString('Unexpected CMS storage key', $e->getMessage());
        }
    }

    public function testProviderSwitchingBetweenLocalFakeR2AndFakeS3(): void
    {
        Storage::fake(CmsStorage::R2);
        Storage::fake(CmsStorage::S3);
        $uploader = new AssetUpload();

        Config::set('scholyx.cms_storage_disk', CmsStorage::PRIVATE);
        $localStored = $uploader->store($this->makeUploadedFile($this->validPdfBytes(), 'local.pdf', 'application/pdf'));
        self::assertSame(CmsStorage::PRIVATE, $localStored['storage_disk']);
        self::assertTrue(Storage::disk(CmsStorage::PRIVATE)->exists($localStored['duong_dan']));

        Config::set('scholyx.cms_storage_disk', CmsStorage::R2);
        $r2Stored = $uploader->store($this->makeUploadedFile($this->validPdfBytes(), 'r2.pdf', 'application/pdf'));
        self::assertSame(CmsStorage::R2, $r2Stored['storage_disk']);
        self::assertTrue(Storage::disk(CmsStorage::R2)->exists($r2Stored['duong_dan']));
        self::assertFalse(Storage::disk(CmsStorage::PRIVATE)->exists($r2Stored['duong_dan']));

        Config::set('scholyx.cms_storage_disk', CmsStorage::S3);
        $s3Stored = $uploader->store($this->makeUploadedFile($this->validPdfBytes(), 's3.pdf', 'application/pdf'));
        self::assertSame(CmsStorage::S3, $s3Stored['storage_disk']);
        self::assertTrue(Storage::disk(CmsStorage::S3)->exists($s3Stored['duong_dan']));

        self::assertTrue(CmsStorage::deleteSafely($r2Stored['duong_dan'], CmsStorage::R2));
        self::assertFalse(Storage::disk(CmsStorage::R2)->exists($r2Stored['duong_dan']));
    }

    public function testR2AndS3FlysystemSignedDownloadAndPresignedUploadUrls(): void
    {
        // Configure synthetic R2 credentials — AWS SDK computes SigV4 URLs locally without any network call.
        Config::set('filesystems.disks.r2', [
            'driver' => 's3',
            'key' => 'test-r2-access-key',
            'secret' => 'test-r2-secret-key',
            'region' => 'auto',
            'bucket' => 'astrapadeia-cms-test',
            'endpoint' => 'https://1234567890abcdef.r2.cloudflarestorage.com',
            'use_path_style_endpoint' => true,
            'visibility' => 'private',
            'throw' => true,
        ]);
        Storage::forgetDisk(CmsStorage::R2);
        Config::set('scholyx.cms_storage_disk', CmsStorage::R2);

        $uploader = new AssetUpload();
        $prepared = $uploader->preparePresignedUpload('bai-giang-toan-12.mp4', 'video/mp4', 50 * 1024 * 1024, false, CmsStorage::R2);

        self::assertSame('video', $prepared['loai_tai_nguyen']);
        self::assertSame('mp4', $prepared['dinh_dang']);
        self::assertSame(CmsStorage::R2, $prepared['storage_disk']);
        self::assertSame('PUT', $prepared['upload']['method']);
        self::assertStringContainsString('r2.cloudflarestorage.com', $prepared['upload']['url']);
        self::assertStringContainsString('astrapadeia-cms-test', $prepared['upload']['url']);
        self::assertStringContainsString('X-Amz-Signature=', $prepared['upload']['url']);
        self::assertTrue(CmsStorage::validKey($prepared['duong_dan']));

        $downloadUrl = CmsStorage::signedDownloadUrl($prepared['duong_dan'], CmsStorage::R2, 300, [
            'ResponseContentDisposition' => 'attachment; filename="bai-giang-toan-12.mp4"',
        ]);
        self::assertStringContainsString('r2.cloudflarestorage.com', $downloadUrl);
        self::assertStringContainsString('X-Amz-Signature=', $downloadUrl);
        self::assertStringContainsString('X-Amz-Expires=300', $downloadUrl);

        // Missing credentials must fail cleanly.
        Config::set('filesystems.disks.r2.key', '');
        Storage::forgetDisk(CmsStorage::R2);
        try {
            CmsStorage::disk(CmsStorage::R2);
            self::fail('Expected missing R2 credentials to throw RuntimeException');
        } catch (RuntimeException $e) {
            self::assertStringContainsString('requires credentials and bucket', $e->getMessage());
        }
    }

    public function testPresignedUploadRejectsOversizedFileAndVerifiesCompletedObject(): void
    {
        $uploader = new AssetUpload();

        try {
            $uploader->preparePresignedUpload('huge-video.mp4', 'video/mp4', 250 * 1024 * 1024, false, CmsStorage::R2);
            self::fail('Expected video > 200MB to be rejected');
        } catch (BadRequestException $e) {
            self::assertSame(400, $e->statusCode);
        }

        // Verify completion against faked R2 disk (simulating object already PUT directly by browser).
        Storage::fake(CmsStorage::R2);
        $key = 'videos/11111111-2222-3333-4444-555555555555.mp4';
        $payload = $this->validMp4Bytes();
        Storage::disk(CmsStorage::R2)->put($key, $payload);

        $finalized = $uploader->finalizePresignedUpload($key, 'video-toan-12.mp4', CmsStorage::R2);
        self::assertSame('video', $finalized['loai_tai_nguyen']);
        self::assertSame(strlen($payload), $finalized['dung_luong']);
        self::assertSame(hash('sha256', $payload), $finalized['checksum_sha256']);
        self::assertSame(CmsStorage::R2, $finalized['storage_disk']);
    }

    public function testUploadFailureCleansUpAndReturns503Error(): void
    {
        Config::set('scholyx.cms_storage_disk', CmsStorage::R2);
        Config::set('filesystems.disks.r2', [
            'driver' => 's3',
            'key' => '',
            'secret' => '',
            'region' => 'auto',
            'bucket' => '',
            'endpoint' => '',
        ]);
        Storage::forgetDisk(CmsStorage::R2);

        $file = $this->makeUploadedFile($this->validPdfBytes(), 'fail.pdf', 'application/pdf');
        try {
            (new AssetUpload())->store($file, false, CmsStorage::R2);
            self::fail('Expected unavailable storage disk to throw 503 AppError');
        } catch (AppError $e) {
            self::assertSame(503, $e->statusCode);
            self::assertSame('CMS_STORAGE_UNAVAILABLE', $e->errorCode);
        }
    }

    public function testExistingLegacyStorageServiceRegressionRemainsIntact(): void
    {
        Storage::fake('local');
        Config::set('filesystems.default', 'local');

        $service = new StorageService();
        $stored = $service->putContent('acc-regression-1', 'notes.txt', 'hello astrapadeia', 'private');

        self::assertSame('local', $stored['disk']);
        self::assertSame('private', $stored['visibility']);
        self::assertStringContainsString('/api/storage/download?', $stored['signedUrl']);

        $parts = parse_url($stored['signedUrl']);
        parse_str($parts['query'] ?? '', $query);

        $read = $service->readWithSignedParams(
            (string) $query['path'],
            (string) $query['uid'],
            (int) $query['expires'],
            (string) $query['signature'],
            'acc-regression-1'
        );
        self::assertSame('hello astrapadeia', $read['content']);

        // Cross-account private access must still be denied.
        $this->expectException(ForbiddenException::class);
        $service->readWithSignedParams(
            (string) $query['path'],
            (string) $query['uid'],
            (int) $query['expires'],
            (string) $query['signature'],
            'acc-other-user'
        );
    }
}
