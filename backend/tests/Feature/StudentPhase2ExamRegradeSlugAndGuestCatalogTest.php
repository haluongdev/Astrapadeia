<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use PDO;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;
use Symfony\Component\HttpFoundation\Response;

/**
 * Student Phase 2 — Kiểm chứng toàn bộ nâng cấp kết nối PostgreSQL thật:
 * 1. Kết quả thi thử (`GET /api/exams/attempts/{attemptId}/result`) phản ánh điểm phúc khảo (`regrade`) của `qtnd`
 *    và giữ đúng `orderInExam` từ `cau_tra_loi.thu_tu_hien_thi` khi đề bật `xao_tron_cau = true`.
 * 2. Chuẩn hóa `slug` -> canonical ID cho `PATCH /api/lessons/{slug}/progress`,
 *    `GET /api/lessons/{slug}/assets/{assetId}/file`, `GET /api/exams/{slug}/statistics`,
 *    `POST /api/exams/{slug}/start` và `GET /api/exams/active?examId={slug}`.
 * 3. Lọc ẩn bài giảng thuộc chủ đề/môn học đã `archived` ở danh sách, chi tiết và `continue`.
 * 4. Minh bạch danh mục bài giảng cho Guest/Free/VIP (`is_locked`), lược sạch `noi_dung`, `video_url`,
 *    `tep_dinh_kem`, `key_formulas`, `cms_published_key_points`, `assets` ở bài bị khóa,
 *    và mở công khai `GET /api/pre/plans` cho Guest (vẫn chặn checkout).
 */
final class StudentPhase2ExamRegradeSlugAndGuestCatalogTest extends TestCaseHelper
{
    private array $freeStudent;
    private array $vipStudent;
    private array $qtnd;

    /** @var string[] */
    private array $createdLessonIds = [];
    /** @var string[] */
    private array $createdQuestionIds = [];
    /** @var string[] */
    private array $createdExamIds = [];
    /** @var string[] */
    private array $createdTopicIds = [];
    /** @var string[] */
    private array $createdAssetIds = [];
    /** @var string[] */
    private array $tempFiles = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->freeStudent = $this->createAuthenticatedUser(['student'], ['fullName' => 'Free P2 Tester']);
        $this->vipStudent = $this->createAuthenticatedUser(['student'], ['fullName' => 'VIP P2 Tester']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND P2 Tester']);

        $pdo = DatabaseConnection::getInstance();
        $planCode = (string) ($pdo->query('SELECT ma_goi FROM goi_pre ORDER BY thu_tu ASC LIMIT 1')->fetchColumn() ?: 'PRE_30');
        $pdo->prepare(
            "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat)
             VALUES (:id, CAST(:acc AS uuid), :goi, NOW() - INTERVAL '1 hour', NOW() + INTERVAL '30 days', 'active', 'cap_tay')"
        )->execute([
            ':id' => 'SUB_P2_VIP_' . bin2hex(random_bytes(4)),
            ':acc' => $this->vipStudent['accountId'],
            ':goi' => $planCode,
        ]);
    }

    protected function tearDown(): void
    {
        $pdo = DatabaseConnection::getInstance();
        foreach ($this->createdExamIds as $eId) {
            $pdo->prepare('DELETE FROM cau_tra_loi WHERE ma_bai_lam IN (SELECT ma_bai_lam FROM bai_lam WHERE ma_de = :id)')->execute([':id' => $eId]);
            $pdo->prepare('DELETE FROM bai_lam WHERE ma_de = :id')->execute([':id' => $eId]);
            $pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de = :id')->execute([':id' => $eId]);
            $pdo->prepare('DELETE FROM de_thi WHERE ma_de = :id')->execute([':id' => $eId]);
        }
        foreach ($this->createdQuestionIds as $qId) {
            $pdo->prepare('DELETE FROM so_cau_sai WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
            $pdo->prepare('DELETE FROM cau_tra_loi WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
            $pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
        }
        foreach ($this->createdLessonIds as $lId) {
            $pdo->prepare('DELETE FROM tien_do_bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lId]);
            $pdo->prepare('DELETE FROM bai_giang_tai_nguyen WHERE bai_giang_id = :id')->execute([':id' => $lId]);
            $pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lId]);
        }
        foreach ($this->createdAssetIds as $aId) {
            $pdo->prepare('DELETE FROM bai_giang_tai_nguyen WHERE tai_nguyen_id = CAST(:id AS uuid)')->execute([':id' => $aId]);
            $pdo->prepare('DELETE FROM cms_assets WHERE id = CAST(:id AS uuid)')->execute([':id' => $aId]);
        }
        foreach ($this->createdTopicIds as $tId) {
            $pdo->prepare('DELETE FROM chu_de WHERE ma_chu_de = :id')->execute([':id' => $tId]);
        }
        foreach ($this->tempFiles as $path) {
            if (is_file($path)) {
                @unlink($path);
            }
        }
        $this->cleanupTestAccount($this->freeStudent['accountId']);
        $this->cleanupTestAccount($this->vipStudent['accountId']);
        $this->cleanupTestAccount($this->qtnd['accountId']);
        parent::tearDown();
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

    public function testExamResultReflectsQtndRegradeAndPreservesShuffledDisplayOrder(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $suffix = strtoupper(bin2hex(random_bytes(4)));

        $q1 = "CH_P2_RG1_{$suffix}";
        $q2 = "CH_P2_RG2_{$suffix}";
        $examId = "DE_P2_RG_{$suffix}";
        $this->createdQuestionIds = [$q1, $q2];
        $this->createdExamIds = [$examId];

        $insQ = $pdo->prepare(
            "INSERT INTO cau_hoi (
                ma_cau_hoi, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
                du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, muc_truy_cap, trang_thai
             )
             VALUES (:id, 'TOAN_KSHS', :nd, 'nhieu_lua_chon', 'biet',
                     '{\"phuong_an\":[\"Đáp án A\",\"Đáp án B\",\"Đáp án C\",\"Đáp án D\"]}'::jsonb,
                     '{\"index\":0,\"dap_an\":\"A\"}'::jsonb,
                     'Lời giải chuẩn P2', true, 'free', 'published')"
        );
        $insQ->execute([':id' => $q1, ':nd' => "Câu hỏi P2 số 1 {$suffix}"]);
        $insQ->execute([':id' => $q2, ':nd' => "Câu hỏi P2 số 2 {$suffix}"]);

        $pdo->prepare(
            "INSERT INTO de_thi (
                ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, trang_thai,
                thang_diem, nguong_dat, nam, muc_truy_cap, xao_tron_cau, hien_dap_an
             )
             VALUES (:id, 'TOAN', 'Đề thi P2 Regrade & Shuffle', 'thi_thu', 45, 'published',
                     10, 5, 2026, 'free', true, 'sau_khi_nop')"
        )->execute([':id' => $examId]);

        $insLink = $pdo->prepare(
            "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da)
             VALUES (:de, :q, 'phan_I', :ord, 5.0)"
        );
        $insLink->execute([':de' => $examId, ':q' => $q1, ':ord' => 1]);
        $insLink->execute([':de' => $examId, ':q' => $q2, ':ord' => 2]);

        // 1. Học sinh mở phòng thi thật qua API
        $startRes = $this->request('POST', "/api/exams/{$examId}/start", [], [], [], $this->freeStudent['cookies']);
        self::assertContains($startRes['status'], [200, 201], 'Start exam failed: ' . json_encode($startRes['body']));
        $attemptId = (string) ($startRes['body']['attemptId'] ?? '');
        self::assertNotSame('', $attemptId);

        // 2. Học sinh nộp đáp án sai cho cả 2 câu -> 0 điểm
        $submitRes = $this->request('POST', "/api/exams/attempts/{$attemptId}/submit", [], [
            'answers' => [
                $q1 => ['selectedIndex' => 1],
                $q2 => ['selectedIndex' => 2],
            ],
        ], [], $this->freeStudent['cookies']);
        self::assertSame(200, $submitRes['status']);
        self::assertEquals(0.0, (float) ($submitRes['body']['score'] ?? -1));

        // Cố định thứ tự hiển thị đảo ngược trong DB để chắc chắn result đọc đúng thu_tu_hien_thi
        $pdo->prepare('UPDATE cau_tra_loi SET thu_tu_hien_thi = 2 WHERE ma_bai_lam = :aid AND ma_cau_hoi = :q')
            ->execute([':aid' => $attemptId, ':q' => $q1]);
        $pdo->prepare('UPDATE cau_tra_loi SET thu_tu_hien_thi = 1 WHERE ma_bai_lam = :aid AND ma_cau_hoi = :q')
            ->execute([':aid' => $attemptId, ':q' => $q2]);

        // 3. QTND phúc khảo cộng 5.0 điểm cho câu $q1
        $regradeRes = $this->request('POST', "/api/grading/{$attemptId}/regrade", [], [
            'questionId' => $q1,
            'newScore' => 5.0,
            'reason' => 'Chấm phúc khảo chấp nhận lời giải tương đương câu 1',
        ], [], $this->qtnd['cookies']);
        self::assertSame(200, $regradeRes['status'], 'Regrade failed: ' . json_encode($regradeRes['body']));

        // 4. Học sinh xem lại kết quả bài nộp -> phải thấy 5.0 điểm, câu q1 earnedScore=5.0 & isCorrect=true,
        //    và thứ tự items đúng theo thu_tu_hien_thi (q2 orderInExam=1 trước q1 orderInExam=2)
        $resultRes = $this->request('GET', "/api/exams/attempts/{$attemptId}/result", [], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $resultRes['status'], 'Result fetch failed: ' . json_encode($resultRes['body']));
        $body = $resultRes['body'];
        self::assertEquals(5.0, (float) ($body['score'] ?? -1));
        self::assertSame(1, (int) ($body['correctCount'] ?? -1));

        $items = $body['items'] ?? [];
        self::assertCount(2, $items);
        self::assertSame($q2, $items[0]['questionId'] ?? null, 'First displayed item must match thu_tu_hien_thi=1');
        self::assertSame(1, (int) ($items[0]['orderInExam'] ?? 0));
        self::assertSame($q1, $items[1]['questionId'] ?? null, 'Second displayed item must match thu_tu_hien_thi=2');
        self::assertSame(2, (int) ($items[1]['orderInExam'] ?? 0));
        self::assertEquals(5.0, (float) ($items[1]['earnedScore'] ?? -1));
        self::assertTrue((bool) ($items[1]['isCorrect'] ?? false));

        // Kiểm tra sectionBreakdown cũng cộng theo điểm phúc khảo
        $sec1 = $body['sectionBreakdown']['phan_I'] ?? null;
        self::assertNotNull($sec1);
        self::assertEquals(5.0, (float) ($sec1['earned'] ?? -1));
    }

    public function testSlugResolutionWorksAcrossLessonProgressAssetsAndExamEndpoints(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $suffix = strtolower(bin2hex(random_bytes(4)));

        $lessonId = 'BG_P2_SLG_' . strtoupper($suffix);
        $lessonSlug = "bai-giang-slug-p2-{$suffix}";
        $examId = 'DE_P2_SLG_' . strtoupper($suffix);
        $examSlug = "de-thi-slug-p2-{$suffix}";
        $qId = 'CH_P2_SLG_' . strtoupper($suffix);
        $this->createdLessonIds[] = $lessonId;
        $this->createdExamIds[] = $examId;
        $this->createdQuestionIds[] = $qId;

        $pdo->prepare(
            "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, thoi_luong_phut, thu_tu, slug)
             VALUES (:id, 'TOAN_KSHS', 'Bài giảng Slug P2', 'Nội dung bài học slug', 'published', 'free', 15, 1, :slug)"
        )->execute([':id' => $lessonId, ':slug' => $lessonSlug]);

        // Upload 1 file ảnh PNG hợp lệ qua API CMS để dùng chung CmsStorage, rồi gắn vào bài giảng
        $tmpPng = sys_get_temp_dir() . DIRECTORY_SEPARATOR . "p2-slug-{$suffix}.png";
        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN38AAAAASUVORK5CYII=', true);
        file_put_contents($tmpPng, $pngBytes !== false ? $pngBytes : '');
        $this->tempFiles[] = $tmpPng;
        $uploaded = new UploadedFile($tmpPng, "tai-lieu-p2-{$suffix}.png", 'image/png', UPLOAD_ERR_OK, true);
        $upRes = $this->rawRequest('POST', '/api/cms/assets', [
            'source' => 'upload',
            'ten_tai_nguyen' => "Tài liệu Ảnh Slug P2 {$suffix}",
            'mo_ta' => 'Kiểm thử tải file qua slug bài giảng',
        ], ['file' => $uploaded], $this->qtnd['cookies']);
        self::assertSame(200, $upRes->getStatusCode(), 'Asset upload failed: ' . $upRes->getContent());
        $upBody = json_decode((string) $upRes->getContent(), true) ?: [];
        $assetId = (string) ($upBody['asset']['id'] ?? '');
        self::assertNotSame('', $assetId);
        $this->createdAssetIds[] = $assetId;

        $pdo->prepare(
            "INSERT INTO bai_giang_tai_nguyen (bai_giang_id, tai_nguyen_id, vai_tro, thu_tu)
             VALUES (:lid, CAST(:aid AS uuid), 'image', 0)"
        )->execute([':lid' => $lessonId, ':aid' => $assetId]);

        // 1. PATCH /api/lessons/{slug}/progress -> 200 & lưu vào đúng canonical ma_bai_giang
        $progRes = $this->request('PATCH', "/api/lessons/{$lessonSlug}/progress", [], [
            'progressPercent' => 65,
        ], [], $this->freeStudent['cookies']);
        self::assertSame(200, $progRes['status'], 'Slug progress failed: ' . json_encode($progRes['body']));

        $savedPct = $pdo->prepare('SELECT tien_do_doc FROM tien_do_bai_giang WHERE ma_tai_khoan = CAST(:acc AS uuid) AND ma_bai_giang = :lid');
        $savedPct->execute([':acc' => $this->freeStudent['accountId'], ':lid' => $lessonId]);
        self::assertSame(65, (int) $savedPct->fetchColumn());

        // 2. GET /api/lessons/{slug}/assets/{assetId}/file -> 200
        $assetRes = $this->rawRequest('GET', "/api/lessons/{$lessonSlug}/assets/{$assetId}/file", [], [], $this->freeStudent['cookies']);
        self::assertSame(200, $assetRes->getStatusCode(), 'Slug lessonFile failed: ' . $assetRes->getContent());

        // 3. Exam slug: start, active?examId={slug}, statistics
        $pdo->prepare(
            "INSERT INTO cau_hoi (
                ma_cau_hoi, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
                du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, muc_truy_cap, trang_thai
             )
             VALUES (:id, 'TOAN_KSHS', 'Câu hỏi slug exam P2', 'nhieu_lua_chon', 'biet',
                     '{\"phuong_an\":[\"A\",\"B\",\"C\",\"D\"]}'::jsonb,
                     '{\"index\":0,\"dap_an\":\"A\"}'::jsonb, 'OK', true, 'free', 'published')"
        )->execute([':id' => $qId]);

        $pdo->prepare(
            "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, trang_thai, thang_diem, nguong_dat, nam, muc_truy_cap, slug)
             VALUES (:id, 'TOAN', 'Đề thi Slug P2', 'thi_thu', 30, 'published', 10, 5, 2026, 'free', :slug)"
        )->execute([':id' => $examId, ':slug' => $examSlug]);

        $pdo->prepare(
            "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da)
             VALUES (:de, :q, 'phan_I', 1, 10.0)"
        )->execute([':de' => $examId, ':q' => $qId]);

        $startExam = $this->request('POST', "/api/exams/{$examSlug}/start", [], [], [], $this->freeStudent['cookies']);
        self::assertContains($startExam['status'], [200, 201], 'Start exam via slug failed: ' . json_encode($startExam['body']));
        $attemptId = (string) ($startExam['body']['attemptId'] ?? '');
        self::assertNotSame('', $attemptId);

        $activeExam = $this->request('GET', '/api/exams/sessions/active', ['examId' => $examSlug], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $activeExam['status']);
        self::assertSame($attemptId, $activeExam['body']['attemptId'] ?? ($activeExam['body']['session']['attemptId'] ?? null));

        $statsRes = $this->request('GET', "/api/exams/{$examSlug}/statistics", [], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $statsRes['status']);
        self::assertSame($examId, $statsRes['body']['examId'] ?? null);
    }

    public function testArchivedTopicHidesPublishedLessonEverywhere(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $suffix = strtoupper(bin2hex(random_bytes(4)));

        $topicId = "CD_P2_ARCH_{$suffix}";
        $lessonId = "BG_P2_ARCH_{$suffix}";
        $this->createdTopicIds[] = $topicId;
        $this->createdLessonIds[] = $lessonId;

        $pdo->prepare(
            "INSERT INTO chu_de (ma_chu_de, ma_mon, ten_chu_de, thu_tu, trang_thai)
             VALUES (:tid, 'TOAN', 'Chủ đề đã lưu trữ P2', 99, 'archived')"
        )->execute([':tid' => $topicId]);

        $pdo->prepare(
            "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, thoi_luong_phut, thu_tu)
             VALUES (:lid, :tid, 'Bài thuộc chủ đề archived', 'Nội dung ẩn', 'published', 'public', 10, 1)"
        )->execute([':lid' => $lessonId, ':tid' => $topicId]);

        $pdo->prepare(
            "INSERT INTO tien_do_bai_giang (ma_tien_do, ma_tai_khoan, ma_bai_giang, da_hoan_thanh, tien_do_doc, lan_hoc_cuoi)
             VALUES (:mtd, CAST(:acc AS uuid), :lid, false, 50, NOW() + INTERVAL '10 years')"
        )->execute([
            ':mtd' => "TD_{$lessonId}_ARCH",
            ':acc' => $this->freeStudent['accountId'],
            ':lid' => $lessonId,
        ]);

        // 1. Danh sách không trả bài thuộc chủ đề archived
        $listRes = $this->request('GET', '/api/lessons', ['topicId' => $topicId], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $listRes['status']);
        $ids = array_column($listRes['body']['items'] ?? [], 'ma_bai_giang');
        self::assertNotContains($lessonId, $ids);

        // 2. Chi tiết trả 404
        $detailRes = $this->request('GET', "/api/lessons/{$lessonId}", [], null, [], $this->freeStudent['cookies']);
        self::assertSame(404, $detailRes['status']);

        // 3. Continue learning không trả bài thuộc chủ đề archived
        $contRes = $this->request('GET', '/api/lessons/continue', [], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $contRes['status']);
        self::assertNotSame($lessonId, $contRes['body']['lesson']['ma_bai_giang'] ?? null);
    }

    public function testGuestCatalogTransparencyStripsLockedResourcesAndExposesPrePlans(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $suffix = strtoupper(bin2hex(random_bytes(4)));

        $pubLesson = "BG_P2_PUB_{$suffix}";
        $vipLesson = "BG_P2_VIP_{$suffix}";
        $this->createdLessonIds[] = $pubLesson;
        $this->createdLessonIds[] = $vipLesson;

        $kpJson = json_encode([['id' => 'KP_VIP', 'title' => 'Bí kíp VIP', 'content' => 'Nội dung tuyệt mật VIP']], JSON_UNESCAPED_UNICODE);

        $ins = $pdo->prepare(
            "INSERT INTO bai_giang (
                ma_bai_giang, ma_chu_de, tieu_de, noi_dung,
                cms_published_key_points, trang_thai, muc_truy_cap, thoi_luong_phut, thu_tu
             )
             VALUES (:id, 'TOAN_KSHS', :title, :content, :kp::jsonb, 'published', :tier, 25, 1)"
        );
        $ins->execute([
            ':id' => $pubLesson,
            ':title' => "Bài Public P2 {$suffix}",
            ':content' => 'Nội dung bài học thử Public P2',
            ':kp' => $kpJson,
            ':tier' => 'public',
        ]);
        $ins->execute([
            ':id' => $vipLesson,
            ':title' => "Bài VIP P2 {$suffix}",
            ':content' => 'Nội dung bí mật chỉ dành cho VIP',
            ':kp' => $kpJson,
            ':tier' => 'vip',
        ]);

        // Gắn 1 video YouTube vào bài VIP qua cms_assets để kiểm chứng chống rò rỉ video_url
        $ytRes = $this->request('POST', '/api/cms/assets', [], [
            'source' => 'youtube',
            'ten_tai_nguyen' => "Video VIP Secret {$suffix}",
            'url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        ], [], $this->qtnd['cookies']);
        self::assertSame(200, $ytRes['status'], 'YouTube asset create failed: ' . json_encode($ytRes['body']));
        $ytAssetId = (string) ($ytRes['body']['asset']['id'] ?? '');
        $this->createdAssetIds[] = $ytAssetId;
        $pdo->prepare(
            "INSERT INTO bai_giang_tai_nguyen (bai_giang_id, tai_nguyen_id, vai_tro, thu_tu)
             VALUES (:lid, CAST(:aid AS uuid), 'video', 0)"
        )->execute([':lid' => $vipLesson, ':aid' => $ytAssetId]);

        // 1. Guest gọi GET /api/lessons -> thấy cả bài Public (unlocked) và VIP (is_locked=true, đã lược sạch nội dung/video/file/KP)
        $guestList = $this->request('GET', '/api/lessons', ['subjectId' => 'TOAN']);
        self::assertSame(200, $guestList['status']);
        $byId = [];
        foreach (($guestList['body']['items'] ?? []) as $item) {
            $byId[(string) ($item['ma_bai_giang'] ?? '')] = $item;
        }
        self::assertArrayHasKey($pubLesson, $byId);
        self::assertArrayHasKey($vipLesson, $byId);

        self::assertFalse((bool) ($byId[$pubLesson]['is_locked'] ?? true));
        self::assertSame('Nội dung bài học thử Public P2', $byId[$pubLesson]['noi_dung'] ?? null);

        self::assertTrue((bool) ($byId[$vipLesson]['is_locked'] ?? false));
        self::assertSame('', $byId[$vipLesson]['noi_dung'] ?? null);
        self::assertArrayHasKey('video_url', $byId[$vipLesson]);
        self::assertNull($byId[$vipLesson]['video_url']);
        self::assertSame([], $byId[$vipLesson]['tep_dinh_kem'] ?? null);
        self::assertArrayNotHasKey('cms_published_key_points', $byId[$vipLesson]);
        self::assertArrayNotHasKey('published_key_points', $byId[$vipLesson]);
        self::assertArrayNotHasKey('assets', $byId[$vipLesson]);

        // 2. Học sinh Free gọi GET /api/lessons -> bài VIP vẫn is_locked=true & lược sạch
        $freeList = $this->request('GET', '/api/lessons', ['subjectId' => 'TOAN'], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $freeList['status']);
        $freeVip = null;
        foreach (($freeList['body']['items'] ?? []) as $item) {
            if (($item['ma_bai_giang'] ?? '') === $vipLesson) {
                $freeVip = $item;
                break;
            }
        }
        self::assertNotNull($freeVip);
        self::assertTrue((bool) ($freeVip['is_locked'] ?? false));
        self::assertArrayHasKey('video_url', $freeVip);
        self::assertNull($freeVip['video_url']);
        self::assertSame([], $freeVip['tep_dinh_kem'] ?? null);

        // 3. Học sinh VIP gọi GET /api/lessons -> bài VIP mở khóa đầy đủ
        $vipList = $this->request('GET', '/api/lessons', ['subjectId' => 'TOAN'], null, [], $this->vipStudent['cookies']);
        self::assertSame(200, $vipList['status']);
        $vipItem = null;
        foreach (($vipList['body']['items'] ?? []) as $item) {
            if (($item['ma_bai_giang'] ?? '') === $vipLesson) {
                $vipItem = $item;
                break;
            }
        }
        self::assertNotNull($vipItem);
        self::assertFalse((bool) ($vipItem['is_locked'] ?? true));
        self::assertSame('Nội dung bí mật chỉ dành cho VIP', $vipItem['noi_dung'] ?? null);

        // 4. Guest đọc công khai GET /api/pre/plans (trả 200 có code) nhưng vẫn bị 401 khi tạo giao dịch demo
        $plansRes = $this->request('GET', '/api/pre/plans');
        self::assertSame(200, $plansRes['status']);
        $plans = $plansRes['body']['items'] ?? [];
        self::assertNotEmpty($plans);
        self::assertNotEmpty($plans[0]['code'] ?? '');

        $guestBuy = $this->request('POST', '/api/pre/demo-transactions', [], ['planCode' => $plans[0]['code']]);
        self::assertSame(401, $guestBuy['status']);
    }
}
