<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory as HttpClientFactory;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use PDO;
use Scholyx\Modules\Cms\Services\CmsStorage;
use Scholyx\Modules\Cms\Services\ScheduledPublishService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

/**
 * Kiểm chứng toàn diện Đợt 2 & Đợt 3 (Pre-Release Final Hardening):
 * - F-02: ScheduledPublishService tạm dừng & ghi audit CMS_SCHEDULED_PUBLISH_PAUSED_ACTOR_UNAUTHORIZED
 *         khi tác giả còn active nhưng bị đổi vai trò / mất quyền biên tập (`cms.lessons` / `cms.questions`),
 *         và cho phép QTND khác tiếp quản xuất bản.
 * - F-03: Rate-Limit cặp IP + email trên `/api/auth/*` trả đúng HTTP 429 (`TOO_MANY_REQUESTS` + `Retry-After`)
 *         mà không chặn oan các email khác cùng loopback IP.
 * - F-05: StorageService chặn file giả MIME (`.png`/`.pdf`/`.txt`/`.json` chứa PHP/HTML/script),
 *         gắn throttle trên `/api/storage/upload`, và `/api/storage/download` trả `nosniff` + `Content-Disposition: attachment`.
 * - F-06: `uploadRagDocumentFile` xóa ngay `rag_semantic_cache` (PostgreSQL) & gọi `/index/cache/clear` (Python RAM, fail-safe)
 *         ngay cả khi job lập chỉ mục chạy bất đồng bộ.
 */
final class PreReleaseBatch2And3SecurityTest extends TestCaseHelper
{
    private PDO $pdo;
    private array $qtv;
    private array $qtnd1;
    private array $qtnd2;
    /** @var string[] */
    private array $tempFiles = [];
    /** @var string[] */
    private array $storedKeys = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->qtv = $this->createPureRoleUser('qtv', 'QTV PreRelease B23');
        $this->qtnd1 = $this->createPureRoleUser('qtnd', 'QTND1 PreRelease B23');
        $this->qtnd2 = $this->createPureRoleUser('qtnd', 'QTND2 PreRelease B23');
    }

    protected function tearDown(): void
    {
        foreach ($this->tempFiles as $tmp) {
            if (is_file($tmp)) {
                @unlink($tmp);
            }
        }
        foreach ($this->storedKeys as $key) {
            try {
                CmsStorage::deleteSafely($key, CmsStorage::PRIVATE);
            } catch (\Throwable) {
            }
        }
        foreach ([$this->qtnd1['accountId'], $this->qtnd2['accountId'], $this->qtv['accountId']] as $uid) {
            $this->pdo->prepare('UPDATE tai_lieu_tri_thuc SET nguoi_duyet = NULL WHERE nguoi_duyet = :id')->execute([':id' => $uid]);
            $this->pdo->prepare('UPDATE bai_giang SET updated_by = NULL WHERE updated_by = :id')->execute([':id' => $uid]);
            $this->pdo->prepare('UPDATE bai_giang SET created_by = NULL WHERE created_by = :id')->execute([':id' => $uid]);
            $this->pdo->prepare('UPDATE de_thi SET updated_by = NULL WHERE updated_by = :id')->execute([':id' => $uid]);
            $this->pdo->prepare('UPDATE de_thi SET created_by = NULL WHERE created_by = :id')->execute([':id' => $uid]);
            $this->pdo->prepare('UPDATE cms_lesson_revisions SET created_by = NULL WHERE created_by = :id')->execute([':id' => $uid]);
            $this->pdo->prepare('UPDATE cms_lesson_revisions SET updated_by = NULL WHERE updated_by = :id')->execute([':id' => $uid]);
            $this->cleanupTestAccount($uid);
        }
        parent::tearDown();
    }

    private function createPureRoleUser(string $role, string $fullName): array
    {
        $u = $this->createAuthenticatedUser([$role], ['fullName' => $fullName]);
        if ($role !== 'student') {
            $this->pdo->prepare("DELETE FROM account_roles WHERE account_id = :id AND role_id = 'student'")
                ->execute([':id' => $u['accountId']]);
        }
        return $u;
    }

    public function testF02ScheduledPublishPausesWhenAuthorLosesEditorialPermissionAndAllowsTakeover(): void
    {
        $origAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        $origQueue = config('queue.default');
        config(['scholyx.legacy.AI_SERVICE_URL' => '', 'queue.default' => 'sync']);

        $sfx = strtoupper(bin2hex(random_bytes(3)));
        $revLessonId = "BG_F02_REV_{$sfx}";
        $standaloneLessonId = "BG_F02_SOLO_{$sfx}";
        $examId = "DE_F02_AUTH_{$sfx}";
        $bankId = null;
        $questionId = null;

        try {
            // A. Tạo bài giảng có revision hẹn giờ bởi qtnd1
            $rCreate = $this->request('PUT', "/api/cms/lessons/{$revLessonId}", body: [
                'id' => $revLessonId,
                'title' => "Bài giảng Rev F02 {$sfx}",
                'content' => 'Nội dung gốc F02.',
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'draft',
                'accessTier' => 'free',
                'displayOrder' => 1,
                'expectedVersion' => 0,
                'assetLinks' => [],
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $rCreate['status'], $rCreate['rawBody']);

            $openRev = $this->request('POST', "/api/cms/lessons/{$revLessonId}/revisions/draft", body: [
                'expectedVersion' => 1,
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $openRev['status'], $openRev['rawBody']);
            $draft = $openRev['body']['draft'];

            $schedRev = $this->request('POST', "/api/cms/lessons/{$revLessonId}/revisions/schedule", body: [
                'draftId' => $draft['id'],
                'expectedVersion' => (int) $draft['version'],
                'scheduledPublishAt' => gmdate('c', time() + 3600),
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $schedRev['status'], $schedRev['rawBody']);
            $revId = (string) $schedRev['body']['draft']['id'];

            // B. Tạo bài giảng độc lập hẹn giờ bởi qtnd1
            $sCreate = $this->request('PUT', "/api/cms/lessons/{$standaloneLessonId}", body: [
                'id' => $standaloneLessonId,
                'title' => "Bài giảng Solo F02 {$sfx}",
                'content' => 'Nội dung độc lập hẹn giờ F02.',
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'scheduled',
                'scheduledPublishAt' => gmdate('c', time() + 3600),
                'accessTier' => 'free',
                'displayOrder' => 2,
                'expectedVersion' => 0,
                'assetLinks' => [],
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $sCreate['status'], $sCreate['rawBody']);

            // C. Tạo đề thi hợp lệ hẹn giờ bởi qtnd1
            $bankRes = $this->request('POST', '/api/cms/qtnd/banks', body: [
                'title' => "Kho F02 {$sfx}",
                'subjectId' => 'TOAN',
                'topicId' => 'TOAN_KSHS',
                'status' => 'active',
                'tier' => 'free',
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $bankRes['status'], $bankRes['rawBody']);
            $bankId = (string) $bankRes['body']['item']['ma_ngan_hang'];

            $qRes = $this->request('POST', '/api/cms/qtnd/questions', body: [
                'bankId' => $bankId,
                'topicId' => 'TOAN_KSHS',
                'content' => "Câu hỏi F02 {$sfx}",
                'format' => 'nhieu_lua_chon',
                'level' => 'biet',
                'tier' => 'free',
                'status' => 'published',
                'options' => ['A', 'B', 'C', 'D'],
                'answer' => 0,
                'explanation' => 'Lời giải F02.',
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $qRes['status'], $qRes['rawBody']);
            $questionId = (string) $qRes['body']['item']['ma_cau_hoi'];

            $this->pdo->prepare(
                "INSERT INTO de_thi (ma_de, ma_mon, tieu_de, ten_de, loai_de, thoi_gian_phut, trang_thai, muc_truy_cap, thang_diem, nguong_dat, phien_ban, created_by, updated_by)
                 VALUES (:id, 'TOAN', :title, :title, 'luyen_de', 30, 'draft', 'free', 10.00, 5.00, 1, CAST(:actor AS uuid), CAST(:actor AS uuid))"
            )->execute([':id' => $examId, ':title' => "Đề hẹn giờ F02 {$sfx}", ':actor' => $this->qtnd1['accountId']]);
            $this->pdo->prepare(
                "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da, phien_ban_cau_hoi)
                 VALUES (:de, :q, 'phan_I', 1, 10.00, 1)"
            )->execute([':de' => $examId, ':q' => $questionId]);

            $schedExam = $this->request('PATCH', "/api/cms/qtnd/exams/{$examId}/status", body: [
                'status' => 'scheduled',
                'scheduledPublishAt' => gmdate('c', time() + 3600),
                'expectedVersion' => 1,
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $schedExam['status'], $schedExam['rawBody']);

            // QTV đổi vai trò nguyên tử của qtnd1 từ `qtnd` -> `student` (tài khoản VẪN active nhưng mất quyền `cms.lessons` & `cms.questions`)
            $demote = $this->request('POST', "/api/admin/rbac/accounts/{$this->qtnd1['accountId']}/role", body: [
                'roleId' => 'student',
                'mode' => 'replace',
            ], cookies: $this->qtv['cookies']);
            self::assertSame(200, $demote['status'], $demote['rawBody']);
            self::assertSame('active', $this->pdo->query("SELECT status FROM accounts WHERE id = '{$this->qtnd1['accountId']}'")->fetchColumn());

            // Đưa cả 3 mốc hẹn giờ về quá khứ
            $this->pdo->prepare("UPDATE cms_lesson_revisions SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE id = CAST(:id AS uuid)")
                ->execute([':id' => $revId]);
            $this->pdo->prepare("UPDATE bai_giang SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE ma_bai_giang = :id")
                ->execute([':id' => $standaloneLessonId]);
            $this->pdo->prepare("UPDATE de_thi SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE ma_de = :id")
                ->execute([':id' => $examId]);

            // Chạy ScheduledPublishService: cả 3 bị tạm dừng về in_review + NULL scheduled_publish_at + ghi CMS_SCHEDULED_PUBLISH_PAUSED_ACTOR_UNAUTHORIZED
            $paused = (new ScheduledPublishService())->publishDue(false);
            self::assertNotContains($revLessonId, $paused['publishedLessonRevisions']);
            self::assertNotContains($standaloneLessonId, $paused['publishedStandaloneLessons']);
            self::assertNotContains($examId, $paused['publishedExams']);
            self::assertNotContains($revLessonId, array_column($paused['pausedActorLocked'], 'id'));

            $unauthIds = array_column($paused['pausedActorUnauthorized'], 'id');
            self::assertContains($revLessonId, $unauthIds);
            self::assertContains($standaloneLessonId, $unauthIds);
            self::assertContains($examId, $unauthIds);

            $revRow = $this->pdo->query("SELECT state, scheduled_publish_at, version FROM cms_lesson_revisions WHERE id = '{$revId}'")->fetch(PDO::FETCH_ASSOC);
            $soloRow = $this->pdo->query("SELECT trang_thai, scheduled_publish_at, phien_ban FROM bai_giang WHERE ma_bai_giang = '{$standaloneLessonId}'")->fetch(PDO::FETCH_ASSOC);
            $examRow = $this->pdo->query("SELECT trang_thai, scheduled_publish_at, phien_ban FROM de_thi WHERE ma_de = '{$examId}'")->fetch(PDO::FETCH_ASSOC);

            self::assertSame('in_review', $revRow['state']);
            self::assertNull($revRow['scheduled_publish_at']);
            self::assertSame('in_review', $soloRow['trang_thai']);
            self::assertNull($soloRow['scheduled_publish_at']);
            self::assertSame('in_review', $examRow['trang_thai']);
            self::assertNull($examRow['scheduled_publish_at']);

            $auditCnt = (int) $this->pdo->query(
                "SELECT COUNT(*) FROM audit_logs
                 WHERE action = 'CMS_SCHEDULED_PUBLISH_PAUSED_ACTOR_UNAUTHORIZED'
                   AND target_id IN ('{$revLessonId}', '{$standaloneLessonId}', '{$examId}')"
            )->fetchColumn();
            self::assertSame(3, $auditCnt);

            // Tiếp quản (Takeover): qtnd2 (đang có quyền biên tập hợp lệ) hẹn giờ lại -> xuất bản thành công
            $reSchedRev = $this->request('POST', "/api/cms/lessons/{$revLessonId}/revisions/schedule", body: [
                'draftId' => $revId,
                'expectedVersion' => (int) $revRow['version'],
                'scheduledPublishAt' => gmdate('c', time() + 3600),
            ], cookies: $this->qtnd2['cookies']);
            self::assertSame(200, $reSchedRev['status'], $reSchedRev['rawBody']);

            $reSchedSolo = $this->request('PUT', "/api/cms/lessons/{$standaloneLessonId}", body: [
                'id' => $standaloneLessonId,
                'title' => "Bài giảng Solo F02 {$sfx}",
                'content' => 'Nội dung độc lập được qtnd2 tiếp quản F02.',
                'subjectId' => 'TOAN',
                'chapterId' => 'TOAN_KSHS',
                'status' => 'scheduled',
                'scheduledPublishAt' => gmdate('c', time() + 3600),
                'accessTier' => 'free',
                'displayOrder' => 2,
                'expectedVersion' => (int) $soloRow['phien_ban'],
                'assetLinks' => [],
            ], cookies: $this->qtnd2['cookies']);
            self::assertSame(200, $reSchedSolo['status'], $reSchedSolo['rawBody']);

            $reSchedExam = $this->request('PATCH', "/api/cms/qtnd/exams/{$examId}/status", body: [
                'status' => 'scheduled',
                'scheduledPublishAt' => gmdate('c', time() + 3600),
                'expectedVersion' => (int) $examRow['phien_ban'],
            ], cookies: $this->qtnd2['cookies']);
            self::assertSame(200, $reSchedExam['status'], $reSchedExam['rawBody']);

            $this->pdo->prepare("UPDATE cms_lesson_revisions SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE id = CAST(:id AS uuid)")
                ->execute([':id' => $revId]);
            $this->pdo->prepare("UPDATE bai_giang SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE ma_bai_giang = :id")
                ->execute([':id' => $standaloneLessonId]);
            $this->pdo->prepare("UPDATE de_thi SET scheduled_publish_at = NOW() - INTERVAL '2 minutes' WHERE ma_de = :id")
                ->execute([':id' => $examId]);

            $pub = (new ScheduledPublishService())->publishDue(false);
            self::assertContains($revLessonId, $pub['publishedLessonRevisions']);
            self::assertContains($standaloneLessonId, $pub['publishedStandaloneLessons']);
            self::assertContains($examId, $pub['publishedExams']);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $origAiUrl, 'queue.default' => $origQueue]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu IN (:a, :b)')
                ->execute([':a' => 'TL_BG_' . $revLessonId, ':b' => 'TL_BG_' . $standaloneLessonId]);
            $this->pdo->prepare('DELETE FROM tai_lieu_tri_thuc WHERE ma_tai_lieu IN (:a, :b)')
                ->execute([':a' => 'TL_BG_' . $revLessonId, ':b' => 'TL_BG_' . $standaloneLessonId]);
            $this->pdo->prepare('DELETE FROM cms_lesson_revisions WHERE lesson_id IN (:a, :b)')
                ->execute([':a' => $revLessonId, ':b' => $standaloneLessonId]);
            $this->pdo->prepare('DELETE FROM cms_documents WHERE content_id IN (:a, :b)')
                ->execute([':a' => $revLessonId, ':b' => $standaloneLessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang IN (:a, :b)')
                ->execute([':a' => $revLessonId, ':b' => $standaloneLessonId]);
            $this->pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de = :id')->execute([':id' => $examId]);
            $this->pdo->prepare('DELETE FROM de_thi WHERE ma_de = :id')->execute([':id' => $examId]);
            if ($questionId !== null) {
                $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $questionId]);
            }
            if ($bankId !== null) {
                $this->pdo->prepare('DELETE FROM ngan_hang_cau_hoi WHERE ma_ngan_hang = :id')->execute([':id' => $bankId]);
            }
            $this->pdo->prepare("DELETE FROM audit_logs WHERE target_id IN (:a, :b, :c)")
                ->execute([':a' => $revLessonId, ':b' => $standaloneLessonId, ':c' => $examId]);
        }
    }

    public function testF03AuthRateLimitingReturns429ForRepeatedSameEmailWithoutBlockingDistinctEmails(): void
    {
        $sfx = bin2hex(random_bytes(5));
        $bruteEmail = "brute_{$sfx}@scholyx.local";
        $otherEmail = "other_{$sfx}@scholyx.local";
        $otpEmail = "otp_{$sfx}@scholyx.local";
        $otherOtpEmail = "otp_other_{$sfx}@scholyx.local";

        // 1. `auth-sensitive` trên `/api/auth/login`: 10 lượt đầu không bị 429, lượt thứ 11 trả 429 TOO_MANY_REQUESTS
        for ($i = 1; $i <= 10; $i++) {
            $res = $this->request('POST', '/api/auth/login', body: [
                'identifier' => $i % 2 === 0 ? strtoupper($bruteEmail) : $bruteEmail,
                'password' => 'WrongPass#1234',
            ]);
            self::assertSame(401, $res['status'], "Attempt {$i} should return 401 before rate limit: " . $res['rawBody']);
        }

        $blockedLogin = $this->httpResponse('POST', '/api/auth/login', body: [
            'identifier' => $bruteEmail,
            'password' => 'WrongPass#1234',
        ]);
        self::assertSame(429, $blockedLogin->getStatusCode(), (string) $blockedLogin->getContent());
        $blockedJson = json_decode((string) $blockedLogin->getContent(), true);
        self::assertSame('TOO_MANY_REQUESTS', $blockedJson['code'] ?? null);
        self::assertGreaterThanOrEqual(1, (int) ($blockedJson['retryAfter'] ?? 0));
        self::assertNotNull($blockedLogin->headers->get('Retry-After'));

        // Email khác cùng IP 127.0.0.1 KHÔNG bị 429 giả
        $otherLogin = $this->request('POST', '/api/auth/login', body: [
            'identifier' => $otherEmail,
            'password' => 'WrongPass#1234',
        ]);
        self::assertSame(401, $otherLogin['status'], $otherLogin['rawBody']);

        // 2. `auth-otp` trên `/api/auth/forgot-password`: 5 lượt đầu 200, lượt thứ 6 trả 429 TOO_MANY_REQUESTS
        for ($i = 1; $i <= 5; $i++) {
            $res = $this->request('POST', '/api/auth/forgot-password', body: ['email' => $otpEmail]);
            self::assertSame(200, $res['status'], "OTP attempt {$i} should return 200: " . $res['rawBody']);
        }
        $blockedOtp = $this->httpResponse('POST', '/api/auth/forgot-password', body: ['email' => $otpEmail]);
        self::assertSame(429, $blockedOtp->getStatusCode(), (string) $blockedOtp->getContent());
        self::assertSame('TOO_MANY_REQUESTS', json_decode((string) $blockedOtp->getContent(), true)['code'] ?? null);

        $otherOtp = $this->request('POST', '/api/auth/forgot-password', body: ['email' => $otherOtpEmail]);
        self::assertSame(200, $otherOtp['status'], $otherOtp['rawBody']);
    }

    public function testF05StorageRejectsSpoofedMimeAndDownloadSendsNosniffAndAttachment(): void
    {
        $prevDisk = config('filesystems.default');
        Storage::fake('f05-storage');
        config(['filesystems.default' => 'f05-storage']);

        try {
            // 1. Chặn file giả đuôi .png chứa mã PHP
            $fakePngPhp = $this->request('POST', '/api/storage/upload', body: [
                'filename' => 'avatar.png',
                'content' => '<?php system($_GET["cmd"]); ?>',
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(400, $fakePngPhp['status'], $fakePngPhp['rawBody']);
            self::assertSame('INVALID_FILE_TYPE', $fakePngPhp['body']['code'] ?? null);

            // 2. Chặn file giả đuôi .pdf chứa HTML/XSS script
            $fakePdfHtml = $this->request('POST', '/api/storage/upload', body: [
                'filename' => 'de-thi.pdf',
                'content' => '<!DOCTYPE html><html><body><script>alert(1)</script></body></html>',
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(400, $fakePdfHtml['status'], $fakePdfHtml['rawBody']);
            self::assertSame('INVALID_FILE_TYPE', $fakePdfHtml['body']['code'] ?? null);

            // 3. Chặn file .txt chứa thẻ <script> hoặc <?php
            $fakeTxtScript = $this->request('POST', '/api/storage/upload', body: [
                'filename' => 'note.txt',
                'content' => '<script>alert("xss")</script>',
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(400, $fakeTxtScript['status'], $fakeTxtScript['rawBody']);
            self::assertSame('INVALID_FILE_TYPE', $fakeTxtScript['body']['code'] ?? null);

            // 4. Chặn file .json sai cú pháp JSON
            $badJson = $this->request('POST', '/api/storage/upload', body: [
                'filename' => 'broken.json',
                'content' => '{invalid-json',
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(400, $badJson['status'], $badJson['rawBody']);
            self::assertSame('INVALID_FILE_TYPE', $badJson['body']['code'] ?? null);

            // 5. Cho phép tệp .txt hợp lệ + kiểm tra header throttle `X-RateLimit-Limit: 30`
            $validResp = $this->httpResponse('POST', '/api/storage/upload', body: [
                'filename' => 'ghi-chu-toan.txt',
                'content' => 'Tóm tắt công thức đạo hàm lớp 12.',
            ], cookies: $this->qtnd1['cookies']);
            self::assertSame(201, $validResp->getStatusCode(), (string) $validResp->getContent());
            self::assertSame('30', (string) $validResp->headers->get('X-RateLimit-Limit'));
            $uploaded = json_decode((string) $validResp->getContent(), true)['file'];
            self::assertSame('text/plain', $uploaded['mimeType'] ?? null);

            // 6. Tải xuống qua `/api/storage/download` phải có `X-Content-Type-Options: nosniff` & `Content-Disposition: attachment`
            parse_str((string) parse_url($uploaded['signedUrl'], PHP_URL_QUERY), $query);
            $dl = $this->httpResponse('GET', '/api/storage/download', $query, cookies: $this->qtnd1['cookies']);
            self::assertSame(200, $dl->getStatusCode());
            self::assertSame('application/octet-stream', $dl->headers->get('Content-Type'));
            self::assertSame('nosniff', $dl->headers->get('X-Content-Type-Options'));
            $disposition = (string) $dl->headers->get('Content-Disposition');
            self::assertStringStartsWith('attachment; filename="', $disposition);
            self::assertStringContainsString('ghi-chu-toan.txt"', $disposition);
            self::assertSame('Tóm tắt công thức đạo hàm lớp 12.', $dl->getContent());
        } finally {
            config(['filesystems.default' => $prevDisk]);
        }
    }

    public function testF06UploadRagDocumentFileImmediatelyInvalidatesPostgresAndPythonCaches(): void
    {
        $origAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        $origInternalKey = config('scholyx.legacy.AI_INTERNAL_KEY');
        $origQueue = config('queue.default');
        $origQueueFacade = Queue::getFacadeRoot();
        $origHttpFacade = Http::getFacadeRoot();

        $sfx = strtoupper(bin2hex(random_bytes(3)));
        $docId = "TL_F06_{$sfx}";
        $otherDocId = "TL_F06_OTHER_{$sfx}";
        $targetCacheHash = hash('sha256', "f06_target_{$sfx}");
        $otherCacheHash = hash('sha256', "f06_other_{$sfx}");
        $db = DB::connection('pgsql');

        try {
            config([
                'scholyx.legacy.AI_SERVICE_URL' => 'http://127.0.0.1:18001',
                'scholyx.legacy.AI_INTERNAL_KEY' => 'f06-secret-key',
                'queue.default' => 'database',
            ]);
            Queue::fake();

            // Tạo tài liệu RAG thủ công ở trạng thái approved
            $db->table('tai_lieu_tri_thuc')->insert([
                'ma_tai_lieu' => $docId,
                'ten_tai_lieu' => "Tài liệu F06 {$sfx}",
                'noi_dung' => 'Nội dung cũ trước khi tải tệp mới.',
                'ma_mon' => 'TOAN',
                'khoi_lop' => 12,
                'trang_thai' => 'approved',
                'da_duyet' => true,
                'muc_truy_cap' => 'free',
                'nguon_loai' => 'manual',
                'so_doan' => 1,
                'rag_version' => 1,
                'rag_job_state' => 'ready',
            ]);

            // Chèn 2 dòng cache: 1 gắn với `$docId` và 1 gắn với `$otherDocId`
            $db->table('rag_semantic_cache')->insert([
                [
                    'query_hash' => $targetCacheHash,
                    'normalized_query' => 'câu hỏi cũ về tài liệu f06',
                    'numeric_fingerprint' => '',
                    'ma_mon' => 'TOAN',
                    'ma_chu_de' => '',
                    'khoi_lop' => 12,
                    'access_tier' => 'free',
                    'is_exam_mode' => false,
                    'allow_external' => false,
                    'top_k' => 3,
                    'embedding_model' => 'pg-tsvector-fallback',
                    'embedding_dim' => 768,
                    'answer' => 'Câu trả lời cũ từ tệp trước.',
                    'citations_json' => json_encode([['ma_tai_lieu' => $docId]]),
                    'provenance_json' => json_encode([['chunk_id' => 1, 'ma_tai_lieu' => $docId, 'rag_version' => 1]]),
                    'source_tier' => 'internal_rag',
                    'grounded' => true,
                    'is_idk' => false,
                    'hit_count' => 3,
                    'expires_at' => now()->addHours(6),
                ],
                [
                    'query_hash' => $otherCacheHash,
                    'normalized_query' => 'câu hỏi độc lập không liên quan',
                    'numeric_fingerprint' => '',
                    'ma_mon' => 'TOAN',
                    'ma_chu_de' => '',
                    'khoi_lop' => 12,
                    'access_tier' => 'free',
                    'is_exam_mode' => false,
                    'allow_external' => false,
                    'top_k' => 3,
                    'embedding_model' => 'pg-tsvector-fallback',
                    'embedding_dim' => 768,
                    'answer' => 'Câu trả lời của tài liệu khác.',
                    'citations_json' => json_encode([['ma_tai_lieu' => $otherDocId]]),
                    'provenance_json' => json_encode([['chunk_id' => 2, 'ma_tai_lieu' => $otherDocId, 'rag_version' => 1]]),
                    'source_tier' => 'internal_rag',
                    'grounded' => true,
                    'is_idk' => false,
                    'hit_count' => 1,
                    'expires_at' => now()->addHours(6),
                ],
            ]);

            $capturedCalls = [];
            Http::swap(new HttpClientFactory());
            Http::fake(function (HttpClientRequest $req) use (&$capturedCalls) {
                if (str_ends_with($req->url(), '/index/cache/clear')) {
                    $capturedCalls[] = [
                        'scope' => $req['scope'] ?? null,
                        'doc_ids' => $req['doc_ids'] ?? null,
                        'key' => $req->header('X-Internal-Key')[0] ?? null,
                    ];
                    return Http::response(['ok' => true, 'deleted' => 1], 200);
                }
                return Http::response(['ok' => true], 200);
            });

            // Upload tệp `.txt` hợp lệ cho tài liệu RAG -> job lập chỉ mục chỉ bị queue (Queue::fake),
            // nhưng Semantic Cache PG & RAM cache Python phải được xóa NGAY LẬP TỨC!
            $file1 = $this->makeTempTxtFile("Nội dung chuyên đề đạo hàm mới bản 1 F06 {$sfx}.", 'chuyen-de-v1.txt');
            $up1 = $this->uploadRagFileMultipart($docId, $file1, $this->qtnd1['cookies']);
            self::assertSame(200, $up1['status'], $up1['rawBody']);
            if (!empty($up1['body']['file']['duong_dan_tep'])) {
                $this->storedKeys[] = (string) $up1['body']['file']['duong_dan_tep'];
            }

            // 1. Dòng cache gắn với `$docId` đã bị xóa sạch, dòng của `$otherDocId` vẫn còn nguyên
            self::assertFalse($db->table('rag_semantic_cache')->where('query_hash', $targetCacheHash)->exists());
            self::assertTrue($db->table('rag_semantic_cache')->where('query_hash', $otherCacheHash)->exists());

            // 2. Python `/index/cache/clear` đã được gọi với `scope = doc_ids` và `doc_ids = [$docId]`
            self::assertCount(1, $capturedCalls);
            self::assertSame('doc_ids', $capturedCalls[0]['scope']);
            self::assertSame([$docId], $capturedCalls[0]['doc_ids']);
            self::assertSame('f06-secret-key', $capturedCalls[0]['key']);

            // 3. Kiểm tra fail-safe khi Python AI Service mất kết nối: upload vẫn 200 OK và cache PG vẫn bị xóa
            $db->table('rag_semantic_cache')->insert([
                'query_hash' => $targetCacheHash,
                'normalized_query' => 'câu hỏi cũ lần 2',
                'numeric_fingerprint' => '',
                'ma_mon' => 'TOAN',
                'ma_chu_de' => '',
                'khoi_lop' => 12,
                'access_tier' => 'free',
                'is_exam_mode' => false,
                'allow_external' => false,
                'top_k' => 3,
                'embedding_model' => 'pg-tsvector-fallback',
                'embedding_dim' => 768,
                'answer' => 'Câu trả lời cũ lần 2.',
                'citations_json' => json_encode([['ma_tai_lieu' => $docId]]),
                'provenance_json' => json_encode([['chunk_id' => 1, 'ma_tai_lieu' => $docId, 'rag_version' => 2]]),
                'source_tier' => 'internal_rag',
                'grounded' => true,
                'is_idk' => false,
                'hit_count' => 1,
                'expires_at' => now()->addHours(6),
            ]);

            Http::swap(new HttpClientFactory());
            Http::fake(static function (): never {
                throw new ConnectionException('Simulated Python AI Service offline');
            });

            $file2 = $this->makeTempTxtFile("Nội dung chuyên đề đạo hàm mới bản 2 F06 {$sfx}.", 'chuyen-de-v2.txt');
            $up2 = $this->uploadRagFileMultipart($docId, $file2, $this->qtnd1['cookies']);
            self::assertSame(200, $up2['status'], $up2['rawBody']);
            if (!empty($up2['body']['file']['duong_dan_tep'])) {
                $this->storedKeys[] = (string) $up2['body']['file']['duong_dan_tep'];
            }
            self::assertFalse($db->table('rag_semantic_cache')->where('query_hash', $targetCacheHash)->exists());
        } finally {
            Http::swap($origHttpFacade instanceof HttpClientFactory ? new HttpClientFactory() : $origHttpFacade);
            Queue::swap($origQueueFacade);
            config([
                'scholyx.legacy.AI_SERVICE_URL' => $origAiUrl,
                'scholyx.legacy.AI_INTERNAL_KEY' => $origInternalKey,
                'queue.default' => $origQueue,
            ]);
            $db->table('rag_semantic_cache')->whereIn('query_hash', [$targetCacheHash, $otherCacheHash])->delete();
            $db->table('tai_lieu_tri_thuc_doan')->where('ma_tai_lieu', $docId)->delete();
            $db->table('tai_lieu_tri_thuc')->where('ma_tai_lieu', $docId)->delete();
            $db->table('audit_logs')->where('target_id', $docId)->delete();
        }
    }

    private function makeTempTxtFile(string $content, string $clientName): UploadedFile
    {
        $tmp = tempnam(sys_get_temp_dir(), 'rag_f06_');
        self::assertIsString($tmp);
        $target = $tmp . '.txt';
        @unlink($tmp);
        file_put_contents($target, $content);
        $this->tempFiles[] = $target;
        return new UploadedFile($target, $clientName, 'text/plain', null, true);
    }

    private function uploadRagFileMultipart(string $docId, UploadedFile $file, array $cookies): array
    {
        $req = Request::create(
            "/api/ai/rag/documents/{$docId}/file",
            'POST',
            [],
            $cookies,
            ['file' => $file],
            [
                'HTTP_ACCEPT' => 'application/json',
                'HTTP_ORIGIN' => 'http://localhost:5173',
            ]
        );
        $kernel = app(Kernel::class);
        $res = $kernel->handle($req);
        $kernel->terminate($req, $res);
        $raw = (string) $res->getContent();
        return [
            'status' => $res->getStatusCode(),
            'rawBody' => $raw,
            'body' => json_decode($raw, true),
        ];
    }
}
