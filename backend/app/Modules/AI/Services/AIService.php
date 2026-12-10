<?php

declare(strict_types=1);

namespace Scholyx\Modules\AI\Services;

use PDO;
use Scholyx\Modules\AI\Repositories\AIRepository;
use Scholyx\Modules\Course\Validators\CourseValidator;
use Scholyx\Shared\Config\Env;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\ForbiddenException;

/**
 * AIService — RAG Knowledge Base Retrieval, Guardrails, Quota Enforcement, and Optional Gemini API Integration.
 *
 * Strictly adheres to Requirement 11 & 14:
 * - Never fakes a live Gemini LLM response when `GEMINI_API_KEY` is not configured.
 * - Clearly reports `providerConfigured: false` and `mode: 'rag_local_demo'` when no external LLM key is set.
 * - Only cites real, approved documents retrieved from PostgreSQL `tai_lieu_tri_thuc` (`da_duyet = true`).
 * - Enforces daily quota (`han_muc_ai_ngay`: 10 for Free, 50 for VIP) and privacy setting (`ai_personalization`).
 */
final class AIService
{
    private const MAX_CONTEXT_ITEMS = 3;
    private const MAX_CONTEXT_CHARS_PER_ITEM = 1200;
    private const MAX_TOTAL_CONTEXT_CHARS = 3600;

    public static function isGeminiConfigured(): bool
    {
        $key = trim((string)(Env::get('GEMINI_API_KEY', '') ?? ''));
        return $key !== '' && strlen($key) >= 20;
    }

    /**
     * @return array<string, mixed>
     */
    public function getStatus(?string $accountId = null): array
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $aiEnabled = $repo->isAiEnabledInSystemSettings();
        $geminiConfigured = self::isGeminiConfigured();

        $approvedDocs = $repo->retrieveApprovedKnowledgeDocs('', null, 10, $accountId);
        $quota = $accountId ? $repo->getQuota($accountId) : null;

        return [
            'enabled' => $aiEnabled,
            'provider' => $geminiConfigured ? 'gemini' : 'local_rag_knowledge_base',
            'providerConfigured' => $geminiConfigured,
            'mode' => $geminiConfigured ? 'live_gemini_rag' : 'rag_local_demo',
            'approvedDocumentsCount' => count($approvedDocs),
            'quota' => $quota,
            'notice' => $geminiConfigured
                ? 'Trợ lý AI đã kết nối Gemini API kèm truy xuất kho tri thức RAG PostgreSQL.'
                : 'Chưa cấu hình GEMINI_API_KEY trong backend/.env. Hệ thống đang hoạt động ở Chế độ Tra cứu Kho Tri thức Nội bộ (RAG Local Demo) từ các tài liệu đã duyệt trong PostgreSQL.',
        ];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, quota: array<string, mixed>}
     */
    public function getHistory(string $accountId): array
    {
        $repo = new AIRepository(DatabaseConnection::getInstance());
        return [
            'items' => $repo->listHistory($accountId, 40),
            'quota' => $repo->getQuota($accountId),
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function chat(string $accountId, array $body): array
    {
        $prompt = isset($body['message']) && is_string($body['message'])
            ? trim($body['message'])
            : (isset($body['prompt']) && is_string($body['prompt']) ? trim($body['prompt']) : '');

        if ($prompt === '' || mb_strlen($prompt) > 2000) {
            throw new BadRequestException('Nội dung câu hỏi không hợp lệ (tối đa 2000 ký tự)');
        }

        $sessionId = isset($body['sessionId']) && is_string($body['sessionId']) ? trim($body['sessionId']) : null;
        $questionId = isset($body['questionId']) && is_string($body['questionId']) ? trim($body['questionId']) : null;
        $rawSubject = $body['subjectId'] ?? null;
        $subjectId = ($rawSubject !== null && $rawSubject !== '') ? CourseValidator::optionalSubjectId($rawSubject) : null;

        $startTime = microtime(true);

        return UnitOfWork::withTransaction(function (PDO $pdo) use (
            $accountId,
            $prompt,
            $sessionId,
            $questionId,
            $subjectId,
            $startTime
        ): array {
            $repo = new AIRepository($pdo);

            if (!$repo->isAiEnabledInSystemSettings()) {
                throw new ForbiddenException('Chức năng Trợ lý AI hiện đang tạm dừng bởi Quản trị viên hệ thống.');
            }

            if (!$repo->isAiPersonalizationAllowed($accountId)) {
                throw new ForbiddenException('Trợ lý AI đang tắt trong Cài đặt & Quyền riêng tư. Bật lại để đặt câu hỏi.');
            }

            $quotaBefore = $repo->getQuota($accountId);
            if ($quotaBefore['remainingToday'] <= 0) {
                throw new ForbiddenException(
                    sprintf(
                        'Bạn đã sử dụng hết hạn mức %d lượt hỏi AI trong ngày hôm nay. Vui lòng nâng cấp gói VIP/PRE hoặc quay lại vào ngày mai.',
                        $quotaBefore['dailyLimit']
                    ),
                    'AI_DAILY_QUOTA_EXCEEDED'
                );
            }

            $ensuredSessionId = $repo->ensureConversationSession($accountId, $sessionId, $prompt, $questionId);
            $userMessageId = $repo->appendMessage($ensuredSessionId, 'hoc_sinh', $prompt, []);
            $repo->incrementDailyUsage($accountId);

            // Safety & scope guardrails (BR-AI-07 & FR-AI-04)
            $lower = mb_strtolower($prompt, 'UTF-8');
            if (
                str_contains($lower, 'tự tử')
                || str_contains($lower, 'làm hại bản thân')
                || str_contains($lower, 'muốn chết')
            ) {
                $safetyReply = "❤️ **Scholyx luôn bên bạn và lắng nghe bạn!**\n\n"
                    . "Mình nhận thấy bạn có thể đang trải qua cảm xúc căng thẳng hoặc khó khăn. Bạn không hề đơn độc! Hãy chia sẻ ngay với người thân, thầy cô hoặc liên hệ:\n\n"
                    . "- 📞 **Tổng đài Quốc gia Bảo vệ Trẻ em & Học sinh: 111** (Miễn phí 24/7)\n"
                    . "- 📞 **Đường dây nóng hỗ trợ tâm lý Ngày Mai: 096 306 1414**\n\n"
                    . "Hãy chăm sóc sức khỏe của mình bạn nhé!";
                $latencyMs = (int)round((microtime(true) - $startTime) * 1000);
                $aiMessageId = $repo->appendMessage($ensuredSessionId, 'ai', $safetyReply, [], $latencyMs);

                return [
                    'sessionId' => $ensuredSessionId,
                    'userMessageId' => $userMessageId,
                    'aiMessageId' => $aiMessageId,
                    'reply' => $safetyReply,
                    'sources' => [],
                    'citations' => [],
                    'mode' => 'safety_guardrail',
                    'providerConfigured' => self::isGeminiConfigured(),
                    'quota' => $repo->getQuota($accountId),
                ];
            }

            if (
                str_contains($lower, 'chứng khoán')
                || str_contains($lower, 'bitcoin')
                || str_contains($lower, 'đánh bạc')
                || str_contains($lower, 'cá độ')
            ) {
                $scopeReply = 'Trợ lý Cosmos được thiết kế chuyên biệt để hỗ trợ học tập và ôn thi tốt nghiệp THPT. Yêu cầu này nằm ngoài phạm vi học tập THPT, bạn hãy đặt câu hỏi liên quan đến kiến thức môn học nhé!';
                $latencyMs = (int)round((microtime(true) - $startTime) * 1000);
                $aiMessageId = $repo->appendMessage($ensuredSessionId, 'ai', $scopeReply, [], $latencyMs);

                return [
                    'sessionId' => $ensuredSessionId,
                    'userMessageId' => $userMessageId,
                    'aiMessageId' => $aiMessageId,
                    'reply' => $scopeReply,
                    'sources' => [],
                    'citations' => [],
                    'mode' => 'scope_guardrail',
                    'providerConfigured' => self::isGeminiConfigured(),
                    'quota' => $repo->getQuota($accountId),
                ];
            }

            // Retrieve approved RAG documents + published Grade 12 lessons (PRE-tier guarded)
            $docs = $repo->retrieveApprovedKnowledgeDocs($prompt, $subjectId, self::MAX_CONTEXT_ITEMS, $accountId);
            $realSources = [];
            $citations = [];
            foreach ($docs as $d) {
                $srcLabel = trim((string)($d['ten_tai_lieu'] ?? ''));
                if (!empty($d['nguon'])) {
                    $srcLabel .= ' (' . trim((string)$d['nguon']) . ')';
                }
                if ($srcLabel !== '' && !in_array($srcLabel, $realSources, true)) {
                    $realSources[] = $srcLabel;
                }
                $citations[] = [
                    'ma' => (string)($d['ma'] ?? $d['ma_tai_lieu'] ?? ''),
                    'loai' => (string)($d['loai'] ?? 'tai_lieu'),
                    'tieuDe' => (string)($d['ten_tai_lieu'] ?? ''),
                    'maMon' => $d['ma_mon'] ?? null,
                    'maChuDe' => $d['ma_chu_de'] ?? null,
                    'tenChuDe' => $d['ten_chu_de'] ?? null,
                    'nguon' => $d['nguon'] ?? null,
                ];
            }

            $boundedDocs = $this->boundContextDocs($docs);
            $geminiConfigured = self::isGeminiConfigured();
            $mode = 'rag_local_demo';
            $replyText = '';

            if ($geminiConfigured) {
                $geminiReply = $this->callGeminiWithRagContext($prompt, $boundedDocs);
                if ($geminiReply !== null) {
                    $replyText = $geminiReply;
                    $mode = 'live_gemini_rag';
                }
            }

            if ($replyText === '') {
                $replyText = $this->buildKnowledgeBaseResponse($prompt, $boundedDocs);
            }

            $latencyMs = (int)round((microtime(true) - $startTime) * 1000);
            $aiMessageId = $repo->appendMessage($ensuredSessionId, 'ai', $replyText, $realSources, $latencyMs);

            $pdo->prepare(
                "INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, ma_phien, thoi_luong_giay)
                 VALUES (:acc, 'hoi_ai', :sid, 0)"
            )->execute([':acc' => $accountId, ':sid' => $ensuredSessionId]);

            return [
                'sessionId' => $ensuredSessionId,
                'userMessageId' => $userMessageId,
                'aiMessageId' => $aiMessageId,
                'reply' => $replyText,
                'sources' => $realSources,
                'citations' => $citations,
                'mode' => $mode,
                'providerConfigured' => $geminiConfigured,
                'quota' => $repo->getQuota($accountId),
            ];
        });
    }

    /**
     * @param array<string, mixed> $body
     * @return array{ok: bool}
     */
    public function submitFeedback(string $accountId, int $messageId, array $body): array
    {
        $helpful = isset($body['helpful']) && is_bool($body['helpful']) ? $body['helpful'] : null;
        $reportReason = isset($body['reportReason']) && is_string($body['reportReason']) ? trim($body['reportReason']) : null;

        if ($helpful === null && ($reportReason === null || $reportReason === '')) {
            throw new BadRequestException('Thiếu thông tin đánh giá hoặc báo cáo');
        }

        $repo = new AIRepository(DatabaseConnection::getInstance());
        $updated = $repo->recordFeedback($accountId, $messageId, $helpful, $reportReason);
        if (!$updated) {
            throw new BadRequestException('Không tìm thấy tin nhắn AI thuộc tài khoản của bạn');
        }

        return ['ok' => true];
    }

    /**
     * Bounds the retrieved chunks/articles to at most MAX_CONTEXT_ITEMS and MAX_TOTAL_CONTEXT_CHARS
     * to prevent excessive prompt length.
     *
     * @param array<int, array<string, mixed>> $docs
     * @return array<int, array<string, mixed>>
     */
    private function boundContextDocs(array $docs): array
    {
        $bounded = [];
        $remainingTotal = self::MAX_TOTAL_CONTEXT_CHARS;
        foreach (array_slice($docs, 0, self::MAX_CONTEXT_ITEMS) as $doc) {
            if ($remainingTotal <= 0) {
                break;
            }
            $content = trim((string)($doc['noi_dung'] ?? ''));
            $maxForItem = min(self::MAX_CONTEXT_CHARS_PER_ITEM, $remainingTotal);
            if (mb_strlen($content, 'UTF-8') > $maxForItem) {
                $content = rtrim(mb_substr($content, 0, $maxForItem, 'UTF-8')) . '...';
            }
            $remainingTotal -= mb_strlen($content, 'UTF-8');
            $doc['noi_dung'] = $content;
            $bounded[] = $doc;
        }
        return $bounded;
    }

    /**
     * @param array<int, array<string, mixed>> $docs
     */
    private function buildKnowledgeBaseResponse(string $prompt, array $docs): string
    {
        if (count($docs) === 0) {
            return "[Chế độ Kho Tri Thức Nội Bộ — Chưa cấu hình GEMINI_API_KEY]\n\n"
                . "Hiện tại kho tri thức (`tai_lieu_tri_thuc`) chưa có tài liệu đã phê duyệt khớp trực tiếp với câu hỏi của bạn. "
                . "Để kích hoạt sinh câu trả lời tự động bằng mô hình ngôn ngữ lớn, Quản trị viên có thể cấu hình `GEMINI_API_KEY` trong `backend/.env`.";
        }

        $excerpts = [];
        foreach ($docs as $idx => $doc) {
            $title = (string)($doc['ten_tai_lieu'] ?? 'Tài liệu');
            $content = trim((string)($doc['noi_dung'] ?? ''));
            if ($content !== '') {
                $excerpts[] = sprintf("%d. **%s**:\n%s", $idx + 1, $title, $content);
            }
        }

        return "### Kết quả tra cứu từ Kho Tri Thức RAG đã kiểm duyệt (Chế độ Local RAG)\n\n"
            . implode("\n\n", $excerpts)
            . "\n\n---\n*Ghi chú: Phản hồi được trích xuất trực tiếp từ cơ sở dữ liệu tri thức đã duyệt (`tai_lieu_tri_thuc`). Cấu hình `GEMINI_API_KEY` trong `backend/.env` để bật tổng hợp chuyên sâu qua Gemini API.*";
    }

    /**
     * Calls Google Gemini REST API when `GEMINI_API_KEY` is configured in `backend/.env`.
     * Returns null on network/API failure so caller can fall back gracefully to verified RAG excerpts.
     *
     * @param array<int, array<string, mixed>> $docs
     */
    private function callGeminiWithRagContext(string $prompt, array $docs): ?string
    {
        if (!function_exists('curl_init')) {
            return null;
        }

        $apiKey = trim((string)(Env::get('GEMINI_API_KEY', '') ?? ''));
        $model = trim((string)(Env::get('GEMINI_MODEL', 'gemini-2.0-flash') ?? 'gemini-2.0-flash'));
        if ($apiKey === '') {
            return null;
        }

        $contextBlocks = [];
        foreach ($docs as $doc) {
            $contextBlocks[] = sprintf(
                "Tài liệu: %s (Nguồn: %s)\nNội dung: %s",
                $doc['ten_tai_lieu'] ?? '',
                $doc['nguon'] ?? 'SGK THPT',
                $doc['noi_dung'] ?? ''
            );
        }
        $contextText = count($contextBlocks) > 0
            ? implode("\n---\n", $contextBlocks)
            : 'Không có tài liệu RAG đính kèm.';

        $systemInstruction = "Bạn là Cosmos, trợ lý học tập ôn thi tốt nghiệp THPT của hệ thống Scholyx. "
            . "Chỉ trả lời các câu hỏi học thuật THPT bằng tiếng Việt rõ ràng, chính xác, ưu tiên sử dụng thông tin từ Kho tri thức được cung cấp dưới đây và không tự bịa nguồn trích dẫn.\n\n"
            . "KHO TRI THỨC ĐÃ DUYỆT:\n" . $contextText;

        $url = sprintf(
            'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s',
            urlencode($model),
            urlencode($apiKey)
        );

        $payload = json_encode([
            'systemInstruction' => [
                'parts' => [['text' => $systemInstruction]],
            ],
            'contents' => [
                [
                    'role' => 'user',
                    'parts' => [['text' => $prompt]],
                ],
            ],
            'generationConfig' => [
                'temperature' => 0.2,
                'maxOutputTokens' => 1024,
            ],
        ], JSON_UNESCAPED_UNICODE);

        $ch = curl_init($url);
        if ($ch === false) {
            return null;
        }

        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 12,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        ]);

        $raw = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if (!is_string($raw) || $status < 200 || $status >= 300) {
            return null;
        }

        $decoded = json_decode($raw, true);
        $text = $decoded['candidates'][0]['content']['parts'][0]['text'] ?? null;
        return is_string($text) && trim($text) !== '' ? trim($text) : null;
    }
}
