<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Scholyx\Modules\Cms\Services\CmsStorage;
use Scholyx\Modules\Cms\Services\LegacyLessonAssetMigrator;
use Scholyx\Tests\TestCaseHelper;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\RedirectResponse;
use Symfony\Component\HttpFoundation\Response;

final class CmsAssetsTest extends TestCaseHelper
{
    /** @var array<string, string> */
    private array $editor = [];
    /** @var array<string, string> */
    private array $student = [];
    /** @var array<string, string> */
    private array $vipStudent = [];
    /** @var list<string> */
    private array $tempFiles = [];
    private string $lessonId;

    protected function setUp(): void
    {
        parent::setUp();
        if (!str_ends_with((string) DB::connection('pgsql')->getDatabaseName(), '_test')) {
            self::markTestSkipped('Set DB_DATABASE to a disposable database ending in _test.');
        }

        DB::connection('pgsql')->beginTransaction();
        Config::set('scholyx.cms_storage_disk', CmsStorage::PRIVATE);
        Config::set('scholyx.cms_ffprobe_binary', '');
        Storage::fake(CmsStorage::PRIVATE);

        $this->editor = $this->createAuthenticatedUser(['qtnd'])['cookies'];
        $this->student = $this->createAuthenticatedUser(['student'])['cookies'];

        $vip = $this->createAuthenticatedUser(['student']);
        $this->vipStudent = $vip['cookies'];
        $planId = DB::connection('pgsql')->table('goi_pre')->value('ma_goi');
        if ($planId !== null) {
            DB::connection('pgsql')->table('dang_ky_pre')->insert([
                'ma_dang_ky' => 'g2-vip-' . bin2hex(random_bytes(4)),
                'ma_tai_khoan' => $vip['accountId'],
                'ma_goi' => $planId,
                'ngay_het_han' => now()->addDay(),
            ]);
        }

        $this->lessonId = 'BG_G2_TEST_' . bin2hex(random_bytes(4));
    }

    protected function tearDown(): void
    {
        if (DB::connection('pgsql')->transactionLevel() > 0) {
            DB::connection('pgsql')->rollBack();
        }
        foreach ($this->tempFiles as $file) {
            if (is_file($file)) {
                @unlink($file);
            }
        }
        $this->tempFiles = [];
        parent::tearDown();
    }

    private function validPdfBytes(string $marker = 'G2'): string
    {
        $body = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Note ({$marker}) >>\nendobj\n";
        $xrefOffset = strlen($body);
        $xref = "xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \n"
            . "trailer\n<< /Size 2 /Root 1 0 R >>\nstartxref\n{$xrefOffset}\n%%EOF\n";
        return $body . $xref;
    }

    private function validMp4Bytes(string $tag = '00000001'): string
    {
        $ftyp = pack('N', 20) . 'ftypisom' . pack('N', 512) . 'isom';
        $moov = pack('N', 16) . 'moov' . str_pad(substr($tag, 0, 8), 8, '0');
        $mdat = pack('N', 16) . 'mdat' . str_pad(substr($tag, 0, 8), 8, '1');
        return $ftyp . $moov . $mdat;
    }

    private function validPngBytes(): string
    {
        return base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
            true
        ) ?: '';
    }

    private function makeUploadedFile(string $bytes, string $name, string $mime): UploadedFile
    {
        $ext = pathinfo($name, PATHINFO_EXTENSION) ?: 'bin';
        $path = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'g2-cms-' . bin2hex(random_bytes(8)) . '.' . $ext;
        file_put_contents($path, $bytes);
        $this->tempFiles[] = $path;
        return new UploadedFile($path, $name, $mime, UPLOAD_ERR_OK, true);
    }

    /**
     * @param array<string, mixed> $params
     * @param array<string, UploadedFile> $files
     * @param array<string, string> $cookies
     */
    private function rawRequest(string $method, string $uri, array $params = [], array $files = [], array $cookies = []): Response
    {
        $kernel = app(Kernel::class);
        $request = Request::create($uri, $method, $params, $cookies, $files, [
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_ORIGIN' => 'http://localhost:3000',
        ]);
        $response = $kernel->handle($request);
        $kernel->terminate($request, $response);
        return $response;
    }

    /**
     * @return array{status: int, body: array<string, mixed>}
     */
    private function uploadAsset(UploadedFile $file, string $title, ?string $category = null): array
    {
        $params = [
            'source' => 'upload',
            'ten_tai_nguyen' => $title,
            'mo_ta' => 'Mô tả ' . $title,
        ];
        if ($category !== null) {
            $params['storage_category'] = $category;
        }
        $response = $this->rawRequest('POST', '/api/cms/assets', $params, ['file' => $file], $this->editor);
        return [
            'status' => $response->getStatusCode(),
            'body' => json_decode((string) $response->getContent(), true) ?: [],
        ];
    }

    public function testMath12CurriculumUsesCmsAssetsExclusivelyWithoutWritingLegacyTepDinhKem(): void
    {
        // Verify all 7 Toán 12 chapters and 22 lessons are intact.
        $toanChapters = DB::connection('pgsql')
            ->table('chu_de')
            ->where('ma_mon', 'TOAN')
            ->where('trang_thai', 'published')
            ->pluck('ma_chu_de')
            ->all();
        self::assertCount(7, $toanChapters);
        foreach (['TOAN_KSHS', 'TOAN_HHKG', 'TOAN_THONGKE_12', 'TOAN_NT', 'TOAN_OXYZ_PT', 'TOAN_XACSUAT_12', 'TOAN_MULOG'] as $ch) {
            self::assertContains($ch, $toanChapters);
        }

        $toanLessonCount = DB::connection('pgsql')
            ->table('bai_giang as b')
            ->join('chu_de as c', 'c.ma_chu_de', '=', 'b.ma_chu_de')
            ->where('c.ma_mon', 'TOAN')
            ->where('b.trang_thai', 'published')
            ->count();
        self::assertSame(22, $toanLessonCount);

        // BG_TOAN_KSHS_01 already has its migrated YouTube video linked in cms_assets + bai_giang_tai_nguyen.
        $initialLinks = $this->request('GET', '/api/cms/lessons/BG_TOAN_KSHS_01/assets', cookies: $this->editor);
        self::assertSame(200, $initialLinks['status']);
        self::assertNotEmpty($initialLinks['body']['items']);
        $migratedVideo = $initialLinks['body']['items'][0];
        self::assertSame('video', $migratedVideo['loai_tai_nguyen']);
        self::assertSame('youtube', $migratedVideo['nguon_tai_nguyen']);
        self::assertSame('2FqKmebYY1E', $migratedVideo['video_id']);

        // Upload a PDF asset and attach it alongside the migrated YouTube CMS asset.
        $pdfRes = $this->uploadAsset($this->makeUploadedFile($this->validPdfBytes('Toan12'), 'toan12-bai1.pdf', 'application/pdf'), 'Tài liệu Bài 1 Toán 12');
        self::assertSame(200, $pdfRes['status']);
        $assetId = (string) $pdfRes['body']['asset']['id'];

        $existingLesson = $this->request('GET', '/api/cms/lessons/BG_TOAN_KSHS_01', cookies: $this->editor);
        self::assertSame(200, $existingLesson['status']);
        $version = (int) $existingLesson['body']['item']['payload']['version'];

        $updateRes = $this->request('PUT', '/api/cms/lessons/BG_TOAN_KSHS_01', body: [
            'id' => 'BG_TOAN_KSHS_01',
            'title' => $existingLesson['body']['item']['payload']['title'],
            'content' => $existingLesson['body']['item']['payload']['content'],
            'chapterId' => 'TOAN_KSHS',
            'subjectId' => 'TOAN',
            'status' => 'published',
            'accessTier' => 'public',
            'description' => 'Mô tả cập nhật G2',
            'expectedVersion' => $version,
            'assetLinks' => [
                ['id' => (string) $migratedVideo['id'], 'vai_tro' => 'video', 'ghi_chu' => null],
                ['id' => $assetId, 'vai_tro' => 'document', 'ghi_chu' => 'PDF bổ sung'],
            ],
        ], cookies: $this->editor);
        self::assertSame(200, $updateRes['status']);

        // Student fetches BG_TOAN_KSHS_01: video + PDF come exclusively from cms_assets; tep_dinh_kem is no longer exposed.
        $detail = $this->request('GET', '/api/lessons/BG_TOAN_KSHS_01', cookies: $this->student);
        self::assertSame(200, $detail['status']);
        $lesson = $detail['body']['lesson'];
        self::assertSame('Mô tả cập nhật G2', $lesson['mo_ta']);
        self::assertStringContainsString('2FqKmebYY1E', (string) $lesson['video_url']);
        self::assertNotEmpty($lesson['key_formulas']);
        self::assertArrayNotHasKey('tep_dinh_kem', $lesson);
        self::assertCount(2, $lesson['assets']);
        self::assertSame((string) $migratedVideo['id'], $lesson['assets'][0]['id']);
        self::assertSame($assetId, $lesson['assets'][1]['id']);

        // Student can download linked PDF directly (no course enrollment wall).
        $fileResponse = $this->rawRequest('GET', "/api/lessons/BG_TOAN_KSHS_01/assets/{$assetId}/file", cookies: $this->student);
        self::assertSame(200, $fileResponse->getStatusCode());
        self::assertInstanceOf(BinaryFileResponse::class, $fileResponse);
        self::assertSame('application/pdf', $fileResponse->headers->get('Content-Type'));
    }

    public function testAssetCrudMetadataFiltersSoftArchiveAndInUseRestriction(): void
    {
        $pdfBytes = $this->validPdfBytes('CRUD');
        $upload = $this->uploadAsset($this->makeUploadedFile($pdfBytes, 'bai-tap.pdf', 'application/pdf'), 'Bộ bài tập Toán', 'lesson');
        self::assertSame(200, $upload['status']);
        $asset = $upload['body']['asset'];
        $assetId = (string) $asset['id'];
        self::assertSame('cms_private', $asset['storage_disk']);
        self::assertSame(hash('sha256', $pdfBytes), $asset['checksum_sha256']);
        self::assertSame('active', $asset['trang_thai']);

        // YouTube asset
        $yt = $this->request('POST', '/api/cms/assets', body: [
            'source' => 'youtube',
            'ten_tai_nguyen' => 'Video YouTube Ôn Tập',
            'mo_ta' => 'Mô tả YouTube',
            'url' => 'https://www.youtube.com/watch?v=2FqKmebYY1E',
        ], cookies: $this->editor);
        self::assertSame(200, $yt['status']);
        self::assertSame('youtube', $yt['body']['asset']['nguon_tai_nguyen']);
        self::assertSame('2FqKmebYY1E', $yt['body']['asset']['video_id']);

        // Create lesson with linked asset
        $saveLesson = $this->request('PUT', '/api/cms/lessons/' . $this->lessonId, body: [
            'id' => $this->lessonId,
            'title' => 'Bài giảng thử nghiệm G2',
            'content' => 'Nội dung chi tiết bài giảng G2',
            'chapterId' => 'TOAN_KSHS',
            'subjectId' => 'TOAN',
            'status' => 'published',
            'accessTier' => 'free',
            'description' => 'Mô tả G2',
            'expectedVersion' => 0,
            'assetLinks' => [['id' => $assetId, 'vai_tro' => 'document', 'ghi_chu' => null]],
        ], cookies: $this->editor);
        self::assertSame(200, $saveLesson['status']);

        // Optimistic lock conflict (stale expectedVersion = 0 when DB is now 1)
        $conflict = $this->request('PUT', '/api/cms/lessons/' . $this->lessonId, body: [
            'id' => $this->lessonId,
            'title' => 'Cập nhật trùng phiên bản',
            'content' => 'Nội dung mới',
            'chapterId' => 'TOAN_KSHS',
            'subjectId' => 'TOAN',
            'status' => 'published',
            'accessTier' => 'free',
            'expectedVersion' => 0,
            'assetLinks' => [],
        ], cookies: $this->editor);
        self::assertSame(409, $conflict['status']);
        self::assertSame('LESSON_VERSION_CONFLICT', $conflict['body']['code']);

        // Duplicate asset link rejected
        $dupLink = $this->request('PUT', "/api/cms/lessons/{$this->lessonId}/assets", body: [
            'expectedVersion' => 1,
            'items' => [
                ['id' => $assetId, 'vai_tro' => 'document', 'ghi_chu' => null],
                ['id' => $assetId, 'vai_tro' => 'attachment', 'ghi_chu' => null],
            ],
        ], cookies: $this->editor);
        self::assertSame(400, $dupLink['status']);

        // Cannot delete asset while in use -> 409 ASSET_IN_USE
        $inUse = $this->request('DELETE', "/api/cms/assets/{$assetId}", cookies: $this->editor);
        self::assertSame(409, $inUse['status']);
        self::assertSame('ASSET_IN_USE', $inUse['body']['code']);

        // Filter by lesson & subject
        $filtered = $this->request('GET', '/api/cms/assets', query: [
            'lesson' => $this->lessonId,
            'subject' => 'TOAN',
            'search' => 'Bộ bài tập',
        ], cookies: $this->editor);
        self::assertSame(200, $filtered['status']);
        self::assertCount(1, $filtered['body']['items']);

        // Soft archive & restore via PATCH
        $archived = $this->request('PATCH', "/api/cms/assets/{$assetId}", body: [
            'ten_tai_nguyen' => 'Bộ bài tập Toán (Lưu trữ)',
            'mo_ta' => 'Đã ẩn tạm thời',
            'trang_thai' => 'archived',
        ], cookies: $this->editor);
        self::assertSame(200, $archived['status']);
        self::assertSame('archived', $archived['body']['asset']['trang_thai']);

        // Student detail excludes archived asset
        $detailArchived = $this->request('GET', '/api/lessons/' . $this->lessonId, cookies: $this->student);
        self::assertSame(200, $detailArchived['status']);
        self::assertCount(0, $detailArchived['body']['lesson']['assets']);

        // Restore to active
        $restored = $this->request('PATCH', "/api/cms/assets/{$assetId}", body: [
            'ten_tai_nguyen' => 'Bộ bài tập Toán',
            'mo_ta' => 'Khôi phục',
            'trang_thai' => 'active',
        ], cookies: $this->editor);
        self::assertSame(200, $restored['status']);
        self::assertSame('active', $restored['body']['asset']['trang_thai']);

        // Unlink and delete succeeds and removes storage object
        $storedPath = (string) DB::connection('pgsql')->table('cms_assets')->where('id', $assetId)->value('duong_dan');
        self::assertTrue(Storage::disk(CmsStorage::PRIVATE)->exists($storedPath));

        $unlink = $this->request('PUT', "/api/cms/lessons/{$this->lessonId}/assets", body: [
            'expectedVersion' => 1,
            'items' => [],
        ], cookies: $this->editor);
        self::assertSame(200, $unlink['status']);

        $deleted = $this->request('DELETE', "/api/cms/assets/{$assetId}", cookies: $this->editor);
        self::assertSame(200, $deleted['status']);
        self::assertTrue($deleted['body']['ok']);
        self::assertFalse(Storage::disk(CmsStorage::PRIVATE)->exists($storedPath));
    }

    public function testVideoReplaceRetainsPreviousVersionAndSupportsTopicDeduplication(): void
    {
        $v1 = $this->uploadAsset($this->makeUploadedFile($this->validMp4Bytes('video001'), 'lecture-v1.mp4', 'video/mp4'), 'Video bài giảng');
        self::assertSame(200, $v1['status']);
        $assetId = (string) $v1['body']['asset']['id'];
        $v1Version = (string) $v1['body']['asset']['media_version'];

        $replaceRes = $this->rawRequest(
            'POST',
            "/api/cms/assets/{$assetId}/file",
            [],
            ['file' => $this->makeUploadedFile($this->validMp4Bytes('video002'), 'lecture-v2.mp4', 'video/mp4')],
            $this->editor
        );
        self::assertSame(200, $replaceRes->getStatusCode());
        $v2Payload = json_decode((string) $replaceRes->getContent(), true);
        self::assertNotSame($v1Version, $v2Payload['asset']['media_version']);

        // Old video version retained in cms_video_versions and still downloadable via ?v=
        $retained = DB::connection('pgsql')->table('cms_video_versions')->where('asset_id', $assetId)->where('id', $v1Version)->first();
        self::assertNotNull($retained);
        self::assertSame(CmsStorage::PRIVATE, $retained->storage_disk);

        $oldFileResp = $this->rawRequest('GET', "/api/cms/assets/{$assetId}/file?v={$v1Version}", cookies: $this->editor);
        self::assertSame(200, $oldFileResp->getStatusCode());

        // Link same asset to both topic and lesson -> lesson detail deduplicates to 1 entry
        $this->request('PUT', '/api/cms/lessons/' . $this->lessonId, body: [
            'id' => $this->lessonId,
            'title' => 'Bài có video chung chủ đề',
            'content' => 'Nội dung',
            'chapterId' => 'TOAN_KSHS',
            'subjectId' => 'TOAN',
            'status' => 'published',
            'accessTier' => 'free',
            'expectedVersion' => 0,
            'assetLinks' => [['id' => $assetId, 'vai_tro' => 'video', 'ghi_chu' => null]],
        ], cookies: $this->editor);

        $topicLink = $this->request('PUT', '/api/cms/topics/TOAN_KSHS/assets', body: [
            'items' => [['id' => $assetId, 'vai_tro' => 'video', 'ghi_chu' => 'Chung chương I']],
        ], cookies: $this->editor);
        self::assertSame(200, $topicLink['status']);

        $detail = $this->request('GET', '/api/lessons/' . $this->lessonId, cookies: $this->student);
        self::assertSame(200, $detail['status']);
        $matching = array_values(array_filter($detail['body']['lesson']['assets'], static fn (array $a): bool => $a['id'] === $assetId));
        self::assertCount(1, $matching);
    }

    public function testPresignedUploadEndpointsAndCloudR2SignedDownloadRedirect(): void
    {
        Config::set('filesystems.disks.r2', [
            'driver' => 's3',
            'key' => 'test-r2-key',
            'secret' => 'test-r2-secret',
            'region' => 'auto',
            'bucket' => 'astrapadeia-g2-test',
            'endpoint' => 'https://1234567890abcdef.r2.cloudflarestorage.com',
            'use_path_style_endpoint' => true,
            'visibility' => 'private',
            'throw' => true,
        ]);
        Storage::forgetDisk(CmsStorage::R2);
        Config::set('scholyx.cms_storage_disk', CmsStorage::R2);

        $presign = $this->request('POST', '/api/cms/assets/presign-upload', body: [
            'filename' => 'video-lon-toan-12.mp4',
            'mime_type' => 'video/mp4',
            'size_bytes' => 50 * 1024 * 1024,
        ], cookies: $this->editor);
        self::assertSame(200, $presign['status']);
        self::assertSame('PUT', $presign['body']['upload']['method']);
        self::assertStringContainsString('X-Amz-Signature=', $presign['body']['upload']['url']);
        $objectKey = (string) $presign['body']['duong_dan'];

        // Simulate browser completing direct upload onto faked R2 disk
        Storage::fake(CmsStorage::R2);
        $mp4 = $this->validMp4Bytes('r2upload');
        Storage::disk(CmsStorage::R2)->put($objectKey, $mp4);

        $complete = $this->request('POST', '/api/cms/assets/complete-upload', body: [
            'ten_tai_nguyen' => 'Video R2 Direct Upload',
            'mo_ta' => 'Tải trực tiếp lên R2',
            'object_key' => $objectKey,
            'original_filename' => 'video-lon-toan-12.mp4',
            'storage_disk' => CmsStorage::R2,
        ], cookies: $this->editor);
        self::assertSame(200, $complete['status']);
        $assetId = (string) $complete['body']['asset']['id'];
        self::assertSame(CmsStorage::R2, $complete['body']['asset']['storage_disk']);
        self::assertSame(hash('sha256', $mp4), $complete['body']['asset']['checksum_sha256']);

        // Switch back to real S3 adapter (no fake) to verify 302 signed download URL redirect
        Storage::forgetDisk(CmsStorage::R2);
        $redirect = $this->rawRequest('GET', "/api/cms/assets/{$assetId}/file", cookies: $this->editor);
        self::assertSame(302, $redirect->getStatusCode());
        self::assertInstanceOf(RedirectResponse::class, $redirect);
        self::assertStringContainsString('r2.cloudflarestorage.com', (string) $redirect->headers->get('Location'));
        self::assertStringContainsString('X-Amz-Signature=', (string) $redirect->headers->get('Location'));
    }

    public function testRbacAuthorizationAndVipLessonAssetAccessControl(): void
    {
        // Guest & student blocked from CMS admin routes
        self::assertSame(401, $this->request('GET', '/api/cms/assets')['status']);
        self::assertSame(403, $this->request('GET', '/api/cms/assets', cookies: $this->student)['status']);
        self::assertSame(403, $this->request('GET', '/api/cms/lesson-catalog', cookies: $this->student)['status']);
        self::assertSame(200, $this->request('GET', '/api/cms/lesson-catalog', cookies: $this->editor)['status']);

        // Create VIP lesson with attached image
        $img = $this->uploadAsset($this->makeUploadedFile($this->validPngBytes(), 'vip-cover.png', 'image/png'), 'Ảnh VIP');
        self::assertSame(200, $img['status']);
        $assetId = (string) $img['body']['asset']['id'];

        $vipLessonId = $this->lessonId . '_VIP';
        $save = $this->request('PUT', '/api/cms/lessons/' . $vipLessonId, body: [
            'id' => $vipLessonId,
            'title' => 'Bài VIP chuyên sâu',
            'content' => 'Nội dung VIP',
            'chapterId' => 'TOAN_KSHS',
            'subjectId' => 'TOAN',
            'status' => 'published',
            'accessTier' => 'vip',
            'expectedVersion' => 0,
            'assetLinks' => [['id' => $assetId, 'vai_tro' => 'cover', 'ghi_chu' => null]],
        ], cookies: $this->editor);
        self::assertSame(200, $save['status']);

        // Free student denied (403) on VIP lesson asset; VIP student allowed (200)
        $denied = $this->rawRequest('GET', "/api/lessons/{$vipLessonId}/assets/{$assetId}/file", cookies: $this->student);
        self::assertSame(403, $denied->getStatusCode());

        $allowed = $this->rawRequest('GET', "/api/lessons/{$vipLessonId}/assets/{$assetId}/file", cookies: $this->vipStudent);
        self::assertSame(200, $allowed->getStatusCode());
        self::assertSame('image/png', $allowed->headers->get('Content-Type'));
    }

    public function testDraftLessonAndGuestPublicLessonAssetAccessControl(): void
    {
        $pdf = $this->uploadAsset($this->makeUploadedFile($this->validPdfBytes('RBAC'), 'private-handout.pdf', 'application/pdf'), 'Tài liệu riêng tư');
        self::assertSame(200, $pdf['status']);
        $pdfId = (string) $pdf['body']['asset']['id'];

        $yt = $this->request('POST', '/api/cms/assets', body: [
            'source' => 'youtube',
            'ten_tai_nguyen' => 'Video Công Khai',
            'mo_ta' => 'Kênh: Scholyx | Nguồn: SGK',
            'url' => 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
        ], cookies: $this->editor);
        self::assertSame(200, $yt['status']);
        $ytId = (string) $yt['body']['asset']['id'];

        // 1. Draft lesson: QTND can read & preview; student receives 404 on both detail and asset file.
        $draftLessonId = $this->lessonId . '_DRAFT';
        $createDraft = $this->request('PUT', '/api/cms/lessons/' . $draftLessonId, body: [
            'id' => $draftLessonId,
            'title' => 'Bài giảng nháp có tài liệu riêng tư',
            'content' => 'Nội dung nháp',
            'chapterId' => 'TOAN_KSHS',
            'subjectId' => 'TOAN',
            'status' => 'draft',
            'accessTier' => 'public',
            'expectedVersion' => 0,
            'videoUrl' => 'https://www.youtube.com/embed/SHOULDNOTBEWRITTEN',
            'assetLinks' => [
                ['id' => $ytId, 'vai_tro' => 'video', 'ghi_chu' => null],
                ['id' => $pdfId, 'vai_tro' => 'document', 'ghi_chu' => null],
            ],
        ], cookies: $this->editor);
        self::assertSame(200, $createDraft['status']);

        // Confirm bai_giang.tep_dinh_kem was NOT written by CMS save even if legacy keys were sent.
        $rawLegacy = (string) DB::connection('pgsql')->table('bai_giang')->where('ma_bai_giang', $draftLessonId)->value('tep_dinh_kem');
        self::assertSame('[]', $rawLegacy);

        // QTND can access private asset via CMS endpoint; student is blocked (404) on draft lesson.
        self::assertSame(200, $this->rawRequest('GET', "/api/cms/assets/{$pdfId}/file", cookies: $this->editor)->getStatusCode());
        self::assertSame(404, $this->request('GET', "/api/lessons/{$draftLessonId}", cookies: $this->student)['status']);
        self::assertSame(404, $this->rawRequest('GET', "/api/lessons/{$draftLessonId}/assets/{$pdfId}/file", cookies: $this->student)->getStatusCode());

        // 1b. Guest MUST receive 401 when attempting to stream an asset linked to a draft/unpublished lesson.
        self::assertSame(401, $this->rawRequest('GET', "/api/lessons/{$draftLessonId}/assets/{$pdfId}/file")->getStatusCode());

        // 2. Publish the public lesson:
        $publish = $this->request('PUT', '/api/cms/lessons/' . $draftLessonId, body: [
            'id' => $draftLessonId,
            'title' => 'Bài giảng công khai đã xuất bản',
            'content' => 'Nội dung đã xuất bản',
            'chapterId' => 'TOAN_KSHS',
            'subjectId' => 'TOAN',
            'status' => 'published',
            'accessTier' => 'public',
            'expectedVersion' => 1,
            'assetLinks' => [
                ['id' => $ytId, 'vai_tro' => 'video', 'ghi_chu' => null],
                ['id' => $pdfId, 'vai_tro' => 'document', 'ghi_chu' => null],
            ],
        ], cookies: $this->editor);
        self::assertSame(200, $publish['status']);

        // Guest CAN read public lesson assets and stream attached PDF/video when lesson is strictly `published` AND `public`.
        $guestDetail = $this->request('GET', "/api/lessons/{$draftLessonId}");
        self::assertSame(200, $guestDetail['status']);
        self::assertSame('https://www.youtube-nocookie.com/embed/M7lc1UVf-VE', $guestDetail['body']['lesson']['video_url']);
        self::assertCount(2, $guestDetail['body']['lesson']['assets'] ?? []);
        $guestDownload = $this->rawRequest('GET', "/api/lessons/{$draftLessonId}/assets/{$pdfId}/file");
        self::assertSame(200, $guestDownload->getStatusCode());

        // Guest MUST still be strictly blocked with 401 on `free` and `vip` published lessons' assets.
        foreach (['free', 'vip'] as $restrictedTier) {
            $restrictedLessonId = 'BG_GUEST_GATE_' . strtoupper($restrictedTier) . '_' . bin2hex(random_bytes(3));
            $createRestricted = $this->request('PUT', '/api/cms/lessons/' . $restrictedLessonId, body: [
                'id' => $restrictedLessonId,
                'title' => "Bài giảng {$restrictedTier} có tài liệu",
                'content' => 'Nội dung giới hạn tầng',
                'chapterId' => 'TOAN_KSHS',
                'subjectId' => 'TOAN',
                'status' => 'published',
                'accessTier' => $restrictedTier,
                'assetLinks' => [
                    ['id' => $pdfId, 'vai_tro' => 'document', 'ghi_chu' => null],
                ],
            ], cookies: $this->editor);
            self::assertContains($createRestricted['status'], [200, 201], $createRestricted['rawBody']);
            self::assertSame(401, $this->rawRequest('GET', "/api/lessons/{$restrictedLessonId}/assets/{$pdfId}/file")->getStatusCode());
        }

        // Pure QTV lacks `content.published.view` -> 403 on student lesson file download and assets omitted on detail.
        $qtvUser = $this->createAuthenticatedUser(['qtv']);
        DB::connection('pgsql')->table('account_roles')
            ->where('account_id', $qtvUser['accountId'])
            ->where('role_id', 'student')
            ->delete();
        $qtv = $qtvUser['cookies'];
        $qtvDetail = $this->request('GET', "/api/lessons/{$draftLessonId}", cookies: $qtv);
        self::assertSame(200, $qtvDetail['status']);
        self::assertArrayNotHasKey('assets', $qtvDetail['body']['lesson']);
        self::assertSame(403, $this->rawRequest('GET', "/api/lessons/{$draftLessonId}/assets/{$pdfId}/file", cookies: $qtv)->getStatusCode());

        // Authenticated student receives assets and downloads the private PDF with Content-Disposition attachment when ?download=1.
        $studentDetail = $this->request('GET', "/api/lessons/{$draftLessonId}", cookies: $this->student);
        self::assertSame(200, $studentDetail['status']);
        self::assertCount(2, $studentDetail['body']['lesson']['assets']);
        $download = $this->rawRequest('GET', "/api/lessons/{$draftLessonId}/assets/{$pdfId}/file?download=1", cookies: $this->student);
        self::assertSame(200, $download->getStatusCode());
        self::assertStringContainsString('attachment', (string) $download->headers->get('Content-Disposition'));
    }

    public function testLegacyAssetMigratorDeduplicatesLinksFilesAndIsIdempotent(): void
    {
        $db = DB::connection('pgsql');
        $migrator = new LegacyLessonAssetMigrator($db);

        // Pre-existing YouTube asset in cms_assets (must be reused, never duplicated).
        $existingYt = $this->request('POST', '/api/cms/assets', body: [
            'source' => 'youtube',
            'ten_tai_nguyen' => 'Video Đã Có Sẵn',
            'mo_ta' => 'Đã tạo trên CMS',
            'url' => 'https://www.youtube.com/watch?v=ExistingYt1',
        ], cookies: $this->editor);
        self::assertSame(200, $existingYt['status']);
        $existingYtId = (string) $existingYt['body']['asset']['id'];

        // Real local private PDF file referenced by a legacy tep_dinh_kem entry (must be registered without losing the file).
        $legacyPdfBytes = $this->validPdfBytes('LegacyDiskFile');
        $legacyKey = 'documents/11111111-2222-4333-8444-555555555555.pdf';
        Storage::disk(CmsStorage::PRIVATE)->put($legacyKey, $legacyPdfBytes);

        $lessonA = $this->lessonId . '_MIG_A';
        $lessonB = $this->lessonId . '_MIG_B';
        $sharedVideoId = 'SharedVid01';

        $db->table('bai_giang')->insert([
            [
                'ma_bai_giang' => $lessonA,
                'ma_chu_de' => 'TOAN_KSHS',
                'tieu_de' => 'Bài legacy A',
                'noi_dung' => 'Nội dung A',
                'trang_thai' => 'published',
                'muc_truy_cap' => 'public',
                'tep_dinh_kem' => json_encode([
                    [
                        'type' => 'video',
                        'title' => 'Video dùng chung A & B',
                        'channel' => 'Kênh Toán 12',
                        'sourceDoc' => 'Tài liệu chuẩn',
                        'watchUrl' => "https://www.youtube.com/watch?v={$sharedVideoId}&list=PLSharedList123",
                        'embedUrl' => "https://www.youtube.com/embed/{$sharedVideoId}?list=PLSharedList123&rel=0",
                        'playlistUrl' => 'https://www.youtube.com/playlist?list=PLSharedList123',
                    ],
                    [
                        'type' => 'document',
                        'title' => 'Tài liệu PDF cũ',
                        'duong_dan' => $legacyKey,
                        'originalName' => 'tai-lieu-cu.pdf',
                    ],
                    [
                        'type' => 'formulas',
                        'items' => ['a^2 + b^2 = c^2'],
                    ],
                ], JSON_THROW_ON_ERROR),
            ],
            [
                'ma_bai_giang' => $lessonB,
                'ma_chu_de' => 'TOAN_KSHS',
                'tieu_de' => 'Bài legacy B',
                'noi_dung' => 'Nội dung B',
                'trang_thai' => 'published',
                'muc_truy_cap' => 'free',
                'tep_dinh_kem' => json_encode([
                    [
                        'type' => 'video',
                        'title' => 'Video dùng chung A & B',
                        'watchUrl' => "https://www.youtube.com/watch?v={$sharedVideoId}",
                    ],
                    [
                        'type' => 'video',
                        'title' => 'Video đã có sẵn trên CMS',
                        'watchUrl' => 'https://www.youtube.com/watch?v=ExistingYt1',
                    ],
                ], JSON_THROW_ON_ERROR),
            ],
        ]);

        // 1. Audit before migration detects missing links & assets accurately.
        $before = $migrator->audit();
        self::assertGreaterThanOrEqual(4, $before['legacy_media_missing']);
        self::assertSame(2, $before['assets_to_create']); // 1 shared YouTube + 1 PDF file (ExistingYt1 reused!)

        // 2. Dry-run writes nothing.
        $dry = $migrator->migrate(dryRun: true);
        self::assertTrue($dry['dry_run']);
        self::assertSame(2, $dry['assets_created']);
        self::assertSame(0, $db->table('bai_giang_tai_nguyen')->whereIn('bai_giang_id', [$lessonA, $lessonB])->count());

        // 3. Real migration creates 2 assets (1 shared YouTube + 1 PDF), reuses ExistingYt1, creates 4 links, keeps file intact.
        $run1 = $migrator->migrate(dryRun: false);
        self::assertFalse($run1['dry_run']);
        self::assertSame(2, $run1['assets_created']);
        self::assertSame(4, $run1['links_created']);
        self::assertSame(1, $db->table('cms_assets')->where('video_id', $sharedVideoId)->count());
        self::assertSame(1, $db->table('cms_assets')->where('video_id', 'ExistingYt1')->count());
        self::assertSame($existingYtId, (string) $db->table('cms_assets')->where('video_id', 'ExistingYt1')->value('id'));
        self::assertTrue(Storage::disk(CmsStorage::PRIVATE)->exists($legacyKey));

        $migratedPdf = $db->table('cms_assets')->where('duong_dan', $legacyKey)->first();
        self::assertNotNull($migratedPdf);
        self::assertSame(hash('sha256', $legacyPdfBytes), $migratedPdf->checksum_sha256);

        // Both lessons serve their migrated resources through the unified API.
        $detailA = $this->request('GET', "/api/lessons/{$lessonA}", cookies: $this->student);
        self::assertSame(200, $detailA['status']);
        self::assertSame("https://www.youtube-nocookie.com/embed/{$sharedVideoId}?list=PLSharedList123&rel=0", $detailA['body']['lesson']['video_url']);
        self::assertSame('https://www.youtube.com/playlist?list=PLSharedList123', $detailA['body']['lesson']['playlist_url']);
        self::assertSame('Kênh Toán 12', $detailA['body']['lesson']['video_channel']);
        self::assertSame('Tài liệu chuẩn', $detailA['body']['lesson']['source_document']);
        self::assertCount(2, $detailA['body']['lesson']['assets']);

        // Student can download the migrated PDF file via the unified lesson asset endpoint!
        $pdfDownload = $this->rawRequest('GET', "/api/lessons/{$lessonA}/assets/{$migratedPdf->id}/file", cookies: $this->student);
        self::assertSame(200, $pdfDownload->getStatusCode());
        self::assertSame('application/pdf', $pdfDownload->headers->get('Content-Type'));

        // 4. Second migration run is 100% idempotent (0 created, 0 missing).
        $run2 = $migrator->migrate(dryRun: false);
        self::assertSame(0, $run2['assets_created']);
        self::assertSame(0, $run2['links_created']);

        $after = $migrator->audit();
        self::assertSame(0, $after['legacy_media_missing']);
    }
}
