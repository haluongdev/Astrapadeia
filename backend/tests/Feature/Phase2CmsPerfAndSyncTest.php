<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use PDO;
use Scholyx\Modules\Cms\Services\QuestionBankService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class Phase2CmsPerfAndSyncTest extends TestCaseHelper
{
    private PDO $pdo;
    private array $student;
    private array $qtnd;
    private array $qtv;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Học Sinh Test P2']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'Biên Tập Viên P2']);
        $this->qtv = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'Quản Trị Viên P2']);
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

    public function testQuestionContentHashUtf8VietnameseDuplicateAndBulkImport(): void
    {
        $suffix = bin2hex(random_bytes(4));
        $bankId = '';
        $createdQuestionIds = [];

        try {
            $bankRes = $this->request('POST', '/api/cms/qtnd/banks', body: [
                'title' => "Ngân hàng test P2 {$suffix}",
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'status' => 'active',
                'tier' => 'free',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $bankRes['status'], $bankRes['rawBody']);
            $bankId = (string) $bankRes['body']['item']['ma_ngan_hang'];

            $stemUpper = "Đồ thị hàm số bậc ba   có bao nhiêu cực trị ({$suffix})?";
            $stemLower = "đồ thị hàm số bậc ba có bao nhiêu cực trị ({$suffix})?";

            $createQ = $this->request('POST', '/api/cms/qtnd/questions', body: [
                'bankId' => $bankId,
                'topicId' => 'TOAN_KSHS',
                'content' => $stemUpper,
                'format' => 'nhieu_lua_chon',
                'level' => 'biet',
                'tier' => 'free',
                'status' => 'draft',
                'options' => ['0 hoặc 2', '1', '3', '4'],
                'answer' => 0,
                'explanation' => 'Hàm bậc ba có 0 hoặc 2 điểm cực trị.',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $createQ['status'], $createQ['rawBody']);
            $q1Id = (string) $createQ['body']['item']['ma_cau_hoi'];
            $createdQuestionIds[] = $q1Id;

            $storedHash = (string) $this->pdo->query("SELECT content_hash FROM cau_hoi WHERE ma_cau_hoi = '{$q1Id}'")->fetchColumn();
            self::assertSame(QuestionBankService::contentHash($stemUpper), $storedHash);
            self::assertSame(QuestionBankService::contentHash($stemLower), $storedHash);

            // Tạo câu trùng lặp chữ thường tiếng Việt có dấu + khoảng trắng khác -> 409 DUPLICATE_QUESTION qua chỉ mục content_hash
            $dupQ = $this->request('POST', '/api/cms/qtnd/questions', body: [
                'bankId' => $bankId,
                'topicId' => 'TOAN_KSHS',
                'content' => $stemLower,
                'format' => 'nhieu_lua_chon',
                'level' => 'hieu',
                'tier' => 'free',
                'status' => 'draft',
                'options' => ['0 hoặc 2', '1', '3', '4'],
                'answer' => 0,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(409, $dupQ['status'], $dupQ['rawBody']);
            self::assertSame('DUPLICATE_QUESTION', $dupQ['body']['code'] ?? null);

            // Bulk import hỗn hợp (1 mới, 1 trùng tiếng Việt UTF-8, 1 lỗi không hợp lệ) với allowPartial=true
            $importRes = $this->request('POST', '/api/cms/qtnd/questions/import', body: [
                'allowPartial' => true,
                'rows' => [
                    [
                        'bankId' => $bankId,
                        'topicId' => 'TOAN_KSHS',
                        'content' => "Đạo hàm của hàm đa thức bậc 4 ({$suffix})",
                        'format' => 'nhieu_lua_chon',
                        'level' => 'biet',
                        'tier' => 'free',
                        'options' => ['Bậc 3', 'Bậc 2', 'Bậc 1', 'Hằng số'],
                        'answer' => 0,
                    ],
                    [
                        'bankId' => $bankId,
                        'topicId' => 'TOAN_KSHS',
                        'content' => $stemLower,
                        'format' => 'nhieu_lua_chon',
                        'level' => 'biet',
                        'tier' => 'free',
                        'options' => ['0 hoặc 2', '1', '3', '4'],
                        'answer' => 0,
                    ],
                    [
                        'bankId' => 'BANK_KHONG_TON_TAI',
                        'topicId' => 'TOAN_KSHS',
                        'content' => "Câu lỗi ngân hàng ({$suffix})",
                        'format' => 'nhieu_lua_chon',
                        'level' => 'biet',
                        'tier' => 'free',
                        'options' => ['A', 'B', 'C', 'D'],
                        'answer' => 0,
                    ],
                ],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $importRes['status'], $importRes['rawBody']);
            self::assertSame(1, $importRes['body']['importedCount']);
            self::assertSame(1, $importRes['body']['duplicateCount']);
            self::assertSame(1, $importRes['body']['invalidCount']);

            $importedId = (string) ($importRes['body']['items'][0]['id'] ?? '');
            self::assertNotSame('', $importedId);
            $createdQuestionIds[] = $importedId;

            $impHash = (string) $this->pdo->query("SELECT content_hash FROM cau_hoi WHERE ma_cau_hoi = '{$importedId}'")->fetchColumn();
            self::assertSame(QuestionBankService::contentHash("Đạo hàm của hàm đa thức bậc 4 ({$suffix})"), $impHash);
        } finally {
            foreach ($createdQuestionIds as $qid) {
                $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $qid]);
            }
            if ($bankId !== '') {
                $this->pdo->prepare('DELETE FROM ngan_hang_cau_hoi WHERE ma_ngan_hang = :id')->execute([':id' => $bankId]);
            }
        }
    }

    public function testGradingAttemptAnswersInspectorAndReviewerNameInHistory(): void
    {
        $suffix = bin2hex(random_bytes(4));
        $examId = "DE_P2_GR_{$suffix}";
        $qId = "CH_P2_GR_{$suffix}";
        $attemptId = "BL_P2_GR_{$suffix}";

        try {
            $this->pdo->prepare(
                "INSERT INTO cau_hoi (ma_cau_hoi, ma_chu_de, dinh_dang_cau, muc_do, noi_dung, du_lieu_cau_hoi, dap_an_dung, loi_giai, trang_thai, da_duyet, muc_truy_cap, content_hash)
                 VALUES (:id, 'TOAN_KSHS', 'nhieu_lua_chon', 'biet', 'Câu kiểm tra inspector P2', '{\"options\":[\"A\",\"B\",\"C\",\"D\"]}'::jsonb, '{\"index\":0}'::jsonb, 'Lời giải P2', 'published', true, 'free', :h)"
            )->execute([':id' => $qId, ':h' => QuestionBankService::contentHash('Câu kiểm tra inspector P2')]);

            $this->pdo->prepare(
                "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, ten_de, loai_de, thoi_gian_phut, thang_diem, trang_thai, muc_truy_cap)
                 VALUES (:id, 'TOAN', 'Đề test Inspector P2', 'Đề test Inspector P2', 'thi_thu', 50, 10.00, 'published', 'free')"
            )->execute([':id' => $examId]);

            $this->pdo->prepare(
                "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da)
                 VALUES (:de, :q, 'phan_I', 1, 0.25)"
            )->execute([':de' => $examId, ':q' => $qId]);

            $this->pdo->prepare(
                "INSERT INTO bai_lam (ma_bai_lam, ma_tai_khoan, ma_de, trang_thai, tong_diem, diem_tam_tinh, so_cau_dung, so_cau_sai, so_cau_bo_trong, thoi_gian_nop)
                 VALUES (:id, :uid, :de, 'da_cham', 0.00, 0.00, 0, 1, 0, NOW())"
            )->execute([':id' => $attemptId, ':uid' => $this->student['accountId'], ':de' => $examId]);

            $this->pdo->prepare(
                "INSERT INTO cau_tra_loi (ma_bai_lam, ma_cau_hoi, dap_an_da_luu, diem_dat, diem_toi_da)
                 VALUES (:bl, :q, '{\"selectedOptionIndex\":2}'::jsonb, 0.00, 0.25)"
            )->execute([':bl' => $attemptId, ':q' => $qId]);

            // Student & QTV bị chặn 403
            self::assertSame(403, $this->request('GET', "/api/grading/{$attemptId}/answers", cookies: $this->student['cookies'])['status']);
            self::assertSame(403, $this->request('GET', "/api/grading/{$attemptId}/answers", cookies: $this->qtv['cookies'])['status']);

            // QTND xem được toàn bộ tờ bài làm chi tiết
            $ansRes = $this->request('GET', "/api/grading/{$attemptId}/answers", cookies: $this->qtnd['cookies']);
            self::assertSame(200, $ansRes['status'], $ansRes['rawBody']);
            self::assertEquals(10.0, $ansRes['body']['attempt']['thang_diem']);
            self::assertCount(1, $ansRes['body']['items']);
            self::assertSame($qId, $ansRes['body']['items'][0]['ma_cau_hoi']);
            self::assertEquals(0.25, $ansRes['body']['items'][0]['diem_toi_da']);
            self::assertSame('Chọn đáp án C', $ansRes['body']['items'][0]['user_answer_summary']);

            // Chấm lại và xác minh lịch sử trả về họ tên người chấm (nguoi_thuc_hien_ten) thay vì UUID thô
            $regradeRes = $this->request('POST', "/api/grading/{$attemptId}/regrade", body: [
                'questionId' => $qId,
                'newScore' => 0.25,
                'reason' => 'Kiểm thử hiển thị tên người chấm P2',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $regradeRes['status'], $regradeRes['rawBody']);

            $histRes = $this->request('GET', "/api/grading/{$attemptId}/history", cookies: $this->qtnd['cookies']);
            self::assertSame(200, $histRes['status']);
            self::assertNotEmpty($histRes['body']['items']);
            self::assertSame('Biên Tập Viên P2', $histRes['body']['items'][0]['nguoi_thuc_hien_ten']);
        } finally {
            $this->pdo->prepare('DELETE FROM lich_su_cham_lai WHERE ma_bai_lam = :id')->execute([':id' => $attemptId]);
            $this->pdo->prepare('DELETE FROM so_cau_sai WHERE ma_tai_khoan = :uid')->execute([':uid' => $this->student['accountId']]);
            $this->pdo->prepare('DELETE FROM cau_tra_loi WHERE ma_bai_lam = :id')->execute([':id' => $attemptId]);
            $this->pdo->prepare('DELETE FROM bai_lam WHERE ma_bai_lam = :id')->execute([':id' => $attemptId]);
            $this->pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de = :de')->execute([':de' => $examId]);
            $this->pdo->prepare('DELETE FROM de_thi WHERE ma_de = :de')->execute([':de' => $examId]);
            $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :q')->execute([':q' => $qId]);
        }
    }

    public function testRagPaginationLeanPayloadDetailEndpointAuditAndExamRealTotal(): void
    {
        $suffix = bin2hex(random_bytes(4));
        $doc1 = "TL_P2_A_{$suffix}";
        $doc2 = "TL_P2_B_{$suffix}";
        $exam1 = "DE_P2_L1_{$suffix}";
        $exam2 = "DE_P2_L2_{$suffix}";
        $lessonId = "BG_P2_NM_{$suffix}";
        $ragLessonId = 'TL_BG_' . $lessonId;
        $longContent = str_repeat('Kiến thức giải tích đạo hàm khảo sát hàm số chuẩn GDPT 2018. ', 12);
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        $prevQueue = config('queue.default');
        config(['scholyx.legacy.AI_SERVICE_URL' => '', 'queue.default' => 'sync']);

        try {
            // 1. Tạo 2 tài liệu RAG dài + đổi trạng thái -> kiểm tra audit_logs + phân trang gọn + detail đầy đủ
            foreach ([$doc1, $doc2] as $did) {
                $save = $this->request('POST', '/api/ai/rag/documents', body: [
                    'id' => $did,
                    'title' => "Tài liệu P2 {$did}",
                    'subjectId' => 'TOAN',
                    'content' => $longContent,
                    'status' => 'draft',
                ], cookies: $this->qtnd['cookies']);
                self::assertSame(200, $save['status'], $save['rawBody']);
            }
            $stRes = $this->request('PATCH', "/api/ai/rag/documents/{$doc1}/status", body: [
                'status' => 'revoked',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $stRes['status'], $stRes['rawBody']);

            // Xác nhận audit_logs đã ghi CMS_RAG_DOCUMENT_SAVE và CMS_RAG_DOCUMENT_STATUS
            $saveAudit = (int) $this->pdo->query("SELECT COUNT(*)::int FROM audit_logs WHERE action = 'CMS_RAG_DOCUMENT_SAVE' AND target_id = '{$doc1}'")->fetchColumn();
            $stAudit = (int) $this->pdo->query("SELECT COUNT(*)::int FROM audit_logs WHERE action = 'CMS_RAG_DOCUMENT_STATUS' AND target_id = '{$doc1}'")->fetchColumn();
            self::assertGreaterThanOrEqual(1, $saveAudit);
            self::assertGreaterThanOrEqual(1, $stAudit);

            // Danh sách RAG phân trang limit=1, không nhồi full noi_dung
            $listRes = $this->request('GET', '/api/ai/rag/documents', query: [
                'page' => 1,
                'limit' => 1,
                'q' => "Tài liệu P2 TL_P2_",
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $listRes['status'], $listRes['rawBody']);
            self::assertCount(1, $listRes['body']['items']);
            self::assertGreaterThanOrEqual(2, $listRes['body']['total']);
            self::assertTrue($listRes['body']['hasMore']);
            self::assertArrayNotHasKey('noi_dung', $listRes['body']['items'][0]);
            self::assertGreaterThan(400, $listRes['body']['items'][0]['content_length']);
            self::assertLessThanOrEqual(300, mb_strlen((string) $listRes['body']['items'][0]['noi_dung_excerpt'], 'UTF-8'));

            // Chi tiết RAG trả đầy đủ noi_dung
            $detailRes = $this->request('GET', "/api/ai/rag/documents/{$doc1}", cookies: $this->qtnd['cookies']);
            self::assertSame(200, $detailRes['status'], $detailRes['rawBody']);
            self::assertSame($longContent, $detailRes['body']['document']['noi_dung']);

            // 2. Phân trang danh sách đề thi trả total thật (không phải count($items))
            foreach ([$exam1, $exam2] as $eid) {
                $this->pdo->prepare(
                    "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, ten_de, loai_de, thoi_gian_phut, trang_thai, muc_truy_cap)
                     VALUES (:id, 'TOAN', :title, :title, 'thi_thu', 50, 'draft', 'free')"
                )->execute([':id' => $eid, ':title' => "Đề P2 PageTest {$suffix} {$eid}"]);
            }
            $examList = $this->request('GET', '/api/cms/qtnd/exams', query: [
                'page' => 1,
                'limit' => 1,
                'q' => "Đề P2 PageTest {$suffix}",
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $examList['status'], $examList['rawBody']);
            self::assertCount(1, $examList['body']['items']);
            self::assertSame(2, $examList['body']['total']);
            self::assertTrue($examList['body']['hasMore']);

            // 3. Danh sách bài giảng trả updatedByName khớp tên biên tập viên thay vì UUID thô
            $putLesson = $this->request('PUT', "/api/cms/lessons/{$lessonId}", body: [
                'id' => $lessonId,
                'title' => "Bài giảng test tên người sửa {$suffix}",
                'content' => 'Nội dung bài giảng P2',
                'chapterId' => 'TOAN_KSHS',
                'subjectId' => 'TOAN',
                'status' => 'draft',
                'accessTier' => 'free',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $putLesson['status'], $putLesson['rawBody']);

            $lessonRes = $this->request('GET', "/api/cms/lessons/{$lessonId}", cookies: $this->qtnd['cookies']);
            self::assertSame(200, $lessonRes['status'], $lessonRes['rawBody']);
            self::assertSame('Biên Tập Viên P2', $lessonRes['body']['item']['payload']['updatedByName']);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl, 'queue.default' => $prevQueue]);
            foreach ([$doc1, $doc2, $ragLessonId] as $did) {
                $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id')->execute([':id' => $did]);
                $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')->execute([':id' => $did]);
            }
            $this->pdo->prepare('DELETE FROM de_thi WHERE ma_de IN (:e1, :e2)')->execute([':e1' => $exam1, ':e2' => $exam2]);
            $this->pdo->prepare("DELETE FROM cms_documents WHERE kind = 'lessons' AND content_id = :id")->execute([':id' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lessonId]);
        }
    }
}
