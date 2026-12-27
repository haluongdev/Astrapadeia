<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * Student Phase 1 — Kiểm chứng toàn bộ các chốt chặn bảo mật P0:
 * 1. `POST /api/ai/explain-mistake`: chặn khi đang thi, khi đề ẩn đáp án, khi câu hỏi là VIP/draft hoặc tắt consent AI.
 * 2. `/api/curriculum/*`: chặn rò rỉ câu hỏi draft/VIP/đáp án chuẩn, bình luận & KeyPoints của bài VIP/chưa xuất bản.
 * 3. `/api/personalized-learning/roadmap*`: bắt buộc VIP (`403 VIP_REQUIRED`) & kiểm soát AI quota/consent.
 * 4. `/api/practice/sessions`: chặn bypass hạn mức 30 câu/ngày qua prefix `BLT_MISTAKE_*`.
 */
final class StudentPhase1SecurityGatingTest extends TestCaseHelper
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
    private array $createdCurriculumQuestionIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->freeStudent = $this->createAuthenticatedUser(['student'], ['fullName' => 'Free Security Tester']);
        $this->vipStudent = $this->createAuthenticatedUser(['student'], ['fullName' => 'VIP Security Tester']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Security Tester']);

        $pdo = DatabaseConnection::getInstance();
        $planCode = (string) ($pdo->query('SELECT ma_goi FROM goi_pre ORDER BY thu_tu ASC LIMIT 1')->fetchColumn() ?: 'PRE_30');
        $pdo->prepare(
            "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat)
             VALUES (:id, CAST(:acc AS uuid), :goi, NOW() - INTERVAL '1 hour', NOW() + INTERVAL '30 days', 'active', 'cap_tay')"
        )->execute([
            ':id' => 'SUB_SEC_VIP_' . bin2hex(random_bytes(4)),
            ':acc' => $this->vipStudent['accountId'],
            ':goi' => $planCode,
        ]);
    }

    protected function tearDown(): void
    {
        $pdo = DatabaseConnection::getInstance();
        foreach ($this->createdCurriculumQuestionIds as $cqId) {
            $pdo->prepare('DELETE FROM bai_giang_cau_hoi WHERE id = :id')->execute([':id' => $cqId]);
        }
        foreach ($this->createdExamIds as $eId) {
            $pdo->prepare('DELETE FROM bai_lam WHERE ma_de = :id')->execute([':id' => $eId]);
            $pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de = :id')->execute([':id' => $eId]);
            $pdo->prepare('DELETE FROM de_thi WHERE ma_de = :id')->execute([':id' => $eId]);
        }
        foreach ($this->createdQuestionIds as $qId) {
            $pdo->prepare('DELETE FROM cau_tra_loi WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
            $pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
        }
        foreach ($this->createdLessonIds as $lId) {
            $pdo->prepare('DELETE FROM bai_giang_binh_luan WHERE ma_bai_giang = :id')->execute([':id' => $lId]);
            $pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lId]);
        }
        $this->cleanupTestAccount($this->freeStudent['accountId']);
        $this->cleanupTestAccount($this->vipStudent['accountId']);
        $this->cleanupTestAccount($this->qtnd['accountId']);
        parent::tearDown();
    }

    public function testExplainMistakeBlocksActiveExamHiddenSolutionsVipDraftAndConsentOptOut(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $suffix = strtoupper(bin2hex(random_bytes(4)));

        $freeQ = "CH_P1_FREE_{$suffix}";
        $vipQ = "CH_P1_VIP_{$suffix}";
        $draftQ = "CH_P1_DRAFT_{$suffix}";
        $examHidden = "DE_P1_HIDE_{$suffix}";
        $this->createdQuestionIds = [$freeQ, $vipQ, $draftQ];
        $this->createdExamIds = [$examHidden];

        $insQ = $pdo->prepare(
            "INSERT INTO cau_hoi (
               ma_cau_hoi, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
               du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, muc_truy_cap, trang_thai
             )
             VALUES (:id, 'TOAN_KSHS', :nd, 'nhieu_lua_chon', 'biet',
                     '{\"phuong_an\":[\"A\",\"B\",\"C\",\"D\"]}'::jsonb,
                     '{\"index\":0,\"dap_an\":\"A\"}'::jsonb,
                     'Lời giải bí mật của câu hỏi kiểm thử.',
                     true, :tier, :st)"
        );
        $insQ->execute([':id' => $freeQ, ':nd' => 'Câu hỏi Free kiểm thử explain-mistake', ':tier' => 'free', ':st' => 'published']);
        $insQ->execute([':id' => $vipQ, ':nd' => 'Câu hỏi VIP kiểm thử explain-mistake', ':tier' => 'vip', ':st' => 'published']);
        $insQ->execute([':id' => $draftQ, ':nd' => 'Câu hỏi Draft chưa duyệt', ':tier' => 'free', ':st' => 'draft']);

        // 1. Câu hỏi draft -> 404
        $draftRes = $this->request('POST', '/api/ai/explain-mistake', [], [
            'questionId' => $draftQ,
            'studentAnswer' => 'B',
        ], [], $this->freeStudent['cookies']);
        self::assertSame(404, $draftRes['status']);

        // 2. Học sinh Free hỏi câu hỏi VIP -> 403 VIP_REQUIRED
        $vipByFree = $this->request('POST', '/api/ai/explain-mistake', [], [
            'questionId' => $vipQ,
            'studentAnswer' => 'B',
        ], [], $this->freeStudent['cookies']);
        self::assertSame(403, $vipByFree['status']);
        self::assertSame('VIP_REQUIRED', $vipByFree['body']['code'] ?? null);

        // 3. Tạo đề thi có `hien_dap_an = 'khong_hien'` chứa `$freeQ` và mở phiên đang thi (`dang_lam`)
        $pdo->prepare(
            "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, trang_thai, thang_diem, nguong_dat, nam, muc_truy_cap, hien_dap_an)
             VALUES (:id, 'TOAN', 'Đề thi ẩn đáp án P1', 'thi_thu', 45, 'published', 10, 5, 2026, 'free', 'khong_hien')"
        )->execute([':id' => $examHidden]);
        $pdo->prepare(
            "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da)
             VALUES (:de, :q, 'phan_I', 1, 0.25)"
        )->execute([':de' => $examHidden, ':q' => $freeQ]);

        $attemptId = 'BL_P1_EX_' . $suffix;
        $pdo->prepare(
            "INSERT INTO bai_lam (ma_bai_lam, ma_tai_khoan, ma_de, che_do, trang_thai, thoi_gian_bat_dau)
             VALUES (:aid, CAST(:acc AS uuid), :de, 'thi_thu', 'dang_lam', NOW())"
        )->execute([':aid' => $attemptId, ':acc' => $this->freeStudent['accountId'], ':de' => $examHidden]);

        // Đang trong phòng thi -> chặn 403 EXAM_IN_PROGRESS_SOLUTION_LOCKED
        $duringExam = $this->request('POST', '/api/ai/explain-mistake', [], [
            'questionId' => $freeQ,
            'studentAnswer' => 'B',
        ], [], $this->freeStudent['cookies']);
        self::assertSame(403, $duringExam['status']);
        self::assertSame('EXAM_IN_PROGRESS_SOLUTION_LOCKED', $duringExam['body']['code'] ?? null);

        // Sau khi nộp bài nhưng đề cấu hình `hien_dap_an = 'khong_hien'` -> chặn 403 EXAM_SOLUTION_HIDDEN
        $pdo->prepare("UPDATE bai_lam SET trang_thai = 'da_cham', thoi_gian_nop = NOW() WHERE ma_bai_lam = :aid")
            ->execute([':aid' => $attemptId]);

        $hiddenAfterSubmit = $this->request('POST', '/api/ai/explain-mistake', [], [
            'questionId' => $freeQ,
            'studentAnswer' => 'B',
        ], [], $this->freeStudent['cookies']);
        self::assertSame(403, $hiddenAfterSubmit['status']);
        self::assertSame('EXAM_SOLUTION_HIDDEN', $hiddenAfterSubmit['body']['code'] ?? null);

        // 4. Tắt consent `ai_personalization = false` -> chặn 403 AI_CONSENT_REQUIRED
        $pdo->prepare('UPDATE student_profiles SET ai_personalization = false WHERE account_id = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->vipStudent['accountId']]);
        $noConsent = $this->request('POST', '/api/ai/explain-mistake', [], [
            'questionId' => $vipQ,
            'studentAnswer' => 'B',
        ], [], $this->vipStudent['cookies']);
        self::assertSame(403, $noConsent['status']);
        self::assertSame('AI_CONSENT_REQUIRED', $noConsent['body']['code'] ?? null);
    }

    public function testCurriculumEndpointsBlockDraftVipCommentsKeyPointsAndStripAnswers(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $suffix = strtoupper(bin2hex(random_bytes(4)));

        $publicLesson = "BG_P1_PUB_{$suffix}";
        $vipLesson = "BG_P1_VIP_{$suffix}";
        $draftLesson = "BG_P1_DRF_{$suffix}";
        $this->createdLessonIds = [$publicLesson, $vipLesson, $draftLesson];

        $insL = $pdo->prepare(
            "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, thoi_luong_phut, thu_tu, cms_published_key_points)
             VALUES (:id, 'TOAN_KSHS', :title, 'Nội dung bài học', :st, :tier, 20, 1, :kp::jsonb)"
        );
        $kpJson = json_encode([['id' => 'KP1', 'title' => 'Trọng tâm', 'content' => 'Nội dung trọng tâm']], JSON_UNESCAPED_UNICODE);
        $insL->execute([':id' => $publicLesson, ':title' => 'Bài Public P1', ':st' => 'published', ':tier' => 'public', ':kp' => $kpJson]);
        $insL->execute([':id' => $vipLesson, ':title' => 'Bài VIP P1', ':st' => 'published', ':tier' => 'vip', ':kp' => $kpJson]);
        $insL->execute([':id' => $draftLesson, ':title' => 'Bài Draft P1', ':st' => 'draft', ':tier' => 'free', ':kp' => $kpJson]);

        $qPubFree = "CQ_P1_PF_{$suffix}";
        $qPubDraft = "CQ_P1_PD_{$suffix}";
        $qPubVip = "CQ_P1_PV_{$suffix}";
        $this->createdCurriculumQuestionIds = [$qPubFree, $qPubDraft, $qPubVip];

        $insCq = $pdo->prepare(
            "INSERT INTO bai_giang_cau_hoi (id, ma_bai_giang, ma_mon, ma_chu_de, khoi_lop, source_type, trang_thai, phien_ban, payload)
             VALUES (:id, :lid, 'TOAN', 'TOAN_KSHS', 12, 'lesson', :st, 1, :payload::jsonb)"
        );
        $insCq->execute([
            ':id' => $qPubFree,
            ':lid' => $publicLesson,
            ':st' => 'published',
            ':payload' => json_encode([
                'id' => $qPubFree,
                'lessonId' => $publicLesson,
                'subjectId' => 'toan',
                'type' => 'choice',
                'content' => 'Câu hỏi công khai đã xuất bản',
                'options' => ['A', 'B', 'C', 'D'],
                'correctOptionIndex' => 2,
                'explanation' => 'Lời giải ẩn với Khách',
                'accessTier' => 'free',
            ], JSON_UNESCAPED_UNICODE),
        ]);
        $insCq->execute([
            ':id' => $qPubDraft,
            ':lid' => $publicLesson,
            ':st' => 'draft',
            ':payload' => json_encode([
                'id' => $qPubDraft,
                'lessonId' => $publicLesson,
                'subjectId' => 'toan',
                'type' => 'choice',
                'content' => 'Câu hỏi nháp không được lộ',
                'options' => ['A', 'B', 'C', 'D'],
                'correctOptionIndex' => 0,
                'accessTier' => 'free',
            ], JSON_UNESCAPED_UNICODE),
        ]);
        $insCq->execute([
            ':id' => $qPubVip,
            ':lid' => $publicLesson,
            ':st' => 'published',
            ':payload' => json_encode([
                'id' => $qPubVip,
                'lessonId' => $publicLesson,
                'subjectId' => 'toan',
                'type' => 'choice',
                'content' => 'Câu hỏi VIP trong bài công khai',
                'options' => ['A', 'B', 'C', 'D'],
                'correctOptionIndex' => 1,
                'accessTier' => 'vip',
            ], JSON_UNESCAPED_UNICODE),
        ]);

        // 1. Bài Draft bị chặn 404 với cả Guest & Free trên key-points, comments, questions
        self::assertSame(404, $this->request('GET', "/api/curriculum/lessons/{$draftLesson}/key-points", [], null, [], $this->freeStudent['cookies'])['status']);
        self::assertSame(404, $this->request('GET', "/api/curriculum/lessons/{$draftLesson}/comments", [], null, [], $this->freeStudent['cookies'])['status']);
        self::assertSame(404, $this->request('GET', "/api/curriculum/lessons/{$draftLesson}/questions", [], null, [], $this->freeStudent['cookies'])['status']);

        // 2. Bài VIP bị chặn 401 với Guest và 403 VIP_REQUIRED với Free (nhưng VIP đọc được 200)
        self::assertSame(401, $this->request('GET', "/api/curriculum/lessons/{$vipLesson}/key-points")['status']);
        self::assertSame(403, $this->request('GET', "/api/curriculum/lessons/{$vipLesson}/key-points", [], null, [], $this->freeStudent['cookies'])['status']);
        self::assertSame(403, $this->request('GET', "/api/curriculum/lessons/{$vipLesson}/comments", [], null, [], $this->freeStudent['cookies'])['status']);
        self::assertSame(403, $this->request('POST', "/api/curriculum/lessons/{$vipLesson}/comments", [], ['content' => 'Bình luận lậu'], [], $this->freeStudent['cookies'])['status']);
        self::assertSame(200, $this->request('GET', "/api/curriculum/lessons/{$vipLesson}/key-points", [], null, [], $this->vipStudent['cookies'])['status']);

        // 3. Guest đọc câu hỏi bài public: KHÔNG thấy câu draft, KHÔNG thấy câu VIP, và BỊ ẨN đáp án + lời giải
        $guestQs = $this->request('GET', "/api/curriculum/lessons/{$publicLesson}/questions");
        self::assertSame(200, $guestQs['status'], $guestQs['rawBody']);
        $guestIds = array_column($guestQs['body']['items'] ?? [], 'id');
        self::assertContains($qPubFree, $guestIds);
        self::assertNotContains($qPubDraft, $guestIds);
        self::assertNotContains($qPubVip, $guestIds);
        self::assertArrayNotHasKey('correctOptionIndex', $guestQs['body']['items'][0]);
        self::assertArrayNotHasKey('explanation', $guestQs['body']['items'][0]);

        // 4. `/api/curriculum/practice/assembled-set` bắt buộc đăng nhập (Guest -> 401), Free không thấy câu VIP & không có đáp án
        $guestSet = $this->request('GET', '/api/curriculum/practice/assembled-set', ['lessonId' => $publicLesson, 'count' => '5']);
        self::assertSame(401, $guestSet['status']);

        $freeSet = $this->request('GET', '/api/curriculum/practice/assembled-set', ['lessonId' => $publicLesson, 'count' => '5'], null, [], $this->freeStudent['cookies']);
        self::assertSame(200, $freeSet['status'], $freeSet['rawBody']);
        foreach ($freeSet['body']['items'] as $it) {
            self::assertNotSame($qPubDraft, $it['id'] ?? null);
            self::assertNotSame($qPubVip, $it['id'] ?? null);
            self::assertArrayNotHasKey('correctOptionIndex', $it);
            self::assertArrayNotHasKey('shortAnswerKey', $it);
            self::assertArrayNotHasKey('explanation', $it);
        }
    }

    public function testRoadmapRequiresVipAndPracticeBlocksMistakePrefixQuotaBypass(): void
    {
        $pdo = DatabaseConnection::getInstance();

        // 1. Free student bị chặn 403 VIP_REQUIRED ở GET/POST /api/personalized-learning/roadmap
        $freeGetRm = $this->request('GET', '/api/personalized-learning/roadmap', [], null, [], $this->freeStudent['cookies']);
        self::assertSame(403, $freeGetRm['status']);
        self::assertSame('VIP_REQUIRED', $freeGetRm['body']['code'] ?? null);

        $freePostRm = $this->request('POST', '/api/personalized-learning/roadmap', [], [
            'dailyMinutes' => 60,
            'examDate' => '2026-06-11',
        ], [], $this->freeStudent['cookies']);
        self::assertSame(403, $freePostRm['status']);
        self::assertSame('VIP_REQUIRED', $freePostRm['body']['code'] ?? null);

        // VIP student vẫn tạo & xem roadmap thành công
        $vipPostRm = $this->request('POST', '/api/personalized-learning/roadmap', [], [
            'dailyMinutes' => 60,
            'examDate' => '2026-06-11',
        ], [], $this->vipStudent['cookies']);
        self::assertContains($vipPostRm['status'], [200, 201], $vipPostRm['rawBody']);

        // 2. Chặn bypass quota 30 câu/ngày bằng `practiceId: "BLT_MISTAKE_BYPASS"` với `retryMistakes: false`
        $pracId = (string) $pdo->query("SELECT ma_bai FROM bai_luyen_tap WHERE ma_bai NOT LIKE 'BLT_MISTAKE_%' LIMIT 1")->fetchColumn();
        $pdo->prepare(
            "INSERT INTO bai_lam (ma_bai_lam, ma_tai_khoan, ma_bai_luyen_tap, che_do, trang_thai, so_cau_dung, so_cau_sai, thoi_gian_bat_dau, thoi_gian_nop)
             VALUES (:id, CAST(:acc AS uuid), :prac, 'luyen_tap', 'da_cham', 25, 5, NOW(), NOW())"
        )->execute([
            ':id' => 'BL_P1_QUOTA_' . bin2hex(random_bytes(4)),
            ':acc' => $this->freeStudent['accountId'],
            ':prac' => $pracId,
        ]);

        // Học sinh Free đã dùng hết 30/30 câu hôm nay -> thử gửi prefix `BLT_MISTAKE_BYPASS` PHẢI bị chặn 403 DAILY_QUOTA_EXCEEDED
        $bypassAttempt = $this->request('POST', '/api/practice/sessions', [], [
            'practiceId' => 'BLT_MISTAKE_BYPASS_999',
            'retryMistakes' => false,
            'subjectId' => 'TOAN',
            'questionCount' => 5,
        ], [], $this->freeStudent['cookies']);
        self::assertSame(403, $bypassAttempt['status'], $bypassAttempt['rawBody']);
        self::assertSame('DAILY_QUOTA_EXCEEDED', $bypassAttempt['body']['code'] ?? null);
    }
}
