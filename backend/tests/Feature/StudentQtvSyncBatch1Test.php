<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\DB;
use PDO;
use Scholyx\Modules\AI\Services\AIService;
use Scholyx\Modules\PersonalizedLearning\Services\PersonalizedLearningService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Kiểm chứng đồng bộ chéo Đợt 1 (`Học sinh` ↔ `qtv`):
 * - [BUG-01 + BUG-10]: QTV cập nhật AI Config (`PUT /api/ai/config`) ghi `AI_CONFIG_UPDATE` vào `audit_logs`
 *   mà KHÔNG lộ cleartext `api_key`, đồng thời `AIService` truyền `llm_config` động sang Python trên luồng
 *   SSE/Chat và ẩn khóa API khỏi mọi lỗi; Học sinh báo lỗi AI ghi `AI_FEEDBACK_SUBMIT`.
 * - [BUG-02]: QTV tắt từng quyền RBAC động của vai trò `student` (`ai.self`, `vip.self`, `profile.self`,
 *   `study.practice`, `content.published.view`) -> Backend chặn 403 ngay toàn bộ API tương ứng trong khi
 *   Guest vẫn truy cập public routes (`/api/pre/plans`, `/api/ai/status`, bài giảng `public`) và QTND/QTV
 *   vẫn dùng `profile.self` & `cms.grading` bình thường.
 * - [BUG-03 + BUG-10]: Học sinh gửi yêu cầu xóa dữ liệu -> QTV chuyển `in_review` (chặn gửi trùng) ->
 *   QTV `rejected` kèm ghi chú -> Học sinh thấy `status`, `review_note` trên `GET /api/profile` & `/export`,
 *   nhận thông báo in-app (`GET /api/notifications`), và bật/tắt `allowAiPersonalization` / export ghi đủ
 *   `AI_CONSENT_UPDATE`, `PROFILE_UPDATE`, `DATA_EXPORT` vào `audit_logs`.
 * - [BUG-09]: `PersonalizedLearningService::generateOrRefreshRoadmap` gọi AI hoàn toàn NGOÀI DB transaction
 *   (`!inTransaction()`) và tự hoàn lại lượt AI quota nếu phân tích AI lỗi hoặc trả rỗng.
 */
final class StudentQtvSyncBatch1Test extends TestCaseHelper
{
    private PDO $pdo;
    private array $qtv;
    private array $qtnd;
    private array $student;

    /** @var string[] */
    private array $createdLessonIds = [];
    /** @var string[] */
    private array $createdExamIds = [];
    /** @var string[] */
    private array $createdQuestionIds = [];
    /** @var string[] */
    private array $createdSubIds = [];
    /** @var string[] */
    private array $originalStudentPermissions = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo = DatabaseConnection::getInstance();
        $this->qtv = $this->createAuthenticatedUser(['qtv'], ['fullName' => 'QTV Sync Batch 1']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd'], ['fullName' => 'QTND Sync Batch 1']);
        $this->student = $this->createAuthenticatedUser(['student'], ['fullName' => 'Student Sync Batch 1']);

        $this->originalStudentPermissions = DB::connection('pgsql')
            ->table('role_permissions')
            ->where('role_id', 'student')
            ->pluck('permission_id')
            ->map(static fn ($c): string => (string) $c)
            ->all();
    }

    protected function tearDown(): void
    {
        app()->forgetInstance(AIService::class);
        app()->forgetInstance(PersonalizedLearningService::class);

        // Khôi phục tuyệt đối toàn bộ quyền gốc của `student`
        if ($this->originalStudentPermissions !== []) {
            DB::connection('pgsql')->table('role_permissions')->where('role_id', 'student')->delete();
            foreach ($this->originalStudentPermissions as $perm) {
                DB::connection('pgsql')->table('role_permissions')->insertOrIgnore([
                    'role_id' => 'student',
                    'permission_id' => $perm,
                ]);
            }
        }

        $this->pdo->prepare('DELETE FROM deletion_requests WHERE account_id = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);
        $this->pdo->prepare('DELETE FROM thong_bao WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);
        $this->pdo->prepare('DELETE FROM bai_giang_binh_luan WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);
        $this->pdo->prepare('DELETE FROM bai_lam WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);
        $this->pdo->prepare('DELETE FROM han_muc_ai_ngay WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);
        $this->pdo->prepare('DELETE FROM lo_trinh_hoc_tap WHERE ma_ho_so IN (SELECT ma_ho_so FROM ho_so_hoc_tap WHERE ma_tai_khoan = CAST(:acc AS uuid))')
            ->execute([':acc' => $this->student['accountId']]);
        $this->pdo->prepare('DELETE FROM tien_do_chu_de WHERE ma_ho_so IN (SELECT ma_ho_so FROM ho_so_hoc_tap WHERE ma_tai_khoan = CAST(:acc AS uuid))')
            ->execute([':acc' => $this->student['accountId']]);
        $this->pdo->prepare('DELETE FROM ho_so_hoc_tap WHERE ma_tai_khoan = CAST(:acc AS uuid)')
            ->execute([':acc' => $this->student['accountId']]);
        $this->pdo->prepare('DELETE FROM audit_logs WHERE actor_id IN (CAST(:s AS uuid), CAST(:q AS uuid))')
            ->execute([':s' => $this->student['accountId'], ':q' => $this->qtv['accountId']]);

        foreach ($this->createdSubIds as $subId) {
            $this->pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_dang_ky = :id')->execute([':id' => $subId]);
        }
        foreach ($this->createdExamIds as $examId) {
            $this->pdo->prepare('DELETE FROM bai_lam WHERE ma_de = :id')->execute([':id' => $examId]);
            $this->pdo->prepare('DELETE FROM cau_hoi_trong_de WHERE ma_de = :id')->execute([':id' => $examId]);
            $this->pdo->prepare('DELETE FROM de_thi WHERE ma_de = :id')->execute([':id' => $examId]);
        }
        foreach ($this->createdQuestionIds as $qId) {
            $this->pdo->prepare('DELETE FROM cau_hoi WHERE ma_cau_hoi = :id')->execute([':id' => $qId]);
        }
        foreach ($this->createdLessonIds as $lessonId) {
            $this->pdo->prepare('DELETE FROM bai_giang_binh_luan WHERE ma_bai_giang = :id')->execute([':id' => $lessonId]);
            $this->pdo->prepare('DELETE FROM bai_giang WHERE ma_bai_giang = :id')->execute([':id' => $lessonId]);
        }

        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($this->qtnd['accountId']);
        $this->cleanupTestAccount($this->qtv['accountId']);
        parent::tearDown();
    }

    /**
     * @param array<string, mixed> $body
     * @param array<string, string> $cookies
     * @return array{status: int, raw: string, events: array<int, array{event: string, data: array<string, mixed>}>}
     */
    private function dispatchStream(array $body, array $cookies): array
    {
        $response = $this->httpResponse('POST', '/api/ai/chat/stream', [], $body, [], $cookies);
        $status = $response->getStatusCode();
        $contentType = (string) ($response->headers->get('Content-Type') ?? '');
        if ($response instanceof StreamedResponse) {
            ob_start();
            try {
                $response->sendContent();
            } finally {
                $raw = (string) ob_get_clean();
            }
        } else {
            $raw = (string) $response->getContent();
        }
        $events = [];
        if (str_contains(strtolower($contentType), 'text/event-stream')) {
            $buf = $raw;
            AIService::consumeSseBuffer($buf, true, static function (string $ev, string $dataStr) use (&$events): void {
                $parsed = json_decode($dataStr, true);
                $events[] = ['event' => $ev, 'data' => is_array($parsed) ? $parsed : ['raw' => $dataStr]];
            });
        }
        return ['status' => $status, 'raw' => $raw, 'events' => $events];
    }

    public function testBug01AndBug10DynamicAiConfigPropagationRedactionAndAuditLogs(): void
    {
        $db = DB::connection('pgsql');
        $prevProvider = $db->table('system_settings')->where('key', 'ai_provider')->value('value');
        $prevModel = $db->table('system_settings')->where('key', 'ai_model')->value('value');
        $prevKey = $db->table('system_settings')->where('key', 'ai_api_key')->value('value');
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');

        $secretKey = 'sk-qtv-dynamic-secret-998877665544';
        $capturedPayload = null;

        try {
            // 1. QTV đổi cấu hình AI trên #29 sang OpenAI + model gpt-4o
            $updateRes = $this->request('PUT', '/api/ai/config', [], [
                'provider' => 'openai',
                'model' => 'gpt-4o',
                'apiKey' => $secretKey,
            ], [], $this->qtv['cookies']);
            self::assertSame(200, $updateRes['status']);
            self::assertSame('openai', $updateRes['body']['provider'] ?? null);
            self::assertSame('gpt-4o', $updateRes['body']['model'] ?? null);
            self::assertSame('system_settings', $updateRes['body']['source'] ?? null);
            self::assertStringNotContainsString($secretKey, json_encode($updateRes['body']) ?: '');

            // Kiểm chứng audit_logs có AI_CONFIG_UPDATE và TUYỆT ĐỐI KHÔNG chứa cleartext api_key
            $auditRow = $db->table('audit_logs')
                ->where('actor_id', $this->qtv['accountId'])
                ->where('action', 'AI_CONFIG_UPDATE')
                ->orderByDesc('id')
                ->first();
            self::assertNotNull($auditRow, 'Phải ghi AI_CONFIG_UPDATE vào audit_logs');
            self::assertStringNotContainsString($secretKey, (string) $auditRow->details);
            $auditDetails = json_decode((string) $auditRow->details, true);
            self::assertSame('openai', $auditDetails['provider'] ?? null);
            self::assertSame('gpt-4o', $auditDetails['model'] ?? null);
            self::assertTrue((bool) ($auditDetails['apiKeyUpdated'] ?? false));

            // 2. Học sinh gọi /api/ai/chat/stream -> PHP truyền đúng `llm_config` động sang Python
            config(['scholyx.legacy.AI_SERVICE_URL' => 'http://127.0.0.1:8001']);
            $transport = static function (string $path, array $payload, callable $onFrame, int $timeout) use (&$capturedPayload): array {
                $capturedPayload = $payload;
                $onFrame('citations', json_encode(['citations' => [], 'grounded' => false, 'source_tier' => 'internal_rag']));
                $onFrame('delta', json_encode(['text' => 'Phản hồi động từ OpenAI gpt-4o.']));
                $onFrame('done', json_encode([
                    'answer' => 'Phản hồi động từ OpenAI gpt-4o.',
                    'citations' => [],
                    'grounded' => false,
                    'source_tier' => 'internal_rag',
                    'model_used' => 'gpt-4o',
                ]));
                return ['ok' => true, 'httpStatus' => 200, 'aborted' => false, 'error' => null];
            };
            app()->instance(AIService::class, new AIService($transport));

            $streamRes = $this->dispatchStream([
                'message' => 'Giải thích nhanh đạo hàm hàm hợp',
                'subjectId' => 'toan',
            ], $this->student['cookies']);

            self::assertSame(200, $streamRes['status']);
            self::assertIsArray($capturedPayload);
            self::assertSame('openai', $capturedPayload['llm_config']['provider'] ?? null);
            self::assertSame('gpt-4o', $capturedPayload['llm_config']['model'] ?? null);
            self::assertSame($secretKey, $capturedPayload['llm_config']['api_key'] ?? null);
            self::assertStringNotContainsString($secretKey, $streamRes['raw']);

            $doneEv = $streamRes['events'][count($streamRes['events']) - 1]['data'] ?? [];
            $aiMsgId = (int) ($doneEv['aiMessageId'] ?? 0);
            self::assertGreaterThan(0, $aiMsgId);

            // 3. Nếu upstream Python bắn lỗi chứa secret key -> PHP redact trước khi gửi về client
            $leakTransport = static function (string $path, array $payload, callable $onFrame, int $timeout) use ($secretKey): array {
                $onFrame('error', json_encode([
                    'message' => "Invalid auth key {$secretKey}",
                    'code' => 'AI_STREAM_ERROR',
                ]));
                return ['ok' => true, 'httpStatus' => 200, 'aborted' => false, 'error' => null];
            };
            app()->instance(AIService::class, new AIService($leakTransport));
            $errStream = $this->dispatchStream(['message' => 'Kiểm tra ẩn key lỗi'], $this->student['cookies']);
            self::assertStringNotContainsString($secretKey, $errStream['raw']);
            self::assertStringContainsString('[REDACTED]', $errStream['raw']);

            // 4. Học sinh báo lỗi tin nhắn AI -> ghi `AI_FEEDBACK_SUBMIT` vào audit_logs
            $fbRes = $this->request('POST', "/api/ai/messages/{$aiMsgId}/feedback", [], [
                'helpful' => false,
                'reportReason' => 'Công thức thiếu điều kiện xác định',
            ], [], $this->student['cookies']);
            self::assertSame(200, $fbRes['status']);
            $fbAudit = $db->table('audit_logs')
                ->where('actor_id', $this->student['accountId'])
                ->where('action', 'AI_FEEDBACK_SUBMIT')
                ->orderByDesc('id')
                ->first();
            self::assertNotNull($fbAudit, 'Phải ghi AI_FEEDBACK_SUBMIT vào audit_logs');
        } finally {
            app()->forgetInstance(AIService::class);
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
            foreach (['ai_provider' => $prevProvider, 'ai_model' => $prevModel, 'ai_api_key' => $prevKey] as $k => $v) {
                if ($v === null) {
                    $db->table('system_settings')->where('key', $k)->delete();
                } else {
                    $db->table('system_settings')->where('key', $k)->update(['value' => $v]);
                }
            }
        }
    }

    public function testBug02DynamicStudentRbacPermissionsEnforcedWithoutBreakingPublicOrStaff(): void
    {
        $suffix = strtoupper(bin2hex(random_bytes(3)));
        $pubLessonId = "BG_B1_PUB_{$suffix}";
        $freeLessonId = "BG_B1_FREE_{$suffix}";
        $qId = "CH_B1_RBAC_{$suffix}";
        $examId = "DE_B1_RBAC_{$suffix}";
        $this->createdLessonIds = [$pubLessonId, $freeLessonId];
        $this->createdQuestionIds = [$qId];
        $this->createdExamIds = [$examId];

        $this->pdo->prepare(
            "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, muc_truy_cap, trang_thai)
             VALUES (:id, 'TOAN_KSHS', 'Bài công khai Batch 1', 'Nội dung public', 'public', 'published')"
        )->execute([':id' => $pubLessonId]);
        $this->pdo->prepare(
            "INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, muc_truy_cap, trang_thai)
             VALUES (:id, 'TOAN_KSHS', 'Bài miễn phí Batch 1', 'Nội dung free bí mật', 'free', 'published')"
        )->execute([':id' => $freeLessonId]);

        $this->pdo->prepare(
            "INSERT INTO cau_hoi (
               ma_cau_hoi, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
               du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, muc_truy_cap, trang_thai
             ) VALUES (
               :id, 'TOAN_KSHS', 'Câu kiểm thử RBAC', 'dung_sai', 'biet',
               '{\"menh_de\":[{\"id\":\"a\",\"text\":\"Ý a\"},{\"id\":\"b\",\"text\":\"Ý b\"},{\"id\":\"c\",\"text\":\"Ý c\"},{\"id\":\"d\",\"text\":\"Ý d\"}]}'::jsonb,
               '{\"menh_de\":{\"a\":true,\"b\":false,\"c\":true,\"d\":false}}'::jsonb,
               'Giải thích', true, 'free', 'published'
             )"
        )->execute([':id' => $qId]);
        $this->pdo->prepare(
            "INSERT INTO de_thi (
               ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, trang_thai,
               thang_diem, nguong_dat, nam, muc_truy_cap, xao_tron_cau, xao_tron_phuong_an, hien_dap_an
             ) VALUES (
               :id, 'TOAN', 'Đề thi RBAC Batch 1', 'thi_thu', 30, 'published',
               10, 5, 2026, 'free', false, false, 'sau_khi_nop'
             )"
        )->execute([':id' => $examId]);
        $this->pdo->prepare(
            "INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da)
             VALUES (:de, :q, 'phan_II', 1, 1.0)"
        )->execute([':de' => $examId, ':q' => $qId]);

        // Tạo 1 bài làm trước khi thu hồi `study.practice` để kiểm tra `GET /api/attempts/{id}` của cả Student và QTND
        $startRes = $this->request('POST', "/api/exams/{$examId}/start", [], [], [], $this->student['cookies']);
        self::assertContains($startRes['status'], [200, 201]);
        $attemptId = (string) ($startRes['body']['attempt']['ma_bai_lam'] ?? $startRes['body']['attemptId'] ?? '');
        self::assertNotEmpty($attemptId);

        // QTV tắt 5 quyền học tập động của vai trò `student` qua API RBAC thật (`PUT /api/admin/rbac/roles/student/permissions`)
        $revoked = ['ai.self', 'vip.self', 'profile.self', 'study.practice', 'content.published.view'];
        $remaining = array_values(array_diff($this->originalStudentPermissions, $revoked));

        $rbacRes = $this->request('PUT', '/api/admin/rbac/roles/student/permissions', [], [
            'permissions' => $remaining,
        ], [], $this->qtv['cookies']);
        self::assertSame(200, $rbacRes['status']);

        // 1. Các endpoint Student bị thu hồi quyền -> 403 FORBIDDEN toàn diện
        self::assertSame(403, $this->request('GET', '/api/ai/history', [], null, [], $this->student['cookies'])['status']);
        self::assertSame(403, $this->request('POST', '/api/ai/chat', [], ['message' => 'Hỏi AI'], [], $this->student['cookies'])['status']);
        self::assertSame(403, $this->dispatchStream(['message' => 'Hỏi AI SSE'], $this->student['cookies'])['status']);
        self::assertSame(403, $this->request('POST', '/api/ai/explain-mistake', [], ['questionContent' => '1+1'], [], $this->student['cookies'])['status']);

        self::assertSame(403, $this->request('GET', '/api/pre/transactions', [], null, [], $this->student['cookies'])['status']);
        self::assertSame(403, $this->request('GET', '/api/pre/demo-entitlement', [], null, [], $this->student['cookies'])['status']);

        self::assertSame(403, $this->request('GET', '/api/profile', [], null, [], $this->student['cookies'])['status']);
        self::assertSame(403, $this->request('GET', '/api/profile/export', [], null, [], $this->student['cookies'])['status']);

        self::assertSame(403, $this->request('GET', '/api/attempts', [], null, [], $this->student['cookies'])['status']);
        self::assertSame(403, $this->request('GET', "/api/attempts/{$attemptId}", [], null, [], $this->student['cookies'])['status']);
        self::assertSame(403, $this->request('POST', "/api/attempts/{$attemptId}/submit", [], ['answers' => []], [], $this->student['cookies'])['status']);

        self::assertSame(403, $this->request('GET', '/api/courses/enrollments/me', [], null, [], $this->student['cookies'])['status']);
        self::assertSame(403, $this->request('GET', '/api/lessons/progress/me', [], null, [], $this->student['cookies'])['status']);
        self::assertSame(403, $this->request('GET', '/api/lessons/continue', [], null, [], $this->student['cookies'])['status']);
        self::assertSame(403, $this->request('GET', "/api/lessons/{$freeLessonId}", [], null, [], $this->student['cookies'])['status']);
        self::assertSame(403, $this->request('GET', "/api/curriculum/lessons/{$freeLessonId}/key-points", [], null, [], $this->student['cookies'])['status']);
        self::assertSame(403, $this->request('POST', "/api/curriculum/lessons/{$pubLessonId}/comments", [], ['content' => 'Bình luận thử'], [], $this->student['cookies'])['status']);

        // Danh sách bài giảng vẫn trả 200 nhưng bài `free` phải bị khóa (`is_locked = true`) và lược sạch `noi_dung`
        $listLessonsRes = $this->request('GET', '/api/lessons', [], null, [], $this->student['cookies']);
        self::assertSame(200, $listLessonsRes['status']);
        $freeItem = null;
        foreach ($listLessonsRes['body']['items'] ?? [] as $item) {
            if (($item['ma_bai_giang'] ?? '') === $freeLessonId) {
                $freeItem = $item;
                break;
            }
        }
        self::assertNotNull($freeItem);
        self::assertTrue((bool) ($freeItem['is_locked'] ?? false));
        self::assertSame('', (string) ($freeItem['noi_dung'] ?? ''));

        // 2. Các endpoint public cho Khách (Guest) & bài giảng public vẫn 200 OK
        self::assertSame(200, $this->request('GET', '/api/pre/plans')['status']);
        self::assertSame(200, $this->request('GET', '/api/ai/status')['status']);
        self::assertSame(200, $this->request('GET', "/api/lessons/{$pubLessonId}")['status']);
        self::assertSame(200, $this->request('GET', "/api/lessons/{$pubLessonId}", [], null, [], $this->student['cookies'])['status']);

        // 3. QTND & QTV vẫn truy cập `/api/profile` (`profile.self`) và QTND vẫn xem `/api/attempts/{id}` (`cms.grading`)
        self::assertSame(200, $this->request('GET', '/api/profile', [], null, [], $this->qtnd['cookies'])['status']);
        self::assertSame(200, $this->request('GET', '/api/profile', [], null, [], $this->qtv['cookies'])['status']);
        self::assertSame(200, $this->request('GET', "/api/attempts/{$attemptId}", [], null, [], $this->qtnd['cookies'])['status']);
    }

    public function testBug03AndBug10BidirectionalDeletionWorkflowAndPrivacyAudits(): void
    {
        $db = DB::connection('pgsql');

        // 1. Học sinh gửi yêu cầu xóa dữ liệu
        $req1 = $this->request('POST', '/api/profile/delete-request', [], [], [], $this->student['cookies']);
        self::assertSame(202, $req1['status']);
        self::assertSame('new', $req1['body']['status'] ?? null);
        $requestId = (string) ($req1['body']['deletionRequest']['id'] ?? '');
        self::assertNotEmpty($requestId);

        // 2. QTV chuyển sang `in_review` kèm ghi chú -> Học sinh gửi lại KHÔNG được tạo dòng trùng lặp!
        $inReviewNote = 'QTV đang kiểm tra giao dịch VIP trước khi xử lý yêu cầu xóa.';
        $rev1 = $this->request('POST', "/api/admin/management/deletion-requests/{$requestId}/review", [], [
            'status' => 'in_review',
            'reason' => $inReviewNote,
        ], [], $this->qtv['cookies']);
        self::assertSame(200, $rev1['status']);
        self::assertSame('in_review', $rev1['body']['status'] ?? null);

        $dupRes = $this->request('POST', '/api/profile/delete-request', [], [], [], $this->student['cookies']);
        self::assertSame(202, $dupRes['status']);
        self::assertSame('in_review', $dupRes['body']['status'] ?? null);
        $rowCount = $db->table('deletion_requests')->where('account_id', $this->student['accountId'])->count();
        self::assertSame(1, $rowCount, 'Không được tạo dòng deletion_requests trùng khi trạng thái đang là in_review');

        // 3. QTV chuyển `rejected` kèm lý do chi tiết -> Học sinh thấy trạng thái + review_note + thông báo in-app
        $rejectNote = 'Từ chối theo yêu cầu xác nhận lại từ phụ huynh và học sinh.';
        $rev2 = $this->request('POST', "/api/admin/management/deletion-requests/{$requestId}/review", [], [
            'status' => 'rejected',
            'reason' => $rejectNote,
        ], [], $this->qtv['cookies']);
        self::assertSame(200, $rev2['status']);

        $profileRes = $this->request('GET', '/api/profile', [], null, [], $this->student['cookies']);
        self::assertSame(200, $profileRes['status']);
        self::assertSame('rejected', $profileRes['body']['deletionRequest']['status'] ?? null);
        self::assertSame($rejectNote, $profileRes['body']['deletionRequest']['review_note'] ?? null);

        $qtvListRes = $this->request('GET', '/api/admin/sys/deletion-requests', [
            'q' => 'phụ huynh',
        ], null, [], $this->qtv['cookies']);
        self::assertSame(200, $qtvListRes['status']);
        $foundInQtv = null;
        foreach ($qtvListRes['body']['items'] ?? [] as $item) {
            if (($item['id'] ?? '') === $requestId) {
                $foundInQtv = $item;
                break;
            }
        }
        self::assertNotNull($foundInQtv);
        self::assertSame($rejectNote, $foundInQtv['review_note'] ?? null);

        $notifRes = $this->request('GET', '/api/notifications', [], null, [], $this->student['cookies']);
        self::assertSame(200, $notifRes['status']);
        $notifTitles = array_column($notifRes['body']['items'] ?? [], 'title');
        self::assertContains('Yêu cầu xóa dữ liệu đã bị từ chối', $notifTitles);
        self::assertContains('Yêu cầu xóa dữ liệu đang được xem xét', $notifTitles);

        // 4. Học sinh bật/tắt consent AI & xuất dữ liệu cá nhân -> ghi audit_logs đầy đủ & export chứa review_note
        $consentRes = $this->request('PATCH', '/api/profile', [], [
            'allowAiPersonalization' => false,
        ], [], $this->student['cookies']);
        self::assertSame(200, $consentRes['status']);

        $exportRes = $this->request('GET', '/api/profile/export', [], null, [], $this->student['cookies']);
        self::assertSame(200, $exportRes['status']);
        self::assertSame($rejectNote, $exportRes['body']['deletionRequests'][0]['review_note'] ?? null);

        $actions = $db->table('audit_logs')
            ->where('actor_id', $this->student['accountId'])
            ->pluck('action')
            ->all();
        self::assertContains('PROFILE_UPDATE', $actions);
        self::assertContains('AI_CONSENT_UPDATE', $actions);
        self::assertContains('DATA_EXPORT', $actions);
        self::assertContains('DATA_DELETION_REQUEST', $actions);
    }

    public function testBug09RoadmapGenerationRunsAiOutsideDbTransactionAndRefundsQuotaOnFailure(): void
    {
        $db = DB::connection('pgsql');
        $subId = 'DK_B1_RM_' . strtoupper(bin2hex(random_bytes(3)));
        $this->createdSubIds[] = $subId;

        $planCode = (string) ($db->table('goi_pre')->value('ma_goi') ?: 'PRE_1M');
        $this->pdo->prepare(
            "INSERT INTO dang_ky_pre (ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat)
             VALUES (:id, CAST(:acc AS uuid), :plan, NOW() - INTERVAL '1 hour', NOW() + INTERVAL '30 days', 'active', 'cap_tay')"
        )->execute([
            ':id' => $subId,
            ':acc' => $this->student['accountId'],
            ':plan' => $planCode,
        ]);

        // Case A: AI phân tích thành công -> chạy NGOÀI DB transaction (`inTransaction() === false`) & trừ đúng 1 lượt AI
        $inTxWhenAiCalled = null;
        $successService = new PersonalizedLearningService(static function (array $payload) use (&$inTxWhenAiCalled): ?string {
            $inTxWhenAiCalled = DatabaseConnection::getInstance()->inTransaction();
            return 'Chiến lược 3 chặng cá nhân hóa kiểm thử ngoài transaction.';
        });

        $resA = $successService->generateOrRefreshRoadmap($this->student['accountId'], [
            'grade' => 12,
            'dailyStudyMinutes' => 90,
            'targetExamDate' => date('Y-m-d', strtotime('+60 days')),
        ]);
        self::assertFalse($inTxWhenAiCalled, 'Gọi LLM phân tích lộ trình PHẢI chạy ngoài DB transaction');
        self::assertSame('Chiến lược 3 chặng cá nhân hóa kiểm thử ngoài transaction.', $resA['roadmap']['ghi_chu'] ?? null);

        $usedAfterA = (int) ($db->table('han_muc_ai_ngay')
            ->where('ma_tai_khoan', $this->student['accountId'])
            ->whereRaw("ngay = (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date")
            ->value('so_luot') ?? 0);
        self::assertSame(1, $usedAfterA);

        // Case B: AI ném lỗi mạng -> vẫn tạo lộ trình với ghi chú mặc định & hoàn lại lượt AI vừa giữ chỗ (giữ nguyên 1)
        $inTxWhenFailing = null;
        $failingService = new PersonalizedLearningService(static function (array $payload) use (&$inTxWhenFailing): ?string {
            $inTxWhenFailing = DatabaseConnection::getInstance()->inTransaction();
            throw new \RuntimeException('Simulated upstream LLM timeout');
        });

        $resB = $failingService->generateOrRefreshRoadmap($this->student['accountId'], [
            'grade' => 12,
            'dailyStudyMinutes' => 60,
            'targetExamDate' => date('Y-m-d', strtotime('+45 days')),
        ]);
        self::assertFalse($inTxWhenFailing);
        self::assertNotEmpty($resB['roadmap']['ma_lo_trinh'] ?? '');
        self::assertStringContainsString('tạo tự động bởi hệ thống', (string) ($resB['roadmap']['ghi_chu'] ?? ''));

        $usedAfterB = (int) ($db->table('han_muc_ai_ngay')
            ->where('ma_tai_khoan', $this->student['accountId'])
            ->whereRaw("ngay = (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date")
            ->value('so_luot') ?? 0);
        self::assertSame(1, $usedAfterB, 'Lượt AI quota phải được hoàn nguyên khi LLM tạo lộ trình lỗi');
    }
}
