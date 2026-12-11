<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

/**
 * FastAiChatController — Endpoint AI trực tiếp không phụ thuộc PostgreSQL (`POST /api/ai/fast-chat`).
 *
 * - Giao tiếp tự nhiên, thông minh, nhớ ngữ cảnh hội thoại (history).
 * - Trả lời tốt cả kiến thức lớp 12 trong kho lẫn mọi câu hỏi mở rộng / ngoài lề.
 * - Tự động tra cứu nguồn thực tế qua Google Search Grounding khi câu hỏi nằm ngoài kho nội bộ và ghi rõ nguồn lấy.
 */
final class FastAiChatController
{
    public function chat(Request $request): JsonResponse
    {
        $message = trim((string) $request->input('message', ''));
        $ragContext = trim((string) $request->input('ragContext', ''));
        $imageBase64 = (string) $request->input('imageBase64', '');
        $imageMime = (string) $request->input('imageMime', 'image/jpeg');
        $history = $request->input('history', []);

        if ($message === '' && $imageBase64 === '') {
            return response()->json(['ok' => false, 'message' => 'Thiếu nội dung câu hỏi.'], 422);
        }

        $apiKey = trim((string) env('GEMINI_API_KEY', ''));
        if ($apiKey === '') {
            return response()->json(['ok' => false, 'message' => 'Chưa cấu hình GEMINI_API_KEY.'], 503);
        }

        $primaryModel = trim((string) env('GEMINI_MODEL', 'gemini-4-hydrogen'));
        $modelsToTry = array_values(array_unique(array_filter([
            $primaryModel === 'gemini-4-hydrogen' ? 'gemini-3.5-flash-lite' : $primaryModel,
            'gemini-3.5-flash-lite',
            'gemini-2.5-flash-lite',
        ])));

        $isOutsideInternal = ($ragContext === '');

        if (!$isOutsideInternal) {
            // NHÁNH 1: Có trong Kho tri thức hệ thống -> Bắt buộc trích từ hệ thống, KHÔNG search ngoài, ghi rõ nguồn hệ thống
            $systemPrompt = implode("\n", [
                'Bạn là Trợ lý AI Astrapeidia — gia sư học tập tự nhiên, thân thiện và chuẩn xác.',
                'NGUYÊN TẮC BẮT BUỘC (TRẢ LỜI TỪ KHO TRI THỨC HỆ THỐNG):',
                '1. Câu hỏi này ĐÃ CÓ TÀI LIỆU trong [Kho tri thức nội bộ Astrapeidia] đính kèm bên dưới.',
                '2. Hãy diễn đạt lại một cách tự nhiên, dễ hiểu, mạch lạc (kèm công thức LaTeX chuẩn `$...$` / `$$...$$` nếu có) dựa trên chính xác nội dung trong [Kho tri thức nội bộ Astrapeidia].',
                '3. KHÔNG tìm kiếm hay bịa thêm nguồn web bên ngoài khi kho tri thức nội bộ đã trả lời đủ.',
                '4. Cuối câu trả lời BẮT BUỘC ghi rõ dòng: "**Nguồn:** Kho tri thức hệ thống Astrapeidia" kèm tên bài học/chương tương ứng có trong tài liệu đính kèm.',
            ]);
        } else {
            // NHÁNH 2: Kho tri thức hệ thống không có -> Thực hiện Search mở rộng & ghi rõ nguồn lấy
            $systemPrompt = implode("\n", [
                'Bạn là Trợ lý AI Astrapeidia — người bạn đồng hành học tập thông minh, tự nhiên, thân thiện và linh hoạt.',
                'NGUYÊN TẮC BẮT BUỘC (TRA CỨU MỞ RỘNG NGOÀI KHO HỆ THỐNG):',
                '1. Câu hỏi này nằm NGOÀI kho tri thức nội bộ của hệ thống Astrapeidia. Tuyệt đối KHÔNG từ chối trả lời.',
                '2. Hãy trò chuyện tự nhiên, giải thích rõ ràng, chính xác và đầy đủ trọng tâm câu hỏi (dùng LaTeX chuẩn nếu có công thức).',
                '3. Cuối câu trả lời BẮT BUỘC có mục "**Nguồn tham khảo (mở rộng ngoài hệ thống):**" ghi rõ tên các nguồn uy tín đã dựa vào (ví dụ: Bộ GD&ĐT, Khan Academy, NASA, WHO, Britannica, Wikipedia, hoặc nguồn web thực tế từ kết quả tìm kiếm).',
            ]);
        }

        // Xây dựng lịch sử hội thoại (tối đa 6 lượt gần nhất) để AI trả lời mạch lạc, tự nhiên
        $contents = [];
        if (is_array($history)) {
            $recent = array_slice($history, -6);
            foreach ($recent as $turn) {
                if (!is_array($turn)) {
                    continue;
                }
                $turnText = trim((string) ($turn['content'] ?? ''));
                if ($turnText === '') {
                    continue;
                }
                $turnRole = (($turn['role'] ?? '') === 'assistant') ? 'model' : 'user';
                $contents[] = [
                    'role' => $turnRole,
                    'parts' => [['text' => mb_substr($turnText, 0, 1200)]],
                ];
            }
        }

        $userParts = [];
        $promptText = $message;
        if (!$isOutsideInternal) {
            $promptText .= "\n\n[Kho tri thức nội bộ Astrapeidia — Bắt buộc trích dẫn và diễn đạt tự nhiên từ tài liệu này]:\n" . $ragContext;
        }
        $userParts[] = ['text' => $promptText];

        if ($imageBase64 !== '') {
            $rawB64 = preg_replace('/^data:[^;]+;base64,/', '', $imageBase64) ?? '';
            if ($rawB64 !== '' && strlen($rawB64) < 2_500_000) {
                $userParts[] = [
                    'inline_data' => [
                        'mime_type' => $imageMime ?: 'image/jpeg',
                        'data' => $rawB64,
                    ],
                ];
            }
        }

        $contents[] = ['role' => 'user', 'parts' => $userParts];

        $basePayload = [
            'system_instruction' => [
                'parts' => [['text' => $systemPrompt]],
            ],
            'contents' => $contents,
            'generationConfig' => [
                'temperature' => 0.65,
                'maxOutputTokens' => 1600,
            ],
        ];

        $lastError = 'Không thể kết nối Gemini API.';

        foreach ($modelsToTry as $model) {
            // Với câu hỏi ngoài kho nội bộ, thử bật Google Search Grounding trước để lấy nguồn thật;
            // nếu endpoint không hỗ trợ tool thì tự fallback sang gọi trực tiếp không tool.
            $attempts = $isOutsideInternal
                ? [array_merge($basePayload, ['tools' => [['google_search' => (object) []]]]), $basePayload]
                : [$basePayload];

            foreach ($attempts as $payload) {
                try {
                    $url = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key={$apiKey}";
                    $resp = Http::timeout(14)->post($url, $payload);

                    if ($resp->successful()) {
                        $json = $resp->json();
                        $reply = trim((string) data_get($json, 'candidates.0.content.parts.0.text', ''));
                        if ($reply !== '') {
                            $groundedSources = $this->extractGroundedSources($json);
                            $externalSources = [];
                            $sourceTier = 'internal_rag';
                            $accuracyWarning = null;

                            if ($isOutsideInternal) {
                                if (count($groundedSources) > 0) {
                                    $externalSources = $groundedSources;
                                    $hasOfficial = count(array_filter($groundedSources, fn ($s) => !empty($s['isOfficial']))) > 0;
                                    $sourceTier = $hasOfficial ? 'official_edu' : 'external_general';
                                    if (!$hasOfficial) {
                                        $accuracyWarning = 'Thông tin được tổng hợp từ nguồn mở bên ngoài kho bài giảng Astrapeidia — bạn nên đối chiếu thêm nếu dùng cho bài thi chính thức.';
                                    }
                                } else {
                                    $externalSources = $this->suggestFallbackSources($message);
                                    $hasOfficial = count(array_filter($externalSources, fn ($s) => !empty($s['isOfficial']))) > 0;
                                    $sourceTier = $hasOfficial ? 'official_edu' : 'external_general';
                                }
                            }

                            return response()->json([
                                'ok' => true,
                                'model' => $model,
                                'reply' => $reply,
                                'sourceTier' => $sourceTier,
                                'externalSources' => $externalSources,
                                'accuracyWarning' => $accuracyWarning,
                            ]);
                        }
                    } else {
                        $lastError = (string) data_get($resp->json(), 'error.message', "HTTP {$resp->status()}");
                        if (in_array($resp->status(), [401, 403], true)) {
                            break 2;
                        }
                    }
                } catch (\Throwable $e) {
                    $lastError = $e->getMessage();
                }
            }
        }

        return response()->json(['ok' => false, 'message' => $lastError], 502);
    }

    /**
     * Trích xuất danh sách nguồn thực tế từ Google Search Grounding của Gemini.
     *
     * @param array<string, mixed>|null $json
     * @return array<int, array<string, mixed>>
     */
    private function extractGroundedSources(?array $json): array
    {
        $chunks = data_get($json, 'candidates.0.groundingMetadata.groundingChunks', []);
        if (!is_array($chunks) || count($chunks) === 0) {
            return [];
        }

        $officialKeywords = [
            '.edu', '.gov', 'moet.gov.vn', 'nxbgd.vn', 'khanacademy.org',
            'britannica.com', 'nasa.gov', 'who.int', 'wikipedia.org', 'mit.edu', 'stanford.edu',
        ];

        $results = [];
        $seenUrls = [];
        foreach ($chunks as $chunk) {
            $uri = trim((string) data_get($chunk, 'web.uri', ''));
            $title = trim((string) data_get($chunk, 'web.title', ''));
            if ($uri === '' || isset($seenUrls[$uri])) {
                continue;
            }
            $seenUrls[$uri] = true;
            $host = (string) parse_url($uri, PHP_URL_HOST);
            $isOfficial = false;
            foreach ($officialKeywords as $kw) {
                if ($host !== '' && str_contains(strtolower($host), $kw)) {
                    $isOfficial = true;
                    break;
                }
            }
            $results[] = [
                'title' => $title !== '' ? $title : ($host !== '' ? $host : 'Nguồn tham khảo web'),
                'url' => $uri,
                'domain' => $host !== '' ? $host : 'web',
                'isOfficial' => $isOfficial,
                'sourceTier' => $isOfficial ? 'official_edu' : 'external_general',
            ];
            if (count($results) >= 4) {
                break;
            }
        }

        return $results;
    }

    /**
     * Gợi ý nguồn đối chiếu phù hợp với câu hỏi khi model không trả kèm groundingChunks.
     *
     * @return array<int, array<string, mixed>>
     */
    private function suggestFallbackSources(string $query): array
    {
        $encoded = rawurlencode($query);
        return [
            [
                'title' => 'Bách khoa toàn thư mở Wikipedia (Tiếng Việt)',
                'url' => "https://vi.wikipedia.org/w/index.php?search={$encoded}",
                'domain' => 'vi.wikipedia.org',
                'isOfficial' => true,
                'sourceTier' => 'official_edu',
            ],
            [
                'title' => 'Học viện giáo dục mở Khan Academy',
                'url' => "https://vi.khanacademy.org/search?page_search_query={$encoded}",
                'domain' => 'vi.khanacademy.org',
                'isOfficial' => true,
                'sourceTier' => 'official_edu',
            ],
        ];
    }
}
