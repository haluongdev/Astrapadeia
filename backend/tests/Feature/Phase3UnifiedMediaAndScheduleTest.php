<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Http\Request as IlluminateRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use PDO;
use Scholyx\Modules\Cms\Services\CmsStorage;
use Scholyx\Modules\Cms\Services\QuestionImageService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class Phase3UnifiedMediaAndScheduleTest extends TestCaseHelper
{
    private PDO $pdo;
    private array $qtnd;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Media P3']);
        $this->pdo->prepare("DELETE FROM account_roles WHERE account_id = :id AND role_id = 'student'")
            ->execute([':id' => $this->qtnd['accountId']]);
    }

    protected function tearDown(): void
    {
        $id = $this->qtnd['accountId'];
        $this->pdo->prepare('UPDATE tai_lieu_tri_thuc SET nguoi_duyet = NULL WHERE nguoi_duyet = :id')->execute([':id' => $id]);
        $this->pdo->prepare('UPDATE bai_giang SET updated_by = NULL WHERE updated_by = :id')->execute([':id' => $id]);
        $this->cleanupTestAccount($id);
        parent::tearDown();
    }

    private function tinyPngBytes(): string
    {
        return base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=',
            true
        );
    }

    /**
     * @param array<string, UploadedFile> $files
     * @param array<string, string> $cookies
     * @return array{status: int, body: array<string, mixed>, rawBody: string}
     */
    private function uploadMultipart(string $uri, array $files, array $cookies): array
    {
        $app = self::ensureBooted();
        $cookieHeader = implode('; ', array_map(
            static fn (string $k, string $v): string => rawurlencode($k) . '=' . rawurlencode($v),
            array_keys($cookies),
            array_values($cookies)
        ));
        $req = IlluminateRequest::create($uri, 'POST', [], $cookies, $files, [
            'HTTP_ORIGIN' => 'http://localhost:5173',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_COOKIE' => $cookieHeader,
            'REMOTE_ADDR' => '127.0.0.1',
        ]);
        /** @var HttpKernel $kernel */
        $kernel = $app->make(HttpKernel::class);
        $resp = $kernel->handle($req);
        $kernel->terminate($req, $resp);
        $raw = (string) $resp->getContent();
        $decoded = json_decode($raw, true);
        return [
            'status' => $resp->getStatusCode(),
            'body' => is_array($decoded) ? $decoded : [],
            'rawBody' => $raw,
        ];
    }

    public function testQuestionImageUnifiedInCmsAssetsPublicServeReferenceGuardAndLegacyCompat(): void
    {
        $suffix = bin2hex(random_bytes(4));
        $assetId = '';
        $storedPath = '';
        $bankId = '';
        $questionId = '';
        $legacyFilename = "p3_legacy_{$suffix}.png";
        $tmpPng = tempnam(sys_get_temp_dir(), 'p3img_');
        file_put_contents($tmpPng, $this->tinyPngBytes());

        try {
            // 1. Upload ảnh câu hỏi -> lưu vào CmsStorage + tạo bản ghi cms_assets + trả /api/media/cms-images/{uuid}
            $uploaded = new UploadedFile($tmpPng, 'do-thi-ham-so.png', 'image/png', null, true);
            $res = $this->uploadMultipart('/api/cms/qtnd/questions/upload-image', ['image' => $uploaded], $this->qtnd['cookies']);
            self::assertSame(201, $res['status'], $res['rawBody']);
            $body = $res['body'];
            $assetId = (string) ($body['assetId'] ?? '');
            $imageUrl = (string) ($body['url'] ?? '');
            self::assertNotEmpty($assetId);
            self::assertSame('/api/media/cms-images/' . $assetId, $imageUrl);
            self::assertTrue(QuestionImageService::isValidImageUrl($imageUrl));

            $assetRow = $this->pdo->query("SELECT duong_dan, storage_disk, mime_type, loai_tai_nguyen FROM cms_assets WHERE id = '{$assetId}'")->fetch(PDO::FETCH_ASSOC);
            self::assertIsArray($assetRow);
            self::assertSame('image', $assetRow['loai_tai_nguyen']);
            self::assertSame('image/png', $assetRow['mime_type']);
            $storedPath = (string) $assetRow['duong_dan'];

            // 2. Endpoint công khai `/api/media/cms-images/{assetId}` phục vụ đúng ảnh với nosniff
            $serveRes = $this->httpResponse('GET', $imageUrl);
            self::assertSame(200, $serveRes->getStatusCode());
            self::assertSame('image/png', $serveRes->headers->get('Content-Type'));
            self::assertSame('nosniff', $serveRes->headers->get('X-Content-Type-Options'));

            // 3. Tương thích ngược ảnh câu hỏi legacy ở storage/app/public/question-images/
            Storage::disk('public')->put('question-images/' . $legacyFilename, $this->tinyPngBytes());
            $legacyRes = $this->httpResponse('GET', '/api/media/questions/' . $legacyFilename);
            self::assertSame(200, $legacyRes->getStatusCode());
            self::assertSame('image/png', $legacyRes->headers->get('Content-Type'));

            // 4. Tạo câu hỏi gắn ảnh mới -> chặn xóa asset với 409 ASSET_IN_USE
            $bankRes = $this->request('POST', '/api/cms/qtnd/banks', body: [
                'title' => "Bank Media P3 {$suffix}",
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'status' => 'active',
                'tier' => 'free',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $bankRes['status'], $bankRes['rawBody']);
            $bankId = (string) $bankRes['body']['item']['ma_ngan_hang'];

            $qRes = $this->request('POST', '/api/cms/qtnd/questions', body: [
                'bankId' => $bankId,
                'topicId' => 'TOAN_KSHS',
                'content' => "Câu hỏi có ảnh kho media P3 {$suffix}",
                'format' => 'nhieu_lua_chon',
                'level' => 'biet',
                'tier' => 'free',
                'status' => 'draft',
                'options' => ['A', 'B', 'C', 'D'],
                'answer' => 0,
                'imageUrl' => $imageUrl,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $qRes['status'], $qRes['rawBody']);
            $questionId = (string) $qRes['body']['item']['ma_cau_hoi'];

            $delBlocked = $this->request('DELETE', "/api/cms/assets/{$assetId}", cookies: $this->qtnd['cookies']);
            self::assertSame(409, $delBlocked['status'], $delBlocked['rawBody']);
            self::assertSame('ASSET_IN_USE', $delBlocked['body']['code'] ?? null);

            // 5. Gỡ tham chiếu câu hỏi -> cho phép xóa asset an toàn
            $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $questionId]);
            $questionId = '';

            $delOk = $this->request('DELETE', "/api/cms/assets/{$assetId}", cookies: $this->qtnd['cookies']);
            self::assertSame(200, $delOk['status'], $delOk['rawBody']);
            $assetId = '';
        } finally {
            @unlink($tmpPng);
            Storage::disk('public')->delete('question-images/' . $legacyFilename);
            if ($questionId !== '') {
                $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $questionId]);
            }
            if ($bankId !== '') {
                $this->pdo->prepare('DELETE FROM ngan_hang_cau_hoi WHERE ma_ngan_hang = :id')->execute([':id' => $bankId]);
            }
            if ($assetId !== '') {
                $this->pdo->prepare('DELETE FROM cms_assets WHERE id = :id')->execute([':id' => $assetId]);
            }
            if ($storedPath !== '') {
                CmsStorage::deleteSafely($storedPath);
            }
        }
    }

    public function testKeyPointsAcceptsUnifiedCmsImageAndBlocksAssetDeletion(): void
    {
        $lessonRow = $this->pdo->query(
            "SELECT ma_bai_giang, phien_ban, cms_published_key_points
             FROM bai_giang b
             WHERE trang_thai = 'published'
               AND NOT EXISTS (SELECT 1 FROM cms_lesson_revisions r WHERE r.lesson_id = b.ma_bai_giang AND r.state = 'draft')
             LIMIT 1"
        )->fetch(PDO::FETCH_ASSOC);
        self::assertIsArray($lessonRow, 'Cần bài giảng published không có revision draft mở');
        $lessonId = (string) $lessonRow['ma_bai_giang'];
        $origKp = $lessonRow['cms_published_key_points'];
        $origVersion = (int) $lessonRow['phien_ban'];

        $tmpPng = tempnam(sys_get_temp_dir(), 'p3kp_');
        file_put_contents($tmpPng, $this->tinyPngBytes());
        $assetId = '';
        $storedPath = '';

        try {
            $uploaded = new UploadedFile($tmpPng, 'minh-hoa-kp.png', 'image/png', null, true);
            $upRes = $this->uploadMultipart('/api/cms/qtnd/questions/upload-image', ['image' => $uploaded], $this->qtnd['cookies']);
            self::assertSame(201, $upRes['status'], $upRes['rawBody']);
            $assetId = (string) ($upRes['body']['assetId'] ?? '');
            $cmsImageUrl = (string) ($upRes['body']['url'] ?? '');
            $storedPath = (string) $this->pdo->query("SELECT duong_dan FROM cms_assets WHERE id = '{$assetId}'")->fetchColumn();

            // Lưu KeyPoint với ảnh từ Kho Media CMS
            $saveKp = $this->request('PUT', "/api/curriculum/admin/lessons/{$lessonId}/key-points", body: [
                'expectedVersion' => $origVersion,
                'items' => [
                    [
                        'id' => "{$lessonId}_KP_P3_IMG",
                        'title' => 'Định lý trọng tâm P3',
                        'category' => 'khai_niem',
                        'content' => 'Nội dung minh họa kèm ảnh kho Media.',
                        'image' => [
                            'url' => $cmsImageUrl,
                            'caption' => 'Đồ thị mẫu',
                            'sourceName' => 'Kho Media CMS',
                            'sourceUrl' => $cmsImageUrl,
                        ],
                    ],
                ],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $saveKp['status'], $saveKp['rawBody']);
            self::assertSame($cmsImageUrl, $saveKp['body']['items'][0]['image']['url'] ?? null);

            // Chặn xóa asset khi đang được KeyPoints bài giảng tham chiếu
            $delBlocked = $this->request('DELETE', "/api/cms/assets/{$assetId}", cookies: $this->qtnd['cookies']);
            self::assertSame(409, $delBlocked['status'], $delBlocked['rawBody']);
            self::assertSame('ASSET_IN_USE', $delBlocked['body']['code'] ?? null);

            // Kiểm tra saveLinks ghi audit_logs (`CMS_ASSET_LINKS_UPDATED`)
            $topicId = (string) $this->pdo->query("SELECT ma_chu_de FROM bai_giang WHERE ma_bai_giang = '{$lessonId}'")->fetchColumn();
            $origTopicLinks = $this->request('GET', "/api/cms/topics/{$topicId}/assets", cookies: $this->qtnd['cookies']);
            self::assertSame(200, $origTopicLinks['status'], $origTopicLinks['rawBody']);
            $saveLinksRes = $this->request('PUT', "/api/cms/topics/{$topicId}/assets", body: [
                'items' => [
                    ['id' => $assetId, 'vai_tro' => 'image', 'ghi_chu' => 'Test audit P3'],
                ],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $saveLinksRes['status'], $saveLinksRes['rawBody']);
            $linkAuditCount = (int) $this->pdo->query("SELECT COUNT(*) FROM audit_logs WHERE action = 'CMS_ASSET_LINKS_UPDATED' AND target_id = 'topics:{$topicId}'")->fetchColumn();
            self::assertGreaterThanOrEqual(1, $linkAuditCount);
            // Khôi phục lại links gốc của chủ đề
            $restoreItems = array_map(static fn (array $a): array => [
                'id' => (string) $a['id'],
                'vai_tro' => (string) ($a['vai_tro'] ?? $a['loai_tai_nguyen']),
                'ghi_chu' => $a['ghi_chu'] ?? null,
            ], $origTopicLinks['body']['items'] ?? []);
            $this->request('PUT', "/api/cms/topics/{$topicId}/assets", body: ['items' => $restoreItems], cookies: $this->qtnd['cookies']);
        } finally {
            @unlink($tmpPng);
            $upd = $this->pdo->prepare('UPDATE bai_giang SET cms_published_key_points = :kp, phien_ban = :v WHERE ma_bai_giang = :id');
            $upd->execute([':kp' => $origKp, ':v' => $origVersion, ':id' => $lessonId]);
            if ($assetId !== '') {
                $this->pdo->prepare('DELETE FROM cms_assets WHERE id = :id')->execute([':id' => $assetId]);
            }
            if ($storedPath !== '') {
                CmsStorage::deleteSafely($storedPath);
            }
        }
    }

    public function testVideoPruneCommandIsScheduledDailyInConsoleSchedule(): void
    {
        /** @var Schedule $schedule */
        $schedule = app(Schedule::class);
        $matched = false;
        foreach ($schedule->events() as $event) {
            if (str_contains((string) $event->command, 'scholyx:cms-prune-video-versions --apply')) {
                $matched = true;
                self::assertSame('0 3 * * *', $event->expression);
                self::assertTrue($event->withoutOverlapping);
            }
        }
        self::assertTrue($matched, 'Lệnh scholyx:cms-prune-video-versions --apply phải được đăng ký lịch chạy hằng ngày trong console.php');
    }
}
