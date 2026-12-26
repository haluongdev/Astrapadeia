<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class Phase3ExamComposerAndObservabilityRbacTest extends TestCaseHelper
{
    private PDO $pdo;
    private array $student;
    private array $qtnd;
    private array $qtv;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Học Sinh Thi P3']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Đề Thi P3']);
        $this->qtv = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'QTV Hệ Thống P3']);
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

    public function testExamComposerSevenConfigFieldsDraftLockAndStudentQuestionShuffle(): void
    {
        $sfx = strtoupper(bin2hex(random_bytes(3)));
        $examId = "DE_P3_{$sfx}";
        $bankId = '';
        $qIds = [];
        $attemptId = '';

        try {
            // Tạo ngân hàng & 4 câu trắc nghiệm đã xuất bản để test swap, add, remove, reorder và shuffle
            $bankRes = $this->request('POST', '/api/cms/qtnd/banks', body: [
                'title' => "Bank Composer P3 {$sfx}",
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'status' => 'active',
                'tier' => 'free',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $bankRes['status'], $bankRes['rawBody']);
            $bankId = (string) $bankRes['body']['item']['ma_ngan_hang'];

            for ($i = 1; $i <= 4; $i++) {
                $qRes = $this->request('POST', '/api/cms/qtnd/questions', body: [
                    'bankId' => $bankId,
                    'topicId' => 'TOAN_KSHS',
                    'content' => "Câu hỏi Composer P3 #{$i} ({$sfx})",
                    'format' => 'nhieu_lua_chon',
                    'level' => 'biet',
                    'tier' => 'free',
                    'status' => 'published',
                    'options' => ['PA1', 'PA2', 'PA3', 'PA4'],
                    'answer' => ($i - 1) % 4,
                    'explanation' => "Lời giải câu #{$i}",
                ], cookies: $this->qtnd['cookies']);
                self::assertSame(200, $qRes['status'], $qRes['rawBody']);
                $qIds[] = (string) $qRes['body']['item']['ma_cau_hoi'];
            }

            // Tạo đề thi nháp ban đầu gồm Q1, Q2
            $insExam = $this->pdo->prepare(
                "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, ten_de, loai_de, thoi_gian_phut, trang_thai, muc_truy_cap, thang_diem, nguong_dat, phien_ban)
                 VALUES (:id, 'TOAN', :title, :title, 'luyen_de', 45, 'draft', 'free', 10.00, 5.00, 1)"
            );
            $insExam->execute([':id' => $examId, ':title' => "Đề P3 Composer {$sfx}"]);

            $insSlot = $this->pdo->prepare(
                "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da, phien_ban_cau_hoi)
                 VALUES (:de, :q, 'phan_I', :ord, 2.50, 1)"
            );
            $insSlot->execute([':de' => $examId, ':q' => $qIds[0], ':ord' => 1]);
            $insSlot->execute([':de' => $examId, ':q' => $qIds[1], ':ord' => 2]);

            // 1. Validate dong_luc <= mo_luc bị chặn 400 INVALID_EXAM_WINDOW
            $badWindow = $this->request('PATCH', "/api/cms/qtnd/exams/{$examId}", body: [
                'expectedVersion' => 1,
                'openAt' => '2026-12-30T10:00:00Z',
                'closeAt' => '2026-12-29T10:00:00Z',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(400, $badWindow['status'], $badWindow['rawBody']);
            self::assertSame('INVALID_EXAM_WINDOW', $badWindow['body']['code'] ?? null);

            // 2. Cập nhật đầy đủ 7 cấu hình ca thi
            $openAt = gmdate('c', time() - 3600);
            $closeAt = gmdate('c', time() + 86400);
            $updMeta = $this->request('PATCH', "/api/cms/qtnd/exams/{$examId}", body: [
                'expectedVersion' => 1,
                'year' => 2026,
                'maxAttempts' => 3,
                'openAt' => $openAt,
                'closeAt' => $closeAt,
                'shuffleQuestions' => true,
                'shuffleOptions' => true,
                'showAnswersPolicy' => 'sau_khi_nop',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $updMeta['status'], $updMeta['rawBody']);
            $item = $updMeta['body']['item'];
            self::assertSame(2026, $item['nam']);
            self::assertSame(3, $item['so_lan_lam_toi_da']);
            self::assertTrue((bool) $item['xao_tron_cau']);
            self::assertTrue((bool) $item['xao_tron_phuong_an']);
            self::assertSame('sau_khi_nop', $item['hien_dap_an']);
            $ver = (int) $item['phien_ban'];

            // 3. Lấy gợi ý câu tương đương cho Q1 (Q3, Q4 chưa nằm trong đề phải xuất hiện)
            $candRes = $this->request('GET', "/api/cms/qtnd/exams/{$examId}/replacement-candidates?questionId={$qIds[0]}", cookies: $this->qtnd['cookies']);
            self::assertSame(200, $candRes['status'], $candRes['rawBody']);
            $candIds = array_column($candRes['body']['items'] ?? [], 'ma_cau_hoi');
            self::assertContains($qIds[2], $candIds);
            self::assertNotContains($qIds[0], $candIds);

            // 4. Hoán đổi 1-1 Q1 -> Q3 trên đề nháp
            $swapRes = $this->request('POST', "/api/cms/qtnd/exams/{$examId}/questions/{$qIds[0]}/swap", body: [
                'replacementQuestionId' => $qIds[2],
                'expectedVersion' => $ver,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $swapRes['status'], $swapRes['rawBody']);
            $ver = (int) $swapRes['body']['item']['phien_ban'];
            $afterSwapIds = array_column($swapRes['body']['questions'] ?? [], 'ma_cau_hoi');
            self::assertSame([$qIds[2], $qIds[1]], $afterSwapIds);

            // 5. Thêm Q1, Q4 và sắp xếp lại thứ tự (validate diem_toi_da > 0 bị chặn khi <= 0)
            $badPts = $this->request('PUT', "/api/cms/qtnd/exams/{$examId}/questions", body: [
                'expectedVersion' => $ver,
                'items' => [
                    ['ma_cau_hoi' => $qIds[0], 'phan_thi' => 'phan_I', 'diem_toi_da' => 0],
                ],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(400, $badPts['status'], $badPts['rawBody']);

            $updateList = $this->request('PUT', "/api/cms/qtnd/exams/{$examId}/questions", body: [
                'expectedVersion' => $ver,
                'items' => [
                    ['ma_cau_hoi' => $qIds[3], 'phan_thi' => 'phan_I', 'diem_toi_da' => 2.5],
                    ['ma_cau_hoi' => $qIds[2], 'phan_thi' => 'phan_I', 'diem_toi_da' => 2.5],
                    ['ma_cau_hoi' => $qIds[1], 'phan_thi' => 'phan_I', 'diem_toi_da' => 2.5],
                    ['ma_cau_hoi' => $qIds[0], 'phan_thi' => 'phan_I', 'diem_toi_da' => 2.5],
                ],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $updateList['status'], $updateList['rawBody']);
            $ver = (int) $updateList['body']['item']['phien_ban'];
            self::assertSame([$qIds[3], $qIds[2], $qIds[1], $qIds[0]], array_column($updateList['body']['questions'], 'ma_cau_hoi'));

            // 6. Xuất bản đề -> mọi thao tác sửa cấu trúc câu hỏi phải bị khóa 409 EXAM_LOCKED
            $pubRes = $this->request('PATCH', "/api/cms/qtnd/exams/{$examId}/status", body: [
                'status' => 'published',
                'expectedVersion' => $ver,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $pubRes['status'], $pubRes['rawBody']);
            $ver = (int) $pubRes['body']['item']['phien_ban'];

            $lockedSwap = $this->request('POST', "/api/cms/qtnd/exams/{$examId}/questions/{$qIds[3]}/swap", body: [
                'replacementQuestionId' => $qIds[0],
                'expectedVersion' => $ver,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(409, $lockedSwap['status'], $lockedSwap['rawBody']);
            self::assertSame('EXAM_LOCKED', $lockedSwap['body']['code'] ?? null);

            $lockedPut = $this->request('PUT', "/api/cms/qtnd/exams/{$examId}/questions", body: [
                'expectedVersion' => $ver,
                'items' => [
                    ['ma_cau_hoi' => $qIds[3], 'phan_thi' => 'phan_I', 'diem_toi_da' => 10.0],
                ],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(409, $lockedPut['status'], $lockedPut['rawBody']);
            self::assertSame('EXAM_LOCKED', $lockedPut['body']['code'] ?? null);

            // 7. Học sinh bắt đầu làm bài -> kiểm tra xao_tron_cau tất định & bảo toàn thứ tự khi recover + chấm đúng 10/10
            $startRes = $this->request('POST', "/api/exams/{$examId}/start", cookies: $this->student['cookies']);
            self::assertContains($startRes['status'], [200, 201], $startRes['rawBody']);
            $attemptId = (string) ($startRes['body']['attemptId'] ?? '');
            self::assertNotEmpty($attemptId);
            $startedOrder = array_column($startRes['body']['questions'] ?? [], 'ma_cau_hoi');
            self::assertCount(4, $startedOrder);

            $recoverRes = $this->request('POST', "/api/exams/{$examId}/start", cookies: $this->student['cookies']);
            self::assertContains($recoverRes['status'], [200, 201], $recoverRes['rawBody']);
            self::assertTrue((bool) ($recoverRes['body']['recovered'] ?? false));
            self::assertSame($startedOrder, array_column($recoverRes['body']['questions'] ?? [], 'ma_cau_hoi'));

            // Nộp bài với chỉ số đáp án gốc của từng câu -> đạt tuyệt đối 10.00 điểm và trả cờ shuffleOptions=true
            $answers = [];
            foreach ($qIds as $idx => $qid) {
                $answers[$qid] = ['selectedOptionIndex' => $idx % 4];
            }
            $submitRes = $this->request('POST', "/api/exams/attempts/{$attemptId}/submit", body: [
                'answers' => $answers,
            ], cookies: $this->student['cookies']);
            self::assertSame(200, $submitRes['status'], $submitRes['rawBody']);
            self::assertEquals(10.0, (float) ($submitRes['body']['score'] ?? 0));
            self::assertTrue((bool) ($submitRes['body']['shuffleOptions'] ?? false));
            self::assertSame($startedOrder, array_column($submitRes['body']['items'] ?? [], 'questionId'));
        } finally {
            $this->pdo->prepare('DELETE FROM hoat_dong_hoc_tap WHERE ma_bai_lam IN (SELECT ma_bai_lam FROM bai_lam WHERE ma_de = :id)')->execute([':id' => $examId]);
            $this->pdo->prepare('DELETE FROM cau_tra_loi WHERE ma_bai_lam IN (SELECT ma_bai_lam FROM bai_lam WHERE ma_de = :id)')->execute([':id' => $examId]);
            $this->pdo->prepare('DELETE FROM bai_lam WHERE ma_de = :id')->execute([':id' => $examId]);
            $this->pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de = :id')->execute([':id' => $examId]);
            $this->pdo->prepare('DELETE FROM de_thi WHERE ma_de = :id')->execute([':id' => $examId]);
            foreach ($qIds as $qid) {
                $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $qid]);
            }
            if ($bankId !== '') {
                $this->pdo->prepare('DELETE FROM ngan_hang_cau_hoi WHERE ma_ngan_hang = :id')->execute([':id' => $bankId]);
            }
        }
    }

    public function testQtndCanReadAiObservabilityDiagnosticsButCannotMutateQtvSystemControls(): void
    {
        // QTND có quyền cms.rag -> đọc được summary, logs, rag-health (200)
        $summary = $this->request('GET', '/api/ai/observability/summary?days=7', cookies: $this->qtnd['cookies']);
        self::assertSame(200, $summary['status'], $summary['rawBody']);

        $logs = $this->request('GET', '/api/ai/observability/logs?days=7&limit=5', cookies: $this->qtnd['cookies']);
        self::assertSame(200, $logs['status'], $logs['rawBody']);

        $health = $this->request('GET', '/api/ai/observability/rag-health', cookies: $this->qtnd['cookies']);
        self::assertSame(200, $health['status'], $health['rawBody']);

        // Nhưng QTND KHÔNG được phép thực hiện thao tác vận hành hệ thống của QTV (system.config -> 403)
        $clearCache = $this->request('POST', '/api/ai/observability/cache/clear', body: [
            'scope' => 'mismatched_model',
        ], cookies: $this->qtnd['cookies']);
        self::assertSame(403, $clearCache['status'], $clearCache['rawBody']);

        $triggerReindex = $this->request('POST', '/api/ai/observability/reindex', body: [
            'mode' => 'mismatched_only',
        ], cookies: $this->qtnd['cookies']);
        self::assertSame(403, $triggerReindex['status'], $triggerReindex['rawBody']);
    }
}
