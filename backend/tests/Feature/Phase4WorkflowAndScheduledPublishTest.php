<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Console\Scheduling\Schedule;
use PDO;
use Scholyx\Modules\Cms\Services\ScheduledPublishService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class Phase4WorkflowAndScheduledPublishTest extends TestCaseHelper
{
    private PDO $pdo;
    private array $student;
    private array $qtnd;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Học Sinh P4']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Workflow P4']);
        $this->pdo->prepare("DELETE FROM account_roles WHERE account_id = :id AND role_id = 'student'")
            ->execute([':id' => $this->qtnd['accountId']]);
    }

    protected function tearDown(): void
    {
        $id = $this->qtnd['accountId'];
        $this->pdo->prepare('UPDATE tai_lieu_tri_thuc SET nguoi_duyet = NULL WHERE nguoi_duyet = :id')->execute([':id' => $id]);
        $this->pdo->prepare('UPDATE bai_giang SET updated_by = NULL WHERE updated_by = :id')->execute([':id' => $id]);
        $this->pdo->prepare('UPDATE bai_giang SET created_by = NULL WHERE created_by = :id')->execute([':id' => $id]);
        $this->pdo->prepare('UPDATE de_thi SET created_by = NULL WHERE created_by = :id')->execute([':id' => $id]);
        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($id);
        parent::tearDown();
    }

    public function testLessonRevisionReviewScheduleOpenGuardsAndAutoPublishWithRagSync(): void
    {
        $sfx = strtoupper(bin2hex(random_bytes(3)));
        $lessonId = "BG_P4_SCHED_{$sfx}";
        $ragId = 'TL_BG_' . $lessonId;
        $origAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        $origQueue = config('queue.default');
        config(['scholyx.legacy.AI_SERVICE_URL' => '', 'queue.default' => 'sync']);

        try {
            // 1. Tạo bài giảng ở trạng thái draft
            $create = $this->request('PUT', "/api/cms/lessons/{$lessonId}", body: [
                'id' => $lessonId,
                'title' => "Bài giảng P4 {$sfx}",
                'content' => 'Nội dung ban đầu bản nháp.',
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'draft',
                'accessTier' => 'free',
                'displayOrder' => 1,
                'expectedVersion' => 0,
                'assetLinks' => [],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $create['status'], $create['rawBody']);

            // 2. Mở revision draft -> lưu nội dung mới -> chuyển in_review
            $openRev = $this->request('POST', "/api/cms/lessons/{$lessonId}/revisions/draft", body: [
                'expectedVersion' => 1,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $openRev['status'], $openRev['rawBody']);
            $draft = $openRev['body']['draft'];

            $saveRev = $this->request('PUT', "/api/cms/lessons/{$lessonId}/revisions/draft", body: [
                'draftId' => $draft['id'],
                'expectedVersion' => (int) $draft['version'],
                'document' => array_merge($draft['document'], [
                    'content' => "Nội dung hẹn giờ tự động xuất bản P4 {$sfx} với công thức \$y' = 3x^2\$.",
                ]),
                'assetLinks' => [],
                'keyPoints' => [
                    [
                        'id' => "{$lessonId}_KP_1",
                        'title' => 'Kiến thức hẹn giờ P4',
                        'category' => 'cong_thuc',
                        'content' => 'Nội dung trọng tâm hẹn giờ.',
                        'videoTimestampSec' => 60,
                    ],
                ],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $saveRev['status'], $saveRev['rawBody']);
            $draft = $saveRev['body']['draft'];

            $reviewRes = $this->request('POST', "/api/cms/lessons/{$lessonId}/revisions/submit-review", body: [
                'draftId' => $draft['id'],
                'expectedVersion' => (int) $draft['version'],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $reviewRes['status'], $reviewRes['rawBody']);
            self::assertSame('in_review', $reviewRes['body']['draft']['state']);
            $draft = $reviewRes['body']['draft'];

            // 3. Open-revision guard: đang ở `in_review` -> ghi trực tiếp vào bài giảng hoặc key-points phải bị chặn 409 LESSON_HAS_OPEN_REVISION
            $blockedDirect = $this->request('PUT', "/api/cms/lessons/{$lessonId}", body: [
                'id' => $lessonId,
                'title' => 'Ghi đè trái phép',
                'content' => 'Ghi đè',
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'published',
                'accessTier' => 'free',
                'displayOrder' => 1,
                'expectedVersion' => 1,
                'assetLinks' => [],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(409, $blockedDirect['status'], $blockedDirect['rawBody']);
            self::assertSame('LESSON_HAS_OPEN_REVISION', $blockedDirect['body']['code'] ?? null);

            $blockedKp = $this->request('PUT', "/api/curriculum/admin/lessons/{$lessonId}/key-points", body: [
                'expectedVersion' => 1,
                'items' => [['id' => 'KP_X', 'title' => 'X', 'content' => 'Y', 'category' => 'khai_niem']],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(409, $blockedKp['status'], $blockedKp['rawBody']);
            self::assertSame('LESSON_HAS_OPEN_REVISION', $blockedKp['body']['code'] ?? null);

            // 4. Hẹn giờ ở quá khứ bị chặn 400 INVALID_SCHEDULE_TIME
            $pastSched = $this->request('POST', "/api/cms/lessons/{$lessonId}/revisions/schedule", body: [
                'draftId' => $draft['id'],
                'expectedVersion' => (int) $draft['version'],
                'scheduledPublishAt' => gmdate('c', time() - 300),
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(400, $pastSched['status'], $pastSched['rawBody']);
            self::assertSame('INVALID_SCHEDULE_TIME', $pastSched['body']['code'] ?? null);

            // 5. Hẹn giờ tương lai hợp lệ -> Học sinh vẫn KHÔNG thấy bài (404)
            $schedRes = $this->request('POST', "/api/cms/lessons/{$lessonId}/revisions/schedule", body: [
                'draftId' => $draft['id'],
                'expectedVersion' => (int) $draft['version'],
                'scheduledPublishAt' => gmdate('c', time() + 3600),
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $schedRes['status'], $schedRes['rawBody']);
            self::assertSame('scheduled', $schedRes['body']['draft']['state']);

            $studentBefore = $this->request('GET', "/api/lessons/{$lessonId}", cookies: $this->student['cookies']);
            self::assertSame(404, $studentBefore['status'], $studentBefore['rawBody']);

            // 6. Đưa mốc hẹn giờ về quá khứ mô phỏng đến giờ phát hành -> chạy ScheduledPublishService
            $this->pdo->prepare("UPDATE cms_lesson_revisions SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE id = :id")
                ->execute([':id' => $draft['id']]);

            $summary = (new ScheduledPublishService())->publishDue(false);
            self::assertContains($lessonId, $summary['publishedLessonRevisions']);

            // 7. Học sinh đọc được ngay (200), RAG được đồng bộ, và audit_logs ghi CMS_SCHEDULED_PUBLISH_LESSON
            $studentAfter = $this->request('GET', "/api/lessons/{$lessonId}", cookies: $this->student['cookies']);
            self::assertSame(200, $studentAfter['status'], $studentAfter['rawBody']);
            self::assertSame('published', $studentAfter['body']['lesson']['trang_thai']);

            $ragStatus = (string) $this->pdo->query("SELECT trang_thai FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = '{$ragId}'")->fetchColumn();
            self::assertSame('approved', $ragStatus);

            $auditCnt = (int) $this->pdo->query("SELECT COUNT(*) FROM audit_logs WHERE action = 'CMS_SCHEDULED_PUBLISH_LESSON' AND target_id = '{$lessonId}'")->fetchColumn();
            self::assertGreaterThanOrEqual(1, $auditCnt);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $origAiUrl, 'queue.default' => $origQueue]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu = :id')->execute([':id' => $ragId]);
            $this->pdo->prepare('DELETE FROM cms_lesson_revisions WHERE lesson_id = :id')->execute([':id' => $lessonId]);
            $this->pdo->prepare("DELETE FROM cms_documents WHERE kind = 'lessons' AND content_id = :id")->execute([':id' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lessonId]);
        }
    }

    public function testExamWorkflowReviewScheduledAutoPublishAndInvalidQuestionRollback(): void
    {
        $sfx = strtoupper(bin2hex(random_bytes(3)));
        $examOk = "DE_P4_OK_{$sfx}";
        $examBad = "DE_P4_BAD_{$sfx}";
        $bankId = '';
        $qOkId = '';
        $qRevokedId = '';

        try {
            $bankRes = $this->request('POST', '/api/cms/qtnd/banks', body: [
                'title' => "Bank P4 {$sfx}",
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'status' => 'active',
                'tier' => 'free',
            ], cookies: $this->qtnd['cookies']);
            $bankId = (string) $bankRes['body']['item']['ma_ngan_hang'];

            $q1 = $this->request('POST', '/api/cms/qtnd/questions', body: [
                'bankId' => $bankId,
                'topicId' => 'TOAN_KSHS',
                'content' => "Câu hợp lệ P4 {$sfx}",
                'format' => 'nhieu_lua_chon',
                'level' => 'biet',
                'tier' => 'free',
                'status' => 'published',
                'options' => ['A', 'B', 'C', 'D'],
                'answer' => 0,
                'explanation' => 'Lời giải P4.',
            ], cookies: $this->qtnd['cookies']);
            $qOkId = (string) $q1['body']['item']['ma_cau_hoi'];

            $q2 = $this->request('POST', '/api/cms/qtnd/questions', body: [
                'bankId' => $bankId,
                'topicId' => 'TOAN_KSHS',
                'content' => "Câu bị thu hồi giữa chừng P4 {$sfx}",
                'format' => 'nhieu_lua_chon',
                'level' => 'biet',
                'tier' => 'free',
                'status' => 'published',
                'options' => ['A', 'B', 'C', 'D'],
                'answer' => 1,
                'explanation' => 'Lời giải P4.',
            ], cookies: $this->qtnd['cookies']);
            $qRevokedId = (string) $q2['body']['item']['ma_cau_hoi'];

            $insExam = $this->pdo->prepare(
                "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, ten_de, loai_de, thoi_gian_phut, trang_thai, muc_truy_cap, thang_diem, nguong_dat, phien_ban, created_by)
                 VALUES (:id, 'TOAN', :title, :title, 'luyen_de', 30, 'draft', 'free', 10.00, 5.00, 1, CAST(:actor AS uuid))"
            );
            $insExam->execute([':id' => $examOk, ':title' => "Đề hẹn giờ OK {$sfx}", ':actor' => $this->qtnd['accountId']]);
            $insExam->execute([':id' => $examBad, ':title' => "Đề hẹn giờ lỗi {$sfx}", ':actor' => $this->qtnd['accountId']]);

            $insSlot = $this->pdo->prepare(
                "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da, phien_ban_cau_hoi)
                 VALUES (:de, :q, 'phan_I', 1, 10.00, 1)"
            );
            $insSlot->execute([':de' => $examOk, ':q' => $qOkId]);
            $insSlot->execute([':de' => $examBad, ':q' => $qRevokedId]);

            // Đề OK: draft -> in_review -> scheduled -> ẩn với Học sinh
            $rev = $this->request('PATCH', "/api/cms/qtnd/exams/{$examOk}/status", body: [
                'status' => 'in_review',
                'expectedVersion' => 1,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $rev['status'], $rev['rawBody']);
            self::assertSame('in_review', $rev['body']['item']['trang_thai']);

            $schedOk = $this->request('PATCH', "/api/cms/qtnd/exams/{$examOk}/status", body: [
                'status' => 'scheduled',
                'scheduledPublishAt' => gmdate('c', time() + 3600),
                'expectedVersion' => 2,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $schedOk['status'], $schedOk['rawBody']);
            self::assertSame('scheduled', $schedOk['body']['item']['trang_thai']);

            $stuExamHidden = $this->request('GET', "/api/exams/{$examOk}", cookies: $this->student['cookies']);
            self::assertSame(404, $stuExamHidden['status']);

            // Đề BAD: hẹn giờ thành công, nhưng trước giờ phát hành câu hỏi bị chuyển về draft -> phải tự hạ về in_review
            $schedBad = $this->request('PATCH', "/api/cms/qtnd/exams/{$examBad}/status", body: [
                'status' => 'scheduled',
                'scheduledPublishAt' => gmdate('c', time() + 3600),
                'expectedVersion' => 1,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $schedBad['status'], $schedBad['rawBody']);

            $this->pdo->prepare("UPDATE cau_hoi SET trang_thai = 'draft', da_duyet = false WHERE ma_cau_hoi = :q")
                ->execute([':q' => $qRevokedId]);

            // Giả lập cả 2 đề đã đến giờ phát hành
            $this->pdo->prepare("UPDATE de_thi SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE ma_de IN (:a, :b)")
                ->execute([':a' => $examOk, ':b' => $examBad]);

            $summary = (new ScheduledPublishService())->publishDue(false);
            self::assertContains($examOk, $summary['publishedExams']);
            self::assertNotContains($examBad, $summary['publishedExams']);

            // Đề OK đã mở cho Học sinh; Đề BAD tự hạ về in_review và ghi CMS_SCHEDULED_PUBLISH_FAILED
            $stuExamLive = $this->request('GET', "/api/exams/{$examOk}", cookies: $this->student['cookies']);
            self::assertSame(200, $stuExamLive['status'], $stuExamLive['rawBody']);

            $badStatus = (string) $this->pdo->query("SELECT trang_thai FROM de_thi WHERE ma_de = '{$examBad}'")->fetchColumn();
            self::assertSame('in_review', $badStatus);
            $failAudit = (int) $this->pdo->query("SELECT COUNT(*) FROM audit_logs WHERE action = 'CMS_SCHEDULED_PUBLISH_FAILED' AND target_id = '{$examBad}'")->fetchColumn();
            self::assertGreaterThanOrEqual(1, $failAudit);
        } finally {
            $this->pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de IN (:a, :b)')->execute([':a' => $examOk, ':b' => $examBad]);
            $this->pdo->prepare('DELETE FROM de_thi WHERE ma_de IN (:a, :b)')->execute([':a' => $examOk, ':b' => $examBad]);
            foreach ([$qOkId, $qRevokedId] as $qid) {
                if ($qid !== '') {
                    $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $qid]);
                }
            }
            if ($bankId !== '') {
                $this->pdo->prepare('DELETE FROM ngan_hang_cau_hoi WHERE ma_ngan_hang = :id')->execute([':id' => $bankId]);
            }
        }
    }

    public function testScheduledPublishCommandIsRegisteredEveryMinute(): void
    {
        /** @var Schedule $schedule */
        $schedule = app(Schedule::class);
        $found = false;
        foreach ($schedule->events() as $event) {
            if (str_contains((string) $event->command, 'scholyx:cms-publish-scheduled')) {
                $found = true;
                self::assertSame('* * * * *', $event->expression);
                self::assertTrue($event->withoutOverlapping);
            }
        }
        self::assertTrue($found, 'Lệnh scholyx:cms-publish-scheduled phải được đăng ký chạy mỗi phút trong console.php');
    }
}
