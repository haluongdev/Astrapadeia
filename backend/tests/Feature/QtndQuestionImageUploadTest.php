<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Scholyx\Modules\Cms\Services\CmsStorage;
use Scholyx\Modules\Cms\Services\QuestionImageService;
use Scholyx\Tests\TestCaseHelper;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * Verifies QTND direct question illustration image upload & public serving:
 * - POST /api/cms/qtnd/questions/upload-image (auth:scholyx + cms.questions RBAC, MIME/magic-bytes/size/no-SVG validation)
 * - QuestionBankService imageUrl validation (accepts /api/media/questions/{filename} & legacy https://, blocks unsafe schemes & traversal)
 * - GET /api/media/questions/{filename} (public serving, Content-Type, immutable Cache-Control, path traversal blocking)
 */
final class QtndQuestionImageUploadTest extends TestCaseHelper
{
    /** @var array{accountId: string, email: string, sessionToken: string, cookies: array<string, string>} */
    private array $editor;
    /** @var array{accountId: string, email: string, sessionToken: string, cookies: array<string, string>} */
    private array $student;
    /** @var string[] */
    private array $tempFiles = [];
    /** @var string[] */
    private array $storedFilenames = [];
    /** @var string[] */
    private array $createdAssetIds = [];
    /** @var string[] */
    private array $createdBanks = [];
    /** @var string[] */
    private array $createdQuestions = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->editor = $this->createAuthenticatedUser(['qtnd']);
        $this->student = $this->createAuthenticatedUser(['student']);
    }

    protected function tearDown(): void
    {
        foreach ($this->tempFiles as $tmp) {
            if (is_file($tmp)) {
                @unlink($tmp);
            }
        }
        $disk = Storage::disk('public');
        foreach ($this->storedFilenames as $filename) {
            $rel = QuestionImageService::PUBLIC_SUBDIR . '/' . $filename;
            if ($disk->exists($rel)) {
                $disk->delete($rel);
            }
        }

        $db = DB::connection('pgsql');
        if ($this->createdAssetIds !== []) {
            $assets = $db->table('cms_assets')
                ->whereIn('id', $this->createdAssetIds)
                ->get(['id', 'duong_dan', 'storage_disk']);
            foreach ($assets as $asset) {
                try {
                    if (is_string($asset->duong_dan) && $asset->duong_dan !== '') {
                        CmsStorage::deleteSafely($asset->duong_dan, is_string($asset->storage_disk) ? $asset->storage_disk : null);
                    }
                } catch (\Throwable) {
                }
            }
            $db->table('cms_assets')->whereIn('id', $this->createdAssetIds)->delete();
        }
        if ($this->createdQuestions !== []) {
            $db->table('cau_hoi')->whereIn('ma_cau_hoi', $this->createdQuestions)->delete();
        }
        if ($this->createdBanks !== []) {
            $db->table('cau_hoi')->whereIn('ma_ngan_hang', $this->createdBanks)->delete();
            $db->table('ngan_hang_cau_hoi')->whereIn('ma_ngan_hang', $this->createdBanks)->delete();
        }

        $this->cleanupTestAccount($this->editor['accountId']);
        $this->cleanupTestAccount($this->student['accountId']);
        parent::tearDown();
    }

    private function validPngBytes(): string
    {
        return base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
            true
        ) ?: '';
    }

    private function validGifBytes(): string
    {
        return base64_decode(
            'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
            true
        ) ?: '';
    }

    private function makeUploadedFile(string $bytes, string $name, string $mime): UploadedFile
    {
        $ext = pathinfo($name, PATHINFO_EXTENSION) ?: 'bin';
        $path = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'qtnd-qimg-' . bin2hex(random_bytes(8)) . '.' . $ext;
        file_put_contents($path, $bytes);
        $this->tempFiles[] = $path;
        return new UploadedFile($path, $name, $mime, UPLOAD_ERR_OK, true);
    }

    /**
     * @param array<string, UploadedFile> $files
     * @param array<string, string> $cookies
     */
    private function dispatchRaw(string $method, string $uri, array $files = [], array $cookies = []): Response
    {
        $kernel = app(Kernel::class);
        $request = Request::create($uri, $method, [], $cookies, $files, [
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_ORIGIN' => 'http://localhost:3000',
        ]);
        $response = $kernel->handle($request);
        $kernel->terminate($request, $response);
        return $response;
    }

    public function testUploadImageRbacValidationAndPublicServing(): void
    {
        $uploadUri = '/api/cms/qtnd/questions/upload-image';
        $pngBytes = $this->validPngBytes();

        // 1. RBAC: unauthenticated -> 401; student -> 403
        $unauth = $this->dispatchRaw(
            'POST',
            $uploadUri,
            ['image' => $this->makeUploadedFile($pngBytes, 'graph.png', 'image/png')],
            []
        );
        self::assertSame(401, $unauth->getStatusCode(), (string) $unauth->getContent());

        $forbidden = $this->dispatchRaw(
            'POST',
            $uploadUri,
            ['image' => $this->makeUploadedFile($pngBytes, 'graph.png', 'image/png')],
            $this->student['cookies']
        );
        self::assertSame(403, $forbidden->getStatusCode(), (string) $forbidden->getContent());

        // 2. Reject missing file, SVG (XSS), spoofed non-image, and oversized (> 5MB)
        $missing = $this->dispatchRaw('POST', $uploadUri, [], $this->editor['cookies']);
        self::assertSame(400, $missing->getStatusCode());

        $svgBytes = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
        $svgRes = $this->dispatchRaw(
            'POST',
            $uploadUri,
            ['image' => $this->makeUploadedFile($svgBytes, 'xss.svg', 'image/svg+xml')],
            $this->editor['cookies']
        );
        self::assertSame(400, $svgRes->getStatusCode(), (string) $svgRes->getContent());

        $spoofedRes = $this->dispatchRaw(
            'POST',
            $uploadUri,
            ['image' => $this->makeUploadedFile('<?php echo "pwn"; ?>', 'shell.png', 'image/png')],
            $this->editor['cookies']
        );
        self::assertSame(400, $spoofedRes->getStatusCode(), (string) $spoofedRes->getContent());

        $txtRes = $this->dispatchRaw(
            'POST',
            $uploadUri,
            ['image' => $this->makeUploadedFile('hello world', 'notes.txt', 'text/plain')],
            $this->editor['cookies']
        );
        self::assertSame(400, $txtRes->getStatusCode(), (string) $txtRes->getContent());

        $oversizedBytes = $pngBytes . str_repeat("\0", QuestionImageService::MAX_SIZE_BYTES + 1024);
        $tooLargeRes = $this->dispatchRaw(
            'POST',
            $uploadUri,
            ['image' => $this->makeUploadedFile($oversizedBytes, 'huge.png', 'image/png')],
            $this->editor['cookies']
        );
        self::assertSame(400, $tooLargeRes->getStatusCode(), (string) $tooLargeRes->getContent());

        // 3. Valid PNG upload succeeds with 201 and safe UUID filename
        $okRes = $this->dispatchRaw(
            'POST',
            $uploadUri,
            ['image' => $this->makeUploadedFile($pngBytes, 'hinh-ve-toan.png', 'image/png')],
            $this->editor['cookies']
        );
        self::assertSame(201, $okRes->getStatusCode(), (string) $okRes->getContent());
        $payload = json_decode((string) $okRes->getContent(), true);
        self::assertIsArray($payload);
        self::assertArrayHasKey('url', $payload);
        self::assertArrayHasKey('filename', $payload);
        self::assertSame(strlen($pngBytes), $payload['size'] ?? null);
        self::assertSame('image/png', $payload['mimeType'] ?? null);

        $filename = (string) $payload['filename'];
        $imageUrl = (string) $payload['url'];
        $assetId = (string) ($payload['assetId'] ?? '');
        $this->storedFilenames[] = $filename;
        if ($assetId !== '') {
            $this->createdAssetIds[] = $assetId;
        }

        // Unified CMS Media (CMS Phase 3): uploaded question images are stored in `cms_assets`
        // and served cleanly via `/api/media/cms-images/{assetId}` (legacy `/api/media/questions/{filename}` remains supported).
        self::assertTrue(Str::isUuid($assetId), 'Expected valid UUID assetId in upload payload');
        self::assertSame(QuestionImageService::CMS_IMAGE_URL_PREFIX . $assetId, $imageUrl);
        self::assertMatchesRegularExpression('/\A[a-f0-9-]{36}\.png\z/i', $filename);
        $assetRow = DB::connection('pgsql')->table('cms_assets')->where('id', $assetId)->first();
        self::assertNotNull($assetRow, 'Uploaded question image must be persisted in cms_assets');
        self::assertTrue(
            CmsStorage::disk(is_string($assetRow->storage_disk ?? null) ? $assetRow->storage_disk : null)
                ->exists((string) $assetRow->duong_dan)
        );

        // 4. Valid GIF upload also succeeds
        $gifBytes = $this->validGifBytes();
        $gifRes = $this->dispatchRaw(
            'POST',
            $uploadUri,
            ['image' => $this->makeUploadedFile($gifBytes, 'anim.gif', 'image/gif')],
            $this->editor['cookies']
        );
        self::assertSame(201, $gifRes->getStatusCode(), (string) $gifRes->getContent());
        $gifPayload = json_decode((string) $gifRes->getContent(), true);
        $this->storedFilenames[] = (string) ($gifPayload['filename'] ?? '');
        if (!empty($gifPayload['assetId'])) {
            $this->createdAssetIds[] = (string) $gifPayload['assetId'];
        }
        self::assertSame('image/gif', $gifPayload['mimeType'] ?? null);

        // 5. Public GET /api/media/questions/{filename} serves the image without auth + immutable cache
        $mediaRes = $this->dispatchRaw('GET', $imageUrl, [], []);
        self::assertSame(200, $mediaRes->getStatusCode());
        self::assertInstanceOf(BinaryFileResponse::class, $mediaRes);
        self::assertSame('image/png', $mediaRes->headers->get('Content-Type'));
        self::assertSame('nosniff', $mediaRes->headers->get('X-Content-Type-Options'));
        $cacheControl = strtolower((string) $mediaRes->headers->get('Cache-Control'));
        self::assertStringContainsString('public', $cacheControl);
        self::assertStringContainsString('max-age=31536000', $cacheControl);
        self::assertStringContainsString('immutable', $cacheControl);
        self::assertSame($pngBytes, file_get_contents($mediaRes->getFile()->getPathname()));

        // 6. Path traversal & invalid filename requests are strictly blocked
        foreach ([
            '/api/media/questions/../../.env',
            '/api/media/questions/..%2F..%2F.env',
            '/api/media/questions/..%252F.env',
            '/api/media/questions/evil.svg',
            '/api/media/questions/does-not-exist.png',
        ] as $badMediaPath) {
            $badRes = $this->dispatchRaw('GET', $badMediaPath, [], []);
            self::assertContains($badRes->getStatusCode(), [400, 404], "Expected 400/404 for {$badMediaPath}");
        }

        // 7. Save question using the newly uploaded internal imageUrl + verify legacy https & unsafe scheme blocking
        $bankRes = $this->request('POST', '/api/cms/qtnd/banks', body: [
            'title' => 'Image Upload Test Bank ' . Str::uuid(),
            'subjectId' => 'TOAN',
            'topicId' => 'TOAN_KSHS',
            'tier' => 'free',
            'status' => 'active',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $bankRes['status'], $bankRes['rawBody']);
        $bankId = (string) $bankRes['body']['item']['ma_ngan_hang'];
        $this->createdBanks[] = $bankId;

        $baseQuestion = [
            'bankId' => $bankId,
            'topicId' => 'TOAN_KSHS',
            'format' => 'tra_loi_ngan',
            'level' => 'biet',
            'answer' => '12',
            'explanation' => 'Lời giải mẫu kèm hình minh họa.',
            'tier' => 'free',
            'status' => 'draft',
        ];

        $savedInternal = $this->request('POST', '/api/cms/qtnd/questions', body: $baseQuestion + [
            'content' => 'Câu hỏi có ảnh tải lên ' . Str::uuid(),
            'imageUrl' => $imageUrl,
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $savedInternal['status'], $savedInternal['rawBody']);
        $this->createdQuestions[] = (string) $savedInternal['body']['item']['ma_cau_hoi'];
        self::assertSame($imageUrl, $savedInternal['body']['item']['du_lieu_cau_hoi']['imageUrl'] ?? null);

        $savedHttps = $this->request('POST', '/api/cms/qtnd/questions', body: $baseQuestion + [
            'content' => 'Câu hỏi tương thích ngược HTTPS ' . Str::uuid(),
            'imageUrl' => 'https://cdn.example.com/legacy-diagram.png',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $savedHttps['status'], $savedHttps['rawBody']);
        $this->createdQuestions[] = (string) $savedHttps['body']['item']['ma_cau_hoi'];
        self::assertSame(
            'https://cdn.example.com/legacy-diagram.png',
            $savedHttps['body']['item']['du_lieu_cau_hoi']['imageUrl'] ?? null
        );

        foreach ([
            'javascript:alert(1)',
            'data:image/png;base64,iVBORw0KGgo=',
            'file:///etc/passwd',
            'http://insecure.example.com/a.png',
            '/api/media/questions/../../.env',
            '/api/media/questions/xss.svg',
        ] as $unsafeUrl) {
            $rejected = $this->request('POST', '/api/cms/qtnd/questions', body: $baseQuestion + [
                'content' => 'Câu hỏi chứa URL nguy hiểm ' . Str::uuid(),
                'imageUrl' => $unsafeUrl,
            ], cookies: $this->editor['cookies']);
            self::assertSame(400, $rejected['status'], "Unsafe imageUrl should be rejected: {$unsafeUrl}");
        }
    }
}
