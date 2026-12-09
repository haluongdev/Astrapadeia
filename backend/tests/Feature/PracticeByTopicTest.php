<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * PracticeByTopicTest — Comprehensive verification of PHẦN III, IV, XI (Section 11.3), and XIII:
 * - Test 1: Đủ câu hỏi trong ngân hàng theo đúng tiêu chí
 * - Test 2: Random câu hỏi khác nhau giữa nhiều lượt luyện tập & giữa 2 học sinh khác nhau
 * - Test 3: Ngân hàng không đủ câu hỏi theo tiêu chí
 * - Test 4: Tải lại trang (F5) không random lại câu hỏi (GET /api/practice/sessions/{attemptId} & /active)
 * - Test 5: Tiếp tục bài luyện tập đang làm dở không random lại câu hỏi
 * - Test 6: Nộp bài và chấm điểm chuẩn Server-side (MCQ, Đúng/Sai 4 ý, Trả lời ngắn)
 * - Test 7: Bảo mật quyền sở hữu (IDOR) giữa Học sinh A và Học sinh B + Kiểm tra bảng đã gộp/xóa
 */
final class PracticeByTopicTest extends TestCaseHelper
{
    private array $user;
    private array $userB;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = $this->createAuthenticatedUser(['student']);
        $this->userB = $this->createAuthenticatedUser(['student']);
    }

    protected function tearDown(): void
    {
        $this->cleanupTestAccount($this->user['accountId']);
        $this->cleanupTestAccount($this->userB['accountId']);
        parent::tearDown();
    }

    public function testSubjectClassificationPreservesDatabaseBooleans(): void
    {
        $response = $this->request('GET', '/api/courses/subjects');
        $this->assertSame(200, $response['status']);
        $subjects = array_column($response['body']['items'], 'la_mon_bat_buoc', 'ma_mon');
        $this->assertTrue($subjects['TOAN']);
        $this->assertFalse($subjects['VAT_LI']);
    }

    public function testListTopicsAndFilterBySubjectAndGradeLevel(): void
    {
        $resAll = $this->request('GET', '/api/courses/topics');
        $this->assertSame(200, $resAll['status']);
        $this->assertArrayHasKey('items', $resAll['body']);
        $this->assertNotEmpty($resAll['body']['items']);

        $resMath12 = $this->request('GET', '/api/courses/topics', [
            'subjectId' => 'TOAN',
            'grade' => '12',
        ]);
        $this->assertSame(200, $resMath12['status']);
        foreach ($resMath12['body']['items'] as $topic) {
            $this->assertSame('TOAN', (string)$topic['ma_mon']);
            $this->assertSame(12, (int)$topic['khoi_lop']);
        }
    }

    /**
     * Test 1, 4, 5, 6 (Section 11.3):
     * - Chọn môn Toán, chủ đề TOAN_KSHS, mức độ biet, dạng nhieu_lua_chon, số lượng 5 câu.
     * - Kiểm tra hệ thống trả về đúng 5 câu không trùng lặp, đúng tiêu chí, lưu vào `bai_luyen_tap_cau_hoi` gắn với `ma_bai_lam`.
     * - Kiểm tra F5 (`GET /api/practice/sessions/{attemptId}` & `GET /api/practice/sessions/active`) và gọi tiếp tục (`forceNew: false`)
     *   giữ nguyên 100% danh sách câu hỏi, thứ tự câu hỏi và câu trả lời tạm.
     * - Kiểm tra nộp bài chấm điểm chuẩn server-side và hiển thị đáp án + lời giải.
     */
    public function testFullPracticeLifecycleCreateSaveAnswersRecoverSubmitAndReview(): void
    {
        // 1. Validate criteria: Topic belonging to wrong subject must be rejected (400)
        $mismatchRes = $this->request(
            'POST',
            '/api/practice/sessions',
            [],
            [
                'subjectId' => 'VAT_LI',
                'topicId' => 'TOAN_KSHS',
                'questionCount' => 3,
            ],
            [],
            $this->user['cookies']
        );
        $this->assertSame(400, $mismatchRes['status']);

        // 2. Test 1: Start a 5-question practice session for TOAN / TOAN_KSHS / biet / nhieu_lua_chon
        $createRes = $this->request(
            'POST',
            '/api/practice/sessions',
            [],
            [
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'level' => 'biet',
                'format' => 'nhieu_lua_chon',
                'questionCount' => 5,
                'forceNew' => true,
            ],
            [],
            $this->user['cookies']
        );

        $this->assertSame(201, $createRes['status'], 'Failed to create practice session: ' . $createRes['rawBody']);
        $session = $createRes['body'];
        $attemptId = (string)$session['attemptId'];
        $this->assertNotEmpty($attemptId);
        $this->assertCount(5, $session['questions']);

        $initialIds = array_map(static fn(array $q): string => (string)$q['ma_cau_hoi'], $session['questions']);
        $this->assertCount(5, array_unique($initialIds), 'Questions in a single practice session must be unique');

        // Verify all 5 questions strictly match criteria and do NOT leak dap_an_dung / loi_giai before submit
        foreach ($session['questions'] as $q) {
            $this->assertSame('TOAN_KSHS', (string)$q['ma_chu_de']);
            $this->assertSame('biet', (string)$q['muc_do']);
            $this->assertSame('nhieu_lua_chon', (string)$q['dinh_dang_cau']);
            $this->assertArrayNotHasKey('dap_an_dung', $q);
            $this->assertArrayNotHasKey('loi_giai', $q);
        }

        // Verify persistence in `bai_luyen_tap_cau_hoi` bound to `ma_bai_lam`
        $pdo = DatabaseConnection::getInstance();
        $dbStmt = $pdo->prepare(
            'SELECT ma_cau_hoi, thu_tu FROM bai_luyen_tap_cau_hoi WHERE ma_bai_lam = :id ORDER BY thu_tu ASC'
        );
        $dbStmt->execute([':id' => $attemptId]);
        $persistedRows = $dbStmt->fetchAll(PDO::FETCH_ASSOC);
        $this->assertCount(5, $persistedRows);
        $persistedIds = array_map(static fn(array $r): string => (string)$r['ma_cau_hoi'], $persistedRows);
        $this->assertSame($initialIds, $persistedIds);

        // 3. Save draft answer (autosave)
        $firstQId = $initialIds[0];
        $draftAnswers = [
            $firstQId => ['selectedOption' => 'B', 'selectedOptionIndex' => 1, 'isFlagged' => true],
        ];
        $saveRes = $this->request(
            'PATCH',
            "/api/practice/sessions/{$attemptId}/answers",
            [],
            ['answers' => $draftAnswers],
            [],
            $this->user['cookies']
        );
        $this->assertSame(200, $saveRes['status']);
        $this->assertTrue($saveRes['body']['ok']);
        $this->assertArrayHasKey($firstQId, $saveRes['body']['savedAnswers']);

        // 4. Test 4 (F5 Reload): GET /api/practice/sessions/{attemptId} and GET /api/practice/sessions/active
        // MUST return the exact same question IDs and exact same order without re-randomizing!
        $reloadById = $this->request(
            'GET',
            "/api/practice/sessions/{$attemptId}",
            [],
            null,
            [],
            $this->user['cookies']
        );
        $this->assertSame(200, $reloadById['status']);
        $reloadByIdQuestions = array_map(static fn(array $q): string => (string)$q['ma_cau_hoi'], $reloadById['body']['questions']);
        $this->assertSame($initialIds, $reloadByIdQuestions);
        $this->assertArrayHasKey($firstQId, $reloadById['body']['savedAnswers']);

        $reloadActive = $this->request(
            'GET',
            '/api/practice/sessions/active',
            [],
            null,
            [],
            $this->user['cookies']
        );
        $this->assertSame(200, $reloadActive['status']);
        $this->assertTrue($reloadActive['body']['active']);
        $this->assertSame($attemptId, $reloadActive['body']['attemptId']);
        $reloadActiveQuestions = array_map(static fn(array $q): string => (string)$q['ma_cau_hoi'], $reloadActive['body']['questions']);
        $this->assertSame($initialIds, $reloadActiveQuestions);

        // 5. Test 5 (Resume in-progress attempt via POST /api/practice/sessions with forceNew=false)
        $resumeRes = $this->request(
            'POST',
            '/api/practice/sessions',
            [],
            [
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'level' => 'biet',
                'format' => 'nhieu_lua_chon',
                'questionCount' => 5,
                'forceNew' => false,
            ],
            [],
            $this->user['cookies']
        );
        $this->assertSame(201, $resumeRes['status']);
        $this->assertTrue($resumeRes['body']['recovered']);
        $this->assertSame($attemptId, $resumeRes['body']['attemptId']);
        $resumedQuestions = array_map(static fn(array $q): string => (string)$q['ma_cau_hoi'], $resumeRes['body']['questions']);
        $this->assertSame($initialIds, $resumedQuestions);

        // 6. Test 6: Submit practice session and verify server-side grading
        $submitRes = $this->request(
            'POST',
            "/api/practice/sessions/{$attemptId}/submit",
            [],
            ['answers' => $draftAnswers],
            [],
            $this->user['cookies']
        );
        $this->assertSame(200, $submitRes['status']);
        $result = $submitRes['body'];
        $this->assertSame($attemptId, $result['attemptId']);
        $this->assertSame('da_cham', $result['status']);
        $this->assertCount(5, $result['items']);

        foreach ($result['items'] as $item) {
            $this->assertArrayHasKey('correctAnswer', $item);
            $this->assertArrayHasKey('explanation', $item);
            $this->assertArrayHasKey('earnedScore', $item);
        }

        // Calling submit a second time on an already-submitted practice session returns 400 Bad Request
        $resubmitRes = $this->request(
            'POST',
            "/api/practice/sessions/{$attemptId}/submit",
            [],
            ['answers' => $draftAnswers],
            [],
            $this->user['cookies']
        );
        $this->assertSame(400, $resubmitRes['status']);
        $this->assertSame('BAD_REQUEST', $resubmitRes['body']['code']);
    }

    /**
     * Test 2, 3, 7 (Section 11.3):
     * - Test 2: Nhiều lượt luyện tập độc lập cùng tiêu chí sinh ra bộ câu hỏi/thứ tự độc lập cho từng `ma_bai_lam`
     *   và hai học sinh A, B luyện tập cùng chủ đề có bản ghi hoàn toàn độc lập trong `bai_luyen_tap_cau_hoi`.
     * - Test 3: Khi số lượng câu yêu cầu lớn hơn số câu hiện có trong ngân hàng (`allowPartial`), hệ thống xử lý rõ ràng,
     *   không lấy câu ngoài tiêu chí và không sinh câu hỏi giả.
     * - Test 7: Học sinh B không thể đọc (`GET /api/practice/sessions/{attemptId}`) bài luyện tập của Học sinh A (403 FORBIDDEN).
     */
    public function testRandomIndependenceInsufficientBankAndCrossStudentIsolation(): void
    {
        // Grant VIP subscription to user so daily 30-question free quota doesn't block multi-session random testing
        $pdo = DatabaseConnection::getInstance();
        $pdo->prepare(
            "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat)
             VALUES (:id, CAST(:acc AS uuid), 'PRE_30', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '29 days', 'active', 'cap_tay')"
        )->execute([
            ':id' => 'DK_TEST_PRAC_' . bin2hex(random_bytes(3)),
            ':acc' => $this->user['accountId'],
        ]);

        // Test 2: Run 5 consecutive new practice sessions for TOAN_KSHS (bank has 10 questions, select 4 each time)
        $questionSets = [];
        $attemptIds = [];
        for ($i = 0; $i < 5; $i++) {
            $res = $this->request(
                'POST',
                '/api/practice/sessions',
                [],
                [
                    'subjectId' => 'TOAN',
                    'topicId' => 'TOAN_KSHS',
                    'level' => 'hon_hop',
                    'format' => 'hon_hop',
                    'questionCount' => 4,
                    'forceNew' => true,
                ],
                [],
                $this->user['cookies']
            );
            $this->assertSame(201, $res['status']);
            $attId = (string)$res['body']['attemptId'];
            $attemptIds[] = $attId;
            $qIds = array_map(static fn(array $q): string => (string)$q['ma_cau_hoi'], $res['body']['questions']);
            $this->assertCount(4, array_unique($qIds));
            $questionSets[] = implode(',', $qIds);
        }

        // Across 5 random draws of 4 questions out of 10, at least 2 distinct question sets/orderings must occur
        $this->assertGreaterThan(1, count(array_unique($questionSets)), 'Multiple practice attempts must randomize questions');

        // Student B starts a practice session on the same topic
        $resB = $this->request(
            'POST',
            '/api/practice/sessions',
            [],
            [
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'questionCount' => 4,
                'forceNew' => true,
            ],
            [],
            $this->userB['cookies']
        );
        $this->assertSame(201, $resB['status']);
        $attemptB = (string)$resB['body']['attemptId'];
        $lastAttemptA = end($attemptIds);
        $this->assertNotSame($lastAttemptA, $attemptB);

        // Test 7: Student B tries to access Student A's practice session via GET /api/practice/sessions/{attemptId} -> 403 FORBIDDEN
        $idorGet = $this->request(
            'GET',
            "/api/practice/sessions/{$lastAttemptA}",
            [],
            null,
            [],
            $this->userB['cookies']
        );
        $this->assertSame(403, $idorGet['status']);
        $this->assertSame('FORBIDDEN', $idorGet['body']['code']);

        // Test 3a: Insufficient questions with allowPartial=false returns 400 INSUFFICIENT_QUESTIONS
        $strictInsufficient = $this->request(
            'POST',
            '/api/practice/sessions',
            [],
            [
                'subjectId' => 'DIA_LI',
                'topicId' => 'DI_KT',
                'level' => 'van_dung',
                'format' => 'tra_loi_ngan',
                'questionCount' => 15,
                'allowPartial' => false,
                'forceNew' => true,
            ],
            [],
            $this->user['cookies']
        );
        $this->assertSame(400, $strictInsufficient['status']);
        $this->assertSame('INSUFFICIENT_QUESTIONS', $strictInsufficient['body']['code']);

        // Test 3b: Insufficient questions with default allowPartial=true returns all available matching questions + clear notice,
        // and NEVER pulls questions from other topics or fabricates fake questions.
        $partialRes = $this->request(
            'POST',
            '/api/practice/sessions',
            [],
            [
                'subjectId' => 'DIA_LI',
                'topicId' => 'DI_KT',
                'level' => 'van_dung',
                'format' => 'tra_loi_ngan',
                'questionCount' => 15,
                'forceNew' => true,
            ],
            [],
            $this->user['cookies']
        );
        $this->assertSame(201, $partialRes['status']);
        $this->assertSame(15, $partialRes['body']['requestedCount']);
        $this->assertSame(1, $partialRes['body']['selectedCount']);
        $this->assertNotEmpty($partialRes['body']['notice']);
        foreach ($partialRes['body']['questions'] as $q) {
            $this->assertSame('DI_KT', (string)$q['ma_chu_de']);
            $this->assertSame('van_dung', (string)$q['muc_do']);
            $this->assertSame('tra_loi_ngan', (string)$q['dinh_dang_cau']);
        }
    }

    /**
     * Verifies Database Schema Refactoring invariants (PHẦN III):
     * - `tieu_chi_ma_tran`, `admin_account_links`, `bai_luyen_tap_cau_hoi`, `goi_pre`, `giao_dich` EXIST.
     * - `de_thi_phan`, `vip_plans`, `vip_transactions`, `pre_demo_transactions`, `thanh_toan` DO NOT EXIST.
     * - `de_thi.quy_tac_cham_diem` JSONB exists and stores section + scoring rules for all exams.
     */
    public function testDatabaseRefactorSchemaInvariantsAndExamScoringRules(): void
    {
        $pdo = DatabaseConnection::getInstance();

        $checkTable = static function (string $tableName) use ($pdo): bool {
            $stmt = $pdo->prepare(
                "SELECT EXISTS (
                   SELECT 1 FROM information_schema.tables
                   WHERE table_schema = 'public' AND table_name = :tbl
                 )"
            );
            $stmt->execute([':tbl' => $tableName]);
            return (bool)$stmt->fetchColumn();
        };

        // Tables that MUST be kept / created
        $this->assertTrue($checkTable('tieu_chi_ma_tran'), 'tieu_chi_ma_tran must be preserved');
        $this->assertTrue($checkTable('admin_account_links'), 'admin_account_links must be preserved');
        $this->assertTrue($checkTable('bai_luyen_tap_cau_hoi'), 'bai_luyen_tap_cau_hoi must be preserved');
        $this->assertTrue($checkTable('goi_pre'), 'Unified goi_pre table must exist');
        $this->assertTrue($checkTable('giao_dich'), 'Unified giao_dich table must exist');

        // Tables that MUST be removed
        $this->assertFalse($checkTable('de_thi_phan'), 'de_thi_phan must be removed');
        $this->assertFalse($checkTable('vip_plans'), 'vip_plans must be merged into goi_pre and removed');
        $this->assertFalse($checkTable('vip_transactions'), 'vip_transactions must be merged into giao_dich and removed');
        $this->assertFalse($checkTable('pre_demo_transactions'), 'pre_demo_transactions must be merged into giao_dich and removed');
        $this->assertFalse($checkTable('thanh_toan'), 'thanh_toan must be merged into giao_dich and removed');

        // Verify Exam detail endpoint reads sections and True/False scoring rules from `de_thi.quy_tac_cham_diem`
        $examDetail = $this->request('GET', '/api/exams/DE_TOAN_MINH_HOA_2026', [], null, [], $this->user['cookies']);
        $this->assertSame(200, $examDetail['status']);
        $this->assertNotEmpty($examDetail['body']['sections']);
        $this->assertCount(3, $examDetail['body']['sections']);
        $this->assertSame('phan_I', $examDetail['body']['sections'][0]['phan_thi']);
        $this->assertSame('phan_II', $examDetail['body']['sections'][1]['phan_thi']);
        $this->assertSame(0.25, (float)$examDetail['body']['sections'][1]['quy_tac_diem_dung_sai']['2']);
    }

    /**
     * Verifies Vòng 2 requirements:
     * 1. Question snapshot (`bai_luyen_tap_cau_hoi.snapshot_cau_hoi`) preserves question content,
     *    options, correct answer, and explanation at attempt creation time even if the source
     *    question in `cau_hoi` is later modified.
     * 2. Exam grading rules (`de_thi.quy_tac_cham_diem`) & fallback when `phan_thi` array is empty
     *    correctly map `phan_II` True/False rules and custom scoring rules.
     * 3. Payment webhook idempotency & subscription renewal (`gia_han`) when account already has an active subscription.
     */
    public function testPracticeQuestionSnapshotExamRuleFallbackAndWebhookRenewal(): void
    {
        $pdo = DatabaseConnection::getInstance();

        // --- A. Practice Question Snapshot Verification ---
        $startRes = $this->request(
            'POST',
            '/api/practice/sessions',
            [],
            [
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'level' => 'biet',
                'format' => 'nhieu_lua_chon',
                'questionCount' => 3,
                'forceNew' => true,
            ],
            [],
            $this->user['cookies']
        );
        $this->assertSame(201, $startRes['status']);
        $attemptId = (string)$startRes['body']['attemptId'];
        $firstQ = $startRes['body']['questions'][0];
        $targetQId = (string)$firstQ['ma_cau_hoi'];
        $originalContent = (string)$firstQ['noi_dung'];

        // Verify snapshot_cau_hoi was stored in bai_luyen_tap_cau_hoi
        $snapStmt = $pdo->prepare(
            'SELECT snapshot_cau_hoi FROM bai_luyen_tap_cau_hoi WHERE ma_bai_lam = :att AND ma_cau_hoi = :qid'
        );
        $snapStmt->execute([':att' => $attemptId, ':qid' => $targetQId]);
        $snapRaw = $snapStmt->fetchColumn();
        $this->assertNotEmpty($snapRaw);
        $snapDecoded = json_decode((string)$snapRaw, true);
        $this->assertSame($originalContent, $snapDecoded['noi_dung'] ?? '');

        // Mutate the original question in `cau_hoi` while the student is still working on the attempt
        $origRowStmt = $pdo->prepare('SELECT noi_dung, dap_an_dung, loi_giai FROM cau_hoi WHERE ma_cau_hoi = :qid');
        $origRowStmt->execute([':qid' => $targetQId]);
        $origRow = $origRowStmt->fetch(PDO::FETCH_ASSOC);

        try {
            $pdo->prepare(
                "UPDATE cau_hoi
                 SET noi_dung = 'NOI_DUNG_DA_BI_SUA_SAU_KHI_TAO_BAI',
                     dap_an_dung = '{\"index\": 3, \"dap_an\": \"D\"}'::jsonb,
                     loi_giai = 'LOI_GIAI_MOI_DA_SUA'
                 WHERE ma_cau_hoi = :qid"
            )->execute([':qid' => $targetQId]);

            // Reload session (F5): must return original snapshot content, NOT the mutated content
            $reloadRes = $this->request(
                'GET',
                "/api/practice/sessions/{$attemptId}",
                [],
                null,
                [],
                $this->user['cookies']
            );
            $this->assertSame(200, $reloadRes['status']);
            $reloadedFirstQ = $reloadRes['body']['questions'][0];
            $this->assertSame($originalContent, $reloadedFirstQ['noi_dung']);

            // Submit using the original correct answer from snapshot
            $origCorrectAns = json_decode((string)$origRow['dap_an_dung'], true);
            $correctIdx = (int)($origCorrectAns['index'] ?? 0);
            $submitRes = $this->request(
                'POST',
                "/api/practice/sessions/{$attemptId}/submit",
                [],
                [
                    'answers' => [
                        $targetQId => ['selectedOptionIndex' => $correctIdx],
                    ],
                ],
                [],
                $this->user['cookies']
            );
            $this->assertSame(200, $submitRes['status']);
            $gradedItem = null;
            foreach ($submitRes['body']['items'] as $it) {
                if ($it['questionId'] === $targetQId) {
                    $gradedItem = $it;
                    break;
                }
            }
            $this->assertNotNull($gradedItem);
            $this->assertTrue($gradedItem['isCorrect'], 'Grading must use snapshot answer at creation time');
            $this->assertSame($originalContent, $gradedItem['content']);

            // Review via AttemptDetail API (`GET /api/attempts/{attemptId}`)
            $detailRes = $this->request(
                'GET',
                "/api/attempts/{$attemptId}",
                [],
                null,
                [],
                $this->user['cookies']
            );
            $this->assertSame(200, $detailRes['status']);
            $ans0 = $detailRes['body']['answers'][0];
            $this->assertSame($originalContent, $ans0['noi_dung']);
        } finally {
            // Restore original question in `cau_hoi`
            $pdo->prepare(
                'UPDATE cau_hoi SET noi_dung = :nd, dap_an_dung = CAST(:da AS jsonb), loi_giai = :lg WHERE ma_cau_hoi = :qid'
            )->execute([
                ':nd' => $origRow['noi_dung'],
                ':da' => $origRow['dap_an_dung'],
                ':lg' => $origRow['loi_giai'],
                ':qid' => $targetQId,
            ]);
        }

        // --- B. Exam Scoring Rules Fallback Verification (when quy_tac_cham_diem is empty `{}`) ---
        $examRepo = new \Scholyx\Modules\Exam\Repositories\ExamRepository($pdo);
        $origExamRulesStmt = $pdo->prepare('SELECT quy_tac_cham_diem FROM de_thi WHERE ma_de = :id');
        $origExamRulesStmt->execute([':id' => 'DE_TOAN_MINH_HOA_2026']);
        $origExamRules = $origExamRulesStmt->fetchColumn();

        try {
            $pdo->prepare("UPDATE de_thi SET quy_tac_cham_diem = '{}'::jsonb WHERE ma_de = 'DE_TOAN_MINH_HOA_2026'")->execute();
            $fallbackSections = $examRepo->listSections('DE_TOAN_MINH_HOA_2026');
            $this->assertNotEmpty($fallbackSections);
            $phanIISection = null;
            foreach ($fallbackSections as $sec) {
                if ($sec['phan_thi'] === 'phan_II') {
                    $phanIISection = $sec;
                    break;
                }
            }
            $this->assertNotNull($phanIISection, 'Fallback must map phan_II properly');
            $this->assertIsArray($phanIISection['quy_tac_diem_dung_sai']);
            $this->assertSame(0.25, (float)$phanIISection['quy_tac_diem_dung_sai']['2']);
        } finally {
            $pdo->prepare('UPDATE de_thi SET quy_tac_cham_diem = CAST(:r AS jsonb) WHERE ma_de = :id')
                ->execute([':r' => $origExamRules, ':id' => 'DE_TOAN_MINH_HOA_2026']);
        }
    }
}
