<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use PDO;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

final class Phase3CurriculumTreeAndCommentModerationTest extends TestCaseHelper
{
    private PDO $pdo;
    private array $student;
    private array $qtnd;
    private array $qtv;

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Học Sinh Test P3']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Test P3']);
        $this->qtv = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'QTV Test P3']);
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

    public function testCurriculumTreeCrudHierarchyCycleGuardSoftArchiveAndStudentVisibility(): void
    {
        $sfx = strtoupper(bin2hex(random_bytes(3)));
        $courseId = "P3_KHOA_{$sfx}";
        $subjectId = "P3_MON_{$sfx}";
        $topicA = "P3_CD_A_{$sfx}";
        $topicB = "P3_CD_B_{$sfx}";

        try {
            // 1. QTV bị chặn 403 trên route CMS cây chương trình
            $qtvTree = $this->request('GET', '/api/cms/curriculum/tree', cookies: $this->qtv['cookies']);
            self::assertSame(403, $qtvTree['status'], $qtvTree['rawBody']);

            // 2. QTND tạo Khóa học -> Môn học -> Chủ đề A & B (B là con của A, có la_trong_tam)
            $cRes = $this->request('POST', '/api/cms/curriculum/courses', body: [
                'ma_khoa' => $courseId,
                'ten_khoa' => "Khóa ôn luyện P3 {$sfx}",
                'khoi_lop' => 12,
                'trang_thai' => 'published',
                'thu_tu' => 99,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(201, $cRes['status'], $cRes['rawBody']);

            $sRes = $this->request('POST', '/api/cms/curriculum/subjects', body: [
                'ma_mon' => $subjectId,
                'ma_khoa' => $courseId,
                'ten_mon' => "Môn thử nghiệm P3 {$sfx}",
                'trang_thai' => 'published',
                'thu_tu' => 1,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(201, $sRes['status'], $sRes['rawBody']);

            $tARes = $this->request('POST', '/api/cms/curriculum/topics', body: [
                'ma_chu_de' => $topicA,
                'ma_mon' => $subjectId,
                'ten_chu_de' => "Chương 1 P3 {$sfx}",
                'la_trong_tam' => true,
                'khoi_lop' => 12,
                'thu_tu' => 1,
                'trang_thai' => 'published',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(201, $tARes['status'], $tARes['rawBody']);
            self::assertTrue((bool) $tARes['body']['item']['la_trong_tam']);

            $tBRes = $this->request('POST', '/api/cms/curriculum/topics', body: [
                'ma_chu_de' => $topicB,
                'ma_mon' => $subjectId,
                'ten_chu_de' => "Chủ đề con 1.1 P3 {$sfx}",
                'ma_chu_de_cha' => $topicA,
                'la_trong_tam' => false,
                'khoi_lop' => 12,
                'thu_tu' => 2,
                'trang_thai' => 'published',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(201, $tBRes['status'], $tBRes['rawBody']);
            self::assertSame($topicA, $tBRes['body']['item']['ma_chu_de_cha']);

            // 3. Chặn vòng lặp cha-con: A -> B -> A phải trả 400 TOPIC_CYCLE_DETECTED
            $cycleRes = $this->request('PATCH', "/api/cms/curriculum/topics/{$topicA}", body: [
                'ma_chu_de_cha' => $topicB,
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(400, $cycleRes['status'], $cycleRes['rawBody']);
            self::assertSame('TOPIC_CYCLE_DETECTED', $cycleRes['body']['code'] ?? null);

            // 4. Chặn chủ đề cha khác môn học
            $crossSubjectRes = $this->request('PATCH', "/api/cms/curriculum/topics/{$topicA}", body: [
                'ma_chu_de_cha' => 'TOAN_KSHS',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(400, $crossSubjectRes['status'], $crossSubjectRes['rawBody']);
            self::assertSame('TOPIC_PARENT_SUBJECT_MISMATCH', $crossSubjectRes['body']['code'] ?? null);

            // 5. Sắp xếp thứ tự (reorderTopics)
            $reorderRes = $this->request('POST', '/api/cms/curriculum/topics/reorder', body: [
                'ma_mon' => $subjectId,
                'items' => [
                    ['ma_chu_de' => $topicB, 'thu_tu' => 1],
                    ['ma_chu_de' => $topicA, 'thu_tu' => 2],
                ],
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $reorderRes['status'], $reorderRes['rawBody']);

            // 6. Học sinh thấy môn và chủ đề khi đang published
            $stuSubjects = $this->request('GET', "/api/courses/subjects?courseId={$courseId}", cookies: $this->student['cookies']);
            self::assertSame(200, $stuSubjects['status'], $stuSubjects['rawBody']);
            $subjectIds = array_column($stuSubjects['body']['items'] ?? [], 'ma_mon');
            self::assertContains($subjectId, $subjectIds);

            // 7. Lưu trữ mềm (archived) môn học -> Học sinh không còn thấy môn/chủ đề nhưng dữ liệu DB vẫn còn nguyên
            $archSub = $this->request('PATCH', "/api/cms/curriculum/subjects/{$subjectId}/status", body: [
                'trang_thai' => 'archived',
            ], cookies: $this->qtnd['cookies']);
            self::assertSame(200, $archSub['status'], $archSub['rawBody']);
            self::assertSame('archived', $archSub['body']['item']['trang_thai']);

            $stuSubjectsAfter = $this->request('GET', "/api/courses/subjects?courseId={$courseId}", cookies: $this->student['cookies']);
            $subjectIdsAfter = array_column($stuSubjectsAfter['body']['items'] ?? [], 'ma_mon');
            self::assertNotContains($subjectId, $subjectIdsAfter);

            // 8. Kiểm tra audit_logs đã được ghi nhận
            $auditCnt = (int) $this->pdo->query("SELECT COUNT(*) FROM audit_logs WHERE action = 'CMS_TOPIC_REORDER' AND target_id = '{$subjectId}'")->fetchColumn();
            self::assertGreaterThanOrEqual(1, $auditCnt);
        } finally {
            $this->pdo->prepare('DELETE FROM chu_de WHERE ma_chu_de IN (:a, :b)')->execute([':a' => $topicB, ':b' => $topicA]);
            $this->pdo->prepare('DELETE FROM mon_hoc WHERE ma_mon = :m')->execute([':m' => $subjectId]);
            $this->pdo->prepare('DELETE FROM khoa_on_luyen WHERE ma_khoa = :k')->execute([':k' => $courseId]);
        }
    }

    public function testCommentModerationQueueAndSoftDeleteWithRbac(): void
    {
        $lessonId = (string) $this->pdo->query("SELECT ma_bai_giang FROM bai_giang WHERE trang_thai = 'published' AND muc_truy_cap IN ('public', 'free') ORDER BY ma_bai_giang ASC LIMIT 1")->fetchColumn();
        self::assertNotEmpty($lessonId, 'Cần ít nhất 1 bài giảng published trong DB để test bình luận');

        $marker = 'BinhLuanViPham_' . bin2hex(random_bytes(4));
        $commentId = '';

        try {
            // 1. Học sinh gửi bình luận
            $postRes = $this->request('POST', "/api/curriculum/lessons/{$lessonId}/comments", body: [
                'content' => "Nội dung kiểm duyệt {$marker}",
            ], cookies: $this->student['cookies']);
            self::assertSame(201, $postRes['status'], $postRes['rawBody']);
            $commentId = (string) ($postRes['body']['comment']['id'] ?? '');
            self::assertNotEmpty($commentId);

            // 2. QTV bị chặn 403 trên hàng đợi kiểm duyệt bình luận
            $qtvList = $this->request('GET', "/api/curriculum/admin/comments?q={$marker}", cookies: $this->qtv['cookies']);
            self::assertSame(403, $qtvList['status'], $qtvList['rawBody']);

            // 3. QTND xem hàng đợi kiểm duyệt và thấy đúng bình luận vừa gửi
            $qtndList = $this->request('GET', "/api/curriculum/admin/comments?status=active&q={$marker}", cookies: $this->qtnd['cookies']);
            self::assertSame(200, $qtndList['status'], $qtndList['rawBody']);
            self::assertGreaterThanOrEqual(1, (int) ($qtndList['body']['total'] ?? 0));
            $foundIds = array_column($qtndList['body']['items'] ?? [], 'id');
            self::assertContains($commentId, $foundIds);

            // 4. QTND ẩn (soft-delete) bình luận vi phạm
            $delRes = $this->request('DELETE', "/api/curriculum/admin/lessons/{$lessonId}/comments/{$commentId}", cookies: $this->qtnd['cookies']);
            self::assertSame(200, $delRes['status'], $delRes['rawBody']);

            // 5. Không còn hiện ở phía Học sinh, nhưng vẫn truy vết được trong bộ lọc status=deleted của QTND
            $publicComments = $this->request('GET', "/api/curriculum/lessons/{$lessonId}/comments");
            $publicIds = array_column($publicComments['body']['items'] ?? [], 'id');
            self::assertNotContains($commentId, $publicIds);

            $deletedList = $this->request('GET', "/api/curriculum/admin/comments?status=deleted&q={$marker}", cookies: $this->qtnd['cookies']);
            $deletedIds = array_column($deletedList['body']['items'] ?? [], 'id');
            self::assertContains($commentId, $deletedIds);
        } finally {
            if ($commentId !== '') {
                $this->pdo->prepare('DELETE FROM bai_giang_binh_luan WHERE id = :id')->execute([':id' => $commentId]);
            }
        }
    }
}
