<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Storage;
use PDO;
use Scholyx\Modules\AI\Services\LessonRagSyncService;
use Scholyx\Modules\Cms\Services\CmsStorage;
use Scholyx\Modules\Practice\Repositories\PracticeRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;
use Symfony\Component\HttpFoundation\Response;

/**
 * Kiểm chứng đồng bộ chéo Đợt 1 (`qtnd` ↔ `Học sinh`):
 * - [F-01] & [F-05]: Guest tải danh mục bài giảng & đọc/stream tài nguyên `cms_assets` của bài `published` + `public`
 *   (trong khi vẫn chặn `401` tuyệt đối bài `free`/`vip`/`draft` và `403` với pure QTV).
 * - [F-02]: Tab bài tập bài giảng nối câu hỏi thật (`bai_giang_cau_hoi` ưu tiên, fallback `cau_hoi` published+approved cùng chủ đề,
 *   tôn trọng phân tầng và ẩn đáp án chuẩn với Guest).
 * - [F-03]: Mã môn động (`TIN_HOC`, `CONG_NGHE`...) chạy xuyên suốt catalog, lessons, questions, exams, practice cùng alias cũ (`tin`).
 * - [F-09]: Sổ câu sai (`so_cau_sai`) xử lý êm ái câu hỏi đã `archived` hoặc vượt tầng khi hết hạn VIP (không chiếm quota 50 Free,
 *   không văng 400 khi bấm luyện lại, và `deleteQuestion` không hard-delete câu đang có trong `so_cau_sai`).
 * - [F-10]: Lưu trữ (`archived`) khóa học / môn học / chủ đề chặn triệt để đề thi, câu hỏi, làm thử Khách, luyện tập và thu hồi RAG `TL_BG_*`.
 */
final class CrossSyncBatch1Test extends TestCaseHelper
{
    private PDO $pdo;
    private array $qtnd;
    private array $freeStudent;
    private array $vipStudent;

    /** @var string[] */
    private array $createdLessonIds = [];
    /** @var string[] */
    private array $createdCurriculumQuestionIds = [];
    /** @var string[] */
    private array $createdQuestionIds = [];
    /** @var string[] */
    private array $createdBankIds = [];
    /** @var string[] */
    private array $createdExamIds = [];
    /** @var string[] */
    private array $createdPracticeIds = [];
    /** @var string[] */
    private array $createdTopicIds = [];
    /** @var string[] */
    private array $createdSubjectIds = [];
    /** @var string[] */
    private array $createdCourseIds = [];
    /** @var string[] */
    private array $createdAssetIds = [];
    /** @var string[] */
    private array $tempFiles = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Batch 1']);
        $this->freeStudent = $this->createAuthenticatedUser(['student'], ['fullName' => 'Free Student Batch 1']);
        $this->vipStudent = $this->createAuthenticatedUser(['student'], ['fullName' => 'VIP Student Batch 1']);

        $planCode = (string) ($this->pdo->query('SELECT ma_goi FROM goi_pre ORDER BY thu_tu ASC LIMIT 1')->fetchColumn() ?: 'PRE_30');
        $this->pdo->prepare(
            "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat)
             VALUES (:id, CAST(:acc AS uuid), :goi, NOW() - INTERVAL '1 hour', NOW() + INTERVAL '30 days', 'active', 'cap_tay')"
        )->execute([
            ':id' => 'SUB_B1_VIP_' . bin2hex(random_bytes(4)),
            ':acc' => $this->vipStudent['accountId'],
            ':goi' => $planCode,
        ]);
    }

    protected function tearDown(): void
    {
        // Dọn `bai_lam` của tài khoản student trước để xóa `bai_luyen_tap`/`chu_de` không vướng `bai_lam_mot_nguon`
        $this->pdo->prepare('DELETE FROM bai_lam WHERE ma_tai_khoan IN (CAST(:a AS uuid), CAST(:b AS uuid))')
            ->execute([':a' => $this->freeStudent['accountId'], ':b' => $this->vipStudent['accountId']]);

        foreach ($this->createdCurriculumQuestionIds as $cqId) {
            $this->pdo->prepare('DELETE FROM bai_giang_cau_hoi WHERE id = :id')->execute([':id' => $cqId]);
        }
        foreach ($this->createdExamIds as $examId) {
            $this->pdo->prepare('DELETE FROM bai_lam WHERE ma_de = :id')->execute([':id' => $examId]);
            $this->pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de = :id')->execute([':id' => $examId]);
            $this->pdo->prepare('DELETE FROM de_thi WHERE ma_de = :id')->execute([':id' => $examId]);
        }
        foreach ($this->createdPracticeIds as $pracId) {
            $this->pdo->prepare('DELETE FROM bai_lam WHERE ma_bai_luyen_tap = :id')->execute([':id' => $pracId]);
            $this->pdo->prepare('DELETE FROM bai_luyen_tap WHERE ma_bai = :id')->execute([':id' => $pracId]);
        }
        foreach ($this->createdQuestionIds as $qId) {
            $this->pdo->prepare('DELETE FROM so_cau_sai WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
            $this->pdo->prepare('DELETE FROM cau_tra_loi WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
            $this->pdo->prepare('DELETE FROM bai_luyen_tap_cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
            $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
        }
        foreach ($this->createdBankIds as $bankId) {
            $this->pdo->prepare('DELETE FROM ngan_hang_cau_hoi WHERE ma_ngan_hang = :id')->execute([':id' => $bankId]);
        }
        foreach ($this->createdLessonIds as $lessonId) {
            $ragDocId = LessonRagSyncService::ragDocumentIdForLesson($lessonId);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id')->execute([':id' => $ragDocId]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id OR ma_bai_giang_nguon = :lid')
                ->execute([':id' => $ragDocId, ':lid' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang_tai_nguyen WHERE bai_giang_id = :id')->execute([':id' => $lessonId]);
            $this->pdo->prepare('DELETE FROM cms_documents WHERE content_id = :id AND kind = \'lessons\'')->execute([':id' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lessonId]);
        }
        foreach ($this->createdAssetIds as $assetId) {
            $this->pdo->prepare('DELETE FROM bai_giang_tai_nguyen WHERE tai_nguyen_id = :id')->execute([':id' => $assetId]);
            $this->pdo->prepare('DELETE FROM cms_assets WHERE id = :id')->execute([':id' => $assetId]);
        }
        foreach ($this->createdTopicIds as $topicId) {
            $this->pdo->prepare('DELETE FROM bai_luyen_tap WHERE ma_chu_de = :id')->execute([':id' => $topicId]);
            $this->pdo->prepare('DELETE FROM chu_de WHERE ma_chu_de = :id')->execute([':id' => $topicId]);
        }
        foreach ($this->createdSubjectIds as $subjectId) {
            $this->pdo->prepare('DELETE FROM mon_hoc WHERE ma_mon = :id')->execute([':id' => $subjectId]);
        }
        foreach ($this->createdCourseIds as $courseId) {
            $this->pdo->prepare('DELETE FROM khoa_on_luyen WHERE ma_khoa = :id')->execute([':id' => $courseId]);
        }
        foreach ($this->tempFiles as $file) {
            if (is_file($file)) {
                @unlink($file);
            }
        }
        $this->cleanupTestAccount($this->qtnd['accountId']);
        $this->cleanupTestAccount($this->freeStudent['accountId']);
        $this->cleanupTestAccount($this->vipStudent['accountId']);
        parent::tearDown();
    }

    private function validPdfBytes(string $marker = 'B1'): string
    {
        $body = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Note ({$marker}) >>\nendobj\n";
        $xrefOffset = strlen($body);
        $xref = "xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \n"
            . "trailer\n<< /Size 2 /Root 1 0 R >>\nstartxref\n{$xrefOffset}\n%%EOF\n";
        return $body . $xref;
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

    public function testF01AndF05GuestCatalogAndPublicLessonAssetsStrictGating(): void
    {
        Config::set('scholyx.cms_storage_disk', CmsStorage::PRIVATE);
        Storage::fake(CmsStorage::PRIVATE);

        $suffix = strtoupper(bin2hex(random_bytes(3)));
        $tmpPdf = sys_get_temp_dir() . DIRECTORY_SEPARATOR . "b1-pdf-{$suffix}.pdf";
        file_put_contents($tmpPdf, $this->validPdfBytes($suffix));
        $this->tempFiles[] = $tmpPdf;
        $uploadedPdf = new UploadedFile($tmpPdf, 'public-notes.pdf', 'application/pdf', UPLOAD_ERR_OK, true);

        $uploadResp = $this->rawRequest('POST', '/api/cms/assets', [
            'source' => 'upload',
            'ten_tai_nguyen' => "PDF Guest Public {$suffix}",
            'mo_ta' => 'Tài liệu công khai cho Khách học thử',
        ], ['file' => $uploadedPdf], $this->qtnd['cookies']);
        self::assertContains($uploadResp->getStatusCode(), [200, 201], (string) $uploadResp->getContent());
        $uploadJson = json_decode((string) $uploadResp->getContent(), true);
        $pdfId = (string) ($uploadJson['asset']['id'] ?? '');
        self::assertNotSame('', $pdfId);
        $this->createdAssetIds[] = $pdfId;

        $pubLessonId = "BG_B1_PUB_{$suffix}";
        $freeLessonId = "BG_B1_FREE_{$suffix}";
        $vipLessonId = "BG_B1_VIP_{$suffix}";
        $draftLessonId = "BG_B1_DRAFT_{$suffix}";
        $this->createdLessonIds = array_merge($this->createdLessonIds, [$pubLessonId, $freeLessonId, $vipLessonId, $draftLessonId]);

        foreach ([
            [$pubLessonId, 'published', 'public'],
            [$freeLessonId, 'published', 'free'],
            [$vipLessonId, 'published', 'vip'],
            [$draftLessonId, 'draft', 'public'],
        ] as [$lid, $status, $tier]) {
            $res = $this->request('PUT', '/api/cms/lessons/' . $lid, body: [
                'id' => $lid,
                'title' => "Bài giảng {$tier} {$status} {$suffix}",
                'content' => "Nội dung bài {$lid}",
                'chapterId' => 'TOAN_KSHS',
                'subjectId' => 'TOAN',
                'status' => $status,
                'accessTier' => $tier,
                'assetLinks' => [
                    ['id' => $pdfId, 'vai_tro' => 'document', 'ghi_chu' => null],
                ],
            ], cookies: $this->qtnd['cookies']);
            self::assertContains($res['status'], [200, 201], $res['rawBody']);
        }

        // Guest tải catalog & danh sách bài giảng thật từ PostgreSQL (F-01)
        $catalog = $this->request('GET', '/api/courses/catalog', ['grade' => 12]);
        self::assertSame(200, $catalog['status']);
        self::assertNotEmpty($catalog['body']['subjects'] ?? []);

        $lessonsList = $this->request('GET', '/api/lessons', ['grade' => 12]);
        self::assertSame(200, $lessonsList['status']);
        $byId = [];
        foreach ($lessonsList['body']['items'] ?? [] as $item) {
            $byId[$item['ma_bai_giang']] = $item;
        }
        self::assertArrayHasKey($pubLessonId, $byId);
        self::assertFalse($byId[$pubLessonId]['is_locked']);
        self::assertArrayHasKey($freeLessonId, $byId);
        self::assertTrue($byId[$freeLessonId]['is_locked']);
        self::assertArrayNotHasKey($draftLessonId, $byId);

        // Guest mở bài `published` + `public`: thấy `assets` và tải được file (200) (F-05)
        $guestDetail = $this->request('GET', "/api/lessons/{$pubLessonId}");
        self::assertSame(200, $guestDetail['status']);
        self::assertCount(1, $guestDetail['body']['lesson']['assets'] ?? []);
        self::assertSame(200, $this->rawRequest('GET', "/api/lessons/{$pubLessonId}/assets/{$pdfId}/file")->getStatusCode());

        // Guest bị chặn 401 tuyệt đối với tài nguyên của bài `free`, `vip`, hoặc `draft`
        self::assertSame(401, $this->rawRequest('GET', "/api/lessons/{$freeLessonId}/assets/{$pdfId}/file")->getStatusCode());
        self::assertSame(401, $this->rawRequest('GET', "/api/lessons/{$vipLessonId}/assets/{$pdfId}/file")->getStatusCode());
        self::assertSame(401, $this->rawRequest('GET', "/api/lessons/{$draftLessonId}/assets/{$pdfId}/file")->getStatusCode());
    }

    public function testF02LessonQuestionsPrioritizeAttachedAndFallbackToApprovedTopicBank(): void
    {
        $suffix = strtoupper(bin2hex(random_bytes(3)));
        $topicId = "CD_B1_F02_{$suffix}";
        $this->createdTopicIds[] = $topicId;

        $this->pdo->prepare(
            "INSERT INTO chu_de (ma_chu_de, ma_mon, ten_chu_de, khoi_lop, thu_tu, trang_thai)
             VALUES (:id, 'TOAN', :name, 12, 999, 'published')"
        )->execute([':id' => $topicId, ':name' => "Chủ đề F02 {$suffix}"]);

        $lessonFallback = "BG_B1_FB_{$suffix}";
        $lessonAttached = "BG_B1_AT_{$suffix}";
        $this->createdLessonIds = array_merge($this->createdLessonIds, [$lessonFallback, $lessonAttached]);

        $insLesson = $this->pdo->prepare(
            "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, thoi_luong_phut, thu_tu)
             VALUES (:id, :topic, :title, 'Nội dung bài F02', 'published', 'public', 15, 1)"
        );
        $insLesson->execute([':id' => $lessonFallback, ':topic' => $topicId, ':title' => "Bài fallback {$suffix}"]);
        $insLesson->execute([':id' => $lessonAttached, ':topic' => $topicId, ':title' => "Bài có câu riêng {$suffix}"]);

        // Tạo 4 câu trong `cau_hoi` cùng chủ đề: public approved, free approved, vip approved, draft unapproved
        $qPub = "CH_F02_PUB_{$suffix}";
        $qFree = "CH_F02_FREE_{$suffix}";
        $qVip = "CH_F02_VIP_{$suffix}";
        $qDraft = "CH_F02_DRF_{$suffix}";
        $this->createdQuestionIds = array_merge($this->createdQuestionIds, [$qPub, $qFree, $qVip, $qDraft]);

        $insQ = $this->pdo->prepare(
            "INSERT INTO cau_hoi (
               ma_cau_hoi, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
               du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, muc_truy_cap, trang_thai
             ) VALUES (
               :id, :topic, :nd, 'nhieu_lua_chon', 'biet',
               '{\"phuong_an\":[\"A\",\"B\",\"C\",\"D\"]}'::jsonb,
               '{\"index\":1,\"dap_an\":\"B\"}'::jsonb,
               'Lời giải chuẩn F02', :approved, :tier, :st
             )"
        );
        foreach ([
            [$qPub, 'Câu Public F02', true, 'public', 'published'],
            [$qFree, 'Câu Free F02', true, 'free', 'published'],
            [$qVip, 'Câu VIP F02', true, 'vip', 'published'],
            [$qDraft, 'Câu Draft F02', false, 'public', 'draft'],
        ] as [$id, $nd, $approved, $tier, $st]) {
            $insQ->bindValue(':id', $id);
            $insQ->bindValue(':topic', $topicId);
            $insQ->bindValue(':nd', $nd);
            $insQ->bindValue(':approved', $approved, PDO::PARAM_BOOL);
            $insQ->bindValue(':tier', $tier);
            $insQ->bindValue(':st', $st);
            $insQ->execute();
        }

        // 1. Bài giảng CHƯA có `bai_giang_cau_hoi` -> fallback sang `cau_hoi`
        $guestRes = $this->request('GET', "/api/curriculum/lessons/{$lessonFallback}/questions");
        self::assertSame(200, $guestRes['status'], $guestRes['rawBody']);
        self::assertSame('topic_question_bank', $guestRes['body']['source'] ?? null);
        $guestIds = array_column($guestRes['body']['items'] ?? [], 'id');
        self::assertSame([$qPub], $guestIds, 'Guest chỉ thấy câu public đã published+approved');
        self::assertArrayNotHasKey('correctOptionIndex', $guestRes['body']['items'][0], 'Guest phải bị ẩn đáp án chuẩn');
        self::assertArrayNotHasKey('explanation', $guestRes['body']['items'][0], 'Guest phải bị ẩn lời giải');

        $freeRes = $this->request('GET', "/api/curriculum/lessons/{$lessonFallback}/questions", [], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $freeRes['status']);
        $freeIds = array_column($freeRes['body']['items'] ?? [], 'id');
        self::assertContains($qPub, $freeIds);
        self::assertContains($qFree, $freeIds);
        self::assertNotContains($qVip, $freeIds);
        self::assertNotContains($qDraft, $freeIds);
        self::assertSame(1, $freeRes['body']['items'][0]['correctOptionIndex'] ?? null);

        $vipRes = $this->request('GET', "/api/curriculum/lessons/{$lessonFallback}/questions", [], null, [], $this->vipStudent['cookies']);
        self::assertSame(200, $vipRes['status']);
        $vipIds = array_column($vipRes['body']['items'] ?? [], 'id');
        self::assertContains($qVip, $vipIds);
        self::assertNotContains($qDraft, $vipIds);

        // 2. Bài giảng ĐÃ có `bai_giang_cau_hoi` -> ưu tiên trả bộ câu riêng
        $cqId = "CQ_F02_OWN_{$suffix}";
        $this->createdCurriculumQuestionIds[] = $cqId;
        $this->pdo->prepare(
            "INSERT INTO bai_giang_cau_hoi (id, ma_bai_giang, ma_mon, ma_chu_de, khoi_lop, source_type, trang_thai, phien_ban, payload)
             VALUES (:id, :lid, 'TOAN', :topic, 12, 'lesson', 'published', 1, :payload::jsonb)"
        )->execute([
            ':id' => $cqId,
            ':lid' => $lessonAttached,
            ':topic' => $topicId,
            ':payload' => json_encode([
                'id' => $cqId,
                'lessonId' => $lessonAttached,
                'subjectId' => 'toan',
                'type' => 'choice',
                'content' => 'Câu gắn trực tiếp bài giảng',
                'options' => ['A', 'B', 'C', 'D'],
                'correctOptionIndex' => 0,
                'accessTier' => 'public',
            ], JSON_UNESCAPED_UNICODE),
        ]);

        $attachedRes = $this->request('GET', "/api/curriculum/lessons/{$lessonAttached}/questions", [], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $attachedRes['status']);
        self::assertSame('lesson_questions', $attachedRes['body']['source'] ?? null);
        self::assertSame([$cqId], array_column($attachedRes['body']['items'] ?? [], 'id'));
    }

    public function testF03DynamicSubjectCodesTinHocAndCongNgheWorkEndToEnd(): void
    {
        $suffix = strtoupper(bin2hex(random_bytes(3)));
        $courseId = (string) ($this->pdo->query("SELECT ma_khoa FROM khoa_on_luyen WHERE trang_thai = 'published' ORDER BY thu_tu ASC LIMIT 1")->fetchColumn() ?: '');
        self::assertNotSame('', $courseId);

        $dynamicSub = "CONG_NGHE_{$suffix}";
        $this->createdSubjectIds[] = $dynamicSub;

        $createSub = $this->request('POST', '/api/cms/curriculum/subjects', body: [
            'ma_mon' => $dynamicSub,
            'ma_khoa' => $courseId,
            'ten_mon' => "Công nghệ động {$suffix}",
            'trang_thai' => 'published',
        ], cookies: $this->qtnd['cookies']);
        self::assertContains($createSub['status'], [200, 201], $createSub['rawBody']);

        $hasTinHoc = (bool) $this->pdo->query("SELECT 1 FROM mon_hoc WHERE ma_mon = 'TIN_HOC' LIMIT 1")->fetchColumn();
        if (!$hasTinHoc) {
            $this->createdSubjectIds[] = 'TIN_HOC';
            $createTin = $this->request('POST', '/api/cms/curriculum/subjects', body: [
                'ma_mon' => 'TIN_HOC',
                'ma_khoa' => $courseId,
                'ten_mon' => 'Tin học',
                'trang_thai' => 'published',
            ], cookies: $this->qtnd['cookies']);
            self::assertContains($createTin['status'], [200, 201], $createTin['rawBody']);
        } else {
            $this->pdo->exec("UPDATE mon_hoc SET trang_thai = 'published' WHERE ma_mon = 'TIN_HOC'");
        }

        $topicDyn = "CD_CN_{$suffix}";
        $topicTin = "CD_TIN_{$suffix}";
        $this->createdTopicIds = array_merge($this->createdTopicIds, [$topicDyn, $topicTin]);

        $tDynRes = $this->request('POST', '/api/cms/curriculum/topics', body: [
            'ma_chu_de' => $topicDyn,
            'ma_mon' => $dynamicSub,
            'ten_chu_de' => "Mạch điện tử {$suffix}",
            'khoi_lop' => 12,
            'trang_thai' => 'published',
        ], cookies: $this->qtnd['cookies']);
        self::assertContains($tDynRes['status'], [200, 201], $tDynRes['rawBody']);

        $tTinRes = $this->request('POST', '/api/cms/curriculum/topics', body: [
            'ma_chu_de' => $topicTin,
            'ma_mon' => 'TIN_HOC',
            'ten_chu_de' => "Trí tuệ nhân tạo {$suffix}",
            'khoi_lop' => 12,
            'trang_thai' => 'published',
        ], cookies: $this->qtnd['cookies']);
        self::assertContains($tTinRes['status'], [200, 201], $tTinRes['rawBody']);

        $lessonDyn = "BG_CN_{$suffix}";
        $lessonTin = "BG_TIN_{$suffix}";
        $this->createdLessonIds = array_merge($this->createdLessonIds, [$lessonDyn, $lessonTin]);

        $lDynRes = $this->request('PUT', '/api/cms/lessons/' . $lessonDyn, body: [
            'id' => $lessonDyn,
            'title' => "Bài Công nghệ {$suffix}",
            'content' => 'Nội dung công nghệ',
            'chapterId' => $topicDyn,
            'subjectId' => $dynamicSub,
            'status' => 'published',
            'accessTier' => 'public',
        ], cookies: $this->qtnd['cookies']);
        self::assertContains($lDynRes['status'], [200, 201], $lDynRes['rawBody']);

        $lTinRes = $this->request('PUT', '/api/cms/lessons/' . $lessonTin, body: [
            'id' => $lessonTin,
            'title' => "Bài Tin học {$suffix}",
            'content' => 'Nội dung tin học',
            'chapterId' => $topicTin,
            'subjectId' => 'tin',
            'status' => 'published',
            'accessTier' => 'public',
        ], cookies: $this->qtnd['cookies']);
        self::assertContains($lTinRes['status'], [200, 201], $lTinRes['rawBody']);

        $qDyn = "CH_CN_{$suffix}";
        $qTin = "CH_TIN_{$suffix}";
        $this->createdQuestionIds = array_merge($this->createdQuestionIds, [$qDyn, $qTin]);
        $insQ = $this->pdo->prepare(
            "INSERT INTO cau_hoi (
               ma_cau_hoi, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
               du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, muc_truy_cap, trang_thai
             ) VALUES (
               :id, :topic, :nd, 'nhieu_lua_chon', 'biet',
               '{\"phuong_an\":[\"A\",\"B\",\"C\",\"D\"]}'::jsonb,
               '{\"index\":0,\"dap_an\":\"A\"}'::jsonb,
               'Lời giải', true, 'free', 'published'
             )"
        );
        $insQ->execute([':id' => $qDyn, ':topic' => $topicDyn, ':nd' => "Câu hỏi công nghệ {$suffix}"]);
        $insQ->execute([':id' => $qTin, ':topic' => $topicTin, ':nd' => "Câu hỏi tin học {$suffix}"]);

        // Kiểm tra lọc bằng cả mã chuẩn `TIN_HOC`, alias `tin`, và mã môn mới `CONG_NGHE_<suffix>`
        $lessonsTinAlias = $this->request('GET', '/api/lessons', ['subjectId' => 'tin']);
        self::assertSame(200, $lessonsTinAlias['status']);
        self::assertContains($lessonTin, array_column($lessonsTinAlias['body']['items'] ?? [], 'ma_bai_giang'));

        $lessonsTinCanonical = $this->request('GET', '/api/lessons', ['subjectId' => 'TIN_HOC']);
        self::assertSame(200, $lessonsTinCanonical['status']);
        self::assertContains($lessonTin, array_column($lessonsTinCanonical['body']['items'] ?? [], 'ma_bai_giang'));

        $lessonsDyn = $this->request('GET', '/api/lessons', ['subjectId' => $dynamicSub]);
        self::assertSame(200, $lessonsDyn['status']);
        self::assertContains($lessonDyn, array_column($lessonsDyn['body']['items'] ?? [], 'ma_bai_giang'));

        $pracTinAlias = $this->request('POST', '/api/practice/sessions', body: [
            'subjectId' => 'tin',
            'topicId' => $topicTin,
            'questionCount' => 1,
            'forceNew' => true,
        ], cookies: $this->freeStudent['cookies']);
        self::assertSame(201, $pracTinAlias['status'], $pracTinAlias['rawBody']);

        $pracDyn = $this->request('POST', '/api/practice/sessions', body: [
            'subjectId' => $dynamicSub,
            'topicId' => $topicDyn,
            'questionCount' => 1,
            'forceNew' => true,
        ], cookies: $this->freeStudent['cookies']);
        self::assertSame(201, $pracDyn['status'], $pracDyn['rawBody']);
    }

    public function testF10ArchivedParentHierarchyBlocksExamsQuestionsPracticeAndRevokesLessonRag(): void
    {
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => '']);

        try {
            $suffix = strtoupper(bin2hex(random_bytes(3)));
            $courseId = "KHOA_B1_ARC_{$suffix}";
            $subjectId = "MON_B1_ARC_{$suffix}";
            $topicId = "CD_B1_ARC_{$suffix}";
            $lessonId = "BG_B1_ARC_{$suffix}";
            $qId = "CH_B1_ARC_{$suffix}";
            $examId = "DE_B1_ARC_{$suffix}";

            $this->createdCourseIds[] = $courseId;
            $this->createdSubjectIds[] = $subjectId;
            $this->createdTopicIds[] = $topicId;
            $this->createdLessonIds[] = $lessonId;
            $this->createdQuestionIds[] = $qId;
            $this->createdExamIds[] = $examId;

            $this->request('POST', '/api/cms/curriculum/courses', body: [
                'ma_khoa' => $courseId,
                'ten_khoa' => "Khóa Archive {$suffix}",
                'khoi_lop' => 12,
                'trang_thai' => 'published',
            ], cookies: $this->qtnd['cookies']);
            $this->request('POST', '/api/cms/curriculum/subjects', body: [
                'ma_mon' => $subjectId,
                'ma_khoa' => $courseId,
                'ten_mon' => "Môn Archive {$suffix}",
                'trang_thai' => 'published',
            ], cookies: $this->qtnd['cookies']);
            $this->request('POST', '/api/cms/curriculum/topics', body: [
                'ma_chu_de' => $topicId,
                'ma_mon' => $subjectId,
                'ten_chu_de' => "Chủ đề Archive {$suffix}",
                'khoi_lop' => 12,
                'trang_thai' => 'published',
            ], cookies: $this->qtnd['cookies']);

            $this->pdo->prepare(
                "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, thoi_luong_phut, thu_tu)
                 VALUES (:id, :topic, :title, 'Kiến thức nền tảng kiểm thử thu hồi RAG khi lưu trữ cha trong hệ thống.', 'published', 'public', 20, 1)"
            )->execute([':id' => $lessonId, ':topic' => $topicId, ':title' => "Bài Archive {$suffix}"]);

            // Đồng bộ bài giảng sang `tai_lieu_tri_thuc` + tạo chunk thật qua PHP fallback indexing
            $syncer = new LessonRagSyncService();
            $syncer->syncLesson($lessonId, $this->qtnd['accountId'], true);
            $ragDocId = LessonRagSyncService::ragDocumentIdForLesson($lessonId);
            $chunkCntBefore = (int) $this->pdo->query("SELECT COUNT(*) FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = '{$ragDocId}'")->fetchColumn();
            self::assertGreaterThan(0, $chunkCntBefore, 'Tài liệu RAG đồng bộ từ bài giảng phải có ít nhất 1 chunk trước khi archive');

            $this->pdo->prepare(
                "INSERT INTO cau_hoi (
                   ma_cau_hoi, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
                   du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, muc_truy_cap, trang_thai
                 ) VALUES (
                   :id, :topic, 'Câu hỏi Public kiểm thử Archive', 'nhieu_lua_chon', 'biet',
                   '{\"phuong_an\":[\"A\",\"B\",\"C\",\"D\"]}'::jsonb,
                   '{\"index\":0,\"dap_an\":\"A\"}'::jsonb,
                   'Lời giải', true, 'public', 'published'
                 )"
            )->execute([':id' => $qId, ':topic' => $topicId]);

            $this->pdo->prepare(
                "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, muc_truy_cap, trang_thai)
                 VALUES (:id, :sub, :title, 'thi_thu', 50, 'free', 'published')"
            )->execute([':id' => $examId, ':sub' => $subjectId, ':title' => "Đề Archive {$suffix}"]);

            // Trước khi archive: đề thi, câu hỏi, public-trial đều hiển thị
            self::assertSame(200, $this->request('GET', "/api/exams/{$examId}", [], null, [], $this->freeStudent['cookies'])['status']);
            self::assertContains($examId, array_column($this->request('GET', '/api/exams', ['subjectId' => $subjectId])['body']['items'] ?? [], 'ma_de'));
            self::assertContains($qId, array_column($this->request('GET', '/api/questions', ['subjectId' => $subjectId], null, [], $this->freeStudent['cookies'])['body']['items'] ?? [], 'ma_cau_hoi'));
            self::assertContains($qId, array_column($this->request('GET', '/api/questions/public-trial', ['subjectId' => $subjectId])['body']['items'] ?? [], 'ma_cau_hoi'));

            // 1. Archive MÔN HỌC -> đề thi, câu hỏi, public-trial, luyện tập bị chặn; tài liệu RAG TL_BG_* bị thu hồi + xóa sạch chunk
            $arcSub = $this->request('PATCH', "/api/cms/curriculum/subjects/{$subjectId}/status", body: ['trang_thai' => 'archived'], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $arcSub['status'], $arcSub['rawBody']);

            self::assertSame(404, $this->request('GET', "/api/exams/{$examId}", [], null, [], $this->freeStudent['cookies'])['status']);
            self::assertNotContains($examId, array_column($this->request('GET', '/api/exams', ['subjectId' => $subjectId])['body']['items'] ?? [], 'ma_de'));
            self::assertNotContains($qId, array_column($this->request('GET', '/api/questions', ['subjectId' => $subjectId], null, [], $this->freeStudent['cookies'])['body']['items'] ?? [], 'ma_cau_hoi'));
            self::assertNotContains($qId, array_column($this->request('GET', '/api/questions/public-trial', ['subjectId' => $subjectId])['body']['items'] ?? [], 'ma_cau_hoi'));

            $pracBlocked = $this->request('POST', '/api/practice/sessions', body: [
                'subjectId' => $subjectId,
                'topicId' => $topicId,
                'questionCount' => 1,
                'forceNew' => true,
            ], cookies: $this->freeStudent['cookies']);
            self::assertSame(400, $pracBlocked['status']);

            $ragAfterSub = $this->pdo->prepare('SELECT trang_thai, da_duyet, so_doan FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :doc');
            $ragAfterSub->execute([':doc' => $ragDocId]);
            $ragRow = $ragAfterSub->fetch(PDO::FETCH_ASSOC);
            self::assertSame('revoked', $ragRow['trang_thai'] ?? null);
            self::assertFalse((bool) ($ragRow['da_duyet'] ?? true));
            self::assertSame(0, (int) ($ragRow['so_doan'] ?? -1));
            $chunkCnt = (int) $this->pdo->query("SELECT COUNT(*) FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = '{$ragDocId}'")->fetchColumn();
            self::assertSame(0, $chunkCnt);

            // 2. Khôi phục MÔN HỌC nhưng archive KHÓA ÔN LUYỆN -> vẫn chặn đề thi, câu hỏi, public-trial và thu hồi RAG
            $this->request('PATCH', "/api/cms/curriculum/subjects/{$subjectId}/status", body: ['trang_thai' => 'published'], cookies: $this->qtnd['cookies']);
            $this->request('PATCH', "/api/cms/curriculum/courses/{$courseId}/status", body: ['trang_thai' => 'archived'], cookies: $this->qtnd['cookies']);

            self::assertSame(404, $this->request('GET', "/api/exams/{$examId}", [], null, [], $this->freeStudent['cookies'])['status']);
            self::assertNotContains($qId, array_column($this->request('GET', '/api/questions', ['subjectId' => $subjectId], null, [], $this->freeStudent['cookies'])['body']['items'] ?? [], 'ma_cau_hoi'));
            self::assertNotContains($qId, array_column($this->request('GET', '/api/questions/public-trial', ['subjectId' => $subjectId])['body']['items'] ?? [], 'ma_cau_hoi'));

            $ragAfterCourse = $this->pdo->prepare('SELECT trang_thai, da_duyet FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :doc');
            $ragAfterCourse->execute([':doc' => $ragDocId]);
            $ragCourseRow = $ragAfterCourse->fetch(PDO::FETCH_ASSOC);
            self::assertSame('revoked', $ragCourseRow['trang_thai'] ?? null);
            self::assertFalse((bool) ($ragCourseRow['da_duyet'] ?? true));
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }

    public function testF09MistakeBookHandlesArchivedAndExpiredVipWithoutStealingQuotaOr400(): void
    {
        $suffix = strtoupper(bin2hex(random_bytes(3)));
        $bankRes = $this->request('POST', '/api/cms/qtnd/banks', body: [
            'title' => "Ngân hàng F09 {$suffix}",
            'subjectId' => 'TOAN',
            'topicId' => 'TOAN_KSHS',
            'status' => 'active',
            'tier' => 'free',
        ], cookies: $this->qtnd['cookies']);
        self::assertSame(200, $bankRes['status'], $bankRes['rawBody']);
        $bankId = (string) $bankRes['body']['item']['ma_ngan_hang'];
        $this->createdBankIds[] = $bankId;

        $qActive = "CH_F09_ACT_{$suffix}";
        $qArchived = "CH_F09_ARC_{$suffix}";
        $qVip = "CH_F09_VIP_{$suffix}";
        $qNew = "CH_F09_NEW_{$suffix}";
        $this->createdQuestionIds = array_merge($this->createdQuestionIds, [$qActive, $qArchived, $qVip, $qNew]);

        $insQ = $this->pdo->prepare(
            "INSERT INTO cau_hoi (
               ma_cau_hoi, ma_ngan_hang, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
               du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, muc_truy_cap, trang_thai
             ) VALUES (
               :id, :bank, 'TOAN_KSHS', :nd, 'nhieu_lua_chon', 'biet',
               '{\"phuong_an\":[\"A\",\"B\",\"C\",\"D\"]}'::jsonb,
               '{\"index\":0,\"dap_an\":\"A\"}'::jsonb,
               'Lời giải F09', true, :tier, :st
             )"
        );
        $insQ->execute([':id' => $qActive, ':bank' => $bankId, ':nd' => "Câu Active F09 {$suffix}", ':tier' => 'free', ':st' => 'published']);
        $insQ->execute([':id' => $qArchived, ':bank' => $bankId, ':nd' => "Câu sẽ bị Archived F09 {$suffix}", ':tier' => 'free', ':st' => 'published']);
        $insQ->execute([':id' => $qVip, ':bank' => $bankId, ':nd' => "Câu VIP hết hạn F09 {$suffix}", ':tier' => 'vip', ':st' => 'published']);
        $insQ->execute([':id' => $qNew, ':bank' => $bankId, ':nd' => "Câu Free mới kiểm tra quota F09 {$suffix}", ':tier' => 'free', ':st' => 'published']);

        $pracId = "BLT_F09_{$suffix}";
        $this->createdPracticeIds[] = $pracId;
        $this->pdo->prepare(
            "INSERT INTO bai_luyen_tap (ma_bai, ma_chu_de, ten_bai, so_cau, muc_do, dinh_dang_cau, ma_mon, che_do_hoc, muc_truy_cap, trang_thai)
             VALUES (:id, 'TOAN_KSHS', 'Bài test F09', 4, 'hon_hop', 'hon_hop', 'TOAN', false, 'free', 'published')"
        )->execute([':id' => $pracId]);

        $attemptId = "BL_F09_{$suffix}";
        $this->pdo->prepare(
            "INSERT INTO bai_lam (ma_bai_lam, ma_tai_khoan, ma_bai_luyen_tap, trang_thai, che_do)
             VALUES (:id, CAST(:acc AS uuid), :prac, 'da_nop', 'luyen_tap')"
        )->execute([':id' => $attemptId, ':acc' => $this->freeStudent['accountId'], ':prac' => $pracId]);

        $repo = new PracticeRepository($this->pdo);
        $repo->recordMistake($this->freeStudent['accountId'], $qActive, $attemptId, 50);
        $repo->recordMistake($this->freeStudent['accountId'], $qArchived, $attemptId, 50);
        $repo->recordMistake($this->freeStudent['accountId'], $qVip, $attemptId, 50);

        // 1. QTND không thể kéo về nháp câu đang nằm trong `so_cau_sai` (isQuestionInUse -> 409),
        //    nhưng có thể chuyển mềm sang `archived`
        $demoteRes = $this->request('PATCH', "/api/cms/qtnd/questions/{$qArchived}/status", body: [
            'status' => 'draft',
            'expectedVersion' => 1,
        ], cookies: $this->qtnd['cookies']);
        self::assertSame(409, $demoteRes['status'], $demoteRes['rawBody']);
        self::assertSame('QUESTION_IN_USE', $demoteRes['body']['code'] ?? null);

        $archiveRes = $this->request('PATCH', "/api/cms/qtnd/questions/{$qArchived}/status", body: [
            'status' => 'archived',
            'expectedVersion' => 1,
        ], cookies: $this->qtnd['cookies']);
        self::assertSame(200, $archiveRes['status'], $archiveRes['rawBody']);
        $statusAfterArchive = (string) $this->pdo->query("SELECT trang_thai FROM cau_hoi WHERE ma_cau_hoi = '{$qArchived}'")->fetchColumn();
        self::assertSame('archived', $statusAfterArchive);

        // 2. GET /api/practice/mistakes của Free Student chỉ trả câu active Free (`$qActive`), ẩn sạch `$qArchived` & `$qVip`
        $listRes = $this->request('GET', '/api/practice/mistakes', ['includeResolved' => '1'], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $listRes['status']);
        $listedIds = array_column($listRes['body']['items'] ?? [], 'ma_cau_hoi');
        self::assertContains($qActive, $listedIds);
        self::assertNotContains($qArchived, $listedIds);
        self::assertNotContains($qVip, $listedIds);

        // 3. Nếu Frontend cũ gửi `questionIds: [$qArchived, $qVip]` kèm `retryMistakes: true` -> êm ái fallback sang `$qActive` (201, không 400!)
        $retryRes = $this->request('POST', '/api/practice/sessions', body: [
            'retryMistakes' => true,
            'questionIds' => [$qArchived, $qVip],
            'questionCount' => 3,
            'forceNew' => true,
        ], cookies: $this->freeStudent['cookies']);
        self::assertSame(201, $retryRes['status'], $retryRes['rawBody']);
        $retryQIds = array_column($retryRes['body']['questions'] ?? [], 'ma_cau_hoi');
        self::assertSame([$qActive], $retryQIds);

        // 4. Quota 50 (mô phỏng với limit = 2): hiện có 3 dòng trong `so_cau_sai` (1 active + 1 archived + 1 vip),
        // nhưng chỉ có 1 câu khả dụng (< 2), nên `$qNew` VẪN phải được ghi nhận vào `so_cau_sai`!
        $repo->recordMistake($this->freeStudent['accountId'], $qNew, $attemptId, 2);
        $listAfterQuota = $this->request('GET', '/api/practice/mistakes', ['includeResolved' => '1'], null, [], $this->freeStudent['cookies']);
        $listedAfterQuota = array_column($listAfterQuota['body']['items'] ?? [], 'ma_cau_hoi');
        self::assertContains($qNew, $listedAfterQuota, 'Câu archived/VIP không được chiếm slot quota của tài khoản Free');
    }
}
