<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\DB;
use PDO;
use Scholyx\Modules\Cms\Repositories\AssetRepository;
use Scholyx\Modules\System\Repositories\SystemRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * Kiểm chứng đồng bộ chéo Đợt 2 (`qtnd` ↔ `Học sinh`):
 * - [F-11]: Phúc khảo câu `p2_tf4` (`dung_sai`) cập nhật `dung_sai_tung_y`, tự tính điểm QĐ 764, đồng bộ
 *   `tong_diem` / `diem_theo_chu_de` / `so_cau_sai` (không phá Spaced Repetition của lần sai khác),
 *   và Answer Sheet Inspector trả `xao_tron_cau`, `xao_tron_phuong_an`, `thu_tu_hien_thi`.
 * - [F-04]: Báo lỗi câu hỏi trong phòng thi giữ đủ `questionId` + `examId` (`STRICT-*`),
 *   trả lời phản hồi gửi thông báo trỏ `feedback-inbox:{id}` và `GET /api/feedback` trả toàn văn (>240 ký tự).
 * - [F-08]: Xóa mềm bình luận cha trong `bai_giang_binh_luan` tự động xóa mềm luôn reply con (`parent_id`).
 * - [F-13]: Đổi mỗi `muc_truy_cap` của tài liệu RAG không re-embed lại nhưng vẫn xóa `rag_semantic_cache`.
 * - [F-14, F-15]: `AssetRepository::listQuery()` đếm đủ `og_image_count`; `SystemRepository::overview()`
 *   chỉ đếm VIP còn hiệu lực từ `dang_ky_pre` (không đếm nhầm tài khoản đã bị thu hồi VIP).
 */
final class CrossSyncBatch2Test extends TestCaseHelper
{
    private PDO $pdo;
    private array $qtnd;
    private array $student;

    /** @var string[] */
    private array $createdExamIds = [];
    /** @var string[] */
    private array $createdQuestionIds = [];
    /** @var string[] */
    private array $createdLessonIds = [];
    /** @var string[] */
    private array $createdRagDocIds = [];
    /** @var string[] */
    private array $createdAssetIds = [];
    /** @var string[] */
    private array $createdTxIds = [];
    /** @var string[] */
    private array $createdSubIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Batch 2']);
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Student Batch 2']);
    }

    protected function tearDown(): void
    {
        $this->pdo->prepare('DELETE FROM bai_lam WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);
        $this->pdo->prepare('DELETE FROM thong_bao WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);
        $this->pdo->prepare('DELETE FROM phan_hoi WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);

        foreach ($this->createdSubIds as $subId) {
            $this->pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_dang_ky = :id')->execute([':id' => $subId]);
        }
        foreach ($this->createdTxIds as $txId) {
            $this->pdo->prepare('DELETE FROM giao_dich WHERE id = CAST(:id AS uuid)')->execute([':id' => $txId]);
        }
        foreach ($this->createdExamIds as $examId) {
            $this->pdo->prepare('DELETE FROM bai_lam WHERE ma_de = :id')->execute([':id' => $examId]);
            $this->pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de = :id')->execute([':id' => $examId]);
            $this->pdo->prepare('DELETE FROM de_thi WHERE ma_de = :id')->execute([':id' => $examId]);
        }
        foreach ($this->createdQuestionIds as $qId) {
            $this->pdo->prepare('DELETE FROM so_cau_sai WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
            $this->pdo->prepare('DELETE FROM cau_tra_loi WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
            $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
        }
        foreach ($this->createdLessonIds as $lessonId) {
            $this->pdo->prepare('DELETE FROM bai_giang_binh_luan WHERE ma_bai_giang = :id')->execute([':id' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lessonId]);
        }
        foreach ($this->createdAssetIds as $assetId) {
            $this->pdo->prepare('DELETE FROM cms_assets WHERE id = CAST(:id AS uuid)')->execute([':id' => $assetId]);
        }
        foreach ($this->createdRagDocIds as $docId) {
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id')->execute([':id' => $docId]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')->execute([':id' => $docId]);
        }

        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($this->qtnd['accountId']);
        parent::tearDown();
    }

    public function testF11RegradeP2Tf4PropositionBreakdownShuffleInspectorAndSafeMistakeReconciliation(): void
    {
        $suffix = strtoupper(bin2hex(random_bytes(3)));
        $qTf = "CH_B2_TF_{$suffix}";
        $qMcq = "CH_B2_MCQ_{$suffix}";
        $examId = "DE_B2_RG_{$suffix}";
        $otherExamId = "DE_B2_OT_{$suffix}";
        $this->createdQuestionIds = [$qTf, $qMcq];
        $this->createdExamIds = [$examId, $otherExamId];

        $this->pdo->prepare(
            "INSERT INTO cau_hoi (
               ma_cau_hoi, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
               du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, muc_truy_cap, trang_thai
             ) VALUES (
               :id, 'TOAN_KSHS', 'Câu Đúng/Sai 4 ý kiểm thử phúc khảo', 'dung_sai', 'hieu',
               '{\"menh_de\":[{\"id\":\"a\",\"text\":\"Ý a\"},{\"id\":\"b\",\"text\":\"Ý b\"},{\"id\":\"c\",\"text\":\"Ý c\"},{\"id\":\"d\",\"text\":\"Ý d\"}]}'::jsonb,
               '{\"menh_de\":{\"a\":true,\"b\":false,\"c\":true,\"d\":false}}'::jsonb,
               'Lời giải Đúng/Sai', true, 'free', 'published'
             )"
        )->execute([':id' => $qTf]);

        $this->pdo->prepare(
            "INSERT INTO cau_hoi (
               ma_cau_hoi, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
               du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, muc_truy_cap, trang_thai
             ) VALUES (
               :id, 'TOAN_KSHS', 'Câu MCQ kiểm thử đảo phương án', 'nhieu_lua_chon', 'biet',
               '{\"phuong_an\":[\"P0\",\"P1\",\"P2\",\"P3\"]}'::jsonb,
               '{\"index\":0,\"dap_an\":\"A\"}'::jsonb,
               'Lời giải MCQ', true, 'free', 'published'
             )"
        )->execute([':id' => $qMcq]);

        $this->pdo->prepare(
            "INSERT INTO de_thi (
               ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, trang_thai,
               thang_diem, nguong_dat, nam, muc_truy_cap, xao_tron_cau, xao_tron_phuong_an, hien_dap_an
             ) VALUES (
               :id, 'TOAN', 'Đề kiểm thử F11', 'thi_thu', 45, 'published',
               10, 5, 2026, 'free', true, true, 'sau_khi_nop'
             )"
        )->execute([':id' => $examId]);

        $this->pdo->prepare(
            "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da)
             VALUES (:de, :q1, 'phan_I', 1, 1.0), (:de, :q2, 'phan_II', 2, 1.0)"
        )->execute([':de' => $examId, ':q1' => $qMcq, ':q2' => $qTf]);

        // Mở thi và nộp sai cả 2 câu
        $startRes = $this->request('POST', "/api/exams/{$examId}/start", [], [], [], $this->student['cookies']);
        self::assertContains($startRes['status'], [200, 201], $startRes['rawBody']);
        $attemptId = (string) ($startRes['body']['attemptId'] ?? '');
        self::assertNotSame('', $attemptId);

        $submitRes = $this->request('POST', "/api/exams/attempts/{$attemptId}/submit", [], [
            'answers' => [
                $qMcq => ['selectedOptionIndex' => 2],
                $qTf => ['selectedPropositions' => ['a' => false, 'b' => true, 'c' => false, 'd' => true]],
            ],
        ], [], $this->student['cookies']);
        self::assertSame(200, $submitRes['status'], $submitRes['rawBody']);

        // Giả lập qMcq từng sai ở một bài khác trước đó (so_lan_sai = 2) -> phúc khảo qMcq không được xóa nhầm tiến trình SRS!
        $this->pdo->prepare('UPDATE so_cau_sai SET so_lan_sai = 2 WHERE ma_tai_khoan = CAST(:acc AS uuid) AND ma_cau_hoi = :q')
            ->execute([':acc' => $this->student['accountId'], ':q' => $qMcq]);

        // 1. Answer Sheet Inspector trả đủ cờ đảo câu, đảo phương án và thu_tu_hien_thi
        $inspector = $this->request('GET', "/api/grading/{$attemptId}/answers", [], null, [], $this->qtnd['cookies']);
        self::assertSame(200, $inspector['status'], $inspector['rawBody']);
        self::assertTrue((bool) ($inspector['body']['attempt']['xao_tron_cau'] ?? false));
        self::assertTrue((bool) ($inspector['body']['attempt']['xao_tron_phuong_an'] ?? false));
        self::assertArrayHasKey('thu_tu_hien_thi', $inspector['body']['items'][0] ?? []);

        // 2. Phúc khảo câu `p2_tf4` bằng `propositionBreakdown` 3/4 ý đúng -> tự tính 0.50đ và đồng bộ `dung_sai_tung_y`
        $regradeHalf = $this->request('POST', "/api/grading/{$attemptId}/regrade", [], [
            'questionId' => $qTf,
            'propositionBreakdown' => ['a' => true, 'b' => true, 'c' => true, 'd' => false],
            'reason' => 'Chấm lại câu đúng/sai 3/4 ý đạt 0.50 điểm',
        ], [], $this->qtnd['cookies']);
        self::assertSame(200, $regradeHalf['status'], $regradeHalf['rawBody']);
        self::assertEquals(0.50, (float) ($regradeHalf['body']['newScore'] ?? -1));

        $resultHalf = $this->request('GET', "/api/exams/attempts/{$attemptId}/result", [], null, [], $this->student['cookies']);
        self::assertSame(200, $resultHalf['status']);
        self::assertEquals(0.50, (float) ($resultHalf['body']['score'] ?? -1));
        $tfItem = null;
        foreach ($resultHalf['body']['items'] ?? [] as $it) {
            if (($it['questionId'] ?? '') === $qTf) {
                $tfItem = $it;
            }
        }
        self::assertNotNull($tfItem);
        self::assertEquals(0.50, (float) ($tfItem['earnedScore'] ?? -1));
        self::assertSame(['a' => true, 'b' => true, 'c' => true, 'd' => false], $tfItem['propositionBreakdown'] ?? null);

        // 3. Phúc khảo qTf lên 4/4 đúng (1.00đ) -> gỡ sạch khỏi `so_cau_sai` (vì chỉ sai duy nhất ở bài này)
        //    Phúc khảo qMcq lên 1.00đ -> KHÔNG đánh dấu `da_khac_phuc = true` vì học sinh từng sai ở bài khác (so_lan_sai = 2 -> 1)!
        $regradeTfFull = $this->request('POST', "/api/grading/{$attemptId}/regrade", [], [
            'questionId' => $qTf,
            'propositionBreakdown' => ['a' => true, 'b' => true, 'c' => true, 'd' => true],
            'reason' => 'Phúc khảo công nhận đủ 4/4 mệnh đề đúng',
        ], [], $this->qtnd['cookies']);
        self::assertSame(200, $regradeTfFull['status']);

        $regradeMcqFull = $this->request('POST', "/api/grading/{$attemptId}/regrade", [], [
            'questionId' => $qMcq,
            'newScore' => 1.0,
            'reason' => 'Phúc khảo cộng điểm câu trắc nghiệm',
        ], [], $this->qtnd['cookies']);
        self::assertSame(200, $regradeMcqFull['status']);

        $tfMistakeRow = $this->pdo->query(
            "SELECT da_khac_phuc, streak_khac_phuc FROM so_cau_sai WHERE ma_tai_khoan = '{$this->student['accountId']}' AND ma_cau_hoi = '{$qTf}'"
        )->fetch(PDO::FETCH_ASSOC);
        self::assertIsArray($tfMistakeRow);
        self::assertTrue((bool) $tfMistakeRow['da_khac_phuc'], 'Câu bị chấm sai oan ở duy nhất bài này phải được đánh dấu đã khắc phục khỏi hàng đợi ôn');
        self::assertGreaterThanOrEqual(2, (int) $tfMistakeRow['streak_khac_phuc']);

        $mcqMistakeRow = $this->pdo->query(
            "SELECT so_lan_sai, da_khac_phuc FROM so_cau_sai WHERE ma_tai_khoan = '{$this->student['accountId']}' AND ma_cau_hoi = '{$qMcq}'"
        )->fetch(PDO::FETCH_ASSOC);
        self::assertIsArray($mcqMistakeRow);
        self::assertSame(1, (int) $mcqMistakeRow['so_lan_sai']);
        self::assertFalse((bool) $mcqMistakeRow['da_khac_phuc'], 'Không được phá Spaced Repetition của câu từng sai nhiều lần');
    }

    public function testF04TwoWayFeedbackPreservesExamContextAndNotificationOpensFeedbackInbox(): void
    {
        $suffix = strtoupper(bin2hex(random_bytes(3)));
        $examCode = "STRICT-TOAN-{$suffix}";
        $qCode = "CH_F04_{$suffix}";

        $createRes = $this->request('POST', '/api/feedback', [], [
            'type' => 'question_error',
            'questionId' => $qCode,
            'examId' => $examCode,
            'content' => 'Đề bài có ký hiệu đạo hàm chưa rõ ở câu này.',
        ], [], $this->student['cookies']);
        self::assertContains($createRes['status'], [200, 201], $createRes['rawBody']);
        $fbId = (string) ($createRes['body']['item']['id'] ?? '');
        self::assertNotSame('', $fbId);
        self::assertSame($qCode, $createRes['body']['item']['relatedId'] ?? null);
        self::assertStringContainsString($examCode, (string) ($createRes['body']['item']['content'] ?? ''));

        // QTND phản hồi dài > 260 ký tự
        $longReply = str_repeat('Ban biên tập đã rà soát kỹ đề thi và cập nhật lại công thức LaTeX chuẩn GDPT 2018. ', 4);
        self::assertGreaterThan(260, mb_strlen($longReply));

        $replyRes = $this->request('PATCH', "/api/feedback/{$fbId}/reply", [], [
            'response' => $longReply,
            'status' => 'da_xu_ly',
        ], [], $this->qtnd['cookies']);
        self::assertSame(200, $replyRes['status'], $replyRes['rawBody']);

        // 1. Thông báo của Học sinh trỏ đúng `feedback-inbox:{id}` (không còn `'home'`)
        $notifRes = $this->request('GET', '/api/notifications', [], null, [], $this->student['cookies']);
        self::assertSame(200, $notifRes['status']);
        $foundNotif = null;
        foreach ($notifRes['body']['items'] ?? [] as $n) {
            if (str_contains((string) ($n['title'] ?? ''), "#{$fbId}")) {
                $foundNotif = $n;
                break;
            }
        }
        self::assertNotNull($foundNotif);
        self::assertSame("feedback-inbox:{$fbId}", $foundNotif['actionScreen'] ?? null);

        // 2. Hộp thư `GET /api/feedback` của Học sinh trả toàn văn câu trả lời (>260 ký tự, không bị cắt 240 ký tự)
        $myFbRes = $this->request('GET', '/api/feedback', [], null, [], $this->student['cookies']);
        self::assertSame(200, $myFbRes['status']);
        $mine = null;
        foreach ($myFbRes['body']['items'] ?? [] as $it) {
            if ((string) ($it['id'] ?? '') === $fbId) {
                $mine = $it;
                break;
            }
        }
        self::assertNotNull($mine);
        self::assertSame(trim($longReply), $mine['response'] ?? null);
    }

    public function testF08DeletingParentCommentSoftDeletesChildRepliesCleanly(): void
    {
        $suffix = strtoupper(bin2hex(random_bytes(3)));
        $lessonId = "BG_B2_CMT_{$suffix}";
        $this->createdLessonIds[] = $lessonId;

        $this->pdo->prepare(
            "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, thoi_luong_phut, thu_tu)
             VALUES (:id, 'TOAN_KSHS', 'Bài test comment cascade', 'Nội dung', 'published', 'public', 15, 1)"
        )->execute([':id' => $lessonId]);

        $parentRes = $this->request('POST', "/api/curriculum/lessons/{$lessonId}/comments", [], [
            'content' => 'Bình luận cha cần xóa kiểm duyệt',
        ], [], $this->student['cookies']);
        self::assertContains($parentRes['status'], [200, 201], $parentRes['rawBody']);
        $parentId = (string) ($parentRes['body']['comment']['id'] ?? '');
        self::assertNotSame('', $parentId);

        $childRes = $this->request('POST', "/api/curriculum/lessons/{$lessonId}/comments", [], [
            'content' => 'Phản hồi con ăn theo bình luận cha',
            'parentId' => $parentId,
        ], [], $this->student['cookies']);
        self::assertContains($childRes['status'], [200, 201], $childRes['rawBody']);
        $childId = (string) ($childRes['body']['comment']['id'] ?? '');
        self::assertNotSame('', $childId);

        // QTND xóa mềm bình luận cha -> cả cha lẫn con đều bị xóa mềm và biến mất khỏi danh sách Học sinh
        $delRes = $this->request('DELETE', "/api/curriculum/admin/lessons/{$lessonId}/comments/{$parentId}", [], null, [], $this->qtnd['cookies']);
        self::assertSame(200, $delRes['status'], $delRes['rawBody']);
        self::assertSame(2, (int) ($delRes['body']['deletedCount'] ?? 0));

        $listAfter = $this->request('GET', "/api/curriculum/lessons/{$lessonId}/comments");
        self::assertSame(200, $listAfter['status']);
        $remainingIds = array_column($listAfter['body']['items'] ?? [], 'id');
        self::assertNotContains($parentId, $remainingIds);
        self::assertNotContains($childId, $remainingIds);
    }

    public function testF13RagTierOnlyChangeSkipsReembedAndInvalidatesSemanticCache(): void
    {
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => '']);

        try {
            $suffix = strtoupper(bin2hex(random_bytes(3)));
            $docId = "TL_B2_TIER_{$suffix}";
            $this->createdRagDocIds[] = $docId;

            $basePayload = [
                'id' => $docId,
                'title' => "Tài liệu RAG đổi tier {$suffix}",
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'status' => 'approved',
                'accessTier' => 'free',
                'content' => 'Định lý cực trị hàm số bậc ba và đạo hàm cấp một trong chương trình GDPT 2018.',
            ];

            $save1 = $this->request('POST', '/api/ai/rag/documents', [], $basePayload, [], $this->qtnd['cookies']);
            self::assertSame(200, $save1['status'], $save1['rawBody']);
            $chunks1 = (int) ($save1['body']['document']['so_doan'] ?? 0);
            self::assertGreaterThan(0, $chunks1);

            // Chèn 1 dòng semantic cache tham chiếu tới `$docId` trong `provenance_json`
            $cacheHash = 'hash_' . bin2hex(random_bytes(8));
            $this->pdo->prepare(
                "INSERT INTO rag_semantic_cache (
                   query_hash, normalized_query, ma_mon, access_tier, embedding_model,
                   answer, provenance_json, grounded, expires_at
                 ) VALUES (
                   :qh, 'cau hoi test tier', 'TOAN', 'free', 'gemini-embedding-001',
                   'tra loi cache', jsonb_build_array(jsonb_build_object('ma_tai_lieu', CAST(:doc AS text))), true, NOW() + INTERVAL '1 hour'
                 )"
            )->execute([':qh' => $cacheHash, ':doc' => $docId]);

            // Đổi DUY NHẤT `accessTier` -> `vip`: không re-embed lại (skippedReindex=true), giữ nguyên `so_doan`, nhưng xóa sạch semantic cache!
            $save2 = $this->request('POST', '/api/ai/rag/documents', [], array_merge($basePayload, [
                'accessTier' => 'vip',
            ]), [], $this->qtnd['cookies']);
            self::assertSame(200, $save2['status'], $save2['rawBody']);
            self::assertTrue((bool) ($save2['body']['index']['skippedReindex'] ?? false));
            self::assertSame($chunks1, (int) ($save2['body']['document']['so_doan'] ?? 0));
            self::assertSame('vip', $save2['body']['document']['muc_truy_cap'] ?? null);

            $cacheRemaining = (int) $this->pdo->query("SELECT COUNT(*) FROM rag_semantic_cache WHERE query_hash = '{$cacheHash}'")->fetchColumn();
            self::assertSame(0, $cacheRemaining, 'Đổi muc_truy_cap RAG phải xóa sạch semantic cache ngay lập tức');
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }

    public function testF14AndF15AssetOgImageCountAndOverviewVipExcludesRevokedDangKyPre(): void
    {
        $suffix = strtoupper(bin2hex(random_bytes(3)));
        $assetId = (string) \Illuminate\Support\Str::uuid();
        $lessonId = "BG_B2_OG_{$suffix}";
        $this->createdAssetIds[] = $assetId;
        $this->createdLessonIds[] = $lessonId;

        DB::connection('pgsql')->table('cms_assets')->insert([
            'id' => $assetId,
            'ten_tai_nguyen' => "Ảnh OG {$suffix}",
            'loai_tai_nguyen' => 'image',
            'nguon_tai_nguyen' => 'upload',
            'dinh_dang' => 'png',
            'mime_type' => 'image/png',
            'dung_luong' => 1024,
            'duong_dan' => "images/og-{$suffix}.png",
            'ten_file_goc' => 'og.png',
            'ten_file_luu_tru' => "og-{$suffix}.png",
            'storage_disk' => 'cms_private',
            'trang_thai' => 'active',
            'nguoi_tai_len' => $this->qtnd['accountId'],
        ]);

        $this->pdo->prepare(
            "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, thoi_luong_phut, thu_tu, og_image)
             VALUES (:id, 'TOAN_KSHS', 'Bài có og_image', 'Nội dung', 'published', 'public', 10, 1, :og)"
        )->execute([':id' => $lessonId, ':og' => "/api/media/cms-images/{$assetId}"]);

        $assetRow = AssetRepository::listQuery()->where('a.id', $assetId)->first();
        self::assertNotNull($assetRow);
        self::assertSame(1, (int) ($assetRow->og_image_count ?? 0));

        // [F-15] Học sinh có giao dịch paid nhưng gói `dang_ky_pre` đã bị `revoked` -> KHÔNG được đếm là `active_pre` trong overview!
        $sysRepo = new SystemRepository($this->pdo);
        $beforeVip = (int) ($sysRepo->overview()['conversion']['active_pre'] ?? 0);

        $planRow = DB::connection('pgsql')->selectOne('SELECT id, ma_goi FROM goi_pre LIMIT 1');
        self::assertNotNull($planRow);

        $txId = (string) DB::connection('pgsql')->selectOne(
            "INSERT INTO giao_dich (ma_giao_dich, ma_tai_khoan, goi_id, so_tien_vnd, trang_thai, la_demo, paid_at, created_at)
             VALUES (?, ?::uuid, ?::uuid, 199000, 'paid', false, NOW() - INTERVAL '1 hour', NOW() - INTERVAL '1 hour')
             RETURNING id",
            ["TX_F15_{$suffix}", $this->student['accountId'], $planRow->id]
        )->id;
        $this->createdTxIds[] = $txId;

        $subId = "SUB_F15_REV_{$suffix}";
        $this->createdSubIds[] = $subId;
        $this->pdo->prepare(
            "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat)
             VALUES (:id, CAST(:acc AS uuid), :goi, NOW() - INTERVAL '1 hour', NOW() + INTERVAL '30 days', 'revoked', 'cap_tay')"
        )->execute([':id' => $subId, ':acc' => $this->student['accountId'], ':goi' => $planRow->ma_goi]);

        $afterRevokedVip = (int) ($sysRepo->overview()['conversion']['active_pre'] ?? 0);
        self::assertSame($beforeVip, $afterRevokedVip, 'SystemRepository::overview() không được đếm học sinh đã bị thu hồi VIP là active_pre');
    }
}
