<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\DB;
use Scholyx\Modules\AI\Services\AIService;
use Scholyx\Tests\TestCaseHelper;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class AiObservabilityAndFeedbackLoopTest extends TestCaseHelper
{
    private array $student;
    private array $qtnd;
    private array $qtv;
    /** @var string[] */
    private array $createdDocs = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->student = $this->createAuthenticatedUser(['student']);
        $this->qtnd = $this->createAuthenticatedUser(['qtnd']);
        $this->qtv = $this->createAuthenticatedUser(['qtv']);
    }

    protected function tearDown(): void
    {
        app()->forgetInstance(AIService::class);
        $db = DB::connection('pgsql');
        $db->table('rag_query_logs')
            ->where('ma_tai_khoan', $this->student['accountId'])
            ->delete();
        if ($this->createdDocs !== []) {
            $db->table('tin_nhan_ai')
                ->whereIn('ma_tai_lieu_bo_sung', $this->createdDocs)
                ->update(['ma_tai_lieu_bo_sung' => null]);
            $db->table('tai_lieu_tri_thuc_doan')->whereIn('ma_tai_lieu', $this->createdDocs)->delete();
            $db->table('tai_lieu_tri_thuc')->whereIn('ma_tai_lieu', $this->createdDocs)->delete();
        }
        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($this->qtnd['accountId']);
        $this->cleanupTestAccount($this->qtv['accountId']);
        parent::tearDown();
    }

    /**
     * @param array<string, mixed> $body
     * @param array<string, string> $cookies
     * @return array{status: int, events: array<int, array{event: string, data: array<string, mixed>}>}
     */
    private function dispatchStream(array $body, array $cookies): array
    {
        $response = $this->httpResponse('POST', '/api/ai/chat/stream', [], $body, [], $cookies);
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
        $buf = $raw;
        AIService::consumeSseBuffer($buf, true, static function (string $ev, string $dataStr) use (&$events): void {
            $parsed = json_decode($dataStr, true);
            $events[] = [
                'event' => $ev,
                'data' => is_array($parsed) ? $parsed : ['raw' => $dataStr],
            ];
        });

        return [
            'status' => $response->getStatusCode(),
            'events' => $events,
        ];
    }

    private function makeFakePythonStreamTransport(
        string $docId,
        string $answer,
        string $rewrittenQuery,
        array $usage,
        array $breakdown
    ): callable {
        return static function (string $path, array $payload, callable $onFrame, int $timeout) use (
            $docId,
            $answer,
            $rewrittenQuery,
            $usage,
            $breakdown
        ): array {
            $citation = [
                'ma_tai_lieu' => $docId,
                'ten_tai_lieu' => 'SGK Toán 12 Chương 1',
                'thu_tu_doan' => 0,
                'page_start' => 12,
                'page_end' => 12,
                'section_heading' => 'Bài 1. Tính đơn điệu và cực trị',
                'diem' => 0.91,
                'trich_doan' => 'Hàm số đạt cực trị khi đạo hàm đổi dấu qua x0.',
            ];
            $frames = "event: citations\ndata: " . json_encode([
                'citations' => [$citation],
                'external_sources' => [],
                'source_tier' => 'internal_rag',
                'accuracy_warning' => null,
                'confidence_score' => 0.91,
                'grounded' => true,
            ], JSON_UNESCAPED_UNICODE) . "\n\n"
            . "event: delta\ndata: " . json_encode(['text' => $answer], JSON_UNESCAPED_UNICODE) . "\n\n"
            . "event: done\ndata: " . json_encode([
                'answer' => $answer,
                'citations' => [$citation],
                'external_sources' => [],
                'source_tier' => 'internal_rag',
                'accuracy_warning' => null,
                'rewritten_query' => $rewrittenQuery,
                'confidence_score' => 0.91,
                'grounded' => true,
                'usage' => $usage,
                'model_used' => 'gemini-2.5-flash',
                'cache_hit' => false,
                'top_scores' => [0.91, 0.74],
                'latency_breakdown' => $breakdown,
            ], JSON_UNESCAPED_UNICODE) . "\n\n";

            $buf = $frames;
            AIService::consumeSseBuffer($buf, true, $onFrame);
            return ['ok' => true, 'httpStatus' => 200, 'aborted' => false, 'error' => null];
        };
    }

    public function testTokenAccountingRagQueryLogsRbacFeedbackTriageAndJsonlExport(): void
    {
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => 'http://127.0.0.1:8001']);

        $db = DB::connection('pgsql');
        $docId = 'TL_OBS_FIX_' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        $this->createdDocs[] = $docId;

        $db->table('tai_lieu_tri_thuc')->insert([
            'ma_tai_lieu' => $docId,
            'ten_tai_lieu' => 'Chuyên đề Cực trị hàm số bậc ba (GDPT 2018)',
            'noi_dung' => 'Hàm số $y = x^3 - 3x$ có $y\' = 3x^2 - 3 = 0 \\Leftrightarrow x = \\pm 1$.',
            'ma_mon' => 'TOAN',
            'khoi_lop' => 12,
            'trang_thai' => 'approved',
            'da_duyet' => true,
            'muc_truy_cap' => 'free',
        ]);

        $transport = $this->makeFakePythonStreamTransport(
            'TL_TOAN_SRC_1',
            'Để tìm cực trị của $y = x^3 - 3x$, tính đạo hàm $y\' = 3x^2 - 3$ [1].',
            'Tìm cực trị của hàm số $y = x^3 - 3x$ theo SGK Toán 12',
            ['prompt_tokens' => 180, 'completion_tokens' => 65, 'total_tokens' => 245],
            ['rewrite_ms' => 18, 'retrieve_ms' => 42, 'rerank_ms' => 11, 'llm_ms' => 320, 'total_ms' => 395]
        );
        app()->instance(AIService::class, new AIService($transport));

        try {
            // 1. Học sinh hỏi AI qua SSE Streaming -> lưu so_token + rag_query_logs
            $streamRes = $this->dispatchStream([
                'message' => 'Tìm cực trị của hàm số $y = x^3 - 3x$?',
                'subjectId' => 'TOAN',
            ], $this->student['cookies']);

            $this->assertSame(200, $streamRes['status']);
            $doneEvents = array_values(array_filter(
                $streamRes['events'],
                static fn(array $e): bool => $e['event'] === 'done'
            ));
            $this->assertCount(1, $doneEvents);
            $doneData = $doneEvents[0]['data'];
            $aiMessageId = (int)($doneData['aiMessageId'] ?? 0);
            $this->assertGreaterThan(0, $aiMessageId);
            $this->assertSame('gemini-2.5-flash', $doneData['modelUsed'] ?? null);
            $this->assertSame(245, $doneData['usage']['totalTokens'] ?? null);

            // Kiểm tra `tin_nhan_ai.so_token`
            $msgRow = $db->table('tin_nhan_ai')->where('ma_tin_nhan', $aiMessageId)->first();
            $this->assertNotNull($msgRow);
            $this->assertSame(245, (int)$msgRow->so_token);

            // Kiểm tra `rag_query_logs`
            $logRow = $db->table('rag_query_logs')->where('ma_tin_nhan_ai', $aiMessageId)->first();
            $this->assertNotNull($logRow);
            $this->assertSame('TOAN', $logRow->ma_mon);
            $this->assertSame('internal_rag', $logRow->source_tier);
            $this->assertTrue((bool)$logRow->grounded);
            $this->assertFalse((bool)$logRow->is_idk);
            $this->assertSame('gemini-2.5-flash', $logRow->model_used);
            $this->assertSame(180, (int)$logRow->prompt_tokens);
            $this->assertSame(65, (int)$logRow->completion_tokens);
            $this->assertSame(245, (int)$logRow->total_tokens);
            $this->assertSame([0.91, 0.74], json_decode((string)$logRow->top_scores, true));
            $this->assertSame(['TL_TOAN_SRC_1'], json_decode((string)$logRow->retrieved_doc_ids, true));
            $lb = json_decode((string)$logRow->latency_breakdown, true);
            $this->assertSame(42, $lb['retrieve_ms'] ?? null);
            $this->assertSame(320, $lb['llm_ms'] ?? null);

            // 2. Học sinh bấm "Chưa hữu ích" + báo cáo sai -> mở triage `open`
            $fbRes = $this->request(
                'POST',
                "/api/ai/messages/{$aiMessageId}/feedback",
                [],
                [
                    'helpful' => false,
                    'reportReason' => 'Cần bổ sung thêm bảng biến thiên chi tiết cho câu này',
                ],
                [],
                $this->student['cookies']
            );
            $this->assertSame(200, $fbRes['status']);
            $msgAfterFb = $db->table('tin_nhan_ai')->where('ma_tin_nhan', $aiMessageId)->first();
            $this->assertSame('open', $msgAfterFb->xu_ly_trang_thai);

            // 3. RBAC: Học sinh bị chặn 403 trên tất cả route Observability & Feedback Loop
            $this->assertSame(403, $this->request('GET', '/api/ai/observability/summary', [], null, [], $this->student['cookies'])['status']);
            $this->assertSame(403, $this->request('GET', '/api/ai/observability/logs', [], null, [], $this->student['cookies'])['status']);
            $this->assertSame(403, $this->request('GET', '/api/ai/observability/feedback', [], null, [], $this->student['cookies'])['status']);
            $this->assertSame(403, $this->request('GET', '/api/ai/observability/feedback/export.jsonl', [], null, [], $this->student['cookies'])['status']);
            $this->assertSame(403, $this->request('PATCH', "/api/ai/observability/feedback/{$aiMessageId}", [], ['status' => 'resolved'], [], $this->student['cookies'])['status']);

            // 4. RBAC OR-permission: Cả QTND (`cms.rag`, `feedback.manage`) và QTV (`system.stats`) đều truy cập 200
            $qtndSummary = $this->request('GET', '/api/ai/observability/summary', ['days' => 7, 'subjectId' => 'TOAN'], null, [], $this->qtnd['cookies']);
            $this->assertSame(200, $qtndSummary['status']);
            $this->assertGreaterThanOrEqual(1, (int)($qtndSummary['body']['totals']['queries'] ?? 0));
            $this->assertGreaterThanOrEqual(245, (int)($qtndSummary['body']['tokens']['totalTokens'] ?? 0));

            $qtvSummary = $this->request('GET', '/api/ai/observability/summary', ['days' => 7], null, [], $this->qtv['cookies']);
            $this->assertSame(200, $qtvSummary['status']);

            $qtvLogs = $this->request('GET', '/api/ai/observability/logs', ['days' => 7, 'subjectId' => 'TOAN'], null, [], $this->qtv['cookies']);
            $this->assertSame(200, $qtvLogs['status']);
            $logIds = array_column($qtvLogs['body']['items'] ?? [], 'aiMessageId');
            $this->assertContains($aiMessageId, $logIds);

            // 5. QTND xem hộp thư phản hồi AI và đánh dấu xử lý xong + gắn tài liệu RAG bổ sung
            $openList = $this->request('GET', '/api/ai/observability/feedback', ['status' => 'open', 'subjectId' => 'TOAN'], null, [], $this->qtnd['cookies']);
            $this->assertSame(200, $openList['status']);
            $foundItems = array_values(array_filter(
                $openList['body']['items'] ?? [],
                static fn(array $it): bool => (int)($it['messageId'] ?? 0) === $aiMessageId
            ));
            $this->assertCount(1, $foundItems);
            $this->assertSame('Tìm cực trị của hàm số $y = x^3 - 3x$?', $foundItems[0]['question']);
            $this->assertSame(245, $foundItems[0]['totalTokens']);

            $resolveRes = $this->request(
                'PATCH',
                "/api/ai/observability/feedback/{$aiMessageId}",
                [],
                [
                    'status' => 'resolved',
                    'linkedDocId' => $docId,
                    'resolutionNote' => 'Đã bổ sung tài liệu cực trị kèm bảng biến thiên',
                ],
                [],
                $this->qtnd['cookies']
            );
            $this->assertSame(200, $resolveRes['status']);
            $this->assertSame('resolved', $resolveRes['body']['item']['triageStatus'] ?? null);
            $this->assertSame($docId, $resolveRes['body']['item']['linkedDocId'] ?? null);

            // 6. Export Golden QA JSONL (route tĩnh chạy đúng trước {messageId}, UTF-8 sạch, gắn `needs_curation: true` & `expected_doc_ids: [$docId]`)
            $exportRes = $this->request(
                'GET',
                '/api/ai/observability/feedback/export.jsonl',
                ['messageId' => $aiMessageId, 'status' => 'all'],
                null,
                [],
                $this->qtv['cookies']
            );
            $this->assertSame(200, $exportRes['status']);
            $this->assertStringContainsString('application/x-ndjson', strtolower($exportRes['headers']['Content-Type'] ?? ''));
            $lines = array_values(array_filter(array_map('trim', explode("\n", $exportRes['rawBody']))));
            $this->assertCount(1, $lines);
            // Tiếng Việt & LaTeX không bị escape \uXXXX
            $this->assertStringContainsString('Tìm cực trị của hàm số $y = x^3 - 3x$?', $lines[0]);
            $decodedCase = json_decode($lines[0], true);
            $this->assertIsArray($decodedCase);
            $this->assertSame('FB_' . $aiMessageId, $decodedCase['id']);
            $this->assertSame('in_domain_latex', $decodedCase['category']);
            $this->assertSame([$docId], $decodedCase['expected_doc_ids']);
            $this->assertTrue($decodedCase['needs_curation']);
            $this->assertTrue($decodedCase['require_latex']);
            $this->assertSame([], $decodedCase['expected_facts']);
            $this->assertSame('', $decodedCase['reference_answer']);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }

    public function testFailSafeRagQueryLogFailureDoesNotBreakStudentChat(): void
    {
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => 'http://127.0.0.1:8001']);

        $transport = $this->makeFakePythonStreamTransport(
            'TL_SAFE_TEST',
            'Công thức diện tích hình tròn là $S = \\pi r^2$ [1].',
            'Công thức diện tích hình tròn',
            ['prompt_tokens' => 90, 'completion_tokens' => 25, 'total_tokens' => 115],
            ['rewrite_ms' => 0, 'retrieve_ms' => 20, 'rerank_ms' => 0, 'llm_ms' => 140, 'total_ms' => 165]
        );

        $writerCalled = false;
        $failingWriter = static function (array $entry) use (&$writerCalled): void {
            $writerCalled = true;
            throw new \RuntimeException('Simulated rag_query_logs outage');
        };

        app()->instance(AIService::class, new AIService($transport, $failingWriter));

        try {
            $streamRes = $this->dispatchStream([
                'message' => 'Công thức diện tích hình tròn là gì?',
                'subjectId' => 'TOAN',
            ], $this->student['cookies']);

            $this->assertSame(200, $streamRes['status']);
            $this->assertTrue($writerCalled, 'ragLogWriter seam must be invoked after DB transaction commit');

            $doneEvents = array_values(array_filter(
                $streamRes['events'],
                static fn(array $e): bool => $e['event'] === 'done'
            ));
            $this->assertCount(1, $doneEvents, 'Student chat stream must still complete with done even when rag_query_logs fails');
            $aiMessageId = (int)($doneEvents[0]['data']['aiMessageId'] ?? 0);
            $this->assertGreaterThan(0, $aiMessageId);

            // `tin_nhan_ai` vẫn được lưu đầy đủ kèm `so_token`
            $msgRow = DB::connection('pgsql')->table('tin_nhan_ai')->where('ma_tin_nhan', $aiMessageId)->first();
            $this->assertNotNull($msgRow);
            $this->assertSame(115, (int)$msgRow->so_token);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }
}
