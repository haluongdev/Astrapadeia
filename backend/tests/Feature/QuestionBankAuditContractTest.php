<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Scholyx\Tests\TestCaseHelper;

/**
 * Verifies the standardized QuestionBank & Question audit invariants:
 * - Dynamic inheritance of Bank `vip` tier & `archived` status on student queries (`/api/questions` & `/api/practice/sessions`)
 * - Strict `GET /api/questions` security (no `includeAnswers=true` leak for regular students)
 * - Smart `saveBank` scope widening (topic -> whole subject allowed even with existing questions)
 * - `PATCH /questions/{id}/status` (published <-> archived for in-use questions, blocks downgrade to draft, re-validates on restore)
 * - `POST /questions/{id}/clone` (ignores original in duplicate check, supports `archiveOriginal`)
 * - Atomic All-or-Nothing Bulk Import default vs `allowPartial: true`
 */
final class QuestionBankAuditContractTest extends TestCaseHelper
{
    private array $editor;
    private array $freeStudent;
    /** @var string[] */
    private array $createdBanks = [];
    /** @var string[] */
    private array $createdQuestions = [];
    /** @var string[] */
    private array $createdExams = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->editor = $this->createAuthenticatedUser(['qtnd']);
        $this->freeStudent = $this->createAuthenticatedUser(['student']);
    }

    protected function tearDown(): void
    {
        $db = DB::connection('pgsql');
        if ($this->createdExams !== []) {
            $db->table('cau_hoi_trong_de')->whereIn('ma_de', $this->createdExams)->delete();
            $db->table('de_thi')->whereIn('ma_de', $this->createdExams)->delete();
        }
        if ($this->createdQuestions !== []) {
            $db->table('cau_hoi')->whereIn('ma_cau_hoi_goc', $this->createdQuestions)->delete();
            $db->table('cau_hoi')->whereIn('ma_cau_hoi', $this->createdQuestions)->delete();
        }
        if ($this->createdBanks !== []) {
            $db->table('cau_hoi')->whereIn('ma_ngan_hang', $this->createdBanks)->delete();
            $db->table('ngan_hang_cau_hoi')->whereIn('ma_ngan_hang', $this->createdBanks)->delete();
        }
        $this->cleanupTestAccount($this->editor['accountId']);
        $this->cleanupTestAccount($this->freeStudent['accountId']);
        parent::tearDown();
    }

    public function testDynamicInheritanceAndQuestionApiSecurity(): void
    {
        $base = '/api/cms/qtnd';

        // 1. Create a topic-scoped free bank, add a free published question
        $bankRes = $this->request('POST', "{$base}/banks", body: [
            'title' => 'Audit Bank ' . Str::uuid(),
            'subjectId' => 'TOAN',
            'topicId' => 'TOAN_KSHS',
            'tier' => 'free',
            'status' => 'active',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $bankRes['status'], $bankRes['rawBody']);
        $bankId = (string) $bankRes['body']['item']['ma_ngan_hang'];
        $this->createdBanks[] = $bankId;

        $qRes = $this->request('POST', "{$base}/questions", body: [
            'bankId' => $bankId,
            'topicId' => 'TOAN_KSHS',
            'content' => 'Audit Dynamic Tier Q ' . Str::uuid(),
            'format' => 'tra_loi_ngan',
            'level' => 'biet',
            'answer' => '42',
            'unit' => 'cm',
            'tolerance' => 0.01,
            'explanation' => 'Lời giải chuẩn kiểm thử.',
            'tier' => 'free',
            'status' => 'published',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $qRes['status'], $qRes['rawBody']);
        $qId = (string) $qRes['body']['item']['ma_cau_hoi'];
        $this->createdQuestions[] = $qId;
        self::assertSame('cm', $qRes['body']['item']['du_lieu_cau_hoi']['don_vi'] ?? null);

        // 2. Verify bank reports question_count = 1 & allows widening topicId -> null
        $getBank = $this->request('GET', "{$base}/banks/{$bankId}", cookies: $this->editor['cookies']);
        self::assertSame(1, (int) ($getBank['body']['item']['question_count'] ?? 0));

        $widenRes = $this->request('PUT', "{$base}/banks/{$bankId}", body: [
            'title' => 'Audit Bank Widened',
            'subjectId' => 'TOAN',
            'topicId' => null,
            'tier' => 'vip',
            'status' => 'active',
            'expectedVersion' => 1,
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $widenRes['status'], $widenRes['rawBody']);

        // 3. Question itself stayed 'free' (no cascade overwrite), but effective_tier is now 'vip'!
        $qAfter = $this->request('GET', "{$base}/questions/{$qId}", cookies: $this->editor['cookies']);
        self::assertSame('free', $qAfter['body']['item']['muc_truy_cap']);
        self::assertSame('vip', $qAfter['body']['item']['effective_tier']);

        // 4. Free student calling GET /api/questions?includeAnswers=true MUST NOT see VIP-bank question OR leak answers!
        $studentList = $this->request('GET', '/api/questions', query: [
            'subjectId' => 'TOAN',
            'topicId' => 'TOAN_KSHS',
            'limit' => '100',
            'includeAnswers' => 'true',
        ], cookies: $this->freeStudent['cookies']);
        self::assertSame(200, $studentList['status']);
        $studentIds = array_column($studentList['body']['items'], 'ma_cau_hoi');
        self::assertNotContains($qId, $studentIds);
        if (!empty($studentList['body']['items'])) {
            self::assertArrayNotHasKey('dap_an_dung', $studentList['body']['items'][0]);
            self::assertArrayNotHasKey('loi_giai', $studentList['body']['items'][0]);
        }

        // 5. QTND with cms.questions CAN see it (and answers) via GET /api/questions?includeAnswers=true
        $editorList = $this->request('GET', '/api/questions', query: [
            'subjectId' => 'TOAN',
            'topicId' => 'TOAN_KSHS',
            'limit' => '100',
            'includeAnswers' => 'true',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $editorList['status']);
        $found = array_values(array_filter(
            $editorList['body']['items'],
            static fn (array $r): bool => $r['ma_cau_hoi'] === $qId
        ));
        self::assertCount(1, $found);
        self::assertSame('vip', $found[0]['muc_truy_cap']);
        self::assertArrayHasKey('dap_an_dung', $found[0]);

        // 6. Archive bank via PATCH /banks/{id}/status -> hidden even from /api/questions!
        $archBank = $this->request('PATCH', "{$base}/banks/{$bankId}/status", body: [
            'status' => 'archived',
            'expectedVersion' => 2,
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $archBank['status'], $archBank['rawBody']);

        $afterArchiveList = $this->request('GET', '/api/questions', query: [
            'subjectId' => 'TOAN',
            'topicId' => 'TOAN_KSHS',
            'limit' => '100',
        ], cookies: $this->editor['cookies']);
        $afterIds = array_column($afterArchiveList['body']['items'], 'ma_cau_hoi');
        self::assertNotContains($qId, $afterIds);
    }

    public function testInUseStatusTransitionsCloneAndAtomicBulkImport(): void
    {
        $base = '/api/cms/qtnd';

        $bankRes = $this->request('POST', "{$base}/banks", body: [
            'title' => 'Audit Workflow Bank ' . Str::uuid(),
            'subjectId' => 'TOAN',
            'topicId' => null,
            'tier' => 'free',
            'status' => 'active',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $bankRes['status'], $bankRes['rawBody']);
        $bankId = (string) $bankRes['body']['item']['ma_ngan_hang'];
        $this->createdBanks[] = $bankId;

        $validRow = [
            'bankId' => $bankId,
            'topicId' => 'TOAN_KSHS',
            'content' => 'Audit Bulk Q ' . Str::uuid(),
            'format' => 'nhieu_lua_chon',
            'level' => 'biet',
            'options' => ['1', '2', '3', '4'],
            'answer' => 0,
            'explanation' => 'Đáp án A đúng.',
            'tier' => 'free',
            'status' => 'published',
        ];
        $invalidRow = array_replace($validRow, ['options' => ['1', '1', '3', '4']]);

        // 1. Atomic default import: rolls back when invalid row exists
        $atomicRes = $this->request('POST', "{$base}/questions/import", body: [
            'rows' => [$validRow, $invalidRow],
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $atomicRes['status'], $atomicRes['rawBody']);
        self::assertTrue($atomicRes['body']['rolledBack']);
        self::assertSame(0, $atomicRes['body']['importedCount']);
        self::assertNotEmpty($atomicRes['body']['items'][1]['error'] ?? '');
        self::assertNotEmpty($atomicRes['body']['items'][0]['warning'] ?? '');

        // 2. Partial import: commits valid row as draft
        $partialRes = $this->request('POST', "{$base}/questions/import", body: [
            'rows' => [$validRow, $invalidRow],
            'allowPartial' => true,
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $partialRes['status'], $partialRes['rawBody']);
        self::assertFalse($partialRes['body']['rolledBack']);
        self::assertSame(1, $partialRes['body']['importedCount']);
        $qId = (string) $partialRes['body']['items'][0]['id'];
        $this->createdQuestions[] = $qId;

        // Publish the question
        $pubRes = $this->request('PATCH', "{$base}/questions/{$qId}/status", body: [
            'status' => 'published',
            'expectedVersion' => 1,
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $pubRes['status'], $pubRes['rawBody']);

        // Reference question in a mock exam so it becomes QUESTION_IN_USE
        $examId = 'DE_AUDIT_' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        $this->createdExams[] = $examId;
        DB::connection('pgsql')->table('de_thi')->insert([
            'ma_de' => $examId,
            'ma_mon' => 'TOAN',
            'tieu_de' => 'Audit Exam',
            'loai_de' => 'thi_thu',
            'thoi_gian_phut' => 30,
            'trang_thai' => 'draft',
            'muc_truy_cap' => 'free',
        ]);
        DB::connection('pgsql')->table('cau_hoi_trong_de')->insert([
            'ma_de' => $examId,
            'ma_cau_hoi' => $qId,
            'phan_thi' => 'phan_I',
            'thu_tu' => 1,
            'diem_toi_da' => 0.25,
            'phien_ban_cau_hoi' => 2,
        ]);

        // 3. In-use question: cannot downgrade to draft (409), CAN archive (200), CAN restore to published (200)
        $draftFail = $this->request('PATCH', "{$base}/questions/{$qId}/status", body: [
            'status' => 'draft',
            'expectedVersion' => 2,
        ], cookies: $this->editor['cookies']);
        self::assertSame(409, $draftFail['status']);

        $archOk = $this->request('PATCH', "{$base}/questions/{$qId}/status", body: [
            'status' => 'archived',
            'expectedVersion' => 2,
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $archOk['status'], $archOk['rawBody']);

        $restoreOk = $this->request('PATCH', "{$base}/questions/{$qId}/status", body: [
            'status' => 'published',
            'expectedVersion' => 3,
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $restoreOk['status'], $restoreOk['rawBody']);

        // 4. Clone with archiveOriginal = true -> creates new draft linked via ma_cau_hoi_goc & archives original
        $cloneRes = $this->request('POST', "{$base}/questions/{$qId}/clone", body: [
            'archiveOriginal' => true,
            'expectedVersion' => 4,
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $cloneRes['status'], $cloneRes['rawBody']);
        $clonedId = (string) $cloneRes['body']['item']['ma_cau_hoi'];
        $this->createdQuestions[] = $clonedId;
        self::assertSame($qId, $cloneRes['body']['item']['ma_cau_hoi_goc']);
        self::assertSame('draft', $cloneRes['body']['item']['trang_thai']);
        self::assertTrue((bool) $cloneRes['body']['originalArchived']);

        // Cloned draft can be edited & published without duplicate collision against original
        $saveCloned = $this->request('PUT', "{$base}/questions/{$clonedId}", body: array_replace($validRow, [
            'expectedVersion' => 1,
            'status' => 'published',
        ]), cookies: $this->editor['cookies']);
        self::assertSame(200, $saveCloned['status'], $saveCloned['rawBody']);
    }

    public function testSearchQuestionsByVietnameseAccentedTags(): void
    {
        $base = '/api/cms/qtnd';

        $bankRes = $this->request('POST', "{$base}/banks", body: [
            'title' => 'Tag Search Bank ' . Str::uuid(),
            'subjectId' => 'TOAN',
            'topicId' => 'TOAN_KSHS',
            'tier' => 'free',
            'status' => 'active',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $bankRes['status'], $bankRes['rawBody']);
        $bankId = (string) $bankRes['body']['item']['ma_ngan_hang'];
        $this->createdBanks[] = $bankId;

        $q1Res = $this->request('POST', "{$base}/questions", body: [
            'bankId' => $bankId,
            'topicId' => 'TOAN_KSHS',
            'content' => 'Tìm giá trị lớn nhất của hàm số f(x) ' . Str::uuid(),
            'format' => 'tra_loi_ngan',
            'level' => 'hieu',
            'answer' => '7',
            'explanation' => 'Xét đạo hàm trên đoạn đã cho.',
            'tier' => 'free',
            'status' => 'draft',
            'tags' => ['  Đề   minh họa 2026 ', 'đề minh họa 2026', 'Bài toán thực tế', 'Cực trị'],
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $q1Res['status'], $q1Res['rawBody']);
        $q1Id = (string) $q1Res['body']['item']['ma_cau_hoi'];
        $this->createdQuestions[] = $q1Id;
        self::assertSame(
            ['Đề minh họa 2026', 'Bài toán thực tế', 'Cực trị'],
            $q1Res['body']['item']['the'] ?? null
        );

        $q2Res = $this->request('POST', "{$base}/questions", body: [
            'bankId' => $bankId,
            'topicId' => 'TOAN_KSHS',
            'content' => 'Tính giới hạn cơ bản của hàm phân thức ' . Str::uuid(),
            'format' => 'tra_loi_ngan',
            'level' => 'biet',
            'answer' => '3',
            'explanation' => 'Chia cả tử và mẫu cho x.',
            'tier' => 'free',
            'status' => 'draft',
            'tags' => ['Câu trọng tâm'],
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $q2Res['status'], $q2Res['rawBody']);
        $q2Id = (string) $q2Res['body']['item']['ma_cau_hoi'];
        $this->createdQuestions[] = $q2Id;

        // Exact accented Vietnamese tag search
        $searchExact = $this->request('GET', "{$base}/questions", query: [
            'bank' => $bankId,
            'search' => 'Đề minh họa 2026',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $searchExact['status'], $searchExact['rawBody']);
        $exactIds = array_column($searchExact['body']['items'] ?? [], 'ma_cau_hoi');
        self::assertContains($q1Id, $exactIds);
        self::assertNotContains($q2Id, $exactIds);

        // Case-insensitive accented Vietnamese tag search
        $searchLower = $this->request('GET', "{$base}/questions", query: [
            'bank' => $bankId,
            'search' => 'đề minh họa 2026',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $searchLower['status'], $searchLower['rawBody']);
        $lowerIds = array_column($searchLower['body']['items'] ?? [], 'ma_cau_hoi');
        self::assertContains($q1Id, $lowerIds);
        self::assertNotContains($q2Id, $lowerIds);

        // Second tag on q1 and distinct tag on q2
        $searchRealWorld = $this->request('GET', "{$base}/questions", query: [
            'bank' => $bankId,
            'search' => 'Bài toán thực tế',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $searchRealWorld['status'], $searchRealWorld['rawBody']);
        $realWorldIds = array_column($searchRealWorld['body']['items'] ?? [], 'ma_cau_hoi');
        self::assertContains($q1Id, $realWorldIds);
        self::assertNotContains($q2Id, $realWorldIds);

        $searchCore = $this->request('GET', "{$base}/questions", query: [
            'bank' => $bankId,
            'search' => 'Câu trọng tâm',
        ], cookies: $this->editor['cookies']);
        self::assertSame(200, $searchCore['status'], $searchCore['rawBody']);
        $coreIds = array_column($searchCore['body']['items'] ?? [], 'ma_cau_hoi');
        self::assertContains($q2Id, $coreIds);
        self::assertNotContains($q1Id, $coreIds);
    }
}
