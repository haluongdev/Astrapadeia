<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Str;
use PDO;
use PDOException;
use Scholyx\Modules\AI\Services\LessonRagSyncService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class Phase1CmsIntegrityTest extends TestCaseHelper
{
    private PDO $pdo;
    private array $student;
    private array $qtnd;
    private array $qtv;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->student = $this->createAuthenticatedUser(['student']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd']);
        $this->qtv = $this->createAuthenticatedUser(['qtv']);
        // Đảm bảo tài khoản test qtnd và qtv chỉ mang đúng vai trò đơn lẻ (gỡ role student mặc định của helper)
        $this->pdo->prepare("DELETE FROM account_roles WHERE account_id = :id AND role_id = 'student'")
            ->execute([':id' => $this->qtnd['accountId']]);
        $this->pdo->prepare("DELETE FROM account_roles WHERE account_id = :id AND role_id = 'student'")
            ->execute([':id' => $this->qtv['accountId']]);
    }

    protected function tearDown(): void
    {
        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($this->qtnd['accountId']);
        $this->cleanupTestAccount($this->qtv['accountId']);
        parent::tearDown();
    }

    public function testSeparationOfDutiesAndFeedbackRbacDynamicRevocation(): void
    {
        // 1. QTV bị chặn trên toàn bộ API nghiệp vụ CMS & Feedback
        self::assertSame(403, $this->request('GET', '/api/cms/lessons', cookies: $this->qtv['cookies'])['status']);
        self::assertSame(403, $this->request('GET', '/api/cms/qtnd/banks', cookies: $this->qtv['cookies'])['status']);
        self::assertSame(403, $this->request('GET', '/api/grading/queue', cookies: $this->qtv['cookies'])['status']);
        self::assertSame(403, $this->request('GET', '/api/feedback', cookies: $this->qtv['cookies'])['status']);
        self::assertSame(403, $this->request('POST', '/api/feedback', body: [
            'type' => 'general',
            'content' => 'QTV thử gửi phản hồi',
        ], cookies: $this->qtv['cookies'])['status']);
        self::assertSame(403, $this->request('PATCH', '/api/feedback/1/reply', body: [
            'response' => 'QTV không được trả lời',
        ], cookies: $this->qtv['cookies'])['status']);

        // 2. QTND bị chặn trên toàn bộ API quản trị hệ thống của QTV
        self::assertSame(403, $this->request('GET', '/api/admin/sys/overview', cookies: $this->qtnd['cookies'])['status']);
        self::assertSame(403, $this->request('GET', '/api/admin/accounts', cookies: $this->qtnd['cookies'])['status']);
        self::assertSame(403, $this->request('GET', '/api/admin/management/settings', cookies: $this->qtnd['cookies'])['status']);

        // 3. Học sinh gửi & xem phản hồi của chính mình nhưng không được reply
        $createRes = $this->request('POST', '/api/feedback', body: [
            'type' => 'lesson_error',
            'relatedId' => 'BG_TOAN_KSHS_01',
            'content' => 'Phản hồi kiểm thử Giai đoạn 1 từ học sinh',
        ], cookies: $this->student['cookies']);
        self::assertSame(201, $createRes['status'], $createRes['rawBody']);
        $fbId = (string) ($createRes['body']['item']['id'] ?? '');
        self::assertNotSame('', $fbId);

        try {
            $studentList = $this->request('GET', '/api/feedback', cookies: $this->student['cookies']);
            self::assertSame(200, $studentList['status']);
            self::assertFalse($studentList['body']['isStaff']);
            foreach ($studentList['body']['items'] as $row) {
                self::assertSame($this->student['accountId'], $row['userId']);
            }

            self::assertSame(403, $this->request('PATCH', "/api/feedback/{$fbId}/reply", body: [
                'response' => 'Học sinh tự trả lời',
            ], cookies: $this->student['cookies'])['status']);

            // 4. QTND xem toàn bộ phản hồi & trả lời được nhờ quyền feedback.manage
            $qtndList = $this->request('GET', '/api/feedback', cookies: $this->qtnd['cookies']);
            self::assertSame(200, $qtndList['status']);
            self::assertTrue($qtndList['body']['isStaff']);

            $replyRes = $this->request('PATCH', "/api/feedback/{$fbId}/reply", body: [
                'response' => 'Đã tiếp nhận và sửa học liệu.',
                'status' => 'da_xu_ly',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $replyRes['status'], $replyRes['rawBody']);

            // 5. Thu hồi động quyền feedback.manage khỏi qtnd -> lập tức bị chặn 403 (không còn hardcode role)
            $this->pdo->exec("DELETE FROM role_permissions WHERE role_id = 'qtnd' AND permission_id = 'feedback.manage'");
            try {
                $revokedReply = $this->request('PATCH', "/api/feedback/{$fbId}/reply", body: [
                    'response' => 'Thử trả lời khi đã thu hồi quyền',
                ], cookies: $this->qtnd['cookies']);
                self::assertSame(403, $revokedReply['status']);

                $revokedList = $this->request('GET', '/api/feedback', cookies: $this->qtnd['cookies']);
                self::assertSame(200, $revokedList['status']);
                self::assertFalse($revokedList['body']['isStaff']);
            } finally {
                $this->pdo->exec("INSERT INTO role_permissions(role_id, permission_id) VALUES ('qtnd', 'feedback.manage') ON CONFLICT DO NOTHING");
            }
        } finally {
            $this->pdo->prepare('DELETE FROM phan_hoi WHERE ma_phan_hoi = :id')->execute([':id' => (int) $fbId]);
            $this->pdo->prepare('DELETE FROM thong_bao WHERE ma_tai_khoan = :uid')->execute([':uid' => $this->student['accountId']]);
        }
    }

    public function testGradingRegradeEnforcesPerQuestionMaxExamScaleAndSyncsStatsAndMistakes(): void
    {
        $suffix = bin2hex(random_bytes(4));
        $examId = "DE_P1_{$suffix}";
        $q1Id = "CH_P1_MCQ_{$suffix}";
        $q2Id = "CH_P1_TF4_{$suffix}";
        $attemptId = "BL_P1_{$suffix}";
        $topicId = 'TOAN_KSHS';

        try {
            $this->pdo->prepare(
                "INSERT INTO cau_hoi (ma_cau_hoi, ma_chu_de, dinh_dang_cau, muc_do, noi_dung, du_lieu_cau_hoi, dap_an_dung, loi_giai, trang_thai, da_duyet, muc_truy_cap)
                 VALUES (:id, :topic, 'nhieu_lua_chon', 'biet', 'Câu MCQ test P1', '{\"options\":[\"A\",\"B\",\"C\",\"D\"]}'::jsonb, '{\"index\":0}'::jsonb, 'Lời giải MCQ test P1', 'published', true, 'free')"
            )->execute([':id' => $q1Id, ':topic' => $topicId]);

            $this->pdo->prepare(
                "INSERT INTO cau_hoi (ma_cau_hoi, ma_chu_de, dinh_dang_cau, muc_do, noi_dung, du_lieu_cau_hoi, dap_an_dung, loi_giai, trang_thai, da_duyet, muc_truy_cap)
                 VALUES (:id, :topic, 'dung_sai', 'hieu', 'Câu TF4 test P1', '{\"propositions\":[{\"id\":\"a\",\"text\":\"A\"},{\"id\":\"b\",\"text\":\"B\"},{\"id\":\"c\",\"text\":\"C\"},{\"id\":\"d\",\"text\":\"D\"}]}'::jsonb, '{\"menh_de\":{\"a\":true,\"b\":false,\"c\":true,\"d\":false}}'::jsonb, 'Lời giải TF4 test P1', 'published', true, 'free')"
            )->execute([':id' => $q2Id, ':topic' => $topicId]);

            $this->pdo->prepare(
                "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, ten_de, loai_de, thoi_gian_phut, thang_diem, trang_thai, muc_truy_cap)
                 VALUES (:id, 'TOAN', 'Đề test P1', 'Đề test P1', 'thi_thu', 50, 10.00, 'published', 'free')"
            )->execute([':id' => $examId]);

            $this->pdo->prepare(
                "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da)
                 VALUES (:de, :q1, 'phan_I', 1, 0.25), (:de, :q2, 'phan_II', 2, 1.00)"
            )->execute([':de' => $examId, ':q1' => $q1Id, ':q2' => $q2Id]);

            $this->pdo->prepare(
                "INSERT INTO bai_lam (ma_bai_lam, ma_tai_khoan, ma_de, trang_thai, tong_diem, diem_tam_tinh, so_cau_dung, so_cau_sai, so_cau_bo_trong, thoi_gian_nop)
                 VALUES (:id, :uid, :de, 'da_cham', 0.50, 0.50, 0, 2, 0, NOW())"
            )->execute([':id' => $attemptId, ':uid' => $this->student['accountId'], ':de' => $examId]);

            $this->pdo->prepare(
                "INSERT INTO cau_tra_loi (ma_bai_lam, ma_cau_hoi, dap_an_da_luu, diem_dat, diem_toi_da)
                 VALUES
                   (:bl, :q1, '{\"selectedOptionIndex\":1}'::jsonb, 0.00, 0.25),
                   (:bl, :q2, '{\"selectedPropositions\":{\"a\":true,\"b\":false,\"c\":true,\"d\":true}}'::jsonb, 0.50, 1.00)"
            )->execute([':bl' => $attemptId, ':q1' => $q1Id, ':q2' => $q2Id]);

            $this->pdo->prepare(
                "INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, ma_bai_lam, thoi_luong_giay, diem_dat)
                 VALUES (:uid, 'thi_thu', :bl, 120, 0.50)"
            )->execute([':uid' => $this->student['accountId'], ':bl' => $attemptId]);

            $this->pdo->prepare(
                "INSERT INTO so_cau_sai (ma_tai_khoan, ma_cau_hoi, ma_bai_lam, so_lan_sai, da_khac_phuc)
                 VALUES (:uid, :q1, :bl, 1, false), (:uid, :q2, :bl, 1, false)"
            )->execute([':uid' => $this->student['accountId'], ':q1' => $q1Id, ':q2' => $q2Id, ':bl' => $attemptId]);

            // A. Chấm lại câu Q1 vượt quá diem_toi_da (0.25) -> 400
            $overQ = $this->request('POST', "/api/grading/{$attemptId}/regrade", body: [
                'questionId' => $q1Id,
                'newScore' => 0.50,
                'reason' => 'Thử nhập vượt điểm tối đa câu hỏi',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(400, $overQ['status'], $overQ['rawBody']);

            // B. Chấm lại tổng điểm vượt thang 10 -> 400
            $overTotal = $this->request('POST', "/api/grading/{$attemptId}/regrade", body: [
                'newScore' => 10.5,
                'reason' => 'Thử nhập vượt thang điểm 10',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(400, $overTotal['status'], $overTotal['rawBody']);

            // C. Chấm lại Q1 đạt trọn 0.25 -> tổng = 0.75; Q2 vẫn 0.50/1.00 (điểm thành phần p2_tf4 => vẫn tính sai)
            $regradeQ1 = $this->request('POST', "/api/grading/{$attemptId}/regrade", body: [
                'questionId' => $q1Id,
                'newScore' => 0.25,
                'reason' => 'Phúc khảo câu 1 đúng đáp án A',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $regradeQ1['status'], $regradeQ1['rawBody']);
            self::assertEquals(0.75, $regradeQ1['body']['newScore']);

            $blStmt = $this->pdo->prepare('SELECT tong_diem, so_cau_dung, so_cau_sai, so_cau_bo_trong, diem_theo_chu_de FROM bai_lam WHERE ma_bai_lam = :id');
            $blStmt->execute([':id' => $attemptId]);
            $bl = $blStmt->fetch(PDO::FETCH_ASSOC);
            self::assertEquals(0.75, (float) $bl['tong_diem']);
            self::assertSame(1, (int) $bl['so_cau_dung']);
            self::assertSame(1, (int) $bl['so_cau_sai']);
            self::assertSame(0, (int) $bl['so_cau_bo_trong']);

            $topics = json_decode((string) $bl['diem_theo_chu_de'], true);
            self::assertEquals(0.75, $topics[$topicId]['earned']);
            self::assertEquals(1.25, $topics[$topicId]['max']);
            self::assertSame(1, $topics[$topicId]['correct']);
            self::assertSame(2, $topics[$topicId]['total']);

            // Đồng bộ hoạt động học tập & sổ tay lỗi sai
            $actScore = (float) $this->pdo->query("SELECT diem_dat FROM hoat_dong_hoc_tap WHERE ma_bai_lam = '{$attemptId}'")->fetchColumn();
            self::assertEquals(0.75, $actScore);

            $m1 = (bool) $this->pdo->query("SELECT da_khac_phuc FROM so_cau_sai WHERE ma_tai_khoan = '{$this->student['accountId']}' AND ma_cau_hoi = '{$q1Id}'")->fetchColumn();
            $m2 = (bool) $this->pdo->query("SELECT da_khac_phuc FROM so_cau_sai WHERE ma_tai_khoan = '{$this->student['accountId']}' AND ma_cau_hoi = '{$q2Id}'")->fetchColumn();
            self::assertTrue($m1, 'Câu Q1 đạt trọn điểm phải được đánh dấu đã khắc phục');
            self::assertFalse($m2, 'Câu Q2 p2_tf4 đạt điểm thành phần 0.5/1.0 chưa đạt trọn điểm nên vẫn giữ trong sổ lỗi');

            // D. Chấm lại Q2 đạt trọn 1.00 -> tổng = 1.25, so_cau_dung = 2, so_cau_sai = 0, Q2 được đánh dấu đã khắc phục
            $regradeQ2 = $this->request('POST', "/api/grading/{$attemptId}/regrade", body: [
                'questionId' => $q2Id,
                'newScore' => 1.00,
                'reason' => 'Phúc khảo câu Đúng/Sai đạt trọn 4/4 ý',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $regradeQ2['status'], $regradeQ2['rawBody']);
            self::assertEquals(1.25, $regradeQ2['body']['newScore']);

            $blStmt->execute([':id' => $attemptId]);
            $bl2 = $blStmt->fetch(PDO::FETCH_ASSOC);
            self::assertSame(2, (int) $bl2['so_cau_dung']);
            self::assertSame(0, (int) $bl2['so_cau_sai']);
            $m2After = (bool) $this->pdo->query("SELECT da_khac_phuc FROM so_cau_sai WHERE ma_tai_khoan = '{$this->student['accountId']}' AND ma_cau_hoi = '{$q2Id}'")->fetchColumn();
            self::assertTrue($m2After);
        } finally {
            $this->pdo->prepare('DELETE FROM lich_su_cham_lai WHERE ma_bai_lam = :id')->execute([':id' => $attemptId]);
            $this->pdo->prepare('DELETE FROM hoat_dong_hoc_tap WHERE ma_bai_lam = :id')->execute([':id' => $attemptId]);
            $this->pdo->prepare('DELETE FROM so_cau_sai WHERE ma_tai_khoan = :uid')->execute([':uid' => $this->student['accountId']]);
            $this->pdo->prepare('DELETE FROM cau_tra_loi WHERE ma_bai_lam = :id')->execute([':id' => $attemptId]);
            $this->pdo->prepare('DELETE FROM bai_lam WHERE ma_bai_lam = :id')->execute([':id' => $attemptId]);
            $this->pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de = :de')->execute([':de' => $examId]);
            $this->pdo->prepare('DELETE FROM de_thi WHERE ma_de = :de')->execute([':de' => $examId]);
            $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi IN (:q1, :q2)')->execute([':q1' => $q1Id, ':q2' => $q2Id]);
        }
    }

    public function testOpenRevisionLocksDirectLessonAssetKeyPointAndDeleteMutations(): void
    {
        $lessonId = 'BG_P1_REV_' . bin2hex(random_bytes(4));
        $ragId = LessonRagSyncService::ragDocumentIdForLesson($lessonId);

        try {
            $create = $this->request('PUT', "/api/cms/lessons/{$lessonId}", body: [
                'id' => $lessonId,
                'title' => 'Bài giảng test khóa revision',
                'content' => 'Nội dung ban đầu',
                'chapterId' => 'TOAN_KSHS',
                'subjectId' => 'TOAN',
                'status' => 'published',
                'accessTier' => 'free',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $create['status'], $create['rawBody']);

            // Mở bản nháp revision
            $openDraft = $this->request('POST', "/api/cms/lessons/{$lessonId}/revisions/draft", body: [
                'expectedVersion' => 1,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $openDraft['status'], $openDraft['rawBody']);
            $draftId = (string) $openDraft['body']['draft']['id'];

            // 1. Ghi đè trực tiếp PUT /api/cms/lessons/{id} phải bị chặn 409 LESSON_HAS_OPEN_REVISION
            $directPut = $this->request('PUT', "/api/cms/lessons/{$lessonId}", body: [
                'id' => $lessonId,
                'title' => 'Thử ghi đè trực tiếp',
                'content' => 'Nội dung ghi đè',
                'chapterId' => 'TOAN_KSHS',
                'subjectId' => 'TOAN',
                'status' => 'published',
                'accessTier' => 'free',
                'expectedVersion' => 1,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(409, $directPut['status'], $directPut['rawBody']);
            self::assertSame('LESSON_HAS_OPEN_REVISION', $directPut['body']['code']);

            // 2. Ghi đè tài nguyên trực tiếp PUT /api/cms/lessons/{id}/assets phải bị chặn 409
            $directAssets = $this->request('PUT', "/api/cms/lessons/{$lessonId}/assets", body: [
                'items' => [],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(409, $directAssets['status'], $directAssets['rawBody']);
            self::assertSame('LESSON_HAS_OPEN_REVISION', $directAssets['body']['code']);

            // 3. Ghi đè key-points trực tiếp phải bị chặn 409
            $directKp = $this->request('PUT', "/api/curriculum/admin/lessons/{$lessonId}/key-points", body: [
                'items' => [['title' => 'Mục 1', 'content' => 'Nội dung 1']],
                'expectedVersion' => 1,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(409, $directKp['status'], $directKp['rawBody']);
            self::assertSame('LESSON_HAS_OPEN_REVISION', $directKp['body']['code']);

            // 4. Ẩn bài giảng khi còn bản nháp đang mở phải bị chặn 409
            $directDelete = $this->request('DELETE', "/api/cms/lessons/{$lessonId}", cookies: $this->qtnd['cookies']);
            self::assertSame(409, $directDelete['status'], $directDelete['rawBody']);
            self::assertSame('LESSON_HAS_OPEN_REVISION', $directDelete['body']['code']);

            // 5. Phiên bản gốc không bị nhảy -> publish bản nháp thành công mượt mà!
            $ver = (int) $this->pdo->query("SELECT phien_ban FROM bai_giang WHERE ma_bai_giang = '{$lessonId}'")->fetchColumn();
            self::assertSame(1, $ver);

            $pub = $this->request('POST', "/api/cms/lessons/{$lessonId}/revisions/publish", body: [
                'draftId' => $draftId,
                'expectedVersion' => 1,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $pub['status'], $pub['rawBody']);
            self::assertSame(2, $pub['body']['publishedVersion']);
        } finally {
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
            $this->pdo->prepare('DELETE FROM cms_lesson_revisions WHERE lesson_id = :id')->execute([':id' => $lessonId]);
            $this->pdo->prepare("DELETE FROM cms_documents WHERE kind = 'lessons' AND content_id = :id")->execute([':id' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lessonId]);
        }
    }

    public function testLegacyCmsValidationAndPublishedExamQuestionProtection(): void
    {
        $suffix = bin2hex(random_bytes(4));
        $ragId = "RAG_BAD_{$suffix}";
        $examId = "DE_BAD_{$suffix}";
        $lessonId = "BG_BAD_{$suffix}";
        $pubExamId = "DE_PUB_{$suffix}";
        $qId = "CH_PUB_{$suffix}";

        try {
            // 1. Mã môn không tồn tại -> 400 (không fallback sang TOAN)
            $badRag = $this->request('PUT', "/api/cms/rag/{$ragId}", body: [
                'id' => $ragId,
                'title' => 'Tài liệu sai mã môn',
                'subjectId' => 'MON_KHONG_TON_TAI',
                'content' => 'Nội dung test',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(400, $badRag['status'], $badRag['rawBody']);

            $badExam = $this->request('PUT', "/api/cms/exams/{$examId}", body: [
                'id' => $examId,
                'title' => 'Đề sai mã môn',
                'subjectId' => 'MON_KHONG_TON_TAI',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(400, $badExam['status'], $badExam['rawBody']);

            // 2. Mã chủ đề không tồn tại -> 400 (không fallback sang TOAN_KSHS)
            $badLesson = $this->request('PUT', "/api/cms/lessons/{$lessonId}", body: [
                'id' => $lessonId,
                'title' => 'Bài sai chủ đề',
                'content' => 'Nội dung test',
                'chapterId' => 'CHU_DE_KHONG_TON_TAI',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(400, $badLesson['status'], $badLesson['rawBody']);

            // 3. PUT /api/cms/questions/{id} legacy bị từ chối rõ ràng
            $legacyQPut = $this->request('PUT', "/api/cms/questions/{$qId}", body: [
                'id' => $qId,
                'content' => 'Thử ghi legacy',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(400, $legacyQPut['status']);
            self::assertSame('LEGACY_ENDPOINT_DEPRECATED', $legacyQPut['body']['code']);

            // 4. DELETE /api/cms/questions/{id} đang nằm trong đề published bị chặn 409
            $this->pdo->prepare(
                "INSERT INTO cau_hoi (ma_cau_hoi, ma_chu_de, dinh_dang_cau, muc_do, noi_dung, du_lieu_cau_hoi, dap_an_dung, loi_giai, trang_thai, da_duyet, muc_truy_cap)
                 VALUES (:id, 'TOAN_KSHS', 'nhieu_lua_chon', 'biet', 'Câu thuộc đề đã xuất bản', '{\"options\":[\"A\",\"B\",\"C\",\"D\"]}'::jsonb, '{\"index\":0}'::jsonb, 'Lời giải chuẩn', 'published', true, 'free')"
            )->execute([':id' => $qId]);
            $this->pdo->prepare(
                "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, ten_de, loai_de, thoi_gian_phut, trang_thai, muc_truy_cap)
                 VALUES (:id, 'TOAN', 'Đề đã xuất bản P1', 'Đề đã xuất bản P1', 'thi_thu', 50, 'published', 'free')"
            )->execute([':id' => $pubExamId]);
            $this->pdo->prepare(
                "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da)
                 VALUES (:de, :q, 'phan_I', 1, 0.25)"
            )->execute([':de' => $pubExamId, ':q' => $qId]);

            $delInUse = $this->request('DELETE', "/api/cms/questions/{$qId}", cookies: $this->qtnd['cookies']);
            self::assertSame(409, $delInUse['status'], $delInUse['rawBody']);
            self::assertSame('QUESTION_IN_PUBLISHED_EXAM', $delInUse['body']['code']);
        } finally {
            $this->pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de = :de')->execute([':de' => $pubExamId]);
            $this->pdo->prepare('DELETE FROM de_thi WHERE ma_de = :de')->execute([':de' => $pubExamId]);
            $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :q')->execute([':q' => $qId]);
        }
    }

    public function testLessonRagSyncInvalidatesSemanticCacheOnArchive(): void
    {
        $lessonId = 'BG_P1_CACHE_' . bin2hex(random_bytes(4));
        $ragId = LessonRagSyncService::ragDocumentIdForLesson($lessonId);
        $queryHash = 'p1_cache_hash_' . bin2hex(random_bytes(6));

        try {
            $create = $this->request('PUT', "/api/cms/lessons/{$lessonId}", body: [
                'id' => $lessonId,
                'title' => 'Bài giảng test xóa AI cache',
                'content' => 'Nội dung bài giảng đồng bộ sang RAG.',
                'chapterId' => 'TOAN_KSHS',
                'subjectId' => 'TOAN',
                'status' => 'published',
                'accessTier' => 'free',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $create['status'], $create['rawBody']);

            // Cấy 1 dòng rag_semantic_cache tham chiếu provenance tới $ragId
            $this->pdo->prepare(
                "INSERT INTO rag_semantic_cache (
                   query_hash, normalized_query, embedding_model, answer, provenance_json, expires_at
                 )
                 VALUES (:qh, 'cau hoi test cache', 'text-embedding-004', 'Tra loi cu', CAST(:prov AS jsonb), NOW() + INTERVAL '2 hours')"
            )->execute([
                ':qh' => $queryHash,
                ':prov' => json_encode([['ma_tai_lieu' => $ragId]]),
            ]);

            $beforeCount = (int) $this->pdo->query("SELECT COUNT(*)::int FROM rag_semantic_cache WHERE query_hash = '{$queryHash}'")->fetchColumn();
            self::assertSame(1, $beforeCount);

            // Ẩn bài giảng -> LessonRagSyncService thu hồi RAG & xóa luôn semantic cache liên quan
            $del = $this->request('DELETE', "/api/cms/lessons/{$lessonId}", cookies: $this->qtnd['cookies']);
            self::assertSame(200, $del['status'], $del['rawBody']);

            $afterCount = (int) $this->pdo->query("SELECT COUNT(*)::int FROM rag_semantic_cache WHERE query_hash = '{$queryHash}'")->fetchColumn();
            self::assertSame(0, $afterCount, 'Semantic cache phải bị xóa khi bài giảng nguồn bị ẩn/cập nhật');
        } finally {
            $this->pdo->prepare('DELETE FROM rag_semantic_cache WHERE query_hash = :qh')->execute([':qh' => $queryHash]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
            $this->pdo->prepare("DELETE FROM cms_documents WHERE kind = 'lessons' AND content_id = :id")->execute([':id' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lessonId]);
        }
    }

    public function testCurriculumPostgresPersistenceOptimisticLockAuditAndHardDeleteRestrict(): void
    {
        $suffix = bin2hex(random_bytes(4));
        $lessonId = "BG_P1_CUR_{$suffix}";
        $ragId = LessonRagSyncService::ragDocumentIdForLesson($lessonId);
        $questionId = "Q_P1_CUR_{$suffix}";
        $commentId = '';

        try {
            $create = $this->request('PUT', "/api/cms/lessons/{$lessonId}", body: [
                'id' => $lessonId,
                'title' => 'Bài giảng test Curriculum PG',
                'content' => 'Nội dung bài giảng test PG.',
                'chapterId' => 'TOAN_KSHS',
                'subjectId' => 'TOAN',
                'status' => 'published',
                'accessTier' => 'free',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $create['status'], $create['rawBody']);

            // 1. Key-points lưu PostgreSQL với expectedVersion + audit_logs
            $saveKp = $this->request('PUT', "/api/curriculum/admin/lessons/{$lessonId}/key-points", body: [
                'items' => [
                    ['title' => 'Định lý 1', 'content' => 'Hàm đồng biến khi đạo hàm dương.', 'category' => 'khai_niem'],
                ],
                'expectedVersion' => 1,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $saveKp['status'], $saveKp['rawBody']);
            self::assertSame(2, $saveKp['body']['version']);

            // Gửi lại expectedVersion cũ -> 409 LESSON_VERSION_CONFLICT
            $staleKp = $this->request('PUT', "/api/curriculum/admin/lessons/{$lessonId}/key-points", body: [
                'items' => [['title' => 'Định lý cũ', 'content' => 'Bị chặn']],
                'expectedVersion' => 1,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(409, $staleKp['status']);
            self::assertSame('LESSON_VERSION_CONFLICT', $staleKp['body']['code']);

            // Học sinh đọc key-points trực tiếp từ PostgreSQL
            $studentKp = $this->request('GET', "/api/curriculum/lessons/{$lessonId}/key-points", cookies: $this->student['cookies']);
            self::assertSame(200, $studentKp['status']);
            self::assertCount(1, $studentKp['body']['items']);
            self::assertSame('Định lý 1', $studentKp['body']['items'][0]['title']);

            // 2. Comments lưu PostgreSQL (`bai_giang_binh_luan`) + xóa mềm & ghi audit log
            $addCmt = $this->request('POST', "/api/curriculum/lessons/{$lessonId}/comments", body: [
                'content' => 'Bình luận kiểm thử lưu PostgreSQL',
            ], cookies: $this->student['cookies']);
            self::assertSame(201, $addCmt['status'], $addCmt['rawBody']);
            $commentId = (string) $addCmt['body']['comment']['id'];

            $listCmt = $this->request('GET', "/api/curriculum/lessons/{$lessonId}/comments", cookies: $this->student['cookies']);
            self::assertSame(200, $listCmt['status']);
            self::assertCount(1, $listCmt['body']['items']);
            self::assertSame($commentId, $listCmt['body']['items'][0]['id']);

            $delCmt = $this->request('DELETE', "/api/curriculum/admin/lessons/{$lessonId}/comments/{$commentId}", cookies: $this->qtnd['cookies']);
            self::assertSame(200, $delCmt['status']);
            $listCmtAfter = $this->request('GET', "/api/curriculum/lessons/{$lessonId}/comments", cookies: $this->student['cookies']);
            self::assertCount(0, $listCmtAfter['body']['items']);

            // 3. Questions lưu PostgreSQL (`bai_giang_cau_hoi`) + expectedVersion + đọc phía Học sinh
            $saveQ = $this->request('POST', '/api/curriculum/admin/questions', body: [
                'id' => $questionId,
                'subjectId' => 'toan',
                'chapterId' => 'TOAN_KSHS',
                'lessonId' => $lessonId,
                'type' => 'choice',
                'content' => 'Câu hỏi bài giảng lưu PG',
                'options' => ['A', 'B', 'C', 'D'],
                'correctOptionIndex' => 0,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(201, $saveQ['status'], $saveQ['rawBody']);
            self::assertSame(1, $saveQ['body']['version']);

            $staleQ = $this->request('POST', '/api/curriculum/admin/questions', body: [
                'id' => $questionId,
                'subjectId' => 'toan',
                'chapterId' => 'TOAN_KSHS',
                'lessonId' => $lessonId,
                'type' => 'choice',
                'content' => 'Bị chặn version',
                'options' => ['A', 'B', 'C', 'D'],
                'expectedVersion' => 99,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(409, $staleQ['status']);
            self::assertSame('QUESTION_VERSION_CONFLICT', $staleQ['body']['code']);

            $studentQs = $this->request('GET', "/api/curriculum/lessons/{$lessonId}/questions", cookies: $this->student['cookies']);
            self::assertSame(200, $studentQs['status']);
            self::assertSame(1, $studentQs['body']['total']);
            self::assertSame($questionId, $studentQs['body']['items'][0]['id']);

            // 4. Bảo vệ xóa cứng (ON DELETE RESTRICT): không được cascade xóa mất tiến độ học sinh
            $this->pdo->prepare(
                "INSERT INTO tien_do_bai_giang (ma_tien_do, ma_tai_khoan, ma_bai_giang, tien_do_doc, da_hoan_thanh)
                 VALUES (:tid, :uid, :lid, 100, true)"
            )->execute([':tid' => 'TD_' . $suffix, ':uid' => $this->student['accountId'], ':lid' => $lessonId]);

            $blockedByFk = false;
            try {
                $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :lid')->execute([':lid' => $lessonId]);
            } catch (PDOException $e) {
                $blockedByFk = ($e->getCode() === '23503');
            }
            self::assertTrue($blockedByFk, 'PostgreSQL phải chặn xóa cứng bài giảng đã có tiến độ học sinh bằng ON DELETE RESTRICT (SQLSTATE 23503)');

            $progressStillExists = (int) $this->pdo->query("SELECT COUNT(*)::int FROM tien_do_bai_giang WHERE ma_bai_giang = '{$lessonId}'")->fetchColumn();
            self::assertSame(1, $progressStillExists);
        } finally {
            $this->pdo->prepare('DELETE FROM tien_do_bai_giang WHERE ma_bai_giang = :lid')->execute([':lid' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang_binh_luan WHERE ma_bai_giang = :lid')->execute([':lid' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang_cau_hoi WHERE id = :qid')->execute([':qid' => $questionId]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
            $this->pdo->prepare("DELETE FROM cms_documents WHERE kind = 'lessons' AND content_id = :id")->execute([':id' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :lid')->execute([':lid' => $lessonId]);
        }
    }
}
