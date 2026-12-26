<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Http\Request as IlluminateRequest;
use Illuminate\Http\UploadedFile;
use PDO;
use Scholyx\Modules\Cms\Services\CmsStorage;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class Phase4SeoMetadataAndOgImageGuardTest extends TestCaseHelper
{
    private PDO $pdo;
    private array $student;
    private array $qtnd;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Học Sinh SEO P4']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND SEO P4']);
        $this->pdo->prepare("DELETE FROM account_roles WHERE account_id = :id AND role_id = 'student'")
            ->execute([':id' => $this->qtnd['accountId']]);
    }

    protected function tearDown(): void
    {
        $id = $this->qtnd['accountId'];
        $this->pdo->prepare('UPDATE tai_lieu_tri_thuc SET nguoi_duyet = NULL WHERE nguoi_duyet = :id')->execute([':id' => $id]);
        $this->pdo->prepare('UPDATE bai_giang SET updated_by = NULL WHERE updated_by = :id')->execute([':id' => $id]);
        $this->pdo->prepare('UPDATE bai_giang SET created_by = NULL WHERE created_by = :id')->execute([':id' => $id]);
        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($id);
        parent::tearDown();
    }

    private function uploadTinyPng(): array
    {
        $tmp = tempnam(sys_get_temp_dir(), 'p4og_');
        file_put_contents($tmp, base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=',
            true
        ));
        try {
            $app = self::ensureBooted();
            $cookies = $this->qtnd['cookies'];
            $cookieHeader = implode('; ', array_map(
                static fn (string $k, string $v): string => rawurlencode($k) . '=' . rawurlencode($v),
                array_keys($cookies),
                array_values($cookies)
            ));
            $file = new UploadedFile($tmp, 'og-banner.png', 'image/png', null, true);
            $req = IlluminateRequest::create('/api/cms/qtnd/questions/upload-image', 'POST', [], $cookies, ['image' => $file], [
                'HTTP_ORIGIN' => 'http://localhost:5173',
                'HTTP_ACCEPT' => 'application/json',
                'HTTP_COOKIE' => $cookieHeader,
                'REMOTE_ADDR' => '127.0.0.1',
            ]);
            /** @var HttpKernel $kernel */
            $kernel = $app->make(HttpKernel::class);
            $resp = $kernel->handle($req);
            $kernel->terminate($req, $resp);
            return ['status' => $resp->getStatusCode(), 'body' => json_decode((string) $resp->getContent(), true) ?: []];
        } finally {
            @unlink($tmp);
        }
    }

    public function testLessonAndExamSeoSlugLookupUniquenessAndOgImageDeleteGuard(): void
    {
        $sfx = strtolower(bin2hex(random_bytes(3)));
        $lesson1 = 'BG_SEO1_' . strtoupper($sfx);
        $lesson2 = 'BG_SEO2_' . strtoupper($sfx);
        $exam1 = 'DE_SEO1_' . strtoupper($sfx);
        $exam2 = 'DE_SEO2_' . strtoupper($sfx);
        $lessonSlug = "bai-giang-seo-{$sfx}";
        $examSlug = "de-thi-seo-{$sfx}";
        $bankId = '';
        $qId = '';
        $assetId = '';
        $storedPath = '';

        $origAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => '']);

        try {
            // 1. Upload ảnh OG vào Kho Media CMS
            $up = $this->uploadTinyPng();
            self::assertSame(201, $up['status']);
            $assetId = (string) $up['body']['assetId'];
            $ogUrl = (string) $up['body']['url'];
            $storedPath = (string) $this->pdo->query("SELECT duong_dan FROM cms_assets WHERE id = '{$assetId}'")->fetchColumn();

            // 2. Tạo bài giảng 1 ở trạng thái draft kèm SEO -> Học sinh truy cập bằng slug vẫn bị 404
            $c1 = $this->request('PUT', "/api/cms/lessons/{$lesson1}", body: [
                'id' => $lesson1,
                'title' => "Bài giảng SEO {$sfx}",
                'content' => 'Nội dung bài giảng chuẩn SEO.',
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'draft',
                'accessTier' => 'public',
                'displayOrder' => 1,
                'slug' => $lessonSlug,
                'metaTitle' => 'Meta Title Bài Giảng',
                'metaDescription' => 'Meta Description chuẩn SEO cho bài giảng Toán 12.',
                'ogImage' => $ogUrl,
                'expectedVersion' => 0,
                'assetLinks' => [],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $c1['status'], $c1['rawBody']);

            $stuDraftSlug = $this->request('GET', "/api/lessons/{$lessonSlug}", cookies: $this->student['cookies']);
            self::assertSame(404, $stuDraftSlug['status']);

            // 3. Chặn trùng slug (không phân biệt hoa thường) ở bài giảng 2 -> 409 SLUG_EXISTS
            $c2Dup = $this->request('PUT', "/api/cms/lessons/{$lesson2}", body: [
                'id' => $lesson2,
                'title' => 'Bài trùng slug',
                'content' => 'Nội dung.',
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'draft',
                'accessTier' => 'public',
                'displayOrder' => 2,
                'slug' => strtoupper($lessonSlug),
                'expectedVersion' => 0,
                'assetLinks' => [],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(409, $c2Dup['status'], $c2Dup['rawBody']);
            self::assertSame('SLUG_EXISTS', $c2Dup['body']['code'] ?? null);

            // 4. Chặn xóa asset đang làm `og_image` của bài giảng -> 409 ASSET_IN_USE
            $delBlocked = $this->request('DELETE', "/api/cms/assets/{$assetId}", cookies: $this->qtnd['cookies']);
            self::assertSame(409, $delBlocked['status'], $delBlocked['rawBody']);
            self::assertSame('ASSET_IN_USE', $delBlocked['body']['code'] ?? null);

            // 5. Xuất bản bài giảng 1 -> Học sinh đọc được bằng cả ID lẫn slug kèm đủ 4 trường SEO
            $pub1 = $this->request('PUT', "/api/cms/lessons/{$lesson1}", body: [
                'id' => $lesson1,
                'title' => "Bài giảng SEO {$sfx}",
                'content' => 'Nội dung bài giảng chuẩn SEO.',
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'published',
                'accessTier' => 'public',
                'displayOrder' => 1,
                'slug' => $lessonSlug,
                'metaTitle' => 'Meta Title Bài Giảng',
                'metaDescription' => 'Meta Description chuẩn SEO cho bài giảng Toán 12.',
                'ogImage' => $ogUrl,
                'expectedVersion' => 1,
                'assetLinks' => [],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $pub1['status'], $pub1['rawBody']);

            $stuBySlug = $this->request('GET', "/api/lessons/{$lessonSlug}", cookies: $this->student['cookies']);
            self::assertSame(200, $stuBySlug['status'], $stuBySlug['rawBody']);
            self::assertSame($lesson1, $stuBySlug['body']['lesson']['ma_bai_giang'] ?? null);
            self::assertSame($lessonSlug, $stuBySlug['body']['lesson']['slug'] ?? null);
            self::assertSame('Meta Title Bài Giảng', $stuBySlug['body']['lesson']['meta_title'] ?? null);
            self::assertSame($ogUrl, $stuBySlug['body']['lesson']['og_image'] ?? null);

            // 6. SEO Metadata + trùng slug + tra cứu theo slug + bảo vệ `og_image` cho Đề thi (`de_thi`)
            $bankRes = $this->request('POST', '/api/cms/qtnd/banks', body: [
                'title' => "Bank SEO {$sfx}",
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'status' => 'active',
                'tier' => 'public',
            ], cookies: $this->qtnd['cookies']);
            self::assertContains($bankRes['status'], [200, 201], $bankRes['rawBody']);
            $bankId = (string) $bankRes['body']['item']['ma_ngan_hang'];

            $qRes = $this->request('POST', '/api/cms/qtnd/questions', body: [
                'bankId' => $bankId,
                'topicId' => 'TOAN_KSHS',
                'content' => "Câu hỏi SEO {$sfx}",
                'format' => 'nhieu_lua_chon',
                'level' => 'biet',
                'tier' => 'public',
                'status' => 'published',
                'options' => ['A', 'B', 'C', 'D'],
                'answer' => 0,
                'explanation' => 'Lời giải SEO.',
            ], cookies: $this->qtnd['cookies']);
            self::assertContains($qRes['status'], [200, 201], $qRes['rawBody']);
            $qId = (string) $qRes['body']['item']['ma_cau_hoi'];

            $insExam = $this->pdo->prepare(
                "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, ten_de, loai_de, thoi_gian_phut, trang_thai, muc_truy_cap, thang_diem, nguong_dat, phien_ban)
                 VALUES (:id, 'TOAN', :title, :title, 'luyen_de', 45, :st, 'public', 10.00, 5.00, 1)"
            );
            $insExam->execute([':id' => $exam1, ':title' => "Đề SEO 1 {$sfx}", ':st' => 'published']);
            $insExam->execute([':id' => $exam2, ':title' => "Đề SEO 2 {$sfx}", ':st' => 'draft']);

            $this->pdo->prepare(
                "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da, phien_ban_cau_hoi)
                 VALUES (:de, :q, 'phan_I', 1, 10.00, 1)"
            )->execute([':de' => $exam1, ':q' => $qId]);

            $updExam1 = $this->request('PATCH', "/api/cms/qtnd/exams/{$exam1}", body: [
                'expectedVersion' => 1,
                'slug' => $examSlug,
                'metaTitle' => 'Đề thi thử SEO',
                'metaDescription' => 'Mô tả đề thi thử chuẩn SEO.',
                'ogImage' => $ogUrl,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $updExam1['status'], $updExam1['rawBody']);

            $updExam2Dup = $this->request('PATCH', "/api/cms/qtnd/exams/{$exam2}", body: [
                'expectedVersion' => 1,
                'slug' => $examSlug,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(409, $updExam2Dup['status'], $updExam2Dup['rawBody']);
            self::assertSame('SLUG_EXISTS', $updExam2Dup['body']['code'] ?? null);

            $stuExamBySlug = $this->request('GET', "/api/exams/{$examSlug}", cookies: $this->student['cookies']);
            self::assertSame(200, $stuExamBySlug['status'], $stuExamBySlug['rawBody']);
            self::assertSame($exam1, $stuExamBySlug['body']['exam']['ma_de'] ?? null);
            self::assertSame($examSlug, $stuExamBySlug['body']['exam']['slug'] ?? null);
            self::assertSame($ogUrl, $stuExamBySlug['body']['exam']['og_image'] ?? null);

            // Gỡ `og_image` trên bài giảng nhưng vẫn còn trên đề thi -> vẫn bị chặn 409 ASSET_IN_USE
            $this->pdo->prepare('UPDATE bai_giang SET og_image = NULL WHERE ma_bai_giang = :id')->execute([':id' => $lesson1]);
            $delStillBlocked = $this->request('DELETE', "/api/cms/assets/{$assetId}", cookies: $this->qtnd['cookies']);
            self::assertSame(409, $delStillBlocked['status'], $delStillBlocked['rawBody']);
            self::assertSame('ASSET_IN_USE', $delStillBlocked['body']['code'] ?? null);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $origAiUrl]);
            foreach ([$lesson1, $lesson2] as $lid) {
                $ragId = 'TL_BG_' . $lid;
                $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
                $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
                $this->pdo->prepare('DELETE FROM cms_lesson_revisions WHERE lesson_id = :id')->execute([':id' => $lid]);
                $this->pdo->prepare("DELETE FROM cms_documents WHERE kind = 'lessons' AND content_id = :id")->execute([':id' => $lid]);
                $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lid]);
            }
            $this->pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de IN (:a, :b)')->execute([':a' => $exam1, ':b' => $exam2]);
            $this->pdo->prepare('DELETE FROM de_thi WHERE ma_de IN (:a, :b)')->execute([':a' => $exam1, ':b' => $exam2]);
            if ($qId !== '') {
                $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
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
}
