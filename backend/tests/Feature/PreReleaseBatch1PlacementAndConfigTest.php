<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * Kiểm chứng Đợt 1 (`F-01`, `F-04`, `F-07`):
 * 1. Bài đánh giá đầu vào `#14`:
 *    - Bảo vệ RBAC `auth:scholyx` + `study.practice` (Guest 401, QTND/QTV 403).
 *    - Chỉ trả câu hỏi thật đã xuất bản (`trang_thai = 'published'`, `da_duyet = true`, chuỗi cha `published`),
 *      đúng phân tầng `public`/`free` cho Free và mở thêm `vip` cho VIP, ẩn tuyệt đối `dap_an_dung`/`loi_giai`.
 *    - Nếu môn có ít hơn 10 câu (hoặc 0 câu) thì trả đúng số câu thật, không sinh câu giả.
 *    - Chấm điểm 100% ở Backend: chọn đúng có điểm, chọn sai 0 điểm, bỏ trống 0 điểm (tuyệt đối không 10/10 khi bỏ trống!).
 *    - Chống dò đáp án VIP/draft qua ID giả mạo trong `POST /api/practice/placement/grade`.
 * 2. `GET /api/auth/config`: mở công khai trả đủ 4 hạn mức động + `vipSalesEnabled` + `aiEnabled`.
 * 3. `GET /api/lessons`: bài đã mở khóa trả `published_key_points` & `key_formulas` cho Flashcard thật;
 *    bài VIP bị khóa với Free/Guest vẫn xóa sạch `published_key_points` & `key_formulas`.
 */
final class PreReleaseBatch1PlacementAndConfigTest extends TestCaseHelper
{
    private array $freeStudent;
    private array $vipStudent;
    private array $qtnd;
    private array $qtv;

    private string $subjectId;
    private string $emptySubjectId;
    private string $topicId;
    private string $emptyTopicId;
    /** @var string[] */
    private array $createdQuestionIds = [];
    /** @var string[] */
    private array $createdLessonIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->freeStudent = $this->createAuthenticatedUser(['student'], ['fullName' => 'Batch1 Free Student']);
        $this->vipStudent = $this->createAuthenticatedUser(['student'], ['fullName' => 'Batch1 VIP Student']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'Batch1 QTND']);
        $this->qtv = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'Batch1 QTV']);

        $pdo = DatabaseConnection::getInstance();
        // Tách bạch vai trò thuần (gỡ dòng `student` mặc định của TestCaseHelper::createAuthenticatedUser)
        $delStudentRole = $pdo->prepare("DELETE FROM account_roles WHERE account_id = CAST(:acc AS uuid) AND role_id = 'student'");
        $delStudentRole->execute([':acc' => $this->qtnd['accountId']]);
        $delStudentRole->execute([':acc' => $this->qtv['accountId']]);
        $planCode = (string) ($pdo->query('SELECT ma_goi FROM goi_pre ORDER BY thu_tu ASC LIMIT 1')->fetchColumn() ?: 'PRE_30');
        $pdo->prepare(
            "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat)
             VALUES (:id, CAST(:acc AS uuid), :goi, NOW() - INTERVAL '1 hour', NOW() + INTERVAL '30 days', 'active', 'cap_tay')"
        )->execute([
            ':id' => 'SUB_B1_VIP_' . bin2hex(random_bytes(4)),
            ':acc' => $this->vipStudent['accountId'],
            ':goi' => $planCode,
        ]);

        $suffix = strtoupper(bin2hex(random_bytes(4)));
        $this->subjectId = "MON_PL_{$suffix}";
        $this->emptySubjectId = "MON_EMPTY_{$suffix}";
        $this->topicId = "CD_PL_{$suffix}";
        $this->emptyTopicId = "CD_EMPTY_{$suffix}";

        $courseCode = (string) ($pdo->query("SELECT ma_khoa FROM khoa_on_luyen WHERE trang_thai = 'published' ORDER BY thu_tu ASC LIMIT 1")->fetchColumn() ?: 'KHOA_THPT_2026');

        $insMon = $pdo->prepare(
            "INSERT INTO mon_hoc (ma_mon, ma_khoa, ten_mon, thu_tu, he_so_diem, la_mon_bat_buoc, trang_thai)
             VALUES (:ma, :khoa, :ten, 99, 1.0, false, 'published')"
        );
        $insMon->execute([':ma' => $this->subjectId, ':khoa' => $courseCode, ':ten' => "Môn Đánh Giá {$suffix}"]);
        $insMon->execute([':ma' => $this->emptySubjectId, ':khoa' => $courseCode, ':ten' => "Môn Chưa Có Câu {$suffix}"]);

        $insTopic = $pdo->prepare(
            "INSERT INTO chu_de (ma_chu_de, ma_mon, ten_chu_de, khoi_lop, thu_tu, trang_thai)
             VALUES (:cd, :mon, :ten, 12, 1, 'published')"
        );
        $insTopic->execute([':cd' => $this->topicId, ':mon' => $this->subjectId, ':ten' => 'Chủ đề Đánh giá Năng lực']);
        $insTopic->execute([':cd' => $this->emptyTopicId, ':mon' => $this->emptySubjectId, ':ten' => 'Chủ đề Trống']);
    }

    protected function tearDown(): void
    {
        $pdo = DatabaseConnection::getInstance();
        foreach ($this->createdQuestionIds as $qid) {
            $pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $qid]);
        }
        foreach ($this->createdLessonIds as $lid) {
            $pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lid]);
        }
        $pdo->prepare('DELETE FROM chu_de WHERE ma_chu_de IN (:a, :b)')->execute([':a' => $this->topicId, ':b' => $this->emptyTopicId]);
        $pdo->prepare('DELETE FROM mon_hoc WHERE ma_mon IN (:a, :b)')->execute([':a' => $this->subjectId, ':b' => $this->emptySubjectId]);

        $this->cleanupTestAccount($this->freeStudent['accountId']);
        $this->cleanupTestAccount($this->vipStudent['accountId']);
        $this->cleanupTestAccount($this->qtnd['accountId']);
        $this->cleanupTestAccount($this->qtv['accountId']);
        parent::tearDown();
    }

    public function testPlacementSecuritySanitizationPartialEmptyAndServerGrading(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $suffix = strtoupper(bin2hex(random_bytes(3)));

        $qFree1 = "CH_PL_FREE1_{$suffix}";
        $qFree2 = "CH_PL_FREE2_{$suffix}";
        $qVip1 = "CH_PL_VIP1_{$suffix}";
        $qDraft = "CH_PL_DRAFT_{$suffix}";
        $qUnapproved = "CH_PL_UNAPP_{$suffix}";
        $this->createdQuestionIds = [$qFree1, $qFree2, $qVip1, $qDraft, $qUnapproved];

        $insQ = $pdo->prepare(
            "INSERT INTO cau_hoi (
               ma_cau_hoi, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
               du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, muc_truy_cap, trang_thai
             ) VALUES (
               :id, :cd, :nd, 'nhieu_lua_chon', :lvl,
               '{\"phuong_an\":[\"Phương án A\",\"Phương án B\",\"Phương án C\",\"Phương án D\"]}'::jsonb,
               CAST(:ans AS jsonb), :exp, :approved, :tier, :st
             )"
        );

        $insQ->execute([
            ':id' => $qFree1, ':cd' => $this->topicId, ':nd' => 'Câu Free 1 (đáp án A=0)',
            ':lvl' => 'biet', ':ans' => '{"index":0,"dap_an":"A"}', ':exp' => 'Lời giải Free 1',
            ':approved' => 'true', ':tier' => 'public', ':st' => 'published',
        ]);
        $insQ->execute([
            ':id' => $qFree2, ':cd' => $this->topicId, ':nd' => 'Câu Free 2 (đáp án C=2)',
            ':lvl' => 'hieu', ':ans' => '{"index":2,"dap_an":"C"}', ':exp' => 'Lời giải Free 2',
            ':approved' => 'true', ':tier' => 'free', ':st' => 'published',
        ]);
        $insQ->execute([
            ':id' => $qVip1, ':cd' => $this->topicId, ':nd' => 'Câu VIP 1 (đáp án B=1)',
            ':lvl' => 'van_dung', ':ans' => '{"index":1,"dap_an":"B"}', ':exp' => 'Lời giải VIP bí mật',
            ':approved' => 'true', ':tier' => 'vip', ':st' => 'published',
        ]);
        $insQ->execute([
            ':id' => $qDraft, ':cd' => $this->topicId, ':nd' => 'Câu Draft không được lộ',
            ':lvl' => 'biet', ':ans' => '{"index":0}', ':exp' => 'Lời giải Draft',
            ':approved' => 'true', ':tier' => 'public', ':st' => 'draft',
        ]);
        $insQ->execute([
            ':id' => $qUnapproved, ':cd' => $this->topicId, ':nd' => 'Câu chưa duyệt không được lộ',
            ':lvl' => 'biet', ':ans' => '{"index":0}', ':exp' => 'Lời giải chưa duyệt',
            ':approved' => 'false', ':tier' => 'public', ':st' => 'published',
        ]);

        // 1. Bảo mật RBAC: Guest 401, QTND / QTV 403
        self::assertSame(401, $this->request('GET', "/api/practice/placement/questions?subjectId={$this->subjectId}")['status']);
        self::assertSame(401, $this->request('POST', '/api/practice/placement/grade', [], ['subjectId' => $this->subjectId, 'questionIds' => [$qFree1], 'answers' => []])['status']);
        self::assertSame(403, $this->request('GET', "/api/practice/placement/questions?subjectId={$this->subjectId}", [], null, [], $this->qtnd['cookies'])['status']);
        self::assertSame(403, $this->request('GET', "/api/practice/placement/questions?subjectId={$this->subjectId}", [], null, [], $this->qtv['cookies'])['status']);

        // 2. Học sinh Free lấy câu hỏi môn có < 10 câu: chỉ nhận đúng 2 câu public/free, không padding giả, không lộ dap_an_dung
        $freeList = $this->request('GET', "/api/practice/placement/questions?subjectId={$this->subjectId}", [], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $freeList['status'], $freeList['rawBody']);
        self::assertSame(2, $freeList['body']['total']);
        $freeIds = array_column($freeList['body']['items'], 'ma_cau_hoi');
        sort($freeIds);
        $expectedFree = [$qFree1, $qFree2];
        sort($expectedFree);
        self::assertSame($expectedFree, $freeIds);
        foreach ($freeList['body']['items'] as $qItem) {
            self::assertArrayNotHasKey('dap_an_dung', $qItem);
            self::assertArrayNotHasKey('loi_giai', $qItem);
            self::assertArrayNotHasKey('huong_dan_cham', $qItem);
        }

        // 3. Học sinh VIP nhận thêm câu VIP (3 câu), vẫn loại draft/chưa duyệt và vẫn ẩn dap_an_dung
        $vipList = $this->request('GET', "/api/practice/placement/questions?subjectId={$this->subjectId}", [], null, [], $this->vipStudent['cookies']);
        self::assertSame(200, $vipList['status'], $vipList['rawBody']);
        self::assertSame(3, $vipList['body']['total']);
        $vipIds = array_column($vipList['body']['items'], 'ma_cau_hoi');
        self::assertContains($qVip1, $vipIds);
        self::assertNotContains($qDraft, $vipIds);
        self::assertNotContains($qUnapproved, $vipIds);
        foreach ($vipList['body']['items'] as $qItem) {
            self::assertArrayNotHasKey('dap_an_dung', $qItem);
        }

        // 4. Môn trống chưa có câu hỏi -> trả 0 câu sạch sẽ (không sinh câu giả)
        $emptyList = $this->request('GET', "/api/practice/placement/questions?subjectId={$this->emptySubjectId}", [], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $emptyList['status'], $emptyList['rawBody']);
        self::assertSame(0, $emptyList['body']['total']);
        self::assertSame([], $emptyList['body']['items']);

        // 5. Chấm điểm: BỎ TRỐNG HOÀN TOÀN -> PHẢI ĐẠT 0 ĐIỂM (tuyệt đối không còn 10/10!)
        $blankGrade = $this->request('POST', '/api/practice/placement/grade', [], [
            'subjectId' => $this->subjectId,
            'questionIds' => [$qFree1, $qFree2],
            'answers' => [$qFree1 => null],
        ], [], $this->freeStudent['cookies']);
        self::assertSame(200, $blankGrade['status'], $blankGrade['rawBody']);
        self::assertSame(2, $blankGrade['body']['totalQuestions']);
        self::assertSame(0, $blankGrade['body']['correctCount']);
        self::assertSame(0, $blankGrade['body']['wrongCount']);
        self::assertSame(2, $blankGrade['body']['unansweredCount']);
        self::assertEquals(0.0, (float) $blankGrade['body']['score10']);
        self::assertSame('co_ban', $blankGrade['body']['abilityLevel']);

        // 6. Chấm điểm: CHỌN SAI HẾT -> 0 ĐIỂM
        $wrongGrade = $this->request('POST', '/api/practice/placement/grade', [], [
            'subjectId' => $this->subjectId,
            'questionIds' => [$qFree1, $qFree2],
            'answers' => [$qFree1 => 3, $qFree2 => 1],
        ], [], $this->freeStudent['cookies']);
        self::assertSame(200, $wrongGrade['status'], $wrongGrade['rawBody']);
        self::assertSame(0, $wrongGrade['body']['correctCount']);
        self::assertSame(2, $wrongGrade['body']['wrongCount']);
        self::assertSame(0, $wrongGrade['body']['unansweredCount']);
        self::assertEquals(0.0, (float) $wrongGrade['body']['score10']);

        // 7. Chấm điểm: 1 ĐÚNG + 1 BỎ TRỐNG -> 5.0 ĐIỂM
        $mixedGrade = $this->request('POST', '/api/practice/placement/grade', [], [
            'subjectId' => $this->subjectId,
            'questionIds' => [$qFree1, $qFree2],
            'answers' => [$qFree1 => 0, $qFree2 => null],
        ], [], $this->freeStudent['cookies']);
        self::assertSame(200, $mixedGrade['status'], $mixedGrade['rawBody']);
        self::assertSame(1, $mixedGrade['body']['correctCount']);
        self::assertSame(0, $mixedGrade['body']['wrongCount']);
        self::assertSame(1, $mixedGrade['body']['unansweredCount']);
        self::assertEquals(5.0, (float) $mixedGrade['body']['score10']);

        // 8. Chấm điểm: ĐÚNG HẾT -> 10.0 ĐIỂM + Anti-probing: Free gửi kèm ID VIP & Draft bị lọc bỏ hoàn toàn
        $fullGradeWithProbe = $this->request('POST', '/api/practice/placement/grade', [], [
            'subjectId' => $this->subjectId,
            'questionIds' => [$qFree1, $qFree2, $qVip1, $qDraft],
            'answers' => [$qFree1 => 0, $qFree2 => 2, $qVip1 => 1, $qDraft => 0],
        ], [], $this->freeStudent['cookies']);
        self::assertSame(200, $fullGradeWithProbe['status'], $fullGradeWithProbe['rawBody']);
        self::assertSame(2, $fullGradeWithProbe['body']['totalQuestions']);
        self::assertSame(2, $fullGradeWithProbe['body']['correctCount']);
        self::assertEquals(10.0, (float) $fullGradeWithProbe['body']['score10']);
        self::assertSame('gioi', $fullGradeWithProbe['body']['abilityLevel']);
        $returnedIds = array_column($fullGradeWithProbe['body']['items'], 'questionId');
        self::assertNotContains($qVip1, $returnedIds);
        self::assertNotContains($qDraft, $returnedIds);

        // 9. Học sinh VIP chấm câu VIP -> hợp lệ, được tính 10/10
        $vipGrade = $this->request('POST', '/api/practice/placement/grade', [], [
            'subjectId' => $this->subjectId,
            'questionIds' => [$qVip1],
            'answers' => [$qVip1 => 1],
        ], [], $this->vipStudent['cookies']);
        self::assertSame(200, $vipGrade['status'], $vipGrade['rawBody']);
        self::assertSame(1, $vipGrade['body']['correctCount']);
        self::assertEquals(10.0, (float) $vipGrade['body']['score10']);
    }

    public function testPublicAuthConfigExposesDynamicQuotasAndFlagsAndLessonsExposeKeyPointsSafely(): void
    {
        // 1. GET /api/auth/config (Guest truy cập không bị 401, trả đủ 4 hạn mức động + cờ vip/ai)
        $cfgRes = $this->request('GET', '/api/auth/config');
        self::assertSame(200, $cfgRes['status'], $cfgRes['rawBody']);
        self::assertIsBool($cfgRes['body']['registrationEnabled'] ?? null);
        self::assertIsInt($cfgRes['body']['minPasswordLength'] ?? null);
        self::assertIsBool($cfgRes['body']['vipSalesEnabled'] ?? null);
        self::assertIsBool($cfgRes['body']['aiEnabled'] ?? null);
        $limits = $cfgRes['body']['limits'] ?? [];
        self::assertGreaterThan(0, (int) ($limits['freePracticeDailyLimit'] ?? 0));
        self::assertGreaterThan(0, (int) ($limits['freeMistakeBookLimit'] ?? 0));
        self::assertGreaterThan(0, (int) ($limits['freeAiDailyLimit'] ?? 0));
        self::assertGreaterThan(0, (int) ($limits['vipAiDailyLimit'] ?? 0));

        // 2. GET /api/lessons: bài public trả published_key_points & key_formulas; bài vip bị khóa với Free không lộ
        $pdo = DatabaseConnection::getInstance();
        $suffix = strtoupper(bin2hex(random_bytes(3)));
        $pubLesson = "BG_B1_PUB_{$suffix}";
        $vipLesson = "BG_B1_VIP_{$suffix}";
        $this->createdLessonIds = [$pubLesson, $vipLesson];

        $kpJson = json_encode([
            [
                'id' => 'kp-pub-1',
                'order' => 1,
                'title' => 'Công thức trọng tâm kiểm thử',
                'category' => 'cong_thuc',
                'content' => 'Nội dung trọng tâm thật.',
                'formulas' => ['$E = mc^2$'],
            ],
        ], JSON_UNESCAPED_UNICODE);

        $insL = $pdo->prepare(
            "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, cms_published_key_points)
             VALUES (:id, :cd, :title, 'Nội dung bài giảng thật.', 'published', :tier, CAST(:kp AS jsonb))"
        );
        $insL->execute([':id' => $pubLesson, ':cd' => $this->topicId, ':title' => 'Bài Public Flashcard', ':tier' => 'public', ':kp' => $kpJson]);
        $insL->execute([':id' => $vipLesson, ':cd' => $this->topicId, ':title' => 'Bài VIP Bí Mật', ':tier' => 'vip', ':kp' => $kpJson]);

        $freeLessons = $this->request('GET', "/api/lessons?subjectId={$this->subjectId}", [], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $freeLessons['status'], $freeLessons['rawBody']);
        $byId = [];
        foreach ($freeLessons['body']['items'] as $row) {
            $byId[$row['ma_bai_giang']] = $row;
        }
        self::assertArrayHasKey($pubLesson, $byId);
        self::assertFalse((bool) $byId[$pubLesson]['is_locked']);
        self::assertSame(['$E = mc^2$'], $byId[$pubLesson]['key_formulas']);
        self::assertCount(1, $byId[$pubLesson]['published_key_points'] ?? []);

        self::assertArrayHasKey($vipLesson, $byId);
        self::assertTrue((bool) $byId[$vipLesson]['is_locked']);
        self::assertSame([], $byId[$vipLesson]['key_formulas']);
        self::assertArrayNotHasKey('published_key_points', $byId[$vipLesson]);
        self::assertArrayNotHasKey('cms_published_key_points', $byId[$vipLesson]);
    }
}
