<?php

declare(strict_types=1);

namespace Scholyx\Tests\Feature;

use Illuminate\Support\Facades\DB;
use Scholyx\Modules\AI\Services\AIService;
use Scholyx\Tests\TestCaseHelper;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class AiAdaptiveMultimodalAndRecommendationsTest extends TestCaseHelper
{
    private array $student;
    private array $newStudent;
    /** @var string[] */
    private array $createdLessons = [];
    /** @var string[] */
    private array $createdQuestions = [];
    /** @var string[] */
    private array $createdTopics = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->student = $this->createAuthenticatedUser(['student']);
        $this->newStudent = $this->createAuthenticatedUser(['student']);
    }

    protected function tearDown(): void
    {
        app()->forgetInstance(AIService::class);
        $db = DB::connection('pgsql');
        $accIds = [$this->student['accountId'], $this->newStudent['accountId']];
        $db->table('rag_query_logs')->whereIn('ma_tai_khoan', $accIds)->delete();
        if ($this->createdLessons !== []) {
            $db->table('bai_giang')->whereIn('ma_bai_giang', $this->createdLessons)->delete();
        }
        if ($this->createdQuestions !== []) {
            $db->table('cau_hoi')->whereIn('ma_cau_hoi', $this->createdQuestions)->delete();
        }
        if ($this->createdTopics !== []) {
            $db->table('tien_do_chu_de')->whereIn('ma_chu_de', $this->createdTopics)->delete();
            $db->table('chu_de')->whereIn('ma_chu_de', $this->createdTopics)->delete();
        }
        $this->cleanupTestAccount($this->student['accountId']);
        $this->cleanupTestAccount($this->newStudent['accountId']);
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

    public function testStudentProfileInjectionGroundedRecommendationsTierGuardAndTelemetry(): void
    {
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => 'http://127.0.0.1:8001']);

        $db = DB::connection('pgsql');
        $suffix = strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        $weakTopicId = "CD_ADAPT_WEAK_{$suffix}";
        $vipTopicId = "CD_ADAPT_VIP_{$suffix}";
        $freeLessonId = "BG_ADAPT_FREE_{$suffix}";
        $vipLessonId = "BG_ADAPT_VIP_{$suffix}";
        $freeQuestionId = "CH_ADAPT_FREE_{$suffix}";
        $vipQuestionId = "CH_ADAPT_VIP_{$suffix}";
        $profileId = "HS_ADAPT_{$suffix}";

        $this->createdTopics = [$weakTopicId, $vipTopicId];
        $this->createdLessons = [$freeLessonId, $vipLessonId];
        $this->createdQuestions = [$freeQuestionId, $vipQuestionId];

        // 1. Seed chủ đề thật, bài giảng free & vip, câu hỏi free & vip, và `tien_do_chu_de` yếu
        $db->table('chu_de')->insert([
            [
                'ma_chu_de' => $weakTopicId,
                'ma_mon' => 'TOAN',
                'ten_chu_de' => 'Chuyên đề Cực trị hàm số bậc ba (Test 3.3)',
                'khoi_lop' => 12,
                'thu_tu' => 1,
                'trang_thai' => 'published',
            ],
            [
                'ma_chu_de' => $vipTopicId,
                'ma_mon' => 'TOAN',
                'ten_chu_de' => 'Chuyên đề VIP Nâng cao (Test 3.3)',
                'khoi_lop' => 12,
                'thu_tu' => 2,
                'trang_thai' => 'published',
            ],
        ]);

        $db->table('bai_giang')->insert([
            [
                'ma_bai_giang' => $freeLessonId,
                'ma_chu_de' => $weakTopicId,
                'tieu_de' => 'Bài 1: Cực trị hàm số bậc ba cơ bản',
                'noi_dung' => 'Lý thuyết cực trị theo SGK Toán 12 GDPT 2018.',
                'trang_thai' => 'published',
                'muc_truy_cap' => 'free',
                'thoi_luong_phut' => 20,
                'thu_tu' => 1,
            ],
            [
                'ma_bai_giang' => $vipLessonId,
                'ma_chu_de' => $weakTopicId,
                'tieu_de' => 'Bài 2 VIP: Biện luận tham số m cho cực trị',
                'noi_dung' => 'Nội dung chuyên sâu dành riêng gói VIP.',
                'trang_thai' => 'published',
                'muc_truy_cap' => 'vip',
                'thoi_luong_phut' => 35,
                'thu_tu' => 2,
            ],
        ]);

        $db->table('cau_hoi')->insert([
            [
                'ma_cau_hoi' => $freeQuestionId,
                'ma_chu_de' => $weakTopicId,
                'noi_dung' => 'Tìm điểm cực đại của $y = x^3 - 3x$.',
                'dinh_dang_cau' => 'nhieu_lua_chon',
                'muc_do' => 'biet',
                'du_lieu_cau_hoi' => json_encode(['phuong_an' => ['x = -1', 'x = 1', 'x = 0', 'x = 2']], JSON_UNESCAPED_UNICODE),
                'dap_an_dung' => json_encode(['index' => 0, 'dap_an' => 'A']),
                'loi_giai' => 'y\' = 3x^2 - 3 = 0 => x = -1 là cực đại.',
                'da_duyet' => true,
                'muc_truy_cap' => 'free',
                'trang_thai' => 'published',
            ],
            [
                'ma_cau_hoi' => $vipQuestionId,
                'ma_chu_de' => $vipTopicId,
                'noi_dung' => 'Câu hỏi vận dụng cao VIP về tham số m.',
                'dinh_dang_cau' => 'nhieu_lua_chon',
                'muc_do' => 'van_dung',
                'du_lieu_cau_hoi' => json_encode(['phuong_an' => ['m > 1', 'm < 1', 'm = 0', 'm = 2']], JSON_UNESCAPED_UNICODE),
                'dap_an_dung' => json_encode(['index' => 0, 'dap_an' => 'A']),
                'loi_giai' => 'Giải chi tiết cho gói VIP.',
                'da_duyet' => true,
                'muc_truy_cap' => 'vip',
                'trang_thai' => 'published',
            ],
        ]);

        $db->table('ho_so_hoc_tap')->insert([
            'ma_ho_so' => $profileId,
            'ma_tai_khoan' => $this->student['accountId'],
            'lop_dang_hoc' => 12,
            'so_phut_hoc_moi_ngay' => 60,
            'cho_phep_ca_nhan_hoa_ai' => true,
        ]);

        $db->table('tien_do_chu_de')->insert([
            'ma_ho_so' => $profileId,
            'ma_chu_de' => $weakTopicId,
            'ti_le_dung_biet' => 0.40,
            'ti_le_dung_hieu' => 0.30,
            'ti_le_dung_van_dung' => 0.10,
            'muc_thanh_thao' => 0.32,
            'cap_do' => 'yeu',
            'so_cau_gan_nhat' => 12,
            'ty_le_bai_da_hoc' => 0.25,
        ]);

        $capturedPayload = null;
        $transport = static function (string $path, array $payload, callable $onFrame, int $timeout) use (&$capturedPayload, $weakTopicId): array {
            $capturedPayload = $payload;
            $citation = [
                'ma_tai_lieu' => 'TL_SGK_TOAN12_CT',
                'ten_tai_lieu' => 'SGK Toán 12 — Cực trị hàm số',
                'ma_mon' => 'TOAN',
                'ma_chu_de' => $weakTopicId,
                'thu_tu_doan' => 0,
                'diem' => 0.94,
                'trich_doan' => 'Hàm số đạt cực trị khi đạo hàm đổi dấu qua x0.',
            ];
            $frames = "event: citations\ndata: " . json_encode([
                'citations' => [$citation],
                'external_sources' => [],
                'source_tier' => 'internal_rag',
                'accuracy_warning' => null,
                'confidence_score' => 0.94,
                'grounded' => true,
            ], JSON_UNESCAPED_UNICODE) . "\n\n"
            . "event: delta\ndata: " . json_encode(['text' => 'Ta tính $y\' = 3x^2 - 3 = 0$ [1].'], JSON_UNESCAPED_UNICODE) . "\n\n"
            . "event: done\ndata: " . json_encode([
                'answer' => 'Ta tính $y\' = 3x^2 - 3 = 0$ [1].',
                'citations' => [$citation],
                'external_sources' => [],
                'source_tier' => 'internal_rag',
                'accuracy_warning' => null,
                'rewritten_query' => 'Tìm cực trị của hàm số $y = x^3 - 3x$',
                'confidence_score' => 0.94,
                'grounded' => true,
                'usage' => ['prompt_tokens' => 230, 'completion_tokens' => 80, 'total_tokens' => 310],
                'model_used' => 'gemini-2.5-flash',
                'cache_hit' => false,
                'top_scores' => [0.94],
                'latency_breakdown' => [
                    'rewrite_ms' => 0,
                    'extract_ms' => 85,
                    'retrieve_ms' => 30,
                    'rerank_ms' => 0,
                    'llm_ms' => 210,
                    'total_ms' => 325,
                ],
                'media_extraction' => [
                    'extracted_text' => 'Tìm cực trị của hàm số $y = x^3 - 3x$.',
                    'visual_context' => '',
                    'detected_subject' => 'TOAN',
                    'topic_keywords' => ['cực trị', 'hàm bậc ba'],
                    'needs_visual_reasoning' => false,
                    'is_english_speaking' => false,
                ],
                'detected_subject' => 'TOAN',
                'detected_topic_ids' => [$weakTopicId],
                'personalization_summary' => 'Bồi dưỡng chủ đề yếu: Chuyên đề Cực trị hàm số bậc ba (Test 3.3) (32%)',
            ], JSON_UNESCAPED_UNICODE) . "\n\n";

            $buf = $frames;
            AIService::consumeSseBuffer($buf, true, $onFrame);
            return ['ok' => true, 'httpStatus' => 200, 'aborted' => false, 'error' => null];
        };

        app()->instance(AIService::class, new AIService($transport));

        try {
            // A. Chế độ học tập bình thường + ảnh đính kèm (không gửi subjectId -> tự điền từ detected_subject!)
            $res = $this->dispatchStream([
                'message' => '',
                'imageBase64' => 'data:image/jpeg;base64,/9j/4AAQ',
                'imageMime' => 'image/jpeg',
            ], $this->student['cookies']);

            $this->assertSame(200, $res['status']);
            $this->assertIsArray($capturedPayload);
            $this->assertArrayHasKey('student_profile', $capturedPayload);
            $this->assertSame('tien_do_chu_de', $capturedPayload['student_profile']['source'] ?? null);
            $weakIdsSent = array_column($capturedPayload['student_profile']['weakTopics'] ?? [], 'ma_chu_de');
            $this->assertContains($weakTopicId, $weakIdsSent);

            $done = array_values(array_filter($res['events'], static fn(array $e): bool => $e['event'] === 'done'))[0]['data'];
            $aiMessageId = (int)$done['aiMessageId'];

            // Kiểm tra mediaExtraction & personalizationSummary
            $this->assertSame('TOAN', $done['mediaExtraction']['detectedSubject'] ?? null);
            $this->assertTrue((bool)($done['personalizationApplied'] ?? false));

            // Kiểm tra grounded recommendations bám DB thật & KHÔNG rò rỉ nội dung VIP cho học sinh Free!
            $lessonIds = array_column($done['recommendations']['lessons'] ?? [], 'lessonId');
            $practiceTopicIds = array_column($done['recommendations']['practiceTopics'] ?? [], 'topicId');
            $this->assertContains($freeLessonId, $lessonIds);
            $this->assertNotContains($vipLessonId, $lessonIds, 'Free student must NOT receive VIP-only lesson recommendations');
            $this->assertContains($weakTopicId, $practiceTopicIds);
            $this->assertNotContains($vipTopicId, $practiceTopicIds, 'Free student must NOT receive VIP-only practice topic recommendations');

            // Kiểm tra telemetry Mục 3.2 lưu chuẩn (`so_token`, `ma_mon='TOAN'`, `extract_ms=85`)
            $msgRow = $db->table('tin_nhan_ai')->where('ma_tin_nhan', $aiMessageId)->first();
            $this->assertSame(310, (int)$msgRow->so_token);
            $logRow = $db->table('rag_query_logs')->where('ma_tin_nhan_ai', $aiMessageId)->first();
            $this->assertNotNull($logRow);
            $this->assertSame('TOAN', $logRow->ma_mon);
            $lb = json_decode((string)$logRow->latency_breakdown, true);
            $this->assertSame(85, $lb['extract_ms'] ?? null);

            // B. Chế độ Phòng thi (`isExamMode: true`) -> recommendations PHẢI rỗng
            $examRes = $this->dispatchStream([
                'message' => 'Gợi ý giúp mình bài cực trị này',
                'subjectId' => 'TOAN',
                'isExamMode' => true,
            ], $this->student['cookies']);
            $examDone = array_values(array_filter($examRes['events'], static fn(array $e): bool => $e['event'] === 'done'))[0]['data'];
            $this->assertSame([], $examDone['recommendations']['lessons'] ?? null);
            $this->assertSame([], $examDone['recommendations']['practiceTopics'] ?? null);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }

    public function testIdkReturnsEmptyRecommendationsAndNewOrOptOutStudentIsFailSafe(): void
    {
        $prevAiUrl = config('scholyx.legacy.AI_SERVICE_URL');
        config(['scholyx.legacy.AI_SERVICE_URL' => 'http://127.0.0.1:8001']);

        $capturedPayload = null;
        $idkTransport = static function (string $path, array $payload, callable $onFrame, int $timeout) use (&$capturedPayload): array {
            $capturedPayload = $payload;
            $idk = 'Mình chưa tìm thấy nội dung này trong kho tài liệu nội bộ đã duyệt.';
            $frames = "event: citations\ndata: " . json_encode([
                'citations' => [],
                'external_sources' => [],
                'source_tier' => 'internal_rag',
                'accuracy_warning' => null,
                'confidence_score' => 0.0,
                'grounded' => false,
            ], JSON_UNESCAPED_UNICODE) . "\n\n"
            . "event: delta\ndata: " . json_encode(['text' => $idk], JSON_UNESCAPED_UNICODE) . "\n\n"
            . "event: done\ndata: " . json_encode([
                'answer' => $idk,
                'citations' => [],
                'external_sources' => [],
                'source_tier' => 'internal_rag',
                'accuracy_warning' => null,
                'confidence_score' => 0.0,
                'grounded' => false,
                'detected_subject' => null,
                'detected_topic_ids' => [],
            ], JSON_UNESCAPED_UNICODE) . "\n\n";

            $buf = $frames;
            AIService::consumeSseBuffer($buf, true, $onFrame);
            return ['ok' => true, 'httpStatus' => 200, 'aborted' => false, 'error' => null];
        };

        app()->instance(AIService::class, new AIService($idkTransport));

        try {
            // Học sinh mới chưa có `ho_so_hoc_tap` / `tien_do_chu_de`, câu hỏi ngoài phạm vi -> fail-safe & không gợi ý ngẫu nhiên
            $res = $this->dispatchStream([
                'message' => 'Dự báo thời tiết cuối tuần này như thế nào?',
            ], $this->newStudent['cookies']);

            $this->assertSame(200, $res['status']);
            $this->assertArrayNotHasKey('student_profile', $capturedPayload ?? []);

            $done = array_values(array_filter($res['events'], static fn(array $e): bool => $e['event'] === 'done'))[0]['data'];
            $this->assertSame([], $done['recommendations']['lessons'] ?? null);
            $this->assertSame([], $done['recommendations']['practiceTopics'] ?? null);

            // Học sinh tắt `cho_phep_ca_nhan_hoa_ai = false` -> không gửi `student_profile`
            $db = DB::connection('pgsql');
            $optOutProfileId = 'HS_OPTOUT_' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
            $db->table('ho_so_hoc_tap')->insert([
                'ma_ho_so' => $optOutProfileId,
                'ma_tai_khoan' => $this->newStudent['accountId'],
                'lop_dang_hoc' => 12,
                'so_phut_hoc_moi_ngay' => 60,
                'cho_phep_ca_nhan_hoa_ai' => false,
            ]);

            $capturedPayload = null;
            $res2 = $this->dispatchStream([
                'message' => 'Giải thích công thức lượng giác cơ bản',
            ], $this->newStudent['cookies']);
            $this->assertSame(200, $res2['status']);
            $this->assertArrayNotHasKey('student_profile', $capturedPayload ?? []);
        } finally {
            config(['scholyx.legacy.AI_SERVICE_URL' => $prevAiUrl]);
        }
    }
}
