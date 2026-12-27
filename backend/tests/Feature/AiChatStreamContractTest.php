<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\DB;
use Scholyx\Modules\AI\Services\AIService;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class AiChatStreamContractTest extends TestCaseHelper
{
    private array $student;
    /** @var string[] */
    private array $createdDocs = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->student = $this->createAuthenticatedUser(['student']);
    }

    protected function tearDown(): void
    {
        app()->forgetInstance(AIService::class);
        $db = DB::connection('pgsql');
        if ($this->createdDocs !== []) {
            $db->table('tai_lieu_tri_thuc_doan')->whereIn('ma_tai_lieu', $this->createdDocs)->delete();
            $db->table('tai_lieu_tri_thuc')->whereIn('ma_tai_lieu', $this->createdDocs)->delete();
        }
        $this->cleanupTestAccount($this->student['accountId']);
        parent::tearDown();
    }

    /**
     * Dispatches `POST /api/ai/chat/stream` through the full Laravel Kernel and captures
     * either streamed SSE frames or pre-stream JSON errors (400/403).
     *
     * @param array<string, mixed> $body
     * @param array<string, string> $cookies
     * @return array{status: int, contentType: string, cacheControl: string, accelBuffering: string, raw: string, json: array<string, mixed>, events: array<int, array{event: string, data: array<string, mixed>}>}
     */
    private function dispatchStream(array $body, array $cookies): array
    {
        $response = $this->httpResponse('POST', '/api/ai/chat/stream', [], $body, [], $cookies);
        $status = $response->getStatusCode();
        $contentType = (string) ($response->headers->get('Content-Type') ?? '');
        $cacheControl = (string) ($response->headers->get('Cache-Control') ?? '');
        $accelBuffering = (string) ($response->headers->get('X-Accel-Buffering') ?? '');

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

        $decoded = json_decode($raw, true);
        $events = [];
        if (str_contains(strtolower($contentType), 'text/event-stream')) {
            $buf = $raw;
            AIService::consumeSseBuffer($buf, true, static function (string $ev, string $dataStr) use (&$events): void {
                $parsed = json_decode($dataStr, true);
                $events[] = [
                    'event' => $ev,
                    'data' => is_array($parsed) ? $parsed : ['raw' => $dataStr],
                ];
            });
        }

        return [
            'status' => $status,
            'contentType' => $contentType,
            'cacheControl' => $cacheControl,
            'accelBuffering' => $accelBuffering,
            'raw' => $raw,
            'json' => is_array($decoded) ? $decoded : [],
            'events' => $events,
        ];
    }

    public function testStreamChatThreePhaseNoOpenTxUtf8BufferAndRealDbPersistence(): void
    {
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => 'http://127.0.0.1:8001']);

        $inTxDuringStream = null;
        $capturedPayload = null;

        // Giả lập luồng Python SSE bị cắt ngang giữa ký tự UTF-8 tiếng Việt ("ế" = 3 byte) và giữa JSON
        $fakeTransport = static function (string $path, array $payload, callable $onFrame, int $timeout) use (&$inTxDuringStream, &$capturedPayload): array {
            $inTxDuringStream = DatabaseConnection::getInstance()->inTransaction();
            $capturedPayload = $payload;

            $citationFrame = "event: citations\ndata: " . json_encode([
                'citations' => [[
                    'ma_tai_lieu' => 'TL_STREAM_TOAN12',
                    'ten_tai_lieu' => 'SGK Toán 12 Kết nối tri thức',
                    'thu_tu_doan' => 1,
                    'page_start' => 14,
                    'page_end' => 15,
                    'section_heading' => 'Bài 2. Giá trị lớn nhất và giá trị nhỏ nhất',
                    'diem' => 0.92,
                    'trich_doan' => 'Trên đoạn [a; b], hàm số liên tục luôn đạt giá trị lớn nhất và nhỏ nhất.',
                ]],
                'external_sources' => [],
                'source_tier' => 'internal_rag',
                'accuracy_warning' => null,
                'confidence_score' => 0.92,
                'grounded' => true,
            ], JSON_UNESCAPED_UNICODE) . "\r\n\r\n";

            $delta1 = "event: delta\ndata: " . json_encode(['text' => 'Trên đoạn $[a; b]$, hàm số liên tục luôn có '], JSON_UNESCAPED_UNICODE) . "\n\n";
            $delta2 = "event: delta\ndata: " . json_encode(['text' => 'giá trị lớn nhất và giá trị nhỏ nhất [1].'], JSON_UNESCAPED_UNICODE) . "\n\n";
            $doneFrame = "event: done\ndata: " . json_encode([
                'answer' => 'Trên đoạn $[a; b]$, hàm số liên tục luôn có giá trị lớn nhất và giá trị nhỏ nhất [1].',
                'citations' => [[
                    'ma_tai_lieu' => 'TL_STREAM_TOAN12',
                    'ten_tai_lieu' => 'SGK Toán 12 Kết nối tri thức',
                    'thu_tu_doan' => 1,
                    'page_start' => 14,
                    'page_end' => 15,
                    'section_heading' => 'Bài 2. Giá trị lớn nhất và giá trị nhỏ nhất',
                    'diem' => 0.92,
                    'trich_doan' => 'Trên đoạn [a; b], hàm số liên tục luôn đạt giá trị lớn nhất và nhỏ nhất.',
                ]],
                'external_sources' => [],
                'source_tier' => 'internal_rag',
                'accuracy_warning' => null,
                'rewritten_query' => 'Tìm giá trị lớn nhất của hàm số liên tục trên đoạn [a; b]',
                'confidence_score' => 0.92,
                'grounded' => true,
            ], JSON_UNESCAPED_UNICODE) . "\n\n";

            $rawStream = $citationFrame . $delta1 . $delta2 . $doneFrame;

            // Cắt luồng thành từng mảnh 17 byte cố tình chẻ ngang UTF-8 đa byte & JSON
            $sseBuffer = '';
            foreach (str_split($rawStream, 17) as $piece) {
                $sseBuffer .= $piece;
                AIService::consumeSseBuffer($sseBuffer, false, $onFrame);
            }
            if ($sseBuffer !== '') {
                AIService::consumeSseBuffer($sseBuffer, true, $onFrame);
            }

            return ['ok' => true, 'httpStatus' => 200, 'aborted' => false, 'error' => null];
        };

        app()->instance(AIService::class, new AIService($fakeTransport));

        try {
            $res = $this->dispatchStream([
                'message' => 'Hàm số liên tục trên đoạn [a; b] có luôn đạt GTLN và GTNN không?',
                'subjectId' => 'toan',
            ], $this->student['cookies']);

            self::assertSame(200, $res['status'], $res['raw']);
            self::assertStringContainsString('text/event-stream', strtolower($res['contentType']));
            self::assertStringContainsString('no-cache', strtolower($res['cacheControl']));
            self::assertStringContainsString('no-store', strtolower($res['cacheControl']));
            self::assertSame('no', $res['accelBuffering']);

            // Xác minh tuyệt đối KHÔNG giữ DB transaction trong Pha 2 streaming
            self::assertFalse($inTxDuringStream, 'DB transaction PHẢI đóng hoàn toàn trước khi mở pha stream HTTP/SSE');
            self::assertSame('free', $capturedPayload['access_tier'] ?? null);

            $eventNames = array_column($res['events'], 'event');
            self::assertSame(['citations', 'delta', 'delta', 'done'], $eventNames);

            $citEvent = $res['events'][0]['data'];
            self::assertTrue((bool) ($citEvent['grounded'] ?? false));
            self::assertSame(14, $citEvent['citations'][0]['page_start'] ?? null);
            self::assertSame(15, $citEvent['citations'][0]['page_end'] ?? null);
            self::assertSame('Bài 2. Giá trị lớn nhất và giá trị nhỏ nhất', $citEvent['citations'][0]['section_heading'] ?? null);

            $streamedText = $res['events'][1]['data']['text'] . $res['events'][2]['data']['text'];
            self::assertSame(
                'Trên đoạn $[a; b]$, hàm số liên tục luôn có giá trị lớn nhất và giá trị nhỏ nhất [1].',
                $streamedText
            );

            $done = $res['events'][3]['data'];
            self::assertSame('live_python_rag', $done['mode'] ?? null);
            self::assertSame(1, $done['quota']['usedToday'] ?? null);
            self::assertGreaterThan(0, (int) ($done['aiMessageId'] ?? 0));
            self::assertNotEmpty($done['sessionId'] ?? '');

            // Kiểm chứng tin nhắn AI & hoạt động học tập đã lưu thật ở Pha 3 (Tx2)
            $db = DB::connection('pgsql');
            $savedMsg = $db->table('tin_nhan_ai')->where('ma_tin_nhan', (int) $done['aiMessageId'])->first();
            self::assertNotNull($savedMsg);
            self::assertSame('ai', $savedMsg->ben_gui);
            self::assertSame($streamedText, $savedMsg->noi_dung);

            $activityCount = $db->table('hoat_dong_hoc_tap')
                ->where('ma_tai_khoan', $this->student['accountId'])
                ->where('loai_hoat_dong', 'hoi_ai')
                ->where('ma_phien', (string) $done['sessionId'])
                ->count();
            self::assertSame(1, $activityCount);
        } finally {
            app()->forgetInstance(AIService::class);
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }

    public function testStreamChatLocalRagFallbackWithoutPythonPersistsMessageAndCitations(): void
    {
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => '']);
        $db = DB::connection('pgsql');

        $docId = 'TL_SSE_LOCAL_' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
        $this->createdDocs[] = $docId;

        try {
            $chunkText = 'Hiện tượng cộng hưởng cơ học dao động cưỡng bức đạt biên độ cực đại khi tần số ngoại lực bằng tần số riêng của hệ.';
            $db->table('tai_lieu_tri_thuc')->insert([
                'ma_tai_lieu' => $docId,
                'ten_tai_lieu' => 'Tài liệu Dao động Điều hòa Chuẩn SSE',
                'noi_dung' => $chunkText,
                'ma_mon' => 'VAT_LI',
                'muc_truy_cap' => 'free',
                'trang_thai' => 'approved',
                'da_duyet' => true,
            ]);
            $db->table('tai_lieu_tri_thuc_doan')->insert([
                'ma_tai_lieu' => $docId,
                'thu_tu_doan' => 0,
                'noi_dung_doan' => $chunkText,
                'page_start' => 8,
                'page_end' => 9,
                'section_heading' => 'Chương 1. Dao động điều hòa',
                'rag_version' => 1,
                'ts_vector' => DB::raw("to_tsvector('simple', public.scholyx_unaccent(" . $db->getPdo()->quote($chunkText) . "))"),
            ]);

            $res = $this->dispatchStream([
                'message' => 'cong huong co hoc dao dong cuong buc bien do cuc dai',
                'subjectId' => 'VAT_LI',
            ], $this->student['cookies']);

            self::assertSame(200, $res['status'], $res['raw']);
            self::assertStringContainsString('text/event-stream', strtolower($res['contentType']));

            $names = array_column($res['events'], 'event');
            self::assertSame('citations', $names[0]);
            self::assertSame('done', $names[count($names) - 1]);
            self::assertContains('delta', $names);

            $citEvent = $res['events'][0]['data'];
            self::assertTrue((bool) ($citEvent['grounded'] ?? false));
            $matchedCit = null;
            foreach ($citEvent['citations'] ?? [] as $c) {
                if (($c['ma_tai_lieu'] ?? '') === $docId) {
                    $matchedCit = $c;
                    break;
                }
            }
            self::assertNotNull($matchedCit, 'PHP fallback SSE phải trả citation có metadata trang & đề mục');
            self::assertSame(8, $matchedCit['page_start']);
            self::assertSame(9, $matchedCit['page_end']);
            self::assertSame('Chương 1. Dao động điều hòa', $matchedCit['section_heading']);

            $done = $res['events'][count($res['events']) - 1]['data'];
            self::assertGreaterThan(0, (int) ($done['aiMessageId'] ?? 0));
            self::assertSame(1, $done['quota']['usedToday'] ?? null);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }

    public function testStreamChatUpstreamErrorRefundsQuotaExactlyOnce(): void
    {
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => 'http://127.0.0.1:8001']);
        $db = DB::connection('pgsql');

        try {
            // Case A: Python gửi `citations` + `delta` rồi gửi `event: error` giữa chừng
            $errorEventTransport = static function (string $path, array $payload, callable $onFrame, int $timeout): array {
                $onFrame('citations', json_encode([
                    'citations' => [],
                    'external_sources' => [],
                    'source_tier' => 'internal_rag',
                    'grounded' => false,
                ], JSON_UNESCAPED_UNICODE));
                $onFrame('delta', json_encode(['text' => 'Đang bắt đầu giải... '], JSON_UNESCAPED_UNICODE));
                $onFrame('error', json_encode([
                    'message' => 'Upstream Gemini 503 overloaded',
                    'code' => 'AI_STREAM_INTERRUPTED',
                ], JSON_UNESCAPED_UNICODE));
                return ['ok' => true, 'httpStatus' => 200, 'aborted' => false, 'error' => null];
            };
            app()->instance(AIService::class, new AIService($errorEventTransport));

            $resA = $this->dispatchStream([
                'message' => 'Giải phương trình mũ 2^x = 8',
                'subjectId' => 'toan',
            ], $this->student['cookies']);

            self::assertSame(200, $resA['status']);
            $namesA = array_column($resA['events'], 'event');
            self::assertSame(['citations', 'delta', 'error'], $namesA);
            self::assertSame('AI_STREAM_INTERRUPTED', $resA['events'][2]['data']['code'] ?? null);

            $usedAfterA = (int) ($db->table('han_muc_ai_ngay')
                ->where('ma_tai_khoan', $this->student['accountId'])
                ->whereRaw("ngay = (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date")
                ->value('so_luot') ?? 0);
            self::assertSame(0, $usedAfterA, 'Quota phải được hoàn về 0 khi upstream phát event: error');

            $aiMsgCount = $db->table('tin_nhan_ai')
                ->join('phien_hoi_thoai', 'phien_hoi_thoai.ma_phien', '=', 'tin_nhan_ai.ma_phien')
                ->where('phien_hoi_thoai.ma_tai_khoan', $this->student['accountId'])
                ->where('tin_nhan_ai.ben_gui', 'ai')
                ->count();
            self::assertSame(0, $aiMsgCount, 'Không được lưu tin nhắn AI dang dở khi stream gặp lỗi');

            // Case B: Transport ném Exception bất ngờ -> vẫn phát `event: error` và hoàn quota đúng 1 lần
            $throwingTransport = static function (): array {
                throw new \RuntimeException('Simulated socket reset');
            };
            app()->instance(AIService::class, new AIService($throwingTransport));

            $resB = $this->dispatchStream([
                'message' => 'Giải bất phương trình logarit cơ bản',
                'subjectId' => 'toan',
            ], $this->student['cookies']);

            self::assertSame(200, $resB['status']);
            self::assertSame(['error'], array_column($resB['events'], 'event'));
            self::assertSame('AI_STREAM_ERROR', $resB['events'][0]['data']['code'] ?? null);

            $usedAfterB = (int) ($db->table('han_muc_ai_ngay')
                ->where('ma_tai_khoan', $this->student['accountId'])
                ->whereRaw("ngay = (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date")
                ->value('so_luot') ?? 0);
            self::assertSame(0, $usedAfterB, 'Quota phải hoàn đúng 1 lần về 0 khi transport ném lỗi');
        } finally {
            app()->forgetInstance(AIService::class);
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }

    public function testStreamChatBlocks403BeforeOpeningStreamWhenQuotaExceededOrAiDisabled(): void
    {
        $db = DB::connection('pgsql');
        $prevAiEnabled = $db->table('system_settings')->where('key', 'ai_enabled')->value('value');

        try {
            // 1. Đã dùng hết 10/10 lượt -> chặn 403 JSON trước khi mở SSE stream
            $db->statement(
                "INSERT INTO han_muc_ai_ngay (ma_tai_khoan, ngay, so_luot)
                 VALUES (?, (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 10)
                 ON CONFLICT (ma_tai_khoan, ngay) DO UPDATE SET so_luot = 10",
                [$this->student['accountId']]
            );

            $quotaRes = $this->dispatchStream([
                'message' => 'Câu hỏi vượt hạn mức trong ngày',
            ], $this->student['cookies']);

            self::assertSame(403, $quotaRes['status'], $quotaRes['raw']);
            self::assertStringNotContainsString('text/event-stream', strtolower($quotaRes['contentType']));
            self::assertSame('AI_DAILY_QUOTA_EXCEEDED', $quotaRes['json']['code'] ?? null);

            // 2. QTV tắt AI toàn hệ thống -> chặn 403 JSON trước khi mở SSE stream
            $db->table('han_muc_ai_ngay')
                ->where('ma_tai_khoan', $this->student['accountId'])
                ->whereRaw("ngay = (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date")
                ->update(['so_luot' => 0]);

            $db->table('system_settings')->updateOrInsert(
                ['key' => 'ai_enabled'],
                ['value' => 'false']
            );

            $disabledRes = $this->dispatchStream([
                'message' => 'Hỏi khi QTV đã tạm dừng Trợ lý AI',
            ], $this->student['cookies']);

            self::assertSame(403, $disabledRes['status'], $disabledRes['raw']);
            self::assertStringNotContainsString('text/event-stream', strtolower($disabledRes['contentType']));
        } finally {
            if ($prevAiEnabled === null) {
                $db->table('system_settings')->where('key', 'ai_enabled')->delete();
            } else {
                $db->table('system_settings')->where('key', 'ai_enabled')->update(['value' => $prevAiEnabled]);
            }
        }
    }
}
