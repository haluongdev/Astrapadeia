<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Scholyx\Tests\TestCaseHelper;

final class MatrixExamAndAiRagContractTest extends TestCaseHelper
{
    private array $editor;
    private array $student;
    /** @var string[] */
    private array $createdBanks = [];
    /** @var string[] */
    private array $createdQuestions = [];
    /** @var string[] */
    private array $createdMatrices = [];
    /** @var string[] */
    private array $createdExams = [];
    /** @var string[] */
    private array $createdRagDocs = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->editor = $this->createAuthenticatedUser(['qtnd']);
        $this->student = $this->createAuthenticatedUser(['student']);
    }

    protected function tearDown(): void
    {
        $db = DB::connection('pgsql');
        if ($this->createdExams !== []) {
            $db->table('bai_lam')->whereIn('ma_de', $this->createdExams)->delete();
            $db->table('cau_hoi_trong_de')->whereIn('ma_de', $this->createdExams)->delete();
            $db->table('de_thi')->whereIn('ma_de', $this->createdExams)->delete();
        }
        if ($this->createdMatrices !== []) {
            $db->table('tieu_chi_ma_tran')->whereIn('ma_khuon', $this->createdMatrices)->delete();
            $db->table('khuon_mau_de')->whereIn('ma_khuon', $this->createdMatrices)->delete();
        }
        if ($this->createdQuestions !== []) {
            $db->table('cau_hoi')->whereIn('ma_cau_hoi', $this->createdQuestions)->delete();
        }
        if ($this->createdBanks !== []) {
            $db->table('cau_hoi')->whereIn('ma_ngan_hang', $this->createdBanks)->delete();
            $db->table('ngan_hang_cau_hoi')->whereIn('ma_ngan_hang', $this->createdBanks)->delete();
        }
        if ($this->createdRagDocs !== []) {
            $db->table('tai_lieu_tri_thuc_doan')->whereIn('ma_tai_lieu', $this->createdRagDocs)->delete();
            $db->table('tai_lieu_tri_thuc')->whereIn('ma_tai_lieu', $this->createdRagDocs)->delete();
        }
        $this->cleanupTestAccount($this->editor['accountId']);
        $this->cleanupTestAccount($this->student['accountId']);
        parent::tearDown();
    }

    public function testMatrixStrictScaleStatusAndExamLifecycleWithVipGuard(): void
    {
        $base = '/api/cms/qtnd';

        // 1. Seeded KHUNG_KHTN_2026 normalized to 10.00 (18/4/6 = 28 questions) if present
        $khtn = $this->request('GET', "{$base}/matrices/KHUNG_KHTN_2026", cookies: $this->editor['cookies']);
        if ($khtn['status'] === 200) {
            $sumCents = 0;
            $sumCount = 0;
            foreach ($khtn['body']['criteria'] as $c) {
                $sumCount += (int) $c['so_cau'];
                $sumCents += (int) round((float) $c['diem_moi_cau'] * 100) * (int) $c['so_cau'];
            }
            self::assertSame(1000, $sumCents, 'KHUNG_KHTN_2026 total score must equal 10.00');
            self::assertSame(28, $sumCount, 'KHUNG_KHTN_2026 total questions must equal 28 (18/4/6)');
        }

        // 2. Reject thi_thu matrix whose total != 10.00
        $badMatrix = $this->request('POST', "{$base}/matrices", body: [
            'title' => 'Bad Scale Matrix ' . Str::uuid(),
            'subjectId' => 'TOAN',
            'duration' => 90,
            'examType' => 'thi_thu',
            'passCents' => 500,
            'status' => 'active',
            'criteria' => [
                ['topicId' => 'TOAN_KSHS', 'format' => 'nhieu_lua_chon', 'level' => 'biet', 'count' => 2, 'pointCents' => 25],
            ],
        ], cookies: $this->editor['cookies']);
        self::assertSame(400, $badMatrix['status']);

        // 3. Create VIP bank + 2 published questions (Part III & Part I) to verify Part I -> Part III ordering & VIP guard
        $vipBankRes = $this->request('POST', "{$base}/banks", body: [
            'title' => 'VIP Exam Audit Bank ' . Str::uuid(),
            'subjectId' => 'TOAN',
            'topicId' => 'TOAN_KSHS',
            'tier' => 'vip',
            'status' => 'active',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $vipBankRes['status'], $vipBankRes['rawBody']);
        $vipBankId = (string) $vipBankRes['body']['item']['ma_ngan_hang'];
        $this->createdBanks[] = $vipBankId;

        $qPart1 = $this->request('POST', "{$base}/questions", body: [
            'bankId' => $vipBankId,
            'topicId' => 'TOAN_KSHS',
            'content' => 'VIP Part I Q ' . Str::uuid(),
            'format' => 'nhieu_lua_chon',
            'level' => 'biet',
            'options' => ['A1', 'B1', 'C1', 'D1'],
            'answer' => 1,
            'explanation' => 'Lời giải Phần I.',
            'tier' => 'vip',
            'status' => 'published',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $qPart1['status'], $qPart1['rawBody']);
        $this->createdQuestions[] = (string) $qPart1['body']['item']['ma_cau_hoi'];

        $qPart3 = $this->request('POST', "{$base}/questions", body: [
            'bankId' => $vipBankId,
            'topicId' => 'TOAN_KSHS',
            'content' => 'VIP Part III Q ' . Str::uuid(),
            'format' => 'tra_loi_ngan',
            'level' => 'van_dung',
            'answer' => '15',
            'explanation' => 'Lời giải Phần III.',
            'tier' => 'vip',
            'status' => 'published',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $qPart3['status'], $qPart3['rawBody']);
        $this->createdQuestions[] = (string) $qPart3['body']['item']['ma_cau_hoi'];

        // 4. Create valid 10.00 matrix putting Part III criterion FIRST in array to verify generated order is Part I -> Part III
        $matRes = $this->request('POST', "{$base}/matrices", body: [
            'title' => 'VIP Strict Matrix ' . Str::uuid(),
            'subjectId' => 'TOAN',
            'duration' => 90,
            'examType' => 'thi_thu',
            'passCents' => 500,
            'status' => 'active',
            'criteria' => [
                ['topicId' => 'TOAN_KSHS', 'format' => 'tra_loi_ngan', 'level' => 'van_dung', 'count' => 1, 'pointCents' => 600],
                ['topicId' => 'TOAN_KSHS', 'format' => 'nhieu_lua_chon', 'level' => 'biet', 'count' => 1, 'pointCents' => 400],
            ],
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $matRes['status'], $matRes['rawBody']);
        $matrixId = (string) $matRes['body']['item']['ma_khuon'];
        $this->createdMatrices[] = $matrixId;

        // 5. Generate VIP draft exam
        $genRes = $this->request('POST', "{$base}/matrices/{$matrixId}/generate", body: [
            'title' => 'Đề VIP Kiểm Thử ' . Str::uuid(),
            'requestId' => (string) Str::uuid(),
            'expectedVersion' => 1,
            'tier' => 'vip',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $genRes['status'], $genRes['rawBody']);
        $examId = (string) $genRes['body']['examId'];
        $this->createdExams[] = $examId;

        // 6. Archive & restore matrix via dedicated status endpoint
        $archMat = $this->request('PATCH', "{$base}/matrices/{$matrixId}/status", body: [
            'status' => 'archived',
            'expectedVersion' => 1,
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $archMat['status'], $archMat['rawBody']);
        self::assertSame('archived', $archMat['body']['item']['trang_thai']);
        self::assertSame(2, (int) $archMat['body']['item']['phien_ban']);

        // 7. Verify generated draft exam is visible in GET /api/cms/qtnd/exams & detail ordered Part I -> Part III
        $listExams = $this->request('GET', "{$base}/exams", query: ['subjectId' => 'TOAN', 'status' => 'draft'], cookies: $this->editor['cookies']);
        self::assertSame(200, $listExams['status'], $listExams['rawBody']);
        $examIds = array_column($listExams['body']['items'], 'ma_de');
        self::assertContains($examId, $examIds);

        $detail = $this->request('GET', "{$base}/exams/{$examId}", cookies: $this->editor['cookies']);
        self::assertSame(200, $detail['status'], $detail['rawBody']);
        self::assertSame(['phan_I', 'phan_III'], array_column($detail['body']['questions'], 'phan_thi'));
        self::assertTrue((bool) $detail['body']['validation']['canPublish']);

        // 8. Attempt to downgrade exam tier to 'free' while it has VIP questions -> MUST FAIL (400)
        $hasVip = in_array('vip', array_column($detail['body']['questions'], 'effective_tier'), true);
        if ($hasVip) {
            $leakAttempt = $this->request('PATCH', "{$base}/exams/{$examId}", body: [
                'tier' => 'free',
                'expectedVersion' => 1,
            ], cookies: $this->editor['cookies']);
            self::assertSame(400, $leakAttempt['status'], 'Lowering exam tier below VIP question must be rejected');
        }

        // 9. Publish exam -> 200
        $pubExam = $this->request('PATCH', "{$base}/exams/{$examId}/status", body: [
            'status' => 'published',
            'expectedVersion' => 1,
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $pubExam['status'], $pubExam['rawBody']);
        self::assertSame('published', $pubExam['body']['item']['trang_thai']);

        // 10. Simulate student attempt -> downgrading published exam to draft MUST return 409 EXAM_IN_USE, archive succeeds
        DB::connection('pgsql')->table('bai_lam')->insert([
            'ma_bai_lam' => 'BL_AUDIT_' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8)),
            'ma_de' => $examId,
            'ma_tai_khoan' => $this->student['accountId'],
            'trang_thai' => 'da_nop',
        ]);

        $downgradeFail = $this->request('PATCH', "{$base}/exams/{$examId}/status", body: [
            'status' => 'draft',
            'expectedVersion' => 2,
        ], cookies: $this->editor['cookies']);
        self::assertSame(409, $downgradeFail['status'], $downgradeFail['rawBody']);
        self::assertSame('EXAM_IN_USE', $downgradeFail['body']['code'] ?? null);

        $archiveOk = $this->request('PATCH', "{$base}/exams/{$examId}/status", body: [
            'status' => 'archived',
            'expectedVersion' => 2,
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $archiveOk['status'], $archiveOk['rawBody']);
        self::assertSame('archived', $archiveOk['body']['item']['trang_thai']);
    }

    public function testQuickMatrixAvailabilityAndStrictShortage(): void
    {
        // 1. Availability endpoint returns real counts + QĐ 764 preset
        $avail = $this->request('GET', '/api/ai/exam/availability', query: [
            'subjectId' => 'TOAN',
            'tier' => 'free',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $avail['status'], $avail['rawBody']);
        self::assertSame('TOAN', $avail['body']['subjectId']);
        self::assertSame(90, $avail['body']['preset']['duration']);
        self::assertSame(12, $avail['body']['preset']['mcqCount']);
        self::assertArrayHasKey('phan_I', $avail['body']['available']);
        self::assertArrayHasKey('phan_II', $avail['body']['available']);
        self::assertArrayHasKey('phan_III', $avail['body']['available']);

        // 2. Requesting excessive counts MUST throw 409 MATRIX_SHORTAGE and NOT create a partial draft exam
        $beforeCount = DB::connection('pgsql')->table('de_thi')->count();
        $shortRes = $this->request('POST', '/api/ai/exam/generate-matrix', body: [
            'subjectId' => 'TOAN',
            'title' => 'Đề Thiếu Câu ' . Str::uuid(),
            'loai_de' => 'luyen_de',
            'tier' => 'free',
            'mcqCount' => 40,
            'trueFalseCount' => 12,
            'shortAnswerCount' => 12,
        ], cookies: $this->editor['cookies']);
        self::assertSame(409, $shortRes['status'], $shortRes['rawBody']);
        self::assertSame('MATRIX_SHORTAGE', $shortRes['body']['code'] ?? null);
        self::assertNotEmpty($shortRes['body']['details']['criteria'] ?? []);
        self::assertSame($beforeCount, DB::connection('pgsql')->table('de_thi')->count());
    }

    public function testAiRagGuardsProvenanceIsolationAndDraftEditApprove(): void
    {
        $db = DB::connection('pgsql');

        // 1. Unapproved RAG document MUST be rejected by /api/ai/quiz/generate (never leaked to fallback)
        $draftDocId = 'TL_UNAPPROVED_' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
        $this->createdRagDocs[] = $draftDocId;
        $db->table('tai_lieu_tri_thuc')->insert([
            'ma_tai_lieu' => $draftDocId,
            'ten_tai_lieu' => 'Tài liệu chưa duyệt',
            'noi_dung' => 'Nội dung bí mật chưa được phê duyệt.',
            'ma_mon' => 'TOAN',
            'ma_chu_de' => 'TOAN_KSHS',
            'trang_thai' => 'draft',
            'da_duyet' => false,
            'so_doan' => 0,
        ]);

        $leakGen = $this->request('POST', '/api/ai/quiz/generate', body: [
            'ma_tai_lieu' => $draftDocId,
            'so_cau' => 2,
        ], cookies: $this->editor['cookies']);
        self::assertSame(400, $leakGen['status'], $leakGen['rawBody']);

        // 2. Manual teacher draft (sinh_boi_ai = false) MUST NOT appear in /api/ai/quiz/drafts and cannot be deleted/approved via AI routes
        $manualId = 'CH_MANUAL_' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        $this->createdQuestions[] = $manualId;
        $db->table('cau_hoi')->insert([
            'ma_cau_hoi' => $manualId,
            'ma_chu_de' => 'TOAN_KSHS',
            'noi_dung' => 'Câu nháp giáo viên tự soạn ' . Str::uuid(),
            'dinh_dang_cau' => 'nhieu_lua_chon',
            'muc_do' => 'biet',
            'du_lieu_cau_hoi' => json_encode(['phuong_an' => ['1', '2', '3', '4']]),
            'dap_an_dung' => json_encode(['index' => 0]),
            'loi_giai' => 'Giải thích.',
            'da_duyet' => false,
            'trang_thai' => 'draft',
            'sinh_boi_ai' => false,
        ]);

        // 3. AI draft (sinh_boi_ai = true) with empty explanation & duplicate option -> appears in queue, fails approve, succeeds after edit
        $aiId = 'CH_AI_AUDIT_' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        $this->createdQuestions[] = $aiId;
        $db->table('cau_hoi')->insert([
            'ma_cau_hoi' => $aiId,
            'ma_chu_de' => 'TOAN_KSHS',
            'noi_dung' => 'Câu nháp AI ban đầu ' . Str::uuid(),
            'dinh_dang_cau' => 'nhieu_lua_chon',
            'muc_do' => 'hieu',
            'du_lieu_cau_hoi' => json_encode(['phuong_an' => ['A', 'A', 'C', 'D']]),
            'dap_an_dung' => json_encode(['index' => 0]),
            'loi_giai' => '',
            'da_duyet' => false,
            'trang_thai' => 'draft',
            'sinh_boi_ai' => true,
            'nguon_chunk' => 'TL_RAG_TOAN_KSHS#0',
        ]);

        $queue = $this->request('GET', '/api/ai/quiz/drafts', cookies: $this->editor['cookies']);
        self::assertSame(200, $queue['status'], $queue['rawBody']);
        $queueIds = array_column($queue['body']['items'], 'ma_cau_hoi');
        self::assertContains($aiId, $queueIds);
        self::assertNotContains($manualId, $queueIds, 'Manual teacher drafts must NOT appear in AI draft approval queue');

        // Rejecting manual draft via AI route MUST fail 404
        $delManual = $this->request('DELETE', "/api/ai/quiz/drafts/{$manualId}", cookies: $this->editor['cookies']);
        self::assertSame(404, $delManual['status']);
        self::assertTrue($db->table('cau_hoi')->where('ma_cau_hoi', $manualId)->exists());

        // Approving invalid AI draft (duplicate options & empty explanation) MUST fail 400 (via QuestionBankService::validateRowReadyForPublish)
        $badApprove = $this->request('POST', "/api/ai/quiz/drafts/{$aiId}/approve", body: [], cookies: $this->editor['cookies']);
        self::assertSame(400, $badApprove['status'], $badApprove['rawBody']);

        // Edit AI draft via PUT /api/ai/quiz/drafts/{id} to fix options & explanation
        $editRes = $this->request('PUT', "/api/ai/quiz/drafts/{$aiId}", body: [
            'topicId' => 'TOAN_KSHS',
            'content' => 'Câu nháp AI đã chỉnh sửa chuẩn xác ' . Str::uuid(),
            'format' => 'nhieu_lua_chon',
            'level' => 'hieu',
            'options' => ['Đáp án 1', 'Đáp án 2', 'Đáp án 3', 'Đáp án 4'],
            'answer' => 2,
            'explanation' => 'Lời giải chi tiết đã được giáo viên biên tập lại.',
            'tier' => 'free',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $editRes['status'], $editRes['rawBody']);
        self::assertSame(2, (int) $editRes['body']['question']['phien_ban']);

        // Now approve succeeds -> published, phien_ban incremented
        $okApprove = $this->request('POST', "/api/ai/quiz/drafts/{$aiId}/approve", body: [], cookies: $this->editor['cookies']);
        self::assertSame(200, $okApprove['status'], $okApprove['rawBody']);
        self::assertSame('published', $okApprove['body']['question']['trang_thai']);
        self::assertTrue((bool) $okApprove['body']['question']['da_duyet']);
        self::assertSame(3, (int) $okApprove['body']['question']['phien_ban']);
    }
}
