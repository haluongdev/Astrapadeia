<?php

declare(strict_types=1);

namespace Scholyx\Modules\AI\Services;

use PDO;
use Scholyx\Modules\AI\Repositories\AIRepository;
use Scholyx\Modules\Cms\Services\QuestionBankService;
use Scholyx\Modules\Course\Validators\CourseValidator;
use Scholyx\Shared\Audit\AuditLogRepository;
use Scholyx\Shared\Config\Env;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Database\UnitOfWork;
use Scholyx\Shared\Exceptions\AppError;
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
        $envGeminiModel = trim((string)(Env::get('GEMINI_MODEL', 'gemini-2.5-flash') ?? 'gemini-2.5-flash'));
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
                'model' => $envGeminiModel ?: 'gemini-2.5-flash',
                'baseUrl' => '',
                'source' => 'env',
            ];
        }

        return [
            'provider' => $envProvider ?: 'gemini',
            'apiKey' => '',
            'model' => $envGeminiModel ?: 'gemini-2.5-flash',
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
     * Trả về cấu trúc đề chuẩn theo Quyết định 764/QĐ-BGDĐT cho từng môn học.
     *
     * @return array{duration: int, mcqCount: int, trueFalseCount: int, shortAnswerCount: int, shortAnswerPoints: float}
     */
    public static function qd764PresetForSubject(string $subjectId): array
    {
        return match ($subjectId) {
            'TOAN' => [
                'duration' => 90,
                'mcqCount' => 12,
                'trueFalseCount' => 4,
                'shortAnswerCount' => 6,
                'shortAnswerPoints' => 0.5,
            ],
            'TIENG_ANH' => [
                'duration' => 50,
                'mcqCount' => 40,
                'trueFalseCount' => 0,
                'shortAnswerCount' => 0,
                'shortAnswerPoints' => 0.25,
            ],
            'LICH_SU' => [
                'duration' => 50,
                'mcqCount' => 24,
                'trueFalseCount' => 4,
                'shortAnswerCount' => 0,
                'shortAnswerPoints' => 0.25,
            ],
            default => [
                // VAT_LI, HOA_HOC, SINH_HOC, DIA_LI, KTPL, ...
                'duration' => 50,
                'mcqCount' => 18,
                'trueFalseCount' => 4,
                'shortAnswerCount' => 6,
                'shortAnswerPoints' => 0.25,
            ],
        };
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function generateDraftQuestions(string $actorId, array $body): array
    {
        $docId = trim((string)($body['ma_tai_lieu'] ?? $body['documentId'] ?? ''));
        if ($docId === '') {
            throw new BadRequestException('Vui lòng chọn tài liệu nguồn đã duyệt để sinh câu hỏi.');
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

        $requestedTier = strtolower(trim((string)($body['tier'] ?? $body['muc_truy_cap'] ?? 'free')));
        if (!in_array($requestedTier, ['public', 'free', 'vip'], true)) {
            throw new BadRequestException('Gói truy cập câu hỏi phải thuộc một trong các giá trị: public, free, vip.');
        }

        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $doc = $repo->findRagDocument($docId);
        if (!$doc) {
            throw new NotFoundException('Không tìm thấy tài liệu tri thức nguồn.');
        }
        if ((string)($doc['trang_thai'] ?? '') !== 'approved' || empty($doc['da_duyet'])) {
            throw new BadRequestException(
                'Chỉ được phép sinh câu hỏi AI từ tài liệu tri thức đã được phê duyệt (approved). Tài liệu hiện tại chưa được duyệt hoặc đã thu hồi.'
            );
        }

        if ((int)($doc['so_doan'] ?? 0) === 0) {
            $this->indexRagDocument($docId);
            $doc = $repo->findRagDocument($docId) ?? $doc;
        }

        $requestedTopicId = trim((string)($body['topicId'] ?? $body['ma_chu_de'] ?? ''));
        $requestedSubjectId = trim((string)($body['subjectId'] ?? $body['ma_mon'] ?? ''));
        $effectiveSubjectId = $requestedSubjectId !== '' ? $requestedSubjectId : ($doc['ma_mon'] ?? null);

        $topicId = $repo->resolveDefaultTopicId(
            $requestedTopicId !== '' ? $requestedTopicId : ($doc['ma_chu_de'] ?? null),
            $effectiveSubjectId
        );
        if ($topicId === null) {
            throw new BadRequestException('Hệ thống chưa có chủ đề (chu_de) để gắn câu hỏi.');
        }
        $topic = $repo->findTopicById($topicId);
        if (!$topic) {
            throw new BadRequestException('Chủ đề đích không tồn tại.');
        }

        $requestedBankId = trim((string)($body['bankId'] ?? $body['ma_ngan_hang'] ?? ''));
        $bankId = null;
        $finalTier = $requestedTier;

        if ($requestedBankId !== '') {
            $bank = $repo->findQuestionBankById($requestedBankId);
            if (!$bank) {
                throw new BadRequestException('Ngân hàng câu hỏi đích không tồn tại.');
            }
            if ((string)$bank['trang_thai'] !== 'active') {
                throw new BadRequestException('Ngân hàng câu hỏi đích đang lưu trữ (archived); vui lòng chọn ngân hàng đang hoạt động.');
            }
            if ($bank['ma_mon'] !== null && (string)$bank['ma_mon'] !== (string)$topic['ma_mon']) {
                throw new BadRequestException('Ngân hàng câu hỏi đích không cùng môn học với chủ đề đã chọn.');
            }
            if ($bank['ma_chu_de'] !== null && (string)$bank['ma_chu_de'] !== $topicId) {
                throw new BadRequestException('Ngân hàng câu hỏi đích giới hạn theo chủ đề khác với chủ đề đã chọn.');
            }
            $bankId = (string)$bank['ma_ngan_hang'];
            $bankTier = (string)($bank['muc_truy_cap'] ?? 'free');
            if (QuestionBankService::tierRank($finalTier) < QuestionBankService::tierRank($bankTier)) {
                $finalTier = $bankTier;
            }
        } else {
            $resolvedBank = $repo->resolveDefaultQuestionBank((string)$topic['ma_mon'], $topicId);
            if ($resolvedBank !== null) {
                $bankId = $resolvedBank['ma_ngan_hang'];
                $bankTier = $resolvedBank['muc_truy_cap'];
                if (QuestionBankService::tierRank($finalTier) < QuestionBankService::tierRank($bankTier)) {
                    $finalTier = $bankTier;
                }
            }
        }

        $generatedItems = [];
        $engine = 'python_quiz_generator';

        if (self::isPythonAiConfigured()) {
            $pyRes = self::callPythonAiService('/quiz/from-document', [
                'ma_tai_lieu' => $docId,
                'so_cau' => $count,
                'dinh_dang_cau' => $format,
                'muc_do' => $levels ?: null,
                'ma_mon' => $topic['ma_mon'] ?? ($doc['ma_mon'] ?? null),
                'ten_chu_de' => $body['ten_chu_de'] ?? $topic['ten_chu_de'] ?? $doc['ten_tai_lieu'] ?? null,
            ], 60);
            if ($pyRes !== null && is_array($pyRes['cau_hoi'] ?? null)) {
                $generatedItems = $pyRes['cau_hoi'];
            }
        }

        $cfg = self::resolveLlmConfig();
        if (count($generatedItems) === 0 && $cfg['apiKey'] !== '') {
            $engine = 'direct_llm_fallback';
            $chunksForFallback = $repo->listRagDocumentChunks($docId, 8);
            $generatedItems = $this->generateQuestionsWithLlmFallback(
                $cfg,
                $doc,
                $count,
                $format,
                $levels ? $levels[0] : 'hieu',
                $chunksForFallback
            );
        }

        if (count($generatedItems) === 0) {
            throw new BadRequestException(
                'Không thể sinh câu hỏi tự động: Dịch vụ AI chưa sẵn sàng hoặc chưa cấu hình khóa API AI hợp lệ.'
            );
        }

        $defaultLevel = $levels ? $levels[0] : 'hieu';
        $normalizedItems = [];
        foreach ($generatedItems as $item) {
            if (!is_array($item)) {
                continue;
            }
            $norm = self::normalizeGeneratedDraftItem($item, $docId, $format, $defaultLevel);
            if ($norm !== null) {
                $normalizedItems[] = $norm;
            }
            if (count($normalizedItems) >= $count) {
                break;
            }
        }

        if (count($normalizedItems) === 0) {
            throw new BadRequestException(
                'AI đã phản hồi nhưng dữ liệu câu hỏi không đạt chuẩn cấu trúc QĐ 764; vui lòng thử lại hoặc điều chỉnh tài liệu nguồn.'
            );
        }

        $savedDrafts = UnitOfWork::withTransaction(static function (PDO $txPdo) use (
            $normalizedItems,
            $topicId,
            $bankId,
            $actorId,
            $docId,
            $finalTier,
            $engine
        ): array {
            $txRepo = new AIRepository($txPdo);
            $saved = [];
            foreach ($normalizedItems as $item) {
                $saved[] = $txRepo->insertAiDraftQuestion($item, $topicId, $bankId, $actorId, $docId, $finalTier);
            }
            (new AuditLogRepository($txPdo))->record($actorId, 'AI_QUIZ_GENERATE', $docId, [
                'generatedCount' => count($saved),
                'topicId' => $topicId,
                'bankId' => $bankId,
                'tier' => $finalTier,
                'engine' => $engine,
            ]);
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
     * Allows a teacher to edit an AI-generated draft question before approving it.
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function updateDraftQuestion(string $actorId, string $questionId, array $body): array
    {
        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $questionId, $body): array {
            $repo = new AIRepository($pdo);
            $existing = $repo->findAiDraftQuestionForUpdate($questionId);
            if (!$existing) {
                throw new NotFoundException('Không tìm thấy câu hỏi nháp do AI sinh để chỉnh sửa.');
            }

            $topicId = trim((string)($body['topicId'] ?? $body['ma_chu_de'] ?? $existing['ma_chu_de']));
            $topic = $repo->findTopicById($topicId);
            if (!$topic) {
                throw new BadRequestException('Chủ đề không tồn tại.');
            }

            $bankIdRaw = array_key_exists('bankId', $body)
                ? $body['bankId']
                : (array_key_exists('ma_ngan_hang', $body) ? $body['ma_ngan_hang'] : $existing['ma_ngan_hang']);
            $bankId = is_string($bankIdRaw) && trim($bankIdRaw) !== '' ? trim($bankIdRaw) : null;

            $tier = strtolower(trim((string)($body['tier'] ?? $body['muc_truy_cap'] ?? $existing['muc_truy_cap'] ?? 'free')));
            if (!in_array($tier, ['public', 'free', 'vip'], true)) {
                throw new BadRequestException('Gói truy cập không hợp lệ (public/free/vip).');
            }

            if ($bankId !== null) {
                $bank = $repo->findQuestionBankById($bankId);
                if (!$bank) {
                    throw new BadRequestException('Ngân hàng câu hỏi không tồn tại.');
                }
                if ((string)$bank['trang_thai'] !== 'active') {
                    throw new BadRequestException('Không thể gán câu hỏi vào ngân hàng đang lưu trữ.');
                }
                if ($bank['ma_mon'] !== null && (string)$bank['ma_mon'] !== (string)$topic['ma_mon']) {
                    throw new BadRequestException('Ngân hàng câu hỏi không cùng môn học với chủ đề đã chọn.');
                }
                if ($bank['ma_chu_de'] !== null && (string)$bank['ma_chu_de'] !== $topicId) {
                    throw new BadRequestException('Ngân hàng câu hỏi giới hạn cho chủ đề khác.');
                }
                $bankTier = (string)($bank['muc_truy_cap'] ?? 'free');
                if (QuestionBankService::tierRank($tier) < QuestionBankService::tierRank($bankTier)) {
                    throw new BadRequestException("Gói truy cập câu hỏi ({$tier}) không được thấp hơn gói của ngân hàng ({$bankTier}).");
                }
            }

            $format = (string)($body['format'] ?? $body['dinh_dang_cau'] ?? $existing['dinh_dang_cau']);
            if (!in_array($format, ['nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan'], true)) {
                throw new BadRequestException('Định dạng câu hỏi không hợp lệ.');
            }
            $level = (string)($body['level'] ?? $body['muc_do'] ?? $existing['muc_do']);
            if (!in_array($level, ['biet', 'hieu', 'van_dung'], true)) {
                throw new BadRequestException('Mức độ câu hỏi không hợp lệ.');
            }

            $content = trim((string)($body['content'] ?? $body['noi_dung'] ?? $existing['noi_dung']));
            if ($content === '') {
                throw new BadRequestException('Nội dung câu hỏi không được để trống.');
            }
            $explanation = trim((string)($body['explanation'] ?? $body['loi_giai'] ?? ($existing['loi_giai'] ?? '')));

            $existingData = DatabaseConnection::decodeJson($existing['du_lieu_cau_hoi'] ?? '{}', []);
            $existingAns = DatabaseConnection::decodeJson($existing['dap_an_dung'] ?? '{}', []);
            $duLieu = is_array($body['du_lieu_cau_hoi'] ?? null) ? $body['du_lieu_cau_hoi'] : (is_array($existingData) ? $existingData : []);
            $dapAn = is_array($body['dap_an_dung'] ?? null) ? $body['dap_an_dung'] : (is_array($existingAns) ? $existingAns : []);
            $tolerance = array_key_exists('tolerance', $body)
                ? (is_numeric($body['tolerance']) ? (float)$body['tolerance'] : null)
                : (array_key_exists('sai_so_cho_phep', $body)
                    ? (is_numeric($body['sai_so_cho_phep']) ? (float)$body['sai_so_cho_phep'] : null)
                    : ($existing['sai_so_cho_phep'] !== null ? (float)$existing['sai_so_cho_phep'] : null));

            if ($format === 'nhieu_lua_chon') {
                $rawOpts = is_array($body['options'] ?? null) ? $body['options'] : ($duLieu['phuong_an'] ?? []);
                $opts = is_array($rawOpts) ? array_values(array_map(static fn($x) => trim((string)$x), $rawOpts)) : [];
                $normOpts = array_map(static fn(string $s) => mb_strtolower((string)preg_replace('/\s+/u', ' ', $s), 'UTF-8'), $opts);
                if (count($opts) !== 4 || in_array('', $opts, true) || count(array_unique($normOpts)) !== 4) {
                    throw new BadRequestException('Câu Phần I phải có đủ 4 phương án không trống và không trùng nhau.');
                }
                $idx = $body['answer'] ?? $dapAn['index'] ?? null;
                if (!is_numeric($idx) || (int)$idx < 0 || (int)$idx > 3) {
                    throw new BadRequestException('Đáp án đúng Phần I phải nằm trong khoảng 0..3 (A..D).');
                }
                $idxInt = (int)$idx;
                $letters = ['A', 'B', 'C', 'D'];
                $duLieu = ['phuong_an' => $opts];
                $dapAn = ['index' => $idxInt, 'dap_an' => $letters[$idxInt]];
                $tolerance = null;
            } elseif ($format === 'dung_sai') {
                $rawStmts = is_array($body['options'] ?? null) ? $body['options'] : ($duLieu['menh_de'] ?? []);
                $texts = [];
                if (is_array($rawStmts)) {
                    foreach ($rawStmts as $st) {
                        $texts[] = trim((string)(is_array($st) ? ($st['text'] ?? '') : $st));
                    }
                }
                $normTexts = array_map(static fn(string $s) => mb_strtolower((string)preg_replace('/\s+/u', ' ', $s), 'UTF-8'), $texts);
                if (count($texts) !== 4 || in_array('', $texts, true) || count(array_unique($normTexts)) !== 4) {
                    throw new BadRequestException('Câu Phần II phải có đủ 4 mệnh đề không trống và không trùng nhau.');
                }
                $rawAns = is_array($body['answer'] ?? null) ? $body['answer'] : ($dapAn['menh_de'] ?? []);
                $keys = ['a', 'b', 'c', 'd'];
                $menhDe = [];
                $ansMap = [];
                foreach ($keys as $i => $k) {
                    $menhDe[] = ['id' => $k, 'text' => $texts[$i]];
                    $val = array_key_exists($k, $rawAns) ? $rawAns[$k] : ($rawAns[$i] ?? null);
                    if (!is_bool($val)) {
                        throw new BadRequestException('Đáp án Phần II phải có đủ 4 giá trị Đúng/Sai (a, b, c, d).');
                    }
                    $ansMap[$k] = $val;
                }
                $duLieu = ['menh_de' => $menhDe];
                $dapAn = ['menh_de' => $ansMap];
                $tolerance = null;
            } else {
                $val = trim((string)($body['answer'] ?? $dapAn['gia_tri'] ?? ''));
                if ($val === '' || mb_strlen($val, 'UTF-8') > 200) {
                    throw new BadRequestException('Câu Phần III phải có đáp án trả lời ngắn hợp lệ (1..200 ký tự).');
                }
                $unit = trim((string)($body['unit'] ?? $body['don_vi'] ?? ($duLieu['don_vi'] ?? '')));
                $duLieu = $unit !== '' ? ['don_vi' => mb_substr($unit, 0, 80, 'UTF-8')] : [];
                $dapAn = ['gia_tri' => $val];
                if ($tolerance !== null && $tolerance < 0) {
                    throw new BadRequestException('Sai số cho phép phải lớn hơn hoặc bằng 0.');
                }
            }

            $updated = $repo->updateAiDraftQuestion($questionId, [
                'ma_ngan_hang' => $bankId,
                'ma_chu_de' => $topicId,
                'noi_dung' => $content,
                'dinh_dang_cau' => $format,
                'muc_do' => $level,
                'du_lieu_cau_hoi' => $duLieu,
                'dap_an_dung' => $dapAn,
                'loi_giai' => $explanation,
                'sai_so_cho_phep' => $tolerance,
                'muc_truy_cap' => $tier,
            ]);
            if (!$updated) {
                throw new NotFoundException('Không thể cập nhật câu hỏi nháp AI.');
            }

            (new AuditLogRepository($pdo))->record($actorId, 'AI_DRAFT_UPDATE', $questionId, [
                'bankId' => $bankId,
                'topicId' => $topicId,
                'tier' => $tier,
            ]);

            return ['question' => $updated];
        });
    }

    /**
     * Approves an AI-generated draft question after full canonical validation via QuestionBankService.
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function approveDraftQuestion(string $actorId, string $questionId, array $body = []): array
    {
        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $questionId, $body): array {
            $repo = new AIRepository($pdo);
            $row = $repo->findAiDraftQuestionForUpdate($questionId);
            if (!$row) {
                throw new NotFoundException('Không tìm thấy câu hỏi nháp do AI sinh để phê duyệt.');
            }

            $targetTopicId = trim((string)($body['topicId'] ?? $body['ma_chu_de'] ?? $row['ma_chu_de']));
            $topic = $repo->findTopicById($targetTopicId);
            if (!$topic) {
                throw new BadRequestException('Chủ đề gắn với câu hỏi không tồn tại.');
            }

            $targetBankRaw = array_key_exists('bankId', $body)
                ? $body['bankId']
                : (array_key_exists('ma_ngan_hang', $body) ? $body['ma_ngan_hang'] : $row['ma_ngan_hang']);
            $targetBankId = is_string($targetBankRaw) && trim($targetBankRaw) !== '' ? trim($targetBankRaw) : null;

            $targetTier = strtolower(trim((string)($body['tier'] ?? $body['muc_truy_cap'] ?? $row['muc_truy_cap'] ?? 'free')));
            if (!in_array($targetTier, ['public', 'free', 'vip'], true)) {
                throw new BadRequestException('Gói truy cập câu hỏi không hợp lệ.');
            }

            if ($targetBankId !== null) {
                $bank = $repo->findQuestionBankById($targetBankId);
                if (!$bank) {
                    throw new BadRequestException('Ngân hàng câu hỏi đích không tồn tại.');
                }
                if ((string)$bank['trang_thai'] !== 'active') {
                    throw new BadRequestException('Ngân hàng câu hỏi đích đang lưu trữ; vui lòng chọn ngân hàng đang hoạt động trước khi phê duyệt.');
                }
                if ($bank['ma_mon'] !== null && (string)$bank['ma_mon'] !== (string)$topic['ma_mon']) {
                    throw new BadRequestException('Ngân hàng câu hỏi đích không cùng môn học với chủ đề.');
                }
                if ($bank['ma_chu_de'] !== null && (string)$bank['ma_chu_de'] !== $targetTopicId) {
                    throw new BadRequestException('Ngân hàng câu hỏi đích không khớp phạm vi chủ đề.');
                }
                $bankTier = (string)($bank['muc_truy_cap'] ?? 'free');
                if (QuestionBankService::tierRank($targetTier) < QuestionBankService::tierRank($bankTier)) {
                    throw new BadRequestException("Gói truy cập câu hỏi ({$targetTier}) thấp hơn gói ngân hàng ({$bankTier}).");
                }
            }

            if (
                $targetBankId !== ($row['ma_ngan_hang'] !== null ? (string)$row['ma_ngan_hang'] : null)
                || $targetTopicId !== (string)$row['ma_chu_de']
                || $targetTier !== (string)($row['muc_truy_cap'] ?? 'free')
            ) {
                $upd = $pdo->prepare(
                    'UPDATE cau_hoi
                     SET ma_ngan_hang = :bank, ma_chu_de = :topic, muc_truy_cap = :tier, updated_at = NOW()
                     WHERE ma_cau_hoi = :id'
                );
                $upd->execute([
                    ':bank' => $targetBankId,
                    ':topic' => $targetTopicId,
                    ':tier' => $targetTier,
                    ':id' => $questionId,
                ]);
                $row['ma_ngan_hang'] = $targetBankId;
                $row['ma_chu_de'] = $targetTopicId;
                $row['muc_truy_cap'] = $targetTier;
            }

            (new QuestionBankService())->validateRowReadyForPublish((object)$row);

            $approved = $repo->publishAiDraftQuestion($questionId);
            if (!$approved) {
                throw new NotFoundException('Không thể phê duyệt câu hỏi nháp AI.');
            }

            (new AuditLogRepository($pdo))->record($actorId, 'AI_DRAFT_APPROVE', $questionId, [
                'bankId' => $targetBankId,
                'topicId' => $targetTopicId,
                'tier' => $targetTier,
            ]);

            return ['question' => $approved];
        });
    }

    /**
     * @return array{ok: bool}
     */
    public function rejectDraftQuestion(string $actorId, string $questionId): array
    {
        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $questionId): array {
            $repo = new AIRepository($pdo);
            $existing = $repo->findAiDraftQuestionForUpdate($questionId);
            if (!$existing) {
                throw new NotFoundException('Không tìm thấy câu hỏi nháp do AI sinh để xóa.');
            }
            if ($repo->isQuestionReferenced($questionId)) {
                throw new AppError(
                    'Câu hỏi đang được tham chiếu trong đề thi hoặc bài làm; không thể xóa.',
                    409,
                    'QUESTION_IN_USE'
                );
            }
            $deleted = $repo->deleteDraftQuestion($questionId);
            if (!$deleted) {
                throw new NotFoundException('Không tìm thấy câu hỏi nháp do AI sinh để xóa.');
            }
            (new AuditLogRepository($pdo))->record($actorId, 'AI_DRAFT_REJECT', $questionId);
            return ['ok' => true];
        });
    }

    // -------------------------------------------------------------------------
    // QTND Quick QĐ 764 Exam Assembly & Availability
    // -------------------------------------------------------------------------

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function getQuickMatrixAvailability(array $query): array
    {
        $rawSubject = $query['subjectId'] ?? $query['ma_mon'] ?? 'TOAN';
        $subjectId = CourseValidator::optionalSubjectId($rawSubject) ?? 'TOAN';
        $tier = strtolower(trim((string)($query['tier'] ?? $query['muc_truy_cap'] ?? 'free')));
        if (!in_array($tier, ['public', 'free', 'vip'], true)) {
            $tier = 'free';
        }
        $allowedTiers = match ($tier) {
            'public' => ['public'],
            'vip' => ['public', 'free', 'vip'],
            default => ['public', 'free'],
        };

        $repo = new AIRepository(DatabaseConnection::getInstance());
        $available = $repo->countAvailableQuestionsForQuickMatrix($subjectId, $allowedTiers);
        $preset = self::qd764PresetForSubject($subjectId);

        return [
            'subjectId' => $subjectId,
            'tier' => $tier,
            'preset' => $preset,
            'available' => $available,
        ];
    }

    /**
     * Assembles a draft exam (`trang_thai = 'draft'`) strictly matching QĐ 764 counts & tier.
     * Throws 409 MATRIX_SHORTAGE if the question bank does not have enough approved questions.
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function generateExamFromMatrix(string $actorId, array $body): array
    {
        $rawSubject = $body['subjectId'] ?? $body['ma_mon'] ?? 'TOAN';
        $subjectId = CourseValidator::optionalSubjectId($rawSubject) ?? 'TOAN';
        $preset = self::qd764PresetForSubject($subjectId);

        $title = trim((string)($body['title'] ?? $body['tieu_de'] ?? "Đề Thi Nhanh QĐ 764 - {$subjectId}"));
        if ($title === '') {
            $title = "Đề Thi Nhanh QĐ 764 - {$subjectId}";
        }
        $examType = in_array($body['loai_de'] ?? '', ['kiem_tra_dau_vao', 'luyen_de', 'thi_thu', 'chuyen_de'], true)
            ? (string)$body['loai_de']
            : 'thi_thu';
        $durationMinutes = max(15, min(180, (int)($body['thoi_gian_phut'] ?? $preset['duration'])));

        $tier = strtolower(trim((string)($body['tier'] ?? $body['muc_truy_cap'] ?? 'free')));
        if (!in_array($tier, ['public', 'free', 'vip'], true)) {
            throw new BadRequestException('Gói truy cập đề thi không hợp lệ (public/free/vip).');
        }
        $allowedTiers = match ($tier) {
            'public' => ['public'],
            'vip' => ['public', 'free', 'vip'],
            default => ['public', 'free'],
        };

        $mcqCount = array_key_exists('mcqCount', $body)
            ? max(0, min(40, (int)$body['mcqCount']))
            : $preset['mcqCount'];
        $tfCount = array_key_exists('trueFalseCount', $body)
            ? max(0, min(12, (int)$body['trueFalseCount']))
            : $preset['trueFalseCount'];
        $saCount = array_key_exists('shortAnswerCount', $body)
            ? max(0, min(12, (int)$body['shortAnswerCount']))
            : $preset['shortAnswerCount'];

        $requestedTotal = $mcqCount + $tfCount + $saCount;
        if ($requestedTotal <= 0) {
            throw new BadRequestException('Tổng số câu yêu cầu phải lớn hơn 0.');
        }

        $saPointCents = $subjectId === 'TOAN' ? 50 : 25;
        $totalScaleCents = ($mcqCount * 25) + ($tfCount * 100) + ($saCount * $saPointCents);
        if ($examType === 'thi_thu' && $totalScaleCents !== 1000) {
            $currentScore = sprintf('%d.%02d', intdiv($totalScaleCents, 100), $totalScaleCents % 100);
            throw new BadRequestException(
                "Đề Thi thử chuẩn QĐ 764 phải có tổng điểm đúng bằng 10.00 điểm (cấu trúc đang chọn có tổng {$currentScore} điểm)."
            );
        }

        return UnitOfWork::withTransaction(static function (PDO $pdo) use (
            $actorId,
            $subjectId,
            $title,
            $examType,
            $durationMinutes,
            $tier,
            $allowedTiers,
            $mcqCount,
            $tfCount,
            $saCount,
            $requestedTotal,
            $totalScaleCents
        ): array {
            $repo = new AIRepository($pdo);
            $picked = [];
            $pickedIds = [];
            $shortages = [];

            $specs = [
                ['part' => 'phan_I', 'fmt' => 'nhieu_lua_chon', 'count' => $mcqCount],
                ['part' => 'phan_II', 'fmt' => 'dung_sai', 'count' => $tfCount],
                ['part' => 'phan_III', 'fmt' => 'tra_loi_ngan', 'count' => $saCount],
            ];

            foreach ($specs as $spec) {
                if ($spec['count'] <= 0) {
                    continue;
                }
                $partPicked = [];
                $bietTarget = (int)round($spec['count'] * 0.4);
                $hieuTarget = (int)round($spec['count'] * 0.3);
                $vdTarget = max(0, $spec['count'] - $bietTarget - $hieuTarget);

                foreach ([['biet', $bietTarget], ['hieu', $hieuTarget], ['van_dung', $vdTarget]] as [$lvl, $n]) {
                    if ($n <= 0) {
                        continue;
                    }
                    $rows = $repo->selectApprovedQuestionsForMatrix(
                        $subjectId,
                        $spec['fmt'],
                        $lvl,
                        $n,
                        $pickedIds,
                        $allowedTiers
                    );
                    foreach ($rows as $r) {
                        $partPicked[] = $r;
                        $pickedIds[] = (string)$r['ma_cau_hoi'];
                    }
                }

                $stillNeeded = $spec['count'] - count($partPicked);
                if ($stillNeeded > 0) {
                    $more = $repo->selectApprovedQuestionsForMatrix(
                        $subjectId,
                        $spec['fmt'],
                        null,
                        $stillNeeded,
                        $pickedIds,
                        $allowedTiers
                    );
                    foreach ($more as $r) {
                        $partPicked[] = $r;
                        $pickedIds[] = (string)$r['ma_cau_hoi'];
                    }
                }

                if (count($partPicked) < $spec['count']) {
                    $shortages[] = [
                        'part' => $spec['part'],
                        'format' => $spec['fmt'],
                        'required' => $spec['count'],
                        'available' => count($partPicked),
                        'shortBy' => $spec['count'] - count($partPicked),
                    ];
                }

                foreach ($partPicked as $r) {
                    $picked[] = $r;
                }
            }

            if ($shortages !== []) {
                throw new AppError(
                    'Kho câu hỏi hiện không đủ số lượng theo cấu trúc QĐ 764 đã chọn; hệ thống chưa tạo đề.',
                    409,
                    'MATRIX_SHORTAGE',
                    [
                        'subjectId' => $subjectId,
                        'tier' => $tier,
                        'criteria' => $shortages,
                    ]
                );
            }

            $exam = $repo->insertMatrixDraftExam(
                $subjectId,
                $title,
                $examType,
                $durationMinutes,
                $picked,
                $actorId,
                $tier,
                $totalScaleCents
            );

            (new AuditLogRepository($pdo))->record($actorId, 'CMS_QUICK_MATRIX_GENERATE', (string)($exam['ma_de'] ?? ''), [
                'subjectId' => $subjectId,
                'tier' => $tier,
                'mcqCount' => $mcqCount,
                'trueFalseCount' => $tfCount,
                'shortAnswerCount' => $saCount,
                'totalScale' => $totalScaleCents / 100,
            ]);

            return [
                'exam' => $exam,
                'requestedTotal' => $requestedTotal,
                'matchedTotal' => count($picked),
                'tier' => $tier,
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
        $model = trim((string)($body['model'] ?? ($provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash')));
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
     * Chuẩn hóa câu hỏi sinh bởi AI về đúng schema QĐ 764 trước khi lưu nháp.
     *
     * @param array<string, mixed> $item
     * @return array<string, mixed>|null
     */
    private static function normalizeGeneratedDraftItem(
        array $item,
        string $docId,
        string $requestedFormat,
        string $defaultLevel
    ): ?array {
        $content = trim((string)($item['noi_dung'] ?? ''));
        if ($content === '') {
            return null;
        }
        $fmt = (string)($item['dinh_dang_cau'] ?? ($requestedFormat === 'mixed' ? 'nhieu_lua_chon' : $requestedFormat));
        if (!in_array($fmt, ['nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan'], true)) {
            $fmt = $requestedFormat === 'mixed' ? 'nhieu_lua_chon' : $requestedFormat;
        }
        $level = strtolower(trim((string)($item['muc_do'] ?? $defaultLevel)));
        if (!in_array($level, ['biet', 'hieu', 'van_dung'], true)) {
            $level = $defaultLevel;
        }
        $explanation = trim((string)($item['loi_giai'] ?? ''));
        $chunk = trim((string)($item['nguon_chunk'] ?? "{$docId}#0"));
        $data = is_array($item['du_lieu_cau_hoi'] ?? null) ? $item['du_lieu_cau_hoi'] : [];
        $ans = is_array($item['dap_an_dung'] ?? null) ? $item['dap_an_dung'] : [];

        if ($fmt === 'nhieu_lua_chon') {
            $rawOpts = $data['phuong_an'] ?? $item['phuong_an'] ?? [];
            if (!is_array($rawOpts) || count($rawOpts) < 4) {
                return null;
            }
            $opts = array_values(array_map(static fn($x) => trim((string)$x), array_slice($rawOpts, 0, 4)));
            $normOpts = array_map(static fn(string $s) => mb_strtolower((string)preg_replace('/\s+/u', ' ', $s), 'UTF-8'), $opts);
            if (in_array('', $opts, true) || count(array_unique($normOpts)) !== 4) {
                return null;
            }
            $letters = ['A', 'B', 'C', 'D'];
            $idx = $ans['index'] ?? null;
            if (!is_numeric($idx)) {
                $letter = strtoupper(substr(trim((string)($ans['dap_an'] ?? $item['dap_an'] ?? 'A')), 0, 1));
                $pos = array_search($letter, $letters, true);
                $idx = $pos === false ? 0 : $pos;
            }
            $idxInt = max(0, min(3, (int)$idx));
            return [
                'noi_dung' => $content,
                'dinh_dang_cau' => 'nhieu_lua_chon',
                'muc_do' => $level,
                'du_lieu_cau_hoi' => ['phuong_an' => $opts],
                'dap_an_dung' => ['index' => $idxInt, 'dap_an' => $letters[$idxInt]],
                'loi_giai' => $explanation,
                'sai_so_cho_phep' => null,
                'nguon_chunk' => $chunk,
                'ma_tai_lieu' => $docId,
            ];
        }

        if ($fmt === 'dung_sai') {
            $rawStmts = $data['menh_de'] ?? $item['menh_de'] ?? [];
            $rawAns = $ans['menh_de'] ?? $item['dap_an_menh_de'] ?? [];
            if (!is_array($rawStmts) || count($rawStmts) < 4 || !is_array($rawAns)) {
                return null;
            }
            $keys = ['a', 'b', 'c', 'd'];
            $menhDe = [];
            $ansMap = [];
            $seen = [];
            foreach ($keys as $i => $k) {
                $st = $rawStmts[$i] ?? null;
                $text = trim((string)(is_array($st) ? ($st['text'] ?? '') : $st));
                $norm = mb_strtolower((string)preg_replace('/\s+/u', ' ', $text), 'UTF-8');
                if ($text === '' || isset($seen[$norm])) {
                    return null;
                }
                $seen[$norm] = true;
                $rawBool = $rawAns[$k] ?? ($rawAns[$i] ?? null);
                $parsedBool = self::parseStrictBool($rawBool);
                if ($parsedBool === null) {
                    return null;
                }
                $menhDe[] = ['id' => $k, 'text' => $text];
                $ansMap[$k] = $parsedBool;
            }
            return [
                'noi_dung' => $content,
                'dinh_dang_cau' => 'dung_sai',
                'muc_do' => $level,
                'du_lieu_cau_hoi' => ['menh_de' => $menhDe],
                'dap_an_dung' => ['menh_de' => $ansMap],
                'loi_giai' => $explanation,
                'sai_so_cho_phep' => null,
                'nguon_chunk' => $chunk,
                'ma_tai_lieu' => $docId,
            ];
        }

        $val = trim((string)($ans['gia_tri'] ?? $item['gia_tri'] ?? $item['dap_an'] ?? ''));
        if ($val === '') {
            return null;
        }
        $unit = trim((string)($data['don_vi'] ?? $item['don_vi'] ?? ''));
        $tol = $item['sai_so_cho_phep'] ?? null;
        return [
            'noi_dung' => $content,
            'dinh_dang_cau' => 'tra_loi_ngan',
            'muc_do' => $level,
            'du_lieu_cau_hoi' => $unit !== '' ? ['don_vi' => mb_substr($unit, 0, 80, 'UTF-8')] : [],
            'dap_an_dung' => ['gia_tri' => mb_substr($val, 0, 200, 'UTF-8')],
            'loi_giai' => $explanation,
            'sai_so_cho_phep' => is_numeric($tol) && (float)$tol >= 0 ? (float)$tol : 0.01,
            'nguon_chunk' => $chunk,
            'ma_tai_lieu' => $docId,
        ];
    }

    private static function parseStrictBool(mixed $value): ?bool
    {
        if (is_bool($value)) {
            return $value;
        }
        if (is_int($value) || is_float($value)) {
            if ((int)$value === 1 && (float)$value === 1.0) {
                return true;
            }
            if ((int)$value === 0 && (float)$value === 0.0) {
                return false;
            }
            return null;
        }
        if (is_string($value)) {
            $norm = mb_strtolower(trim($value), 'UTF-8');
            if (in_array($norm, ['true', '1', 'yes', 'đúng', 'dung', 'đ', 'd'], true)) {
                return true;
            }
            if (in_array($norm, ['false', '0', 'no', 'sai', 's'], true)) {
                return false;
            }
        }
        return null;
    }

    /**
     * @param array{provider: string, apiKey: string, model: string, baseUrl: string} $cfg
     * @param array<string, mixed> $doc
     * @param array<int, array{thu_tu_doan: int, noi_dung_doan: string}> $chunks
     * @return array<int, array<string, mixed>>
     */
    private function generateQuestionsWithLlmFallback(
        array $cfg,
        array $doc,
        int $count,
        string $format,
        string $level,
        array $chunks = []
    ): array {
        $rawContent = trim((string)($doc['noi_dung'] ?? ''));
        if ($rawContent === '' && $chunks !== []) {
            $rawContent = implode("\n\n", array_map(
                static fn(array $c): string => "[Đoạn {$c['thu_tu_doan']}] " . (string)($c['noi_dung_doan'] ?? ''),
                $chunks
            ));
        }
        if ($rawContent === '') {
            return [];
        }
        $content = mb_substr($rawContent, 0, 5000, 'UTF-8');
        $prompt = sprintf(
            "Tạo ĐÚNG %d câu hỏi tiếng Việt chuẩn đề thi THPT (dạng '%s', mức '%s') dựa trên tài liệu '%s'. "
            . "CHỈ trả về một JSON array hợp lệ, mỗi phần tử gồm: dinh_dang_cau, muc_do, noi_dung, loi_giai, và:\n"
            . "- Nếu nhieu_lua_chon: du_lieu_cau_hoi: {\"phuong_an\":[4 chuỗi không trùng]}, dap_an_dung: {\"index\":0..3,\"dap_an\":\"A|B|C|D\"}\n"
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

        $modelsToTry = array_values(array_unique([$cfg['model'] ?: 'gemini-2.5-flash', 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest']));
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
