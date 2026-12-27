<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use PDO;
use Scholyx\Modules\AI\Repositories\AIRepository;
use Scholyx\Modules\AI\Services\AIService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Tests\TestCaseHelper;

/**
 * Student Phase 4 — Kiểm chứng:
 * 1. Public Trial API cho Khách tham quan (`GET /api/questions/public-trial`, `POST /api/questions/public-trial/grade`):
 *    - Chỉ trả câu hỏi `published` + `da_duyet = true` + `muc_truy_cap = 'public'` + `nhieu_lua_chon`.
 *    - Tuyệt đối không trả `dap_an_dung` / `loi_giai` trước khi nộp, và không lộ câu `free`/`vip`/`draft` khi chấm.
 * 2. Sổ tay lỗi sai Spaced Repetition (2-Streak Graduation):
 *    - Sai -> `streak_khac_phuc = 0`, `da_khac_phuc = false`, `srs_status = 'urgent'`, `is_due = true`.
 *    - Đúng lần 1 -> `streak_khac_phuc = 1`, `da_khac_phuc = false`, `lan_on_tiep_theo > NOW()`,
 *      `srs_status = 'consolidating'`, rời khỏi hàng đợi đến hạn ngay (`includeResolved=false`).
 *    - Sai lại khi đang củng cố -> reset `streak_khac_phuc = 0`, quay lại `urgent`.
 *    - Đúng 2 lần liên tiếp (0 -> 1 -> 2) -> `da_khac_phuc = true`, `srs_status = 'mastered'`.
 *    - Đánh dấu khắc phục thủ công -> nhảy thẳng `streak_khac_phuc = 2`, `da_khac_phuc = true`.
 * 3. Socratic AI Hint Ladder (`hintLevel = 1 | 2 | 3`) + Chốt chống gian lận phòng thi + Khóa quota nguyên tử.
 */
final class StudentPhase4FunnelSrsAndSocraticTest extends TestCaseHelper
{
    private array $student;

    /** @var string[] */
    private array $createdTopicIds = [];
    /** @var string[] */
    private array $createdQuestionIds = [];
    /** @var string[] */
    private array $createdExamIds = [];
    /** @var string[] */
    private array $createdAttemptIds = [];
    /** @var string[] */
    private array $createdPracticeIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Student Phase4 Tester']);
    }

    protected function tearDown(): void
    {
        $pdo = DatabaseConnection::getInstance();

        foreach ($this->createdAttemptIds as $aid) {
            $pdo->prepare('DELETE FROM cau_tra_loi WHERE ma_bai_lam = :id')->execute([':id' => $aid]);
            $pdo->prepare('DELETE FROM bai_lam WHERE ma_bai_lam = :id')->execute([':id' => $aid]);
        }
        foreach ($this->createdPracticeIds as $pid) {
            $pdo->prepare('DELETE FROM cau_hoi_trong_bai_luyen_tap WHERE ma_bai_luyen_tap = :id')->execute([':id' => $pid]);
            $pdo->prepare('DELETE FROM bai_luyen_tap WHERE ma_bai_luyen_tap = :id')->execute([':id' => $pid]);
        }
        foreach ($this->createdExamIds as $eid) {
            $pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de = :id')->execute([':id' => $eid]);
            $pdo->prepare('DELETE FROM de_thi WHERE ma_de = :id')->execute([':id' => $eid]);
        }
        foreach ($this->createdQuestionIds as $qid) {
            $pdo->prepare('DELETE FROM so_cau_sai WHERE ma_cau_hoi = :id')->execute([':id' => $qid]);
            $pdo->prepare('DELETE FROM cau_tra_loi WHERE ma_cau_hoi = :id')->execute([':id' => $qid]);
            $pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $qid]);
        }
        foreach ($this->createdTopicIds as $tid) {
            $pdo->prepare('DELETE FROM tien_do_chu_de WHERE ma_chu_de = :id')->execute([':id' => $tid]);
            $pdo->prepare('DELETE FROM chu_de WHERE ma_chu_de = :id')->execute([':id' => $tid]);
        }

        $pdo->prepare('DELETE FROM tin_nhan_ai WHERE ma_phien IN (SELECT ma_phien FROM phien_hoi_thoai WHERE ma_tai_khoan = CAST(:acc AS uuid))')
            ->execute([':acc' => $this->student['accountId']]);
        $pdo->prepare('DELETE FROM phien_hoi_thoai WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);
        $pdo->prepare('DELETE FROM han_muc_ai_ngay WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);

        $this->cleanupTestAccount($this->student['accountId']);
        parent::tearDown();
    }

    private function createTestTopic(string $suffix, string $subjectId = 'TOAN'): string
    {
        $pdo = DatabaseConnection::getInstance();
        $topicId = 'CD_P4_' . strtoupper($suffix) . '_' . substr(bin2hex(random_bytes(3)), 0, 6);
        $pdo->prepare(
            "INSERT INTO chu_de (ma_chu_de, ma_mon, ten_chu_de, khoi_lop, thu_tu, la_trong_tam, trang_thai)
             VALUES (:id, :sub, :name, 12, 99, FALSE, 'published')"
        )->execute([
            ':id' => $topicId,
            ':sub' => $subjectId,
            ':name' => 'Chủ đề kiểm thử GĐ4 ' . $suffix,
        ]);
        $this->createdTopicIds[] = $topicId;
        return $topicId;
    }

    private function createTestQuestion(
        string $topicId,
        string $accessTier,
        string $status = 'published',
        string $format = 'nhieu_lua_chon',
        int $correctIndex = 1,
        string $content = 'Đạo hàm của hàm số $y = x^2$ là:'
    ): string {
        $pdo = DatabaseConnection::getInstance();
        $qid = 'CH_P4_' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        $data = $format === 'nhieu_lua_chon'
            ? json_encode(['phuong_an' => ['$x$', '$2x$', '$x^2$', '$2$']], JSON_UNESCAPED_UNICODE)
            : json_encode([
                'menh_de' => [
                    ['id' => 'a', 'text' => 'Mệnh đề a'],
                    ['id' => 'b', 'text' => 'Mệnh đề b'],
                    ['id' => 'c', 'text' => 'Mệnh đề c'],
                    ['id' => 'd', 'text' => 'Mệnh đề d'],
                ],
            ], JSON_UNESCAPED_UNICODE);
        $answer = $format === 'nhieu_lua_chon'
            ? json_encode(['index' => $correctIndex, 'dap_an' => ['A', 'B', 'C', 'D'][$correctIndex]], JSON_UNESCAPED_UNICODE)
            : json_encode(['menh_de' => ['a' => true, 'b' => false, 'c' => true, 'd' => false]], JSON_UNESCAPED_UNICODE);

        $pdo->prepare(
            "INSERT INTO cau_hoi (
                ma_cau_hoi, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
                du_lieu_cau_hoi, dap_an_dung, loi_giai, muc_truy_cap, da_duyet, trang_thai
            ) VALUES (
                :id, :tid, :content, :fmt, 'biet',
                CAST(:data AS jsonb), CAST(:ans AS jsonb), :exp, :tier, :approved, :status
            )"
        )->execute([
            ':id' => $qid,
            ':tid' => $topicId,
            ':content' => $content,
            ':fmt' => $format,
            ':data' => $data,
            ':ans' => $answer,
            ':exp' => 'Ta có $(x^2)\' = 2x$ nên chọn đáp án B.',
            ':tier' => $accessTier,
            ':approved' => $status === 'published' ? 'true' : 'false',
            ':status' => $status,
        ]);
        $this->createdQuestionIds[] = $qid;
        return $qid;
    }

    public function testPublicTrialReturnsAndGradesOnlyPublishedPublicMcq(): void
    {
        $topicId = $this->createTestTopic('TRIAL');
        $qPublic = $this->createTestQuestion($topicId, 'public', 'published', 'nhieu_lua_chon', 1, 'Câu public hợp lệ GĐ4');
        $qFree = $this->createTestQuestion($topicId, 'free', 'published', 'nhieu_lua_chon', 0, 'Câu free bị chặn ở public-trial');
        $qVip = $this->createTestQuestion($topicId, 'vip', 'published', 'nhieu_lua_chon', 2, 'Câu VIP bị chặn ở public-trial');
        $qDraft = $this->createTestQuestion($topicId, 'public', 'draft', 'nhieu_lua_chon', 3, 'Câu draft bị chặn ở public-trial');
        $qTf = $this->createTestQuestion($topicId, 'public', 'published', 'dung_sai', 0, 'Câu đúng sai không thuộc trial MCQ');

        // 1. Guest (không có cookie) gọi GET /api/questions/public-trial
        $listRes = $this->request('GET', '/api/questions/public-trial?limit=10');
        self::assertSame(200, $listRes['status']);
        $items = $listRes['body']['items'] ?? [];
        self::assertIsArray($items);
        self::assertLessThanOrEqual(10, count($items));

        $returnedIds = array_column($items, 'ma_cau_hoi');
        self::assertNotContains($qFree, $returnedIds, 'Câu free không được xuất hiện ở public-trial');
        self::assertNotContains($qVip, $returnedIds, 'Câu VIP không được xuất hiện ở public-trial');
        self::assertNotContains($qDraft, $returnedIds, 'Câu draft không được xuất hiện ở public-trial');
        self::assertNotContains($qTf, $returnedIds, 'Câu đúng/sai không được xuất hiện ở public-trial MCQ');

        foreach ($items as $item) {
            self::assertArrayNotHasKey('dap_an_dung', $item, 'Không được lộ đáp án trước khi nộp');
            self::assertArrayNotHasKey('loi_giai', $item, 'Không được lộ lời giải trước khi nộp');
        }

        // 2. Guest nộp bài gồm cả ID public hợp lệ lẫn ID free/vip/draft trái phép
        $gradeRes = $this->request('POST', '/api/questions/public-trial/grade', [], [
            'answers' => [
                $qPublic => 1,
                $qFree => 0,
                $qVip => 2,
                $qDraft => 3,
            ],
        ]);
        self::assertSame(200, $gradeRes['status']);
        self::assertSame(1, (int) ($gradeRes['body']['total'] ?? -1), 'Chỉ chấm duy nhất câu public published hợp lệ');
        self::assertSame(1, (int) ($gradeRes['body']['correctCount'] ?? -1));
        self::assertCount(1, $gradeRes['body']['items'] ?? []);

        $gradedItem = $gradeRes['body']['items'][0];
        self::assertSame($qPublic, $gradedItem['questionId']);
        self::assertTrue($gradedItem['isCorrect']);
        self::assertSame(1, (int) $gradedItem['correctOptionIndex']);
        self::assertStringContainsString('2x', (string) ($gradedItem['explanation'] ?? ''));

        // 3. Nếu chỉ truyền toàn câu VIP/Free/Draft -> trả về 0 câu được chấm (tuyệt đối không rò rỉ đáp án/lời giải)
        $blockedGrade = $this->request('POST', '/api/questions/public-trial/grade', [], [
            'answers' => [
                $qVip => 2,
                $qFree => 0,
                $qDraft => 3,
            ],
        ]);
        self::assertSame(200, $blockedGrade['status']);
        self::assertSame(0, (int) ($blockedGrade['body']['total'] ?? -1));
        self::assertSame([], $blockedGrade['body']['items'] ?? null);
    }

    public function testMistakeSpacedRepetitionTwoStreakGraduationAndReset(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $topicId1 = $this->createTestTopic('SRS1');
        $topicId2 = $this->createTestTopic('SRS2');
        $q1 = $this->createTestQuestion($topicId1, 'free', 'published', 'nhieu_lua_chon', 1, 'Câu kiểm thử SRS 2-streak');
        $q2 = $this->createTestQuestion($topicId2, 'free', 'published', 'nhieu_lua_chon', 2, 'Câu kiểm thử đánh dấu thủ công');

        // Helper tạo phiên luyện tập 1 câu trong chủ đề cô lập và nộp đáp án
        $runPracticeSingle = function (string $tid, string $qid, int $pickedIdx): array {
            $start = $this->request('POST', '/api/practice/sessions', [], [
                'subjectId' => 'TOAN',
                'topicId' => $tid,
                'questionCount' => 1,
            ], [], $this->student['cookies']);
            self::assertSame(201, $start['status'], 'Start practice failed: ' . json_encode($start['body']));
            $attemptId = (string) ($start['body']['attemptId'] ?? '');
            $practiceId = (string) ($start['body']['practiceId'] ?? '');
            if ($attemptId !== '') {
                $this->createdAttemptIds[] = $attemptId;
            }
            if ($practiceId !== '') {
                $this->createdPracticeIds[] = $practiceId;
            }

            $submit = $this->request('POST', "/api/practice/sessions/{$attemptId}/submit", [], [
                'answers' => [
                    $qid => ['selectedOptionIndex' => $pickedIdx],
                ],
            ], [], $this->student['cookies']);
            self::assertSame(200, $submit['status'], 'Submit practice failed: ' . json_encode($submit['body']));
            return $submit['body'];
        };

        // Bước 1: Trả lời SAI q1 (đáp án đúng là 1, chọn 0) -> vào Sổ câu sai với streak = 0, urgent, is_due = true
        $runPracticeSingle($topicId1, $q1, 0);

        $dueRes1 = $this->request('GET', '/api/practice/mistakes', [], null, [], $this->student['cookies']);
        self::assertSame(200, $dueRes1['status']);
        $foundDue1 = array_values(array_filter($dueRes1['body']['items'] ?? [], fn ($r) => $r['ma_cau_hoi'] === $q1));
        self::assertCount(1, $foundDue1);
        self::assertSame(0, (int) $foundDue1[0]['streak_khac_phuc']);
        self::assertFalse((bool) $foundDue1[0]['da_khac_phuc']);
        self::assertSame('urgent', $foundDue1[0]['srs_status']);
        self::assertTrue((bool) $foundDue1[0]['is_due']);

        // Bước 2: Làm ĐÚNG lần 1 (chọn 1) -> streak = 1, da_khac_phuc = false, srs_status = consolidating, lan_on_tiep_theo > NOW()
        $runPracticeSingle($topicId1, $q1, 1);

        // Hàng đợi đến hạn ngay (includeResolved=false) không còn q1 (giữ tương thích MistakeBookTest)
        $dueRes2 = $this->request('GET', '/api/practice/mistakes', [], null, [], $this->student['cookies']);
        $foundDue2 = array_values(array_filter($dueRes2['body']['items'] ?? [], fn ($r) => $r['ma_cau_hoi'] === $q1));
        self::assertCount(0, $foundDue2, 'Sau lần đúng 1, câu rời hàng đợi đến hạn ngay và hẹn ôn lại sau 24h');

        // Danh sách đầy đủ (includeResolved=true) hiển thị đúng trạng thái consolidating (1/2)
        $allRes2 = $this->request('GET', '/api/practice/mistakes', ['includeResolved' => 'true'], null, [], $this->student['cookies']);
        $foundAll2 = array_values(array_filter($allRes2['body']['items'] ?? [], fn ($r) => $r['ma_cau_hoi'] === $q1));
        self::assertCount(1, $foundAll2);
        self::assertSame(1, (int) $foundAll2[0]['streak_khac_phuc']);
        self::assertFalse((bool) $foundAll2[0]['da_khac_phuc']);
        self::assertSame('consolidating', $foundAll2[0]['srs_status']);
        self::assertNotEmpty($foundAll2[0]['lan_on_tiep_theo']);

        // Bước 3: Làm SAI lại trong giai đoạn củng cố -> reset streak về 0 và quay lại urgent
        $runPracticeSingle($topicId1, $q1, 3);
        $allRes3 = $this->request('GET', '/api/practice/mistakes', ['includeResolved' => 'true'], null, [], $this->student['cookies']);
        $foundAll3 = array_values(array_filter($allRes3['body']['items'] ?? [], fn ($r) => $r['ma_cau_hoi'] === $q1));
        self::assertSame(0, (int) $foundAll3[0]['streak_khac_phuc'], 'Sai lại phải reset streak về 0');
        self::assertSame('urgent', $foundAll3[0]['srs_status']);
        self::assertTrue((bool) $foundAll3[0]['is_due']);

        // Bước 4: Làm ĐÚNG 2 lần liên tiếp (0 -> 1 -> 2) -> tốt nghiệp da_khac_phuc = true, mastered
        $runPracticeSingle($topicId1, $q1, 1);
        $runPracticeSingle($topicId1, $q1, 1);
        $allRes4 = $this->request('GET', '/api/practice/mistakes', ['includeResolved' => 'true'], null, [], $this->student['cookies']);
        $foundAll4 = array_values(array_filter($allRes4['body']['items'] ?? [], fn ($r) => $r['ma_cau_hoi'] === $q1));
        self::assertSame(2, (int) $foundAll4[0]['streak_khac_phuc']);
        self::assertTrue((bool) $foundAll4[0]['da_khac_phuc']);
        self::assertSame('mastered', $foundAll4[0]['srs_status']);
        self::assertNull($foundAll4[0]['lan_on_tiep_theo']);

        // Bước 5: Đánh dấu khắc phục thủ công trên q2 -> streak = 2, mastered
        $runPracticeSingle($topicId2, $q2, 0); // sai trước
        $resolveRes = $this->request('POST', "/api/practice/mistakes/{$q2}/resolve", [], [], [], $this->student['cookies']);
        self::assertSame(200, $resolveRes['status']);

        $rowQ2 = $pdo->prepare(
            'SELECT streak_khac_phuc, da_khac_phuc, lan_on_tiep_theo FROM so_cau_sai WHERE ma_tai_khoan = CAST(:acc AS uuid) AND ma_cau_hoi = :qid'
        );
        $rowQ2->execute([':acc' => $this->student['accountId'], ':qid' => $q2]);
        $q2State = $rowQ2->fetch(PDO::FETCH_ASSOC);
        self::assertSame(2, (int) $q2State['streak_khac_phuc']);
        self::assertTrue((bool) $q2State['da_khac_phuc']);
        self::assertNull($q2State['lan_on_tiep_theo']);
    }

    public function testSocraticHintLadderValidationExamAntiCheatAndQuota(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $accId = $this->student['accountId'];
        $topicId = $this->createTestTopic('SOCRATIC');
        $qId = $this->createTestQuestion($topicId, 'free', 'published', 'nhieu_lua_chon', 1, 'Câu kiểm thử Socratic AI');

        $aiService = new AIService();
        $aiRepo = new AIRepository($pdo);

        // 1. Validate hintLevel không hợp lệ (4) -> 400 BadRequestException
        $validationFailed = false;
        try {
            $aiService->prepareChatTurn($accId, [
                'message' => 'Hỏi gợi ý bước 4',
                'questionId' => $qId,
                'hintLevel' => 4,
            ]);
        } catch (BadRequestException $e) {
            $validationFailed = true;
        }
        self::assertTrue($validationFailed, 'hintLevel ngoài {1,2,3} phải bị từ chối');

        // 2. Ngoài phòng thi: hintLevel = 1 và hintLevel = 3 đều được giữ nguyên
        $prepL1 = $aiService->prepareChatTurn($accId, [
            'message' => 'Nhắc giúp mình công thức',
            'questionId' => $qId,
            'hintLevel' => 1,
        ]);
        self::assertSame(1, $prepL1['hintLevel']);
        self::assertFalse($prepL1['isExamMode']);

        $prepL3 = $aiService->prepareChatTurn($accId, [
            'message' => 'Giải thích lỗi sai chi tiết',
            'questionId' => $qId,
            'hintLevel' => 3,
        ]);
        self::assertSame(3, $prepL3['hintLevel']);
        self::assertFalse($prepL3['isExamMode']);

        // 3. Tạo đề thi + phiên thi đang làm (`dang_lam`) chứa câu hỏi $qId -> hintLevel = 3 phải bị hạ cứng xuống 2 + isExamMode = true
        $examId = 'DE_P4_' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
        $this->createdExamIds[] = $examId;
        $pdo->prepare(
            "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, thang_diem, muc_truy_cap, trang_thai, hien_dap_an)
             VALUES (:id, 'TOAN', 'Đề kiểm thử Socratic', 'thi_thu', 45, 10.0, 'free', 'published', 'sau_khi_nop')"
        )->execute([':id' => $examId]);
        $pdo->prepare(
            "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, thu_tu, diem_toi_da, phan_thi)
             VALUES (:eid, :qid, 1, 0.25, 'phan_I')"
        )->execute([':eid' => $examId, ':qid' => $qId]);

        $attemptId = 'BL_P4_' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        $this->createdAttemptIds[] = $attemptId;
        $pdo->prepare(
            "INSERT INTO bai_lam (ma_bai_lam, ma_tai_khoan, ma_de, che_do, trang_thai, thoi_gian_bat_dau)
             VALUES (:aid, CAST(:acc AS uuid), :eid, 'thi_thu', 'dang_lam', NOW())"
        )->execute([':aid' => $attemptId, ':acc' => $accId, ':eid' => $examId]);

        $prepExam = $aiService->prepareChatTurn($accId, [
            'message' => 'Giải chi tiết và cho mình đáp án câu này',
            'questionId' => $qId,
            'hintLevel' => 3,
        ]);
        self::assertTrue($prepExam['isExamMode'], 'Đang trong phiên thi dang_lam phải bật isExamMode');
        self::assertSame(2, $prepExam['hintLevel'], 'Đang thi tuyệt đối không cho hintLevel = 3, phải hạ xuống tối đa 2');

        // 4. Đề đã nộp nhưng cấu hình `hien_dap_an = 'khong_hien'` -> cũng khóa ở tối đa hintLevel = 2
        $pdo->prepare("UPDATE bai_lam SET trang_thai = 'da_cham', thoi_gian_nop = NOW() WHERE ma_bai_lam = :aid")
            ->execute([':aid' => $attemptId]);
        $pdo->prepare("UPDATE de_thi SET hien_dap_an = 'khong_hien' WHERE ma_de = :eid")
            ->execute([':eid' => $examId]);

        $prepHidden = $aiService->prepareChatTurn($accId, [
            'message' => 'Cho đáp án chi tiết câu này',
            'questionId' => $qId,
            'hintLevel' => 3,
        ]);
        self::assertTrue($prepHidden['isExamMode'], 'Đề ẩn đáp án phải giữ chế độ chống lộ đáp án');
        self::assertSame(2, $prepHidden['hintLevel'], 'Đề ẩn đáp án phải hạ hintLevel = 3 xuống tối đa 2');

        // 5. Hạn mức nguyên tử Free (10 lượt/ngày): đặt 10/10 -> bị chặn kể cả khi hỏi hintLevel = 1
        $pdo->prepare(
            "INSERT INTO han_muc_ai_ngay (ma_tai_khoan, ngay, so_luot)
             VALUES (CAST(:acc AS uuid), (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 10)
             ON CONFLICT (ma_tai_khoan, ngay) DO UPDATE SET so_luot = 10"
        )->execute([':acc' => $accId]);

        $quotaBlocked = null;
        try {
            $aiService->prepareChatTurn($accId, [
                'message' => 'Lượt thứ 11 vượt hạn mức',
                'hintLevel' => 1,
            ]);
        } catch (ForbiddenException $e) {
            $quotaBlocked = $e->errorCode;
        }
        self::assertSame('AI_DAILY_QUOTA_EXCEEDED', $quotaBlocked);
        self::assertSame(10, $aiRepo->getQuota($accId)['usedToday']);
    }
}
