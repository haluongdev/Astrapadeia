<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

/**
 * FastAiChatController — Endpoint AI trực tiếp không phụ thuộc PostgreSQL (`POST /api/ai/fast-chat`).
 *
 * Phân tích toàn bộ câu hỏi của học sinh bằng Gemini API (gemini-4-hydrogen với fallback tự động),
 * kết hợp ngữ cảnh kho tri thức chỉ khi thực sự liên quan và trích dẫn nguồn giáo dục chính thức khi cần mở rộng.
 */
final class FastAiChatController
{
    public function chat(Request $request): JsonResponse
    {
        $message = trim((string) $request->input('message', ''));
        $ragContext = trim((string) $request->input('ragContext', ''));
        $imageBase64 = (string) $request->input('imageBase64', '');
        $imageMime = (string) $request->input('imageMime', 'image/jpeg');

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

        $systemPrompt = implode("\n", [
            'Bạn là Trợ lý học tập AI Astrapeidia thông minh dành cho học sinh THPT Việt Nam.',
            'NGUYÊN TẮC BẮT BUỘC:',
            '1. Đọc và phân tích TOÀN BỘ câu hỏi của học sinh (kể cả viết tắt, không dấu, sai chính tả) để hiểu chính xác người hỏi đang cần gì.',
            '2. Trả lời TRỰC TIẾP, tự nhiên, đúng trọng tâm câu hỏi. Nếu là bài toán/câu hỏi cụ thể, hãy giải chi tiết từng bước ra đáp số cuối cùng.',
            '3. CHỈ sử dụng đoạn tài liệu tham khảo nội bộ nếu nó thực sự khớp trực tiếp với câu hỏi; TUYỆT ĐỐI không sao chép máy móc lý thuyết không liên quan.',
            '4. Viết công thức Toán/Lý/Hóa bằng LaTeX chuẩn (`$...$` cho inline, `$$...$$` cho công thức riêng dòng).',
            '5. Khi kiến thức nằm ngoài kho nội bộ, hãy dùng kiến thức giáo dục chuẩn xác và ghi rõ nguồn giáo dục chính thức (như SGK Bộ GD&ĐT, NXB Giáo dục Việt Nam, Khan Academy).',
        ]);

        $userParts = [];
        $promptText = $message;
        if ($ragContext !== '') {
            $promptText .= "\n\n[Tài liệu tham khảo nội bộ (chỉ dùng nếu đúng trọng tâm câu hỏi)]:\n" . $ragContext;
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

        $payload = [
            'system_instruction' => [
                'parts' => [['text' => $systemPrompt]],
            ],
            'contents' => [
                ['role' => 'user', 'parts' => $userParts],
            ],
            'generationConfig' => [
                'temperature' => 0.45,
                'maxOutputTokens' => 1400,
            ],
        ];

        $lastError = 'Không thể kết nối Gemini API.';
        foreach ($modelsToTry as $model) {
            try {
                $url = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key={$apiKey}";
                $resp = Http::timeout(6)->post($url, $payload);
                if ($resp->successful()) {
                    $json = $resp->json();
                    $reply = trim((string) data_get($json, 'candidates.0.content.parts.0.text', ''));
                    if ($reply !== '') {
                        return response()->json([
                            'ok' => true,
                            'model' => $model,
                            'reply' => $reply,
                            'sourceTier' => $ragContext !== '' ? 'internal_rag' : 'official_edu',
                            'externalSources' => $ragContext !== '' ? [] : [
                                [
                                    'title' => 'Cổng học liệu Bộ Giáo dục & Đào tạo (NXB Giáo dục Việt Nam)',
                                    'url' => 'https://hanhtrangso.nxbgd.vn/',
                                    'domain' => 'hanhtrangso.nxbgd.vn',
                                    'isOfficial' => true,
                                ],
                                [
                                    'title' => 'Cổng thông tin Bộ Giáo dục & Đào tạo',
                                    'url' => 'https://moet.gov.vn/',
                                    'domain' => 'moet.gov.vn',
                                    'isOfficial' => true,
                                ],
                            ],
                        ]);
                    }
                } else {
                    $lastError = (string) data_get($resp->json(), 'error.message', "HTTP {$resp->status()}");
                    // Dừng ngay nếu lỗi API key/quyền (400/401/403) để không mất thời gian thử model tiếp theo
                    if (in_array($resp->status(), [400, 401, 403], true)) {
                        break;
                    }
                }
            } catch (\Throwable $e) {
                $lastError = $e->getMessage();
            }
        }

        return response()->json(['ok' => false, 'message' => $lastError], 502);
    }
}
