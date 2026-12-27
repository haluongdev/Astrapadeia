<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use PDO;
use Scholyx\Modules\AI\Repositories\AIRepository;
use Scholyx\Modules\AI\Services\AIService;
use Scholyx\Modules\Practice\Repositories\PracticeRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Tests\TestCaseHelper;

/**
 * Student Phase 3 — Kiểm chứng:
 * 1. Quota AI (`han_muc_ai_ngay`): dùng ngày theo múi giờ Việt Nam `(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`
 *    và giữ chỗ nguyên tử (+1) trong Pha 1 dưới `pg_advisory_xact_lock` (chống race condition vượt hạn mức).
 * 2. Quota luyện tập Free 30 câu/ngày: reset chuẩn theo 00:00 giờ Việt Nam (`Asia/Ho_Chi_Minh`).
 * 3. Thống kê năng lực công bằng cho câu Đúng/Sai (`p2_tf4` đúng 3/4 ý -> 50% thay vì 0%) trên `tien_do_chu_de`,
 *    `ProgressRepository::computeTopicMastery` và `AnalyticsRepository::getCognitiveLevelBreakdown`;
 *    đồng thời loại bài `cho_cham` khỏi điểm trung bình `averageScore` ở `GET /api/progress`.
 * 4. Phản hồi báo lỗi (`POST /api/feedback`) nhận chuẩn `questionId` / `lessonId` / `examId` và đồng bộ `relatedId`
 *    khớp deep-link của `qtnd`.
 */
final class StudentPhase3QuotaTzMasteryAndFeedbackTest extends TestCaseHelper
{
    private array $student;
    private array $qtnd;

    /** @var string[] */
    private array $createdTopicIds = [];
    /** @var string[] */
    private array $createdQuestionIds = [];
    /** @var string[] */
    private array $createdAttemptIds = [];
    /** @var int[] */
    private array $createdFeedbackIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Student Phase3 Tester']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Phase3 Tester']);
    }

    protected function tearDown(): void
    {
        $pdo = DatabaseConnection::getInstance();
        foreach ($this->createdFeedbackIds as $fbId) {
            $pdo->prepare('DELETE FROM phan_hoi WHERE ma_phan_hoi = :id')->execute([':id' => $fbId]);
        }
        foreach ($this->createdAttemptIds as $aid) {
            $pdo->prepare('DELETE FROM cau_tra_loi WHERE ma_bai_lam = :id')->execute([':id' => $aid]);
            $pdo->prepare('DELETE FROM bai_lam WHERE ma_bai_lam = :id')->execute([':id' => $aid]);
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
        $pdo->prepare('DELETE FROM han_muc_ai_ngay WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);
        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($this->qtnd['accountId']);
        parent::tearDown();
    }

    public function testAiQuotaUsesVietnamDateAndReservesAtomicallyInPhase1(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $accId = $this->student['accountId'];
        $aiRepo = new AIRepository($pdo);

        // 1. Chèn 10 lượt ở ngày HÔM QUA theo giờ Việt Nam -> không được tính vào hạn mức hôm nay
        $pdo->prepare(
            "INSERT INTO han_muc_ai_ngay (ma_tai_khoan, ngay, so_luot)
             VALUES (CAST(:acc AS uuid), ((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - INTERVAL '1 day')::date, 10)
             ON CONFLICT (ma_tai_khoan, ngay) DO UPDATE SET so_luot = 10"
        )->execute([':acc' => $accId]);

        $statusRes = $this->request('GET', '/api/ai/status', [], null, [], $this->student['cookies']);
        self::assertSame(200, $statusRes['status']);
        self::assertSame(0, (int) ($statusRes['body']['quota']['usedToday'] ?? -1));
        self::assertSame(10, (int) ($statusRes['body']['quota']['remainingToday'] ?? -1));

        // 2. Đặt hôm nay (giờ VN) đã dùng 9/10 lượt -> gọi prepareChatTurn() giữ chỗ (+1) ngay trong Pha 1 thành 10/10
        $pdo->prepare(
            "INSERT INTO han_muc_ai_ngay (ma_tai_khoan, ngay, so_luot)
             VALUES (CAST(:acc AS uuid), (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 9)
             ON CONFLICT (ma_tai_khoan, ngay) DO UPDATE SET so_luot = 9"
        )->execute([':acc' => $accId]);

        $aiService = new AIService();
        $prep = $aiService->prepareChatTurn($accId, [
            'message' => 'Giải thích nhanh đạo hàm hàm hợp bậc 2',
            'subjectId' => 'TOAN',
        ]);
        self::assertNotEmpty($prep['sessionId'] ?? '');

        // Ngay sau Pha 1 (trước khi chạy Pha 2), DB đã ghi nhận 10/10 lượt
        $quotaAfterReserve = $aiRepo->getQuota($accId);
        self::assertSame(10, $quotaAfterReserve['usedToday']);
        self::assertSame(0, $quotaAfterReserve['remainingToday']);

        // 3. Yêu cầu thứ 11 (giả lập tab song song) bị chặn cứng ngay tại Pha 1
        $blockedCode = null;
        try {
            $aiService->prepareChatTurn($accId, ['message' => 'Câu hỏi thứ 11 vượt hạn mức']);
        } catch (ForbiddenException $e) {
            $blockedCode = $e->errorCode;
        }
        self::assertSame('AI_DAILY_QUOTA_EXCEEDED', $blockedCode);
        self::assertSame(10, $aiRepo->getQuota($accId)['usedToday'], 'Không được vượt quá 10 lượt');

        // 4. explainMistake cũng bị chặn khi hết 10/10 lượt
        $explainBlocked = $this->request('POST', '/api/ai/explain-mistake', [], [
            'questionContent' => 'Tính đạo hàm của y = x^2',
            'studentAnswer' => 'x',
        ], [], $this->student['cookies']);
        self::assertSame(403, $explainBlocked['status']);
        self::assertSame('AI_DAILY_QUOTA_EXCEEDED', $explainBlocked['body']['code'] ?? null);

        // 5. Hoàn lượt khi Pha 2 lỗi -> giảm đúng ngày hôm nay giờ VN về 9
        $aiService->refundChatTurn($accId);
        self::assertSame(9, $aiRepo->getQuota($accId)['usedToday']);
    }

    public function testFreePracticeQuotaResetsAtVietnamMidnight(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $accId = $this->student['accountId'];
        $pracId = (string) ($pdo->query("SELECT ma_bai FROM bai_luyen_tap WHERE ma_bai NOT LIKE 'BLT_MISTAKE_%' LIMIT 1")->fetchColumn() ?: '');
        self::assertNotSame('', $pracId);

        $suffix = strtoupper(bin2hex(random_bytes(4)));
        $yesterdayAttempt = "BL_P3_YEST_{$suffix}";
        $todayAttempt = "BL_P3_TDAY_{$suffix}";
        $this->createdAttemptIds[] = $yesterdayAttempt;
        $this->createdAttemptIds[] = $todayAttempt;

        // Bài làm lúc 23:55 hôm qua theo giờ Việt Nam (25 câu) -> KHÔNG được tính vào hôm nay
        $pdo->prepare(
            "INSERT INTO bai_lam (
                ma_bai_lam, ma_tai_khoan, ma_bai_luyen_tap, che_do, trang_thai,
                so_cau_dung, so_cau_sai, thoi_gian_bat_dau, thoi_gian_nop
             )
             VALUES (
                :id, CAST(:acc AS uuid), :prac, 'luyen_tap', 'da_cham',
                20, 5,
                (date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '5 minutes',
                (date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '1 minute'
             )"
        )->execute([':id' => $yesterdayAttempt, ':acc' => $accId, ':prac' => $pracId]);

        $quotaOnlyYesterday = $this->request('GET', '/api/practice/quota', [], null, [], $this->student['cookies']);
        self::assertSame(200, $quotaOnlyYesterday['status']);
        self::assertSame(0, (int) ($quotaOnlyYesterday['body']['usedToday'] ?? -1));
        self::assertSame(30, (int) ($quotaOnlyYesterday['body']['remainingToday'] ?? -1));

        // Bài làm lúc 00:05 hôm nay theo giờ Việt Nam (12 câu) -> ĐƯỢC tính đúng 12 câu
        $pdo->prepare(
            "INSERT INTO bai_lam (
                ma_bai_lam, ma_tai_khoan, ma_bai_luyen_tap, che_do, trang_thai,
                so_cau_dung, so_cau_sai, thoi_gian_bat_dau, thoi_gian_nop
             )
             VALUES (
                :id, CAST(:acc AS uuid), :prac, 'luyen_tap', 'da_cham',
                10, 2,
                (date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh') + INTERVAL '5 minutes',
                (date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh') + INTERVAL '10 minutes'
             )"
        )->execute([':id' => $todayAttempt, ':acc' => $accId, ':prac' => $pracId]);

        $quotaToday = $this->request('GET', '/api/practice/quota', [], null, [], $this->student['cookies']);
        self::assertSame(200, $quotaToday['status']);
        self::assertSame(12, (int) ($quotaToday['body']['usedToday'] ?? -1));
        self::assertSame(18, (int) ($quotaToday['body']['remainingToday'] ?? -1));
    }

    public function testPartialCreditTf4MasteryAndChoChamExcludedFromAverageScore(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $accId = $this->student['accountId'];
        $suffix = strtoupper(bin2hex(random_bytes(4)));

        $topicId = "CD_P3_TF4_{$suffix}";
        $qId = "CH_P3_TF4_{$suffix}";
        $gradedAttempt = "BL_P3_GRD_{$suffix}";
        $pendingAttempt = "BL_P3_PND_{$suffix}";
        $this->createdTopicIds[] = $topicId;
        $this->createdQuestionIds[] = $qId;
        $this->createdAttemptIds[] = $gradedAttempt;
        $this->createdAttemptIds[] = $pendingAttempt;

        $pdo->prepare(
            "INSERT INTO chu_de (ma_chu_de, ma_mon, ten_chu_de, thu_tu, trang_thai)
             VALUES (:tid, 'TOAN', 'Chủ đề kiểm thử Đúng/Sai P3', 98, 'published')"
        )->execute([':tid' => $topicId]);

        $pdo->prepare(
            "INSERT INTO cau_hoi (
                ma_cau_hoi, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
                du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, muc_truy_cap, trang_thai
             )
             VALUES (
                :qid, :tid, 'Câu Đúng/Sai 4 mệnh đề kiểm thử tỷ lệ điểm', 'dung_sai', 'hieu',
                '{\"menh_de\":[{\"id\":\"a\",\"text\":\"Ý a\"},{\"id\":\"b\",\"text\":\"Ý b\"},{\"id\":\"c\",\"text\":\"Ý c\"},{\"id\":\"d\",\"text\":\"Ý d\"}]}'::jsonb,
                '{\"menh_de\":{\"a\":true,\"b\":false,\"c\":true,\"d\":false}}'::jsonb,
                'Lời giải mẫu', true, 'free', 'published'
             )"
        )->execute([':qid' => $qId, ':tid' => $topicId]);

        $pracId = (string) ($pdo->query("SELECT ma_bai FROM bai_luyen_tap WHERE ma_bai NOT LIKE 'BLT_MISTAKE_%' LIMIT 1")->fetchColumn() ?: '');
        $examId = (string) ($pdo->query("SELECT ma_de FROM de_thi WHERE trang_thai = 'published' LIMIT 1")->fetchColumn() ?: '');
        self::assertNotSame('', $pracId);
        self::assertNotSame('', $examId);

        // Bài đã chấm điểm 8.0, có câu p2_tf4 đúng 3/4 ý => diem_dat = 0.50 / diem_toi_da = 1.00 (50%)
        $pdo->prepare(
            "INSERT INTO bai_lam (
                ma_bai_lam, ma_tai_khoan, ma_bai_luyen_tap, che_do, trang_thai, tong_diem,
                so_cau_dung, so_cau_sai, so_cau_bo_trong, thoi_gian_bat_dau, thoi_gian_nop
             )
             VALUES (:aid, CAST(:acc AS uuid), :prac, 'luyen_tap', 'da_cham', 8.00, 0, 1, 0, NOW() - INTERVAL '10 minutes', NOW())"
        )->execute([':aid' => $gradedAttempt, ':acc' => $accId, ':prac' => $pracId]);

        $pdo->prepare(
            "INSERT INTO cau_tra_loi (
                ma_bai_lam, ma_cau_hoi, dap_an_da_luu, diem_dat, diem_toi_da
             )
             VALUES (:aid, :qid, '{\"menh_de\":{\"a\":true,\"b\":false,\"c\":true,\"d\":true}}'::jsonb, 0.50, 1.00)"
        )->execute([':aid' => $gradedAttempt, ':qid' => $qId]);

        // Bài tự luận đang chờ chấm (cho_cham) với điểm tạm 0.00 -> KHÔNG được kéo tụt averageScore!
        $pdo->prepare(
            "INSERT INTO bai_lam (
                ma_bai_lam, ma_tai_khoan, ma_de, che_do, trang_thai, tong_diem,
                so_cau_dung, so_cau_sai, so_cau_bo_trong, thoi_gian_bat_dau, thoi_gian_nop
             )
             VALUES (:aid, CAST(:acc AS uuid), :de, 'thi_thu', 'cho_cham', 0.00, 0, 0, 0, NOW() - INTERVAL '5 minutes', NOW())"
        )->execute([':aid' => $pendingAttempt, ':acc' => $accId, ':de' => $examId]);

        // 1. Đồng bộ `tien_do_chu_de` theo tỷ lệ điểm đạt thực tế -> phải ghi nhận 0.50 thay vì 0.00
        (new PracticeRepository($pdo))->syncTopicMasteryForAccount($accId, [$topicId]);
        $tdStmt = $pdo->prepare(
            'SELECT td.muc_thanh_thao, td.ti_le_dung_hieu
             FROM tien_do_chu_de td
             JOIN ho_so_hoc_tap hs ON hs.ma_ho_so = td.ma_ho_so
             WHERE hs.ma_tai_khoan = CAST(:acc AS uuid) AND td.ma_chu_de = :tid'
        );
        $tdStmt->execute([':acc' => $accId, ':tid' => $topicId]);
        $tdRow = $tdStmt->fetch(PDO::FETCH_ASSOC);
        self::assertIsArray($tdRow);
        self::assertEquals(0.5, (float) ($tdRow['muc_thanh_thao'] ?? -1));
        self::assertEquals(0.5, (float) ($tdRow['ti_le_dung_hieu'] ?? -1));

        // 2. GET /api/progress -> averageScore phải bằng 8.0 (bỏ qua bài cho_cham), và topic mastery_ratio = 0.5
        $progRes = $this->request('GET', '/api/progress', [], null, [], $this->student['cookies']);
        self::assertSame(200, $progRes['status']);
        self::assertEquals(8.0, (float) ($progRes['body']['overview']['averageScore'] ?? -1));

        $foundTopic = null;
        foreach (($progRes['body']['topics'] ?? []) as $t) {
            if (($t['ma_chu_de'] ?? '') === $topicId) {
                $foundTopic = $t;
                break;
            }
        }
        self::assertNotNull($foundTopic);
        self::assertEquals(0.5, (float) ($foundTopic['mastery_ratio'] ?? -1));

        // 3. GET /api/analytics -> mức 'hieu' có accuracyPercent = 50.0 (theo điểm đạt 0.5/1.0)
        $analyticsRes = $this->request('GET', '/api/analytics', ['subjectId' => 'TOAN'], null, [], $this->student['cookies']);
        self::assertSame(200, $analyticsRes['status']);
        $hieuRow = null;
        foreach (($analyticsRes['body']['cognitiveBreakdown'] ?? []) as $lvl) {
            if (($lvl['level'] ?? '') === 'hieu') {
                $hieuRow = $lvl;
                break;
            }
        }
        self::assertNotNull($hieuRow);
        self::assertEquals(50.0, (float) ($hieuRow['accuracyPercent'] ?? -1));
    }

    public function testFeedbackStoresStructuredContextIdsForQtndDeepLinks(): void
    {
        $suffix = strtoupper(bin2hex(random_bytes(4)));
        $qId = "CH_P3_FB_{$suffix}";
        $lId = "BG_P3_FB_{$suffix}";
        $eId = "DE_P3_FB_{$suffix}";

        $resQ = $this->request('POST', '/api/feedback', [], [
            'type' => 'general',
            'questionId' => $qId,
            'examId' => $eId,
            'content' => 'Đáp án câu hỏi bị thiếu dấu trừ ở bước cuối',
        ], [], $this->student['cookies']);
        self::assertSame(201, $resQ['status']);
        self::assertSame('question_error', $resQ['body']['item']['type'] ?? null);
        self::assertSame($qId, $resQ['body']['item']['relatedId'] ?? null);
        if (isset($resQ['body']['item']['id'])) {
            $this->createdFeedbackIds[] = (int) $resQ['body']['item']['id'];
        }

        $resL = $this->request('POST', '/api/feedback', [], [
            'type' => 'general',
            'lessonId' => $lId,
            'content' => 'Video bài giảng bị lệch mốc thời gian mục 2',
        ], [], $this->student['cookies']);
        self::assertSame(201, $resL['status']);
        self::assertSame('lesson_error', $resL['body']['item']['type'] ?? null);
        self::assertSame($lId, $resL['body']['item']['relatedId'] ?? null);
        if (isset($resL['body']['item']['id'])) {
            $this->createdFeedbackIds[] = (int) $resL['body']['item']['id'];
        }

        $resE = $this->request('POST', '/api/feedback', [], [
            'type' => 'question_error',
            'examId' => $eId,
            'content' => 'Đề thi thử cần kiểm tra lại thời gian làm bài',
        ], [], $this->student['cookies']);
        self::assertSame(201, $resE['status']);
        self::assertSame($eId, $resE['body']['item']['relatedId'] ?? null);
        if (isset($resE['body']['item']['id'])) {
            $this->createdFeedbackIds[] = (int) $resE['body']['item']['id'];
        }

        // QTND đọc danh sách phản hồi thấy đủ 3 bản ghi kèm relatedId cho deep-link
        $qtndList = $this->request('GET', '/api/feedback', [], null, [], $this->qtnd['cookies']);
        self::assertSame(200, $qtndList['status']);
        $relatedIds = array_column($qtndList['body']['items'] ?? [], 'relatedId');
        self::assertContains($qId, $relatedIds);
        self::assertContains($lId, $relatedIds);
        self::assertContains($eId, $relatedIds);
    }
}
