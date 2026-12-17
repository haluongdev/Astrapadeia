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
use Scholyx\Shared\Exceptions\NotFoundException;

/**
 * AIService — Hybrid Real-AI Orchestrator (Python FastAPI Vector RAG + Direct Gemini/OpenAI API + PostgreSQL Local RAG).
 *
 * - Keeps PHP as the single gateway (Auth, RBAC, daily quota `han_muc_ai_ngay`, `phien_hoi_thoai`, `tin_nhan_ai`).
 * - Resolves API keys from `.env` (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `LLM_API_KEY`) OR `system_settings` (`ai_api_key`).
 * - Supports multi-turn conversation history, RAG citations, Socratic exam mode, wrong-answer explanation,
 *   3-format THPT draft question generation (`da_duyet = false`), matrix exam assembly (`trang_thai = 'draft'`),
 *   and personalized roadmap weakness analysis.
 */
final class AIService
{
    /**
     * Resolves active LLM provider, API key, and model from `.env` and PostgreSQL `system_settings`.
     *
     * @return array{provider: string, apiKey: string, model: string, baseUrl: string, source: string}
     */
    public static function resolveLlmConfig(): array
    {
        $envProvider = strtolower(trim((string)(Env::get('AI_PROVIDER', '') ?? '')));
        $envGeminiKey = trim((string)(Env::get('GEMINI_API_KEY', '') ?? ''));
        $envOpenAiKey = trim((string)(Env::get('OPENAI_API_KEY', '') ?? ''));
        $envGenericKey = trim((string)(Env::get('LLM_API_KEY', '') ?? ''));
        $envGeminiModel = trim((string)(Env::get('GEMINI_MODEL', 'gemini-3.5-flash-lite') ?? 'gemini-3.5-flash-lite'));
        $envOpenAiModel = trim((string)(Env::get('OPENAI_MODEL', 'gpt-4o-mini') ?? 'gpt-4o-mini'));
        $envOpenAiUrl = trim((string)(Env::get('OPENAI_BASE_URL', 'https://api.openai.com/v1/chat/completions') ?? 'https://api.openai.com/v1/chat/completions'));

        // Check PostgreSQL system_settings overrides if configured via QTV UI
        $dbProvider = '';
        $dbKey = '';
        $dbModel = '';
        try {
            $repo = new AIRepository(DatabaseConnection::getInstance());
            $p = $repo->getSystemSettingValue('ai_provider');
            $k = $repo->getSystemSettingValue('ai_api_key');
            $m = $repo->getSystemSettingValue('ai_model');
            $dbProvider = is_string($p) ? strtolower(trim($p)) : '';
            $dbKey = is_string($k) ? trim($k) : '';
            $dbModel = is_string($m) ? trim($m) : '';
        } catch (\Throwable) {
        }

        if ($dbKey !== '' && strlen($dbKey) >= 16) {
            $prov = $dbProvider !== '' ? $dbProvider : ($envProvider !== '' ? $envProvider : 'gemini');
            $model = $dbModel !== '' ? $dbModel : ($prov === 'openai' ? $envOpenAiModel : $envGeminiModel);
            return [
                'provider' => $prov,
                'apiKey' => $dbKey,
                'model' => $model,
                'baseUrl' => $envOpenAiUrl,
                'source' => 'system_settings',
            ];
        }

        if (($envProvider === 'openai' || ($envGeminiKey === '' && $envOpenAiKey !== '')) && $envOpenAiKey !== '') {
            return [
                'provider' => 'openai',
                'apiKey' => $envOpenAiKey,
                'model' => $envOpenAiModel ?: 'gpt-4o-mini',
                'baseUrl' => $envOpenAiUrl,
                'source' => 'env',
            ];
        }

        $geminiKey = $envGeminiKey !== '' ? $envGeminiKey : $envGenericKey;
        if ($geminiKey !== '' && strlen($geminiKey) >= 16) {
            return [
                'provider' => 'gemini',
                'apiKey' => $geminiKey,
                'model' => $envGeminiModel ?: 'gemini-4-hydrogen',
                'baseUrl' => '',
                'source' => 'env',
            ];
        }

        return [
            'provider' => $envProvider ?: 'gemini',
            'apiKey' => '',
            'model' => $envGeminiModel ?: 'gemini-4-hydrogen',
            'baseUrl' => $envOpenAiUrl,
            'source' => 'none',
        ];
    }

    public static function isGeminiConfigured(): bool
    {
        $cfg = self::resolveLlmConfig();
        return $cfg['apiKey'] !== '' && strlen($cfg['apiKey']) >= 16;
    }

    public static function isPythonAiConfigured(): bool
    {
        $url = trim((string)(Env::get('AI_SERVICE_URL', '') ?? ''));
        return $url !== '';
    }

    public static function checkPythonHealth(): bool
    {
        $baseUrl = rtrim(trim((string)(Env::get('AI_SERVICE_URL', '') ?? '')), '/');
        if ($baseUrl === '' || !function_exists('curl_init')) {
            return false;
        }
        $ch = curl_init($baseUrl . '/health');
        if ($ch === false) {
            return false;
        }
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 1,
            CURLOPT_TIMEOUT => 2,
        ]);
        $raw = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if (!is_string($raw) || $status < 200 || $status >= 300) {
            return false;
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) && !empty($decoded['ok']);
    }

    /**
     * Calls the internal Python AI microservice with `X-Internal-Key` authentication.
     *
     * @param array<string, mixed> $payload
     * @return array<string, mixed>|null
     */
    public static function callPythonAiService(string $path, array $payload, ?int $timeoutSeconds = null): ?array
    {
        $baseUrl = rtrim(trim((string)(Env::get('AI_SERVICE_URL', '') ?? '')), '/');
        if ($baseUrl === '' || !function_exists('curl_init')) {
            return null;
        }

        $internalKey = trim((string)(Env::get('AI_INTERNAL_KEY', '') ?? ''));
        $timeout = $timeoutSeconds ?? max(5, (int)(Env::get('AI_SERVICE_TIMEOUT_SECONDS', '25') ?? '25'));
        $url = $baseUrl . '/' . ltrim($path, '/');

        $headers = ['Content-Type: application/json'];
        if ($internalKey !== '') {
            $headers[] = 'X-Internal-Key: ' . $internalKey;
        }

        $ch = curl_init($url);
        if ($ch === false) {
            return null;
        }

        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}',
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_HTTPHEADER => $headers,
        ]);

        $raw = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if (!is_string($raw) || $status < 200 || $status >= 300) {
            return null;
        }

        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : null;
    }

    /**
     * @param array<string, mixed> $payload
     */
    public static function analyzeRoadmapSummary(array $payload): ?string
    {
        if (self::isPythonAiConfigured()) {
            $res = self::callPythonAiService('/chat/roadmap-analyze', $payload, 6);
            if ($res !== null && is_string($res['summary'] ?? null) && trim($res['summary']) !== '') {
                return trim($res['summary']);
            }
        }

        $cfg = self::resolveLlmConfig();
        if ($cfg['apiKey'] === '') {
            return null;
        }

        $topics = is_array($payload['weak_topics'] ?? null) ? $payload['weak_topics'] : [];
        $lines = [];
        foreach (array_slice($topics, 0, 6) as $t) {
            $name = (string)($t['ten_chu_de'] ?? $t['ma_chu_de'] ?? '');
            $pct = round((float)($t['mastery_ratio'] ?? 0) * 100);
            $lvl = (string)($t['cap_do'] ?? 'yeu');
            $lines[] = "- {$name}: thành thạo {$pct}%, mức {$lvl}";
        }
        $topicsTxt = count($lines) > 0 ? implode("\n", $lines) : '- Chưa có dữ liệu làm bài chi tiết.';

        $prompt = sprintf(
            "Bạn là cố vấn học tập AI cho học sinh lớp %d ôn thi tốt nghiệp THPT.\n"
            . "Thời gian còn %d ngày, học %d phút/ngày, độ thành thạo trung bình %d%%.\n"
            . "Các chủ đề ưu tiên:\n%s\n\n"
            . "Viết 1 đoạn nhận xét tổng quan ngắn gọn (3-4 câu tiếng Việt, tích cực, thực tế) nêu rõ chiến lược học theo 3 chặng (lấy gốc Nhận biết -> rèn Thông hiểu -> luyện Vận dụng).",
            (int)($payload['lop_dang_hoc'] ?? 12),
            (int)($payload['days_until_exam'] ?? 90),
            (int)($payload['so_phut_hoc_moi_ngay'] ?? 60),
            (int)round((float)($payload['average_mastery'] ?? 0) * 100),
            $topicsTxt
        );

        return self::invokeLlm(
            $cfg,
            'Bạn là cố vấn học tập THPT chuyên nghiệp.',
            [['role' => 'user', 'content' => $prompt]],
            0.2,
            400
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function getStatus(?string $accountId = null): array
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $aiEnabled = $repo->isAiEnabledInSystemSettings();
        $cfg = self::resolveLlmConfig();
        $llmConfigured = $cfg['apiKey'] !== '';
        $pythonConfigured = self::isPythonAiConfigured();
        $pythonReachable = $pythonConfigured && self::checkPythonHealth();

        $approvedDocs = $repo->retrieveApprovedKnowledgeDocs('', null, 10);
        $quota = $accountId ? $repo->getQuota($accountId) : null;

        if ($pythonReachable) {
            $provider = 'python_rag_service';
            $mode = 'live_python_rag';
            $notice = 'Trợ lý AI đang kết nối Python AI Service (Vector RAG đa ngữ + LLM API).';
        } elseif ($llmConfigured) {
            $provider = $cfg['provider'];
            $mode = 'live_gemini_rag';
            $notice = sprintf(
                'Trợ lý AI đang hoạt động với %s (%s) kèm kho tri thức RAG PostgreSQL.',
                strtoupper($cfg['provider']),
                $cfg['model']
            );
        } else {
            $provider = 'local_rag_knowledge_base';
            $mode = 'rag_local_demo';
            $notice = 'Chưa cấu hình API Key AI (GEMINI_API_KEY / OPENAI_API_KEY). Hệ thống đang chạy ở Chế độ Tra cứu Kho Tri thức Nội bộ (RAG Local Demo). QTV có thể nhập API Key trong mục Cấu hình Hệ thống hoặc backend/.env.';
        }

        return [
            'enabled' => $aiEnabled,
            'provider' => $provider,
            'model' => $cfg['model'],
            'providerConfigured' => $pythonReachable || $llmConfigured,
            'pythonAiConfigured' => $pythonConfigured,
            'pythonAiReachable' => $pythonReachable,
            'mode' => $mode,
            'approvedDocumentsCount' => count($approvedDocs),
            'quota' => $quota,
            'notice' => $notice,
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

        $imageBase64 = isset($body['imageBase64']) && is_string($body['imageBase64']) ? trim($body['imageBase64']) : null;
        $imageMime = isset($body['imageMime']) && is_string($body['imageMime']) ? trim($body['imageMime']) : null;
        $audioBase64 = isset($body['audioBase64']) && is_string($body['audioBase64']) ? trim($body['audioBase64']) : null;
        $audioMime = isset($body['audioMime']) && is_string($body['audioMime']) ? trim($body['audioMime']) : null;
        $allowExternal = array_key_exists('allowExternal', $body) ? (bool)$body['allowExternal'] : true;
        $hasMedia = ($imageBase64 !== null && $imageBase64 !== '') || ($audioBase64 !== null && $audioBase64 !== '');

        if ((!$hasMedia && $prompt === '') || mb_strlen($prompt) > 2000) {
            throw new BadRequestException('Nội dung câu hỏi không hợp lệ (tối đa 2000 ký tự)');
        }
        if ($hasMedia && $prompt === '') {
            $prompt = $imageBase64 ? '[Câu hỏi kèm hình ảnh]' : '[Câu hỏi bằng âm thanh]';
        }

        $sessionId = isset($body['sessionId']) && is_string($body['sessionId']) ? trim($body['sessionId']) : null;
        $questionId = isset($body['questionId']) && is_string($body['questionId']) ? trim($body['questionId']) : null;
        $rawSubject = $body['subjectId'] ?? null;
        $subjectId = ($rawSubject !== null && $rawSubject !== '') ? CourseValidator::optionalSubjectId($rawSubject) : null;
        $explicitExamMode = !empty($body['isExamMode']);

        $startTime = microtime(true);

        return UnitOfWork::withTransaction(function (PDO $pdo) use (
            $accountId,
            $prompt,
            $sessionId,
            $questionId,
            $subjectId,
            $explicitExamMode,
            $startTime,
            $imageBase64,
            $imageMime,
            $audioBase64,
            $audioMime,
            $allowExternal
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
            // Prior assistant answers have no generation-bound provenance in legacy chat history.
            $recentHistory = array_values(array_filter($repo->getRecentSessionHistory($ensuredSessionId, 10),
                static fn (array $message): bool => $message['role'] === 'user'));
            $userMessageId = $repo->appendMessage($ensuredSessionId, 'hoc_sinh', $prompt, []);
            $repo->incrementDailyUsage($accountId);

            // Safety & scope guardrails (BR-AI-07 & FR-AI-04)
            $lower = mb_strtolower($prompt, 'UTF-8');
            if (
                str_contains($lower, 'tự tử')
                || str_contains($lower, 'làm hại bản thân')
                || str_contains($lower, 'muốn chết')
            ) {
                $safetyReply = "❤️ **Astrapeidia luôn bên bạn và lắng nghe bạn!**\n\n"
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
                    'mode' => 'safety_guardrail',
                    'providerConfigured' => self::isGeminiConfigured() || self::checkPythonHealth(),
                    'quota' => $repo->getQuota($accountId),
                ];
            }

            if (
                str_contains($lower, 'chứng khoán')
                || str_contains($lower, 'bitcoin')
                || str_contains($lower, 'đánh bạc')
                || str_contains($lower, 'cá độ')
            ) {
                $scopeReply = 'Trợ lý Astrapeidia được thiết kế chuyên biệt để hỗ trợ học tập và ôn thi tốt nghiệp THPT. Yêu cầu này nằm ngoài phạm vi học tập THPT, bạn hãy đặt câu hỏi liên quan đến kiến thức môn học nhé!';
                $latencyMs = (int)round((microtime(true) - $startTime) * 1000);
                $aiMessageId = $repo->appendMessage($ensuredSessionId, 'ai', $scopeReply, [], $latencyMs);

                return [
                    'sessionId' => $ensuredSessionId,
                    'userMessageId' => $userMessageId,
                    'aiMessageId' => $aiMessageId,
                    'reply' => $scopeReply,
                    'sources' => [],
                    'mode' => 'scope_guardrail',
                    'providerConfigured' => self::isGeminiConfigured() || self::checkPythonHealth(),
                    'quota' => $repo->getQuota($accountId),
                ];
            }

            $questionContext = ($questionId !== null && $questionId !== '') ? $repo->getQuestionContext($questionId) : null;
            $isExamMode = $explicitExamMode || (
                $questionId !== null && $questionId !== '' && $repo->hasActiveAttemptForQuestion($accountId, $questionId)
            );
            $contextHint = $questionContext ? (string)$questionContext['noi_dung'] : '';
            $resolvedSubject = $subjectId ?? ($questionContext['ma_mon'] ?? null);
            $resolvedTopic = $questionContext['ma_chu_de'] ?? null;
            $resolvedGrade = $questionContext['khoi_lop'] ?? null;

            $realSources = [];
            $citationDetails = [];
            $externalSources = [];
            $sourceTier = 'internal_rag';
            $accuracyWarning = null;
            $rewrittenQuery = null;
            $confidenceScore = null;
            $grounded = false;
            $cfg = self::resolveLlmConfig();
            $llmConfigured = $cfg['apiKey'] !== '';
            $mode = 'rag_local_demo';
            $replyText = '';

            // 1. Primary path: Python AI Microservice (`/chat` hỗ trợ RAG + đa phương thức ảnh/âm thanh + nguồn ngoài 3 tầng)
            if (self::isPythonAiConfigured()) {
                $pyPayload = [
                    'question' => $prompt,
                    'history' => $recentHistory,
                    'top_k' => 3,
                    'ma_mon' => $resolvedSubject,
                    'ma_chu_de' => $resolvedTopic,
                    'khoi_lop' => $resolvedGrade,
                    'context_hint' => $contextHint,
                    'is_exam_mode' => $isExamMode,
                    'allow_external' => $allowExternal,
                ];
                if ($imageBase64 !== null && $imageBase64 !== '') {
                    $pyPayload['image_base64'] = $imageBase64;
                    $pyPayload['image_mime'] = $imageMime ?: 'image/jpeg';
                }
                if ($audioBase64 !== null && $audioBase64 !== '') {
                    $pyPayload['audio_base64'] = $audioBase64;
                    $pyPayload['audio_mime'] = $audioMime ?: 'audio/webm';
                }
                $pyRes = self::callPythonAiService('/chat', $pyPayload);
                if ($pyRes !== null && is_string($pyRes['answer'] ?? null) && trim($pyRes['answer']) !== '') {
                    $replyText = trim($pyRes['answer']);
                    $mode = 'live_python_rag';
                    $rewrittenQuery = isset($pyRes['rewritten_query']) ? (string)$pyRes['rewritten_query'] : null;
                    $confidenceScore = isset($pyRes['confidence_score']) ? (float)$pyRes['confidence_score'] : null;
                    $grounded = !empty($pyRes['grounded']);
                    $sourceTier = isset($pyRes['source_tier']) ? (string)$pyRes['source_tier'] : 'internal_rag';
                    $accuracyWarning = isset($pyRes['accuracy_warning']) && is_string($pyRes['accuracy_warning'])
                        ? $pyRes['accuracy_warning']
                        : null;
                    if (is_array($pyRes['external_sources'] ?? null)) {
                        $externalSources = $pyRes['external_sources'];
                    }
                    if (is_array($pyRes['citations'] ?? null)) {
                        $citationDetails = $pyRes['citations'];
                        foreach ($pyRes['citations'] as $cit) {
                            $title = trim((string)($cit['ten_tai_lieu'] ?? $cit['ma_tai_lieu'] ?? ''));
                            $chunkOrder = isset($cit['thu_tu_doan']) ? (' (Đoạn #' . ((int)$cit['thu_tu_doan'] + 1) . ')') : '';
                            $label = $title . $chunkOrder;
                            if ($title !== '' && !in_array($label, $realSources, true)) {
                                $realSources[] = $label;
                            }
                        }
                    }
                }
            }

            // 2. Secondary path: Direct Gemini / OpenAI REST API with multi-turn history & PostgreSQL RAG
            if ($replyText === '') {
                $docs = $repo->retrieveApprovedKnowledgeDocs($prompt, $resolvedSubject, 4);
                foreach ($docs as $d) {
                    $srcLabel = trim((string)($d['ten_tai_lieu'] ?? ''));
                    if (!empty($d['nguon'])) {
                        $srcLabel .= ' (' . trim((string)$d['nguon']) . ')';
                    }
                    if ($srcLabel !== '' && !in_array($srcLabel, $realSources, true)) {
                        $realSources[] = $srcLabel;
                    }
                }

                if ($llmConfigured) {
                    $llmReply = $this->callLlmWithRagContext($cfg, $prompt, $docs, $recentHistory, $contextHint, $isExamMode);
                    if ($llmReply !== null) {
                        $replyText = $llmReply;
                        $mode = 'live_gemini_rag';
                        $grounded = count($docs) > 0;
                    }
                }

                if ($replyText === '') {
                    $replyText = $this->buildKnowledgeBaseResponse($prompt, $docs);
                    $grounded = count($docs) > 0;
                }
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
                'citations' => $citationDetails,
                'externalSources' => $externalSources,
                'sourceTier' => $sourceTier,
                'accuracyWarning' => $accuracyWarning,
                'rewrittenQuery' => $rewrittenQuery,
                'confidenceScore' => $confidenceScore,
                'grounded' => $grounded,
                'isExamMode' => $isExamMode,
                'mode' => $mode,
                'providerConfigured' => ($mode === 'live_python_rag') || $llmConfigured,
                'quota' => $repo->getQuota($accountId),
            ];
        });
    }

    /**
     * AI Wrong-Answer Explanation (`POST /api/ai/explain-mistake`).
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function explainMistake(string $accountId, array $body): array
    {
        $questionId = trim((string)($body['questionId'] ?? $body['ma_cau_hoi'] ?? ''));
        $studentAnswer = trim((string)($body['studentAnswer'] ?? ''));

        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);

        if (!$repo->isAiEnabledInSystemSettings()) {
            throw new ForbiddenException('Chức năng Trợ lý AI hiện đang tạm dừng bởi Quản trị viên hệ thống.');
        }

        $q = $questionId !== '' ? $repo->getQuestionDetailForExplain($questionId) : null;
        $qContent = $q ? (string)$q['noi_dung'] : trim((string)($body['questionContent'] ?? ''));
        if ($qContent === '') {
            throw new BadRequestException('Thiếu nội dung câu hỏi cần giải thích');
        }

        $quotaBefore = $repo->getQuota($accountId);
        if ($quotaBefore['remainingToday'] <= 0) {
            throw new ForbiddenException('Bạn đã sử dụng hết hạn mức hỏi AI trong ngày hôm nay.', 'AI_DAILY_QUOTA_EXCEEDED');
        }
        $repo->incrementDailyUsage($accountId);

        $officialExp = $q ? (string)($q['loi_giai'] ?? '') : trim((string)($body['officialExplanation'] ?? ''));
        $correctStr = $q
            ? (json_encode($q['dap_an_dung'], JSON_UNESCAPED_UNICODE) ?: '')
            : trim((string)($body['correctAnswer'] ?? ''));
        $subjectName = $q ? (string)($q['ten_mon'] ?? $q['ma_mon'] ?? '') : '';
        $topicName = $q ? (string)($q['ten_chu_de'] ?? $q['ma_chu_de'] ?? '') : '';

        $explanation = '';
        $mode = 'fallback';

        if (self::isPythonAiConfigured()) {
            $pyRes = self::callPythonAiService('/chat/explain-mistake', [
                'question_content' => $qContent,
                'student_answer' => $studentAnswer,
                'correct_answer' => $correctStr,
                'official_explanation' => $officialExp,
                'subject_name' => $subjectName,
                'topic_name' => $topicName,
            ], 20);
            if ($pyRes !== null && is_string($pyRes['explanation'] ?? null) && trim($pyRes['explanation']) !== '') {
                $explanation = trim($pyRes['explanation']);
                $mode = 'live_python_rag';
            }
        }

        if ($explanation === '') {
            $cfg = self::resolveLlmConfig();
            if ($cfg['apiKey'] !== '') {
                $prompt = sprintf(
                    "Bạn là gia sư AI môn %s (chủ đề: %s).\nHọc sinh vừa làm sai câu hỏi sau:\n"
                    . "ĐỀ BÀI: %s\nĐÁP ÁN HỌC SINH CHỌN: %s\nĐÁP ÁN ĐÚNG: %s\nLỜI GIẢI THAM KHẢO: %s\n\n"
                    . "Hãy giải thích ngắn gọn, dễ hiểu bằng tiếng Việt (LaTeX $...$ nếu cần):\n"
                    . "1. Chỉ ra lỗi sai thường gặp dẫn tới lựa chọn của học sinh.\n"
                    . "2. Hướng dẫn từng bước để tìm đáp án đúng.\n"
                    . "3. Một mẹo ghi nhớ nhanh.",
                    $subjectName ?: 'THPT',
                    $topicName ?: 'Tổng hợp',
                    $qContent,
                    $studentAnswer ?: '(Bỏ trống)',
                    $correctStr,
                    $officialExp
                );
                $resText = self::invokeLlm($cfg, 'Bạn là gia sư AI THPT tận tâm.', [['role' => 'user', 'content' => $prompt]], 0.2, 800);
                if ($resText !== null) {
                    $explanation = $resText;
                    $mode = 'live_gemini_rag';
                }
            }
        }

        if ($explanation === '') {
            $explanation = $officialExp !== ''
                ? "**Lời giải chuẩn:**\n{$officialExp}\n\n*(Cấu hình API Key AI để nhận phân tích lỗi sai cá nhân hóa chi tiết hơn.)*"
                : 'Chưa cấu hình API Key AI và câu hỏi chưa có lời giải chi tiết.';
        }

        return [
            'explanation' => $explanation,
            'mode' => $mode,
            'quota' => $repo->getQuota($accountId),
        ];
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

    // -------------------------------------------------------------------------
    // QTND RAG Document Management & Vector Indexing
    // -------------------------------------------------------------------------

    /**
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function listRagDocuments(): array
    {
        $repo = new AIRepository(DatabaseConnection::getInstance());
        return ['items' => $repo->listRagDocuments()];
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function saveRagDocument(string $actorId, array $body): array
    {
        $title = trim((string)($body['title'] ?? $body['ten_tai_lieu'] ?? ''));
        if ($title === '') {
            throw new BadRequestException('Thiếu tên tài liệu tri thức RAG');
        }

        $docId = trim((string)($body['id'] ?? $body['ma_tai_lieu'] ?? ''));
        if ($docId === '') {
            $docId = 'TL_RAG_' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        }

        $rawSubject = $body['subjectId'] ?? $body['ma_mon'] ?? null;
        $subjectId = ($rawSubject !== null && $rawSubject !== '') ? CourseValidator::optionalSubjectId($rawSubject) : null;
        $status = in_array($body['status'] ?? $body['trang_thai'] ?? '', ['draft', 'processing', 'approved', 'revoked', 'archived'], true)
            ? (string)($body['status'] ?? $body['trang_thai'])
            : 'draft';

        $doc = UnitOfWork::withTransaction(function (PDO $pdo) use ($docId, $title, $subjectId, $status, $actorId, $body): array {
            $repo = new AIRepository($pdo);
            return $repo->upsertRagDocument($docId, [
                'ten_tai_lieu' => $title,
                'noi_dung' => (string)($body['content'] ?? $body['contentSnippet'] ?? $body['noi_dung'] ?? ''),
                'ma_chu_de' => $body['topicId'] ?? $body['ma_chu_de'] ?? null,
                'ma_mon' => $subjectId,
                'khoi_lop' => isset($body['grade']) ? (int)$body['grade'] : ($body['khoi_lop'] ?? 12),
                'nguon' => $body['source'] ?? $body['nguon'] ?? 'Ban biên tập Astrapeidia',
                'giay_phep' => $body['license'] ?? $body['giay_phep'] ?? 'GDPT 2018',
                'loai_tep' => $body['fileType'] ?? $body['loai_tep'] ?? 'txt',
                'duong_dan_tep' => $body['filePath'] ?? $body['duong_dan_tep'] ?? null,
                'trang_thai' => $status,
            ], $actorId);
        });

        $indexResult = null;
        if (!empty($doc['noi_dung']) || !empty($doc['duong_dan_tep'])) {
            $indexResult = $this->indexRagDocument($docId);
            $doc['so_doan'] = $indexResult['so_doan'] ?? ($doc['so_doan'] ?? 0);
        }

        return ['document' => $doc, 'index' => $indexResult];
    }

    /**
     * @return array<string, mixed>
     */
    public function updateRagDocumentStatus(string $actorId, string $docId, string $status): array
    {
        if (!in_array($status, ['draft', 'approved', 'revoked', 'archived'], true)) {
            throw new BadRequestException('Trạng thái tài liệu không hợp lệ');
        }

        $repo = new AIRepository(DatabaseConnection::getInstance());
        $updated = $repo->updateRagDocumentStatus($docId, $status, $actorId);
        if (!$updated) {
            throw new NotFoundException('Không tìm thấy tài liệu tri thức RAG');
        }

        if ($status === 'approved' && (int)($updated['so_doan'] ?? 0) === 0) {
            $idx = $this->indexRagDocument($docId);
            $updated['so_doan'] = $idx['so_doan'] ?? 0;
        }

        return ['document' => $updated];
    }

    /**
     * Indexes a RAG document via Python `/index/document`, falling back to PHP paragraph chunking + `ts_vector`.
     *
     * @return array<string, mixed>
     */
    public function indexRagDocument(string $docId): array
    {
        $repo = new AIRepository(DatabaseConnection::getInstance());
        $doc = $repo->findRagDocument($docId) ?? throw new NotFoundException('Không tìm thấy tài liệu');
        if (in_array($doc['trang_thai'], ['revoked','archived'], true)) {
            throw new BadRequestException('Tài liệu đã thu hồi hoặc lưu trữ');
        }
        if (self::isPythonAiConfigured()) {
            $result = self::callPythonAiService('/index/document', ['ma_tai_lieu' => $docId,
                'file_path' => $doc['duong_dan_tep'] ?: null, 'raw_text' => (string)$doc['noi_dung']], 60);
            if ($result !== null && isset($result['so_doan'], $result['version'])) {
                return $result + ['engine'=>'python_vector_indexer'];
            }
            // Do not report success or replace a vector index if the remote job failed or timed out.
            throw new \Scholyx\Shared\Exceptions\AppError('Không xác nhận được job Python; kiểm tra trạng thái trước khi thử lại', 503, 'RAG_INDEX_UNCONFIRMED');
        }
        // Native, transactional keyword-only indexing remains available when Python is not configured.
        return UnitOfWork::withTransaction(function (PDO $pdo) use ($docId,$doc): array {
            $stmt=$pdo->prepare('SELECT rag_version,trang_thai,noi_dung,rag_checksum,so_doan,rag_job_state FROM tai_lieu_tri_thuc WHERE ma_tai_lieu=? FOR UPDATE');
            $stmt->execute([$docId]); $current=$stmt->fetch(PDO::FETCH_ASSOC);
            if (!$current || $current['rag_version']!==$doc['rag_version'] || in_array($current['trang_thai'],['revoked','archived'],true)) {
                throw new \Scholyx\Shared\Exceptions\AppError('Tài liệu thay đổi trong quá trình lập chỉ mục',409,'RAG_VERSION_CONFLICT');
            }
            $raw=trim((string)$current['noi_dung']);
            if ($raw==='' || strlen($raw)>2000000) throw new BadRequestException('Nội dung trống, vượt giới hạn hoặc cần Python để đọc file');
            $checksum=hash('sha256',$raw);
            $count=(new AIRepository($pdo))->replaceFallbackChunks($docId,$this->chunkTextFallback($raw,600),(int)$current['rag_version'],$checksum);
            return ['ma_tai_lieu'=>$docId,'so_doan'=>$count,'version'=>$current['rag_version'],'checksum'=>$checksum,
                'embedding_model'=>'pg-tsvector-fallback','engine'=>'php_tsvector_fallback'];
        });
    }

    // -------------------------------------------------------------------------
    // QTND AI Question Generation (3 THPT Formats -> ALWAYS saved as draft)
    // -------------------------------------------------------------------------

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function generateDraftQuestions(string $actorId, array $body): array
    {
        $docId = trim((string)($body['ma_tai_lieu'] ?? $body['documentId'] ?? ''));
        if ($docId === '') {
            throw new BadRequestException('Vui lòng chọn tài liệu nguồn (ma_tai_lieu) để sinh câu hỏi');
        }

        $count = max(1, min(20, (int)($body['so_cau'] ?? $body['count'] ?? 5)));
        $format = (string)($body['dinh_dang_cau'] ?? $body['format'] ?? 'nhieu_lua_chon');
        if (!in_array($format, ['nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan', 'mixed'], true)) {
            $format = 'nhieu_lua_chon';
        }

        $levels = null;
        if (isset($body['muc_do']) && is_string($body['muc_do']) && in_array($body['muc_do'], ['biet', 'hieu', 'van_dung'], true)) {
            $levels = [$body['muc_do']];
        } elseif (isset($body['muc_do']) && is_array($body['muc_do'])) {
            $levels = array_values(array_filter(
                $body['muc_do'],
                static fn($lv): bool => is_string($lv) && in_array($lv, ['biet', 'hieu', 'van_dung'], true)
            ));
        }

        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $doc = $repo->findRagDocument($docId);
        if (!$doc) {
            throw new NotFoundException('Không tìm thấy tài liệu tri thức nguồn');
        }

        if ((int)($doc['so_doan'] ?? 0) === 0) {
            $this->indexRagDocument($docId);
            $doc = $repo->findRagDocument($docId) ?? $doc;
        }

        $topicId = $repo->resolveDefaultTopicId(
            isset($body['ma_chu_de']) ? (string)$body['ma_chu_de'] : ($doc['ma_chu_de'] ?? null),
            isset($body['ma_mon']) ? (string)$body['ma_mon'] : ($doc['ma_mon'] ?? null)
        );
        if ($topicId === null) {
            throw new BadRequestException('Hệ thống chưa có chủ đề (chu_de) để gắn câu hỏi');
        }
        $bankId = $repo->resolveDefaultQuestionBank($doc['ma_mon'] ?? null);

        $generatedItems = [];
        $engine = 'python_quiz_generator';

        if (self::isPythonAiConfigured()) {
            $pyRes = self::callPythonAiService('/quiz/from-document', [
                'ma_tai_lieu' => $docId,
                'so_cau' => $count,
                'dinh_dang_cau' => $format,
                'muc_do' => $levels ?: null,
                'ma_mon' => $doc['ma_mon'] ?? null,
                'ten_chu_de' => $body['ten_chu_de'] ?? $doc['ten_tai_lieu'] ?? null,
            ], 60);
            if ($pyRes !== null && is_array($pyRes['cau_hoi'] ?? null)) {
                $generatedItems = $pyRes['cau_hoi'];
            }
        }

        $cfg = self::resolveLlmConfig();
        if (count($generatedItems) === 0 && $cfg['apiKey'] !== '') {
            $engine = 'direct_llm_fallback';
            $generatedItems = $this->generateQuestionsWithLlmFallback(
                $cfg,
                $doc,
                $count,
                $format,
                $levels ? $levels[0] : 'hieu'
            );
        }

        if (count($generatedItems) === 0) {
            throw new BadRequestException(
                'Không thể sinh câu hỏi tự động: Python AI Service chưa chạy và chưa cấu hình API Key AI (GEMINI_API_KEY / OPENAI_API_KEY).'
            );
        }

        $savedDrafts = UnitOfWork::withTransaction(static function (PDO $txPdo) use (
            $generatedItems,
            $topicId,
            $bankId,
            $actorId
        ): array {
            $txRepo = new AIRepository($txPdo);
            $saved = [];
            foreach ($generatedItems as $item) {
                if (!is_array($item) || empty($item['noi_dung'])) {
                    continue;
                }
                $saved[] = $txRepo->insertAiDraftQuestion($item, $topicId, $bankId, $actorId);
            }
            return $saved;
        });

        return [
            'questions' => $savedDrafts,
            'requestedCount' => $count,
            'generatedCount' => count($savedDrafts),
            'engine' => $engine,
            'requiresApproval' => true,
        ];
    }

    /**
     * @return array{items: array<int, array<string, mixed>>}
     */
    public function listDraftQuestions(): array
    {
        $repo = new AIRepository(DatabaseConnection::getInstance());
        return ['items' => $repo->listDraftQuestions(60)];
    }

    /**
     * @return array<string, mixed>
     */
    public function approveDraftQuestion(string $questionId): array
    {
        $repo = new AIRepository(DatabaseConnection::getInstance());
        $approved = $repo->approveDraftQuestion($questionId);
        if (!$approved) {
            throw new NotFoundException('Không tìm thấy câu hỏi nháp hợp lệ để phê duyệt');
        }
        return ['question' => $approved];
    }

    /**
     * @return array{ok: bool}
     */
    public function rejectDraftQuestion(string $questionId): array
    {
        $repo = new AIRepository(DatabaseConnection::getInstance());
        $deleted = $repo->deleteDraftQuestion($questionId);
        if (!$deleted) {
            throw new NotFoundException('Không tìm thấy câu hỏi nháp để xóa');
        }
        return ['ok' => true];
    }

    // -------------------------------------------------------------------------
    // QTND Matrix Exam Assembly (`POST /api/ai/exam/generate-matrix`)
    // -------------------------------------------------------------------------

    /**
     * Assembles a draft exam (`trang_thai = 'draft'`) from approved questions matching QĐ 764 matrix.
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function generateExamFromMatrix(string $actorId, array $body): array
    {
        $rawSubject = $body['subjectId'] ?? $body['ma_mon'] ?? 'TOAN';
        $subjectId = CourseValidator::optionalSubjectId($rawSubject) ?? 'TOAN';
        $title = trim((string)($body['title'] ?? $body['tieu_de'] ?? "Đề Thi Thử AI Theo Ma Trận - {$subjectId}"));
        $examType = in_array($body['loai_de'] ?? '', ['kiem_tra_dau_vao', 'luyen_de', 'thi_thu', 'chuyen_de'], true)
            ? (string)$body['loai_de']
            : 'thi_thu';
        $durationMinutes = max(15, min(180, (int)($body['thoi_gian_phut'] ?? ($subjectId === 'TOAN' ? 90 : 50))));

        $mcqCount = max(0, min(40, (int)($body['mcqCount'] ?? 12)));
        $tfCount = max(0, min(12, (int)($body['trueFalseCount'] ?? 4)));
        $saCount = max(0, min(12, (int)($body['shortAnswerCount'] ?? 6)));

        return UnitOfWork::withTransaction(static function (PDO $pdo) use (
            $actorId,
            $subjectId,
            $title,
            $examType,
            $durationMinutes,
            $mcqCount,
            $tfCount,
            $saCount
        ): array {
            $repo = new AIRepository($pdo);
            $picked = [];
            $pickedIds = [];

            $specs = [
                ['fmt' => 'nhieu_lua_chon', 'count' => $mcqCount],
                ['fmt' => 'dung_sai', 'count' => $tfCount],
                ['fmt' => 'tra_loi_ngan', 'count' => $saCount],
            ];

            foreach ($specs as $spec) {
                if ($spec['count'] <= 0) {
                    continue;
                }
                // 40% biet, 30% hieu, 30% van_dung distribution, then fill from any level if short
                $bietTarget = (int)round($spec['count'] * 0.4);
                $hieuTarget = (int)round($spec['count'] * 0.3);
                $vdTarget = max(0, $spec['count'] - $bietTarget - $hieuTarget);

                foreach ([['biet', $bietTarget], ['hieu', $hieuTarget], ['van_dung', $vdTarget]] as [$lvl, $n]) {
                    if ($n <= 0) {
                        continue;
                    }
                    $rows = $repo->selectApprovedQuestionsForMatrix($subjectId, $spec['fmt'], $lvl, $n, $pickedIds);
                    foreach ($rows as $r) {
                        $picked[] = $r;
                        $pickedIds[] = (string)$r['ma_cau_hoi'];
                    }
                }

                $stillNeeded = $spec['count'] - count(array_filter($picked, static fn($x) => $x['dinh_dang_cau'] === $spec['fmt']));
                if ($stillNeeded > 0) {
                    $more = $repo->selectApprovedQuestionsForMatrix($subjectId, $spec['fmt'], null, $stillNeeded, $pickedIds);
                    foreach ($more as $r) {
                        $picked[] = $r;
                        $pickedIds[] = (string)$r['ma_cau_hoi'];
                    }
                }
            }

            if (count($picked) === 0) {
                throw new BadRequestException("Ngân hàng chưa có câu hỏi đã duyệt thuộc môn {$subjectId} để ráp đề theo ma trận.");
            }

            $exam = $repo->insertMatrixDraftExam($subjectId, $title, $examType, $durationMinutes, $picked, $actorId);

            return [
                'exam' => $exam,
                'requestedTotal' => $mcqCount + $tfCount + $saCount,
                'matchedTotal' => count($picked),
                'requiresApproval' => true,
            ];
        });
    }

    // -------------------------------------------------------------------------
    // QTV Live AI Configuration (`GET/PUT /api/ai/config`, `POST /api/ai/config/test`)
    // -------------------------------------------------------------------------

    /**
     * @return array<string, mixed>
     */
    public function getAiConfig(): array
    {
        $cfg = self::resolveLlmConfig();
        $key = $cfg['apiKey'];
        $masked = $key === ''
            ? ''
            : (strlen($key) > 10 ? (substr($key, 0, 6) . '••••' . substr($key, -4)) : '••••');

        return [
            'provider' => $cfg['provider'],
            'model' => $cfg['model'],
            'configured' => $key !== '',
            'maskedKey' => $masked,
            'source' => $cfg['source'],
            'pythonAiConfigured' => self::isPythonAiConfigured(),
            'pythonAiReachable' => self::isPythonAiConfigured() && self::checkPythonHealth(),
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function updateAiConfig(string $actorId, array $body): array
    {
        $provider = strtolower(trim((string)($body['provider'] ?? 'gemini')));
        if (!in_array($provider, ['gemini', 'openai'], true)) {
            throw new BadRequestException('Nhà cung cấp AI chỉ hỗ trợ gemini hoặc openai');
        }
        $model = trim((string)($body['model'] ?? ($provider === 'openai' ? 'gpt-4o-mini' : 'gemini-3.5-flash-lite')));
        $apiKey = trim((string)($body['apiKey'] ?? ''));

        UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $provider, $model, $apiKey): void {
            $repo = new AIRepository($pdo);
            $repo->upsertSystemSettingValue('ai_provider', $provider, $actorId);
            if ($model !== '') {
                $repo->upsertSystemSettingValue('ai_model', $model, $actorId);
            }
            if ($apiKey !== '') {
                $repo->upsertSystemSettingValue('ai_api_key', $apiKey, $actorId);
            }
        });

        return $this->getAiConfig();
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function testAiConnection(array $body): array
    {
        $cfg = self::resolveLlmConfig();
        if (!empty($body['apiKey']) && is_string($body['apiKey'])) {
            $cfg['apiKey'] = trim($body['apiKey']);
        }
        if (!empty($body['provider']) && is_string($body['provider'])) {
            $cfg['provider'] = strtolower(trim($body['provider']));
        }
        if (!empty($body['model']) && is_string($body['model'])) {
            $cfg['model'] = trim($body['model']);
        }

        if ($cfg['apiKey'] === '') {
            return ['ok' => false, 'message' => 'Chưa nhập API Key để kiểm tra.'];
        }

        $reply = self::invokeLlm(
            $cfg,
            'Trả lời đúng 1 câu tiếng Việt ngắn gọn xác nhận kết nối thành công.',
            [['role' => 'user', 'content' => 'Xin chào Cosmos, xác nhận kết nối API AI!']],
            0.0,
            64
        );

        if ($reply === null) {
            return [
                'ok' => false,
                'provider' => $cfg['provider'],
                'model' => $cfg['model'],
                'message' => 'Không kết nối được tới LLM API. Hãy kiểm tra lại API Key, tên model hoặc mạng Internet.',
            ];
        }

        return [
            'ok' => true,
            'provider' => $cfg['provider'],
            'model' => $cfg['model'],
            'reply' => $reply,
            'message' => 'Kết nối AI thật thành công!',
        ];
    }

    // -------------------------------------------------------------------------
    // Helpers & Dual-Provider LLM Calls
    // -------------------------------------------------------------------------

    /**
     * @return string[]
     */
    private function chunkTextFallback(string $text, int $maxChars = 600): array
    {
        $paragraphs = preg_split('/\R{2,}/u', $text) ?: [$text];
        $chunks = [];
        $buf = '';
        foreach ($paragraphs as $p) {
            $p = trim($p);
            if ($p === '') {
                continue;
            }
            if ($buf !== '' && mb_strlen($buf, 'UTF-8') + mb_strlen($p, 'UTF-8') + 2 > $maxChars) {
                $chunks[] = $buf;
                $buf = $p;
            } else {
                $buf = $buf === '' ? $p : ($buf . "\n\n" . $p);
            }
        }
        if ($buf !== '') {
            $chunks[] = $buf;
        }
        return $chunks;
    }

    /**
     * @param array<int, array<string, mixed>> $docs
     */
    private function buildKnowledgeBaseResponse(string $prompt, array $docs): string
    {
        if (count($docs) === 0) {
            return "[Chế độ Kho Tri Thức Nội Bộ — Chưa cấu hình API Key AI]\n\n"
                . "Hiện tại kho tri thức (`tai_lieu_tri_thuc`) chưa có tài liệu đã phê duyệt khớp trực tiếp với câu hỏi của bạn. "
                . "Để kích hoạt AI thật, Quản trị viên hãy nhập `GEMINI_API_KEY` (hoặc `OPENAI_API_KEY`) trong `backend/.env` hoặc mục Cấu hình hệ thống.";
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
            . "\n\n---\n*Ghi chú: Phản hồi trích từ `tai_lieu_tri_thuc`. Cấu hình `GEMINI_API_KEY` trong `backend/.env` hoặc mục Cấu hình để bật AI trả lời tự nhiên.*";
    }

    /**
     * @param array{provider: string, apiKey: string, model: string, baseUrl: string} $cfg
     * @param array<int, array<string, mixed>> $docs
     * @param array<int, array{role: string, content: string}> $history
     */
    private function callLlmWithRagContext(
        array $cfg,
        string $prompt,
        array $docs,
        array $history = [],
        string $contextHint = '',
        bool $isExamMode = false
    ): ?string {
        $contextBlocks = [];
        foreach ($docs as $doc) {
            $contextBlocks[] = sprintf(
                "Tài liệu: %s (Nguồn: %s)\nNội dung: %s",
                $doc['ten_tai_lieu'] ?? '',
                $doc['nguon'] ?? 'SGK GDPT 2018',
                $doc['noi_dung'] ?? ''
            );
        }
        $contextText = count($contextBlocks) > 0
            ? implode("\n---\n", $contextBlocks)
            : 'Không có tài liệu RAG đính kèm.';

        $examRule = $isExamMode
            ? "\nQUY TẮC PHÒNG THI: Học sinh đang làm bài thi, TUYỆT ĐỐI KHÔNG đưa đáp án cuối cùng; chỉ gợi ý hướng làm và công thức."
            : '';
        $hintRule = $contextHint !== '' ? ("\nNGỮ CẢNH CÂU HỎI ĐANG XEM:\n" . $contextHint) : '';

        $systemInstruction = "Bạn là Cosmos, gia sư AI ôn thi tốt nghiệp THPT của hệ thống Astrapeidia (Chương trình GDPT 2018). "
            . "Trả lời câu hỏi học thuật THPT bằng tiếng Việt rõ ràng, từng bước, dùng LaTeX ($...$) cho công thức toán/lý/hóa, ưu tiên sử dụng thông tin từ Kho tri thức được cung cấp dưới đây và không tự bịa nguồn trích dẫn."
            . $examRule
            . $hintRule
            . "\n\nKHO TRI THỨC ĐÃ DUYỆT:\n" . $contextText;

        $messages = array_slice($history, -8);
        $messages[] = ['role' => 'user', 'content' => $prompt];

        return self::invokeLlm($cfg, $systemInstruction, $messages, 0.2, 1200);
    }

    /**
     * @param array{provider: string, apiKey: string, model: string, baseUrl: string} $cfg
     * @param array<string, mixed> $doc
     * @return array<int, array<string, mixed>>
     */
    private function generateQuestionsWithLlmFallback(array $cfg, array $doc, int $count, string $format, string $level): array
    {
        $content = mb_substr((string)($doc['noi_dung'] ?? ''), 0, 5000, 'UTF-8');
        $prompt = sprintf(
            "Tạo ĐÚNG %d câu hỏi tiếng Việt chuẩn đề thi THPT (dạng '%s', mức '%s') dựa trên tài liệu '%s'. "
            . "CHỈ trả về một JSON array hợp lệ, mỗi phần tử gồm: dinh_dang_cau, muc_do, noi_dung, loi_giai, và:\n"
            . "- Nếu nhieu_lua_chon: du_lieu_cau_hoi: {\"phuong_an\":[4 chuỗi]}, dap_an_dung: {\"index\":0..3,\"dap_an\":\"A|B|C|D\"}\n"
            . "- Nếu dung_sai: du_lieu_cau_hoi: {\"menh_de\":[{\"id\":\"a\",\"text\":\"...\"},{\"id\":\"b\",\"text\":\"...\"},{\"id\":\"c\",\"text\":\"...\"},{\"id\":\"d\",\"text\":\"...\"}]}, dap_an_dung: {\"menh_de\":{\"a\":true,\"b\":false,\"c\":true,\"d\":false}}\n"
            . "- Nếu tra_loi_ngan: du_lieu_cau_hoi: {\"don_vi\":\"\"}, dap_an_dung: {\"gia_tri\":\"...\"}\n\nTÀI LIỆU:\n%s",
            $count,
            $format,
            $level,
            (string)($doc['ten_tai_lieu'] ?? ''),
            $content
        );

        $raw = self::invokeLlm(
            $cfg,
            'Bạn là chuyên gia ra đề thi THPT Việt Nam. Chỉ trả về JSON array hợp lệ.',
            [['role' => 'user', 'content' => $prompt]],
            0.2,
            2400
        );
        if ($raw === null) {
            return [];
        }
        $cleaned = preg_replace('/^```(?:json)?\s*|\s*```$/im', '', trim($raw)) ?? $raw;
        if (preg_match('/\[.*\]/s', $cleaned, $m)) {
            $cleaned = $m[0];
        }
        $decoded = json_decode($cleaned, true);
        return is_array($decoded) ? $decoded : [];
    }

    /**
     * @param array{provider: string, apiKey: string, model: string, baseUrl: string} $cfg
     * @param array<int, array{role: string, content: string}> $messages
     */
    private static function invokeLlm(
        array $cfg,
        string $systemInstruction,
        array $messages,
        float $temperature,
        int $maxOutputTokens
    ): ?string {
        if (!function_exists('curl_init') || $cfg['apiKey'] === '') {
            return null;
        }

        if ($cfg['provider'] === 'openai') {
            $url = $cfg['baseUrl'] ?: 'https://api.openai.com/v1/chat/completions';
            $apiMsgs = [['role' => 'system', 'content' => $systemInstruction]];
            foreach ($messages as $m) {
                $role = ($m['role'] ?? 'user') === 'assistant' ? 'assistant' : 'user';
                $apiMsgs[] = ['role' => $role, 'content' => (string)($m['content'] ?? '')];
            }
            $payload = json_encode([
                'model' => $cfg['model'] ?: 'gpt-4o-mini',
                'messages' => $apiMsgs,
                'temperature' => $temperature,
                'max_tokens' => $maxOutputTokens,
            ], JSON_UNESCAPED_UNICODE);

            $ch = curl_init($url);
            if ($ch === false) {
                return null;
            }
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $payload,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 25,
                CURLOPT_HTTPHEADER => [
                    'Content-Type: application/json',
                    'Authorization: Bearer ' . $cfg['apiKey'],
                ],
            ]);
            $raw = curl_exec($ch);
            $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if (!is_string($raw) || $status < 200 || $status >= 300) {
                return null;
            }
            $decoded = json_decode($raw, true);
            $text = $decoded['choices'][0]['message']['content'] ?? null;
            return is_string($text) && trim($text) !== '' ? trim($text) : null;
        }

        // Gemini native REST API with automatic model fallback
        $contents = [];
        foreach ($messages as $m) {
            $role = ($m['role'] ?? 'user') === 'assistant' ? 'model' : 'user';
            $contents[] = ['role' => $role, 'parts' => [['text' => (string)($m['content'] ?? '')]]];
        }

        $modelsToTry = array_values(array_unique([$cfg['model'] ?: 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-flash-latest']));
        foreach ($modelsToTry as $model) {
            $url = sprintf(
                'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s',
                urlencode($model),
                urlencode($cfg['apiKey'])
            );
            $payload = json_encode([
                'systemInstruction' => ['parts' => [['text' => $systemInstruction]]],
                'contents' => $contents,
                'generationConfig' => ['temperature' => $temperature, 'maxOutputTokens' => $maxOutputTokens],
            ], JSON_UNESCAPED_UNICODE);

            $ch = curl_init($url);
            if ($ch === false) {
                continue;
            }
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $payload,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 25,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            ]);
            $raw = curl_exec($ch);
            $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);

            if (is_string($raw) && $status >= 200 && $status < 300) {
                $decoded = json_decode($raw, true);
                $text = $decoded['candidates'][0]['content']['parts'][0]['text'] ?? null;
                if (is_string($text) && trim($text) !== '') {
                    return trim($text);
                }
            }
        }

        return null;
    }
}
