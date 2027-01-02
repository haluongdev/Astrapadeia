<?php

declare(strict_types=1);

namespace Scholyx\Modules\AI\Services;

use App\Jobs\IndexRagDocumentJob;
use App\Jobs\RecordRagQueryLogJob;
use App\Jobs\ReindexRagBatchJob;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Testing\Fakes\QueueFake;
use Illuminate\Support\Str;
use PDO;
use Scholyx\Modules\AI\Repositories\AIRepository;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Modules\Cms\Services\AssetUpload;
use Scholyx\Modules\Cms\Services\CmsStorage;
use Scholyx\Modules\Cms\Services\QuestionBankService;
use Scholyx\Modules\Course\Validators\CourseValidator;
use Scholyx\Modules\System\Repositories\SystemRepository;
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
     * Optional custom transport for `/chat/stream` (used in automated contract tests to inject fake SSE chunks
     * without requiring a live TCP socket, while still exercising the real buffer parser and 3-phase lifecycle).
     *
     * @var (callable(string, array<string, mixed>, callable(string, string): void, int): array{ok: bool, httpStatus: int, aborted: bool, error: ?string})|null
     */
    private $pythonStreamTransport;

    /**
     * Optional seam to intercept/override `rag_query_logs` writes (used in automated tests to verify fail-safe logging).
     *
     * @var (callable(array<string, mixed>): void)|null
     */
    private $ragLogWriter;

    /**
     * @param (callable(string, array<string, mixed>, callable(string, string): void, int): array{ok: bool, httpStatus: int, aborted: bool, error: ?string})|null $pythonStreamTransport
     * @param (callable(array<string, mixed>): void)|null $ragLogWriter
     */
    public function __construct(?callable $pythonStreamTransport = null, ?callable $ragLogWriter = null)
    {
        $this->pythonStreamTransport = $pythonStreamTransport;
        $this->ragLogWriter = $ragLogWriter;
    }

    /**
     * Chuẩn hóa chuỗi fallback model Gemini thực tế (ánh xạ các tên alias cũ để không bị 404 làm chậm phản hồi).
     *
     * @return string[]
     */
    public static function resolveGeminiModelChain(?string $preferred = null): array
    {
        $raw = trim((string)($preferred ?? ''));
        $aliasMap = [
            'gemini-4-hydrogen' => 'gemini-2.5-flash',
            'gemini-3.5-flash-lite' => 'gemini-2.5-flash',
            'gemini-3.5-flash' => 'gemini-2.5-flash',
        ];
        $mapped = $aliasMap[strtolower($raw)] ?? $raw;

        return array_values(array_unique(array_filter([
            $mapped !== '' ? $mapped : 'gemini-2.5-flash',
            'gemini-2.5-flash',
            'gemini-2.5-flash-lite',
            'gemini-flash-latest',
        ])));
    }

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
            $prov = in_array($dbProvider, ['gemini', 'openai'], true)
                ? $dbProvider
                : ($envProvider !== '' ? $envProvider : 'gemini');
            $model = $dbModel !== '' ? $dbModel : ($prov === 'openai' ? $envOpenAiModel : $envGeminiModel);
            return [
                'provider' => $prov,
                'apiKey' => $dbKey,
                'model' => $model,
                'baseUrl' => $prov === 'openai' ? $envOpenAiUrl : '',
                'source' => 'system_settings',
            ];
        }

        $effectiveProvider = in_array($dbProvider, ['gemini', 'openai'], true) ? $dbProvider : $envProvider;

        if (($effectiveProvider === 'openai' || ($effectiveProvider === '' && $envGeminiKey === '' && $envOpenAiKey !== '')) && $envOpenAiKey !== '') {
            return [
                'provider' => 'openai',
                'apiKey' => $envOpenAiKey,
                'model' => $dbModel !== '' ? $dbModel : ($envOpenAiModel ?: 'gpt-4o-mini'),
                'baseUrl' => $envOpenAiUrl,
                'source' => 'env',
            ];
        }

        $geminiKey = $envGeminiKey !== '' ? $envGeminiKey : $envGenericKey;
        if ($effectiveProvider !== 'openai' && $geminiKey !== '' && strlen($geminiKey) >= 16) {
            return [
                'provider' => 'gemini',
                'apiKey' => $geminiKey,
                'model' => $dbModel !== '' ? $dbModel : ($envGeminiModel ?: 'gemini-2.5-flash'),
                'baseUrl' => '',
                'source' => 'env',
            ];
        }

        $fallbackProv = in_array($effectiveProvider, ['gemini', 'openai'], true) ? $effectiveProvider : 'gemini';
        $fallbackModel = $dbModel !== ''
            ? $dbModel
            : ($fallbackProv === 'openai' ? ($envOpenAiModel ?: 'gpt-4o-mini') : ($envGeminiModel ?: 'gemini-2.5-flash'));

        return [
            'provider' => $fallbackProv,
            'apiKey' => '',
            'model' => $fallbackModel,
            'baseUrl' => $fallbackProv === 'openai' ? $envOpenAiUrl : '',
            'source' => 'none',
        ];
    }

    /**
     * Tạo cấu hình LLM động gửi nội bộ sang Python AI Service (chỉ qua kênh X-Internal-Key).
     * Tuyệt đối KHÔNG ghi `api_key` ra log/audit/DB.
     *
     * @param array{provider: string, apiKey: string, model: string, baseUrl: string, source?: string}|null $cfg
     * @return array<string, string>|null
     */
    public static function buildPythonLlmConfig(?array $cfg = null): ?array
    {
        $resolved = $cfg ?? self::resolveLlmConfig();
        $provider = strtolower(trim((string)($resolved['provider'] ?? '')));
        $model = trim((string)($resolved['model'] ?? ''));
        $apiKey = trim((string)($resolved['apiKey'] ?? ''));
        $baseUrl = trim((string)($resolved['baseUrl'] ?? ''));

        if ($apiKey === '') {
            // Chỉ gửi override provider/model nếu QTV đã lưu cấu hình vào system_settings nhưng giữ key ở .env Python
            $hasDbOverride = false;
            try {
                $repo = new AIRepository(DatabaseConnection::getInstance());
                $dbP = $repo->getSystemSettingValue('ai_provider');
                $dbM = $repo->getSystemSettingValue('ai_model');
                $hasDbOverride = (is_string($dbP) && trim($dbP) !== '') || (is_string($dbM) && trim($dbM) !== '');
            } catch (\Throwable) {
            }
            if (!$hasDbOverride) {
                return null;
            }
        }

        $out = [
            'provider' => in_array($provider, ['gemini', 'openai'], true) ? $provider : 'gemini',
        ];
        if ($model !== '') {
            $out['model'] = $model;
        }
        if ($apiKey !== '') {
            $out['api_key'] = $apiKey;
        }
        if ($out['provider'] === 'openai' && $baseUrl !== '') {
            $out['base_url'] = $baseUrl;
        }

        return $out;
    }

    /**
     * Loại bỏ cleartext API key khỏi thông báo lỗi trước khi gửi về client hoặc ghi log.
     */
    private static function redactSecret(?string $text, ?string $secret = null): string
    {
        $out = (string)($text ?? '');
        if ($out === '') {
            return '';
        }
        $cleanSecret = trim((string)($secret ?? ''));
        if ($cleanSecret !== '' && strlen($cleanSecret) >= 8) {
            $out = str_replace([$cleanSecret, rawurlencode($cleanSecret)], '[REDACTED]', $out);
        }
        $out = preg_replace('/([?&]key=)[^&\s"\']+/i', '$1[REDACTED]', $out) ?? $out;
        $out = preg_replace('/(Bearer\s+)[A-Za-z0-9._\-]{12,}/i', '$1[REDACTED]', $out) ?? $out;
        $out = preg_replace('/\b(?:AIza[0-9A-Za-z_\-]{16,}|sk-[A-Za-z0-9_\-]{16,})\b/', '[REDACTED]', $out) ?? $out;
        return $out;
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
            $headers[] = 'X-Internal-Service-Key: ' . $internalKey;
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
     * Calls an internal GET endpoint on the Python AI microservice with `X-Internal-Key`.
     *
     * @return array<string, mixed>|null
     */
    public static function callPythonAiServiceGet(string $path, int $timeoutSeconds = 3): ?array
    {
        $baseUrl = rtrim(trim((string)(Env::get('AI_SERVICE_URL', '') ?? '')), '/');
        if ($baseUrl === '' || !function_exists('curl_init')) {
            return null;
        }
        $internalKey = trim((string)(Env::get('AI_INTERNAL_KEY', '') ?? ''));
        $url = $baseUrl . '/' . ltrim($path, '/');
        $headers = ['Accept: application/json'];
        if ($internalKey !== '') {
            $headers[] = 'X-Internal-Key: ' . $internalKey;
            $headers[] = 'X-Internal-Service-Key: ' . $internalKey;
        }
        $ch = curl_init($url);
        if ($ch === false) {
            return null;
        }
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 1,
            CURLOPT_TIMEOUT => max(1, $timeoutSeconds),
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
     * Đồng bộ xóa RAM cache cục bộ (`_LOCAL_CACHE` & `vector_store`) trên Python AI Service
     * theo đúng danh sách `doc_ids` (`POST /index/cache/clear`).
     * Luôn chạy NGOÀI DB transaction, timeout ngắn (3s), fail-safe tuyệt đối.
     *
     * @param string[] $docIds
     */
    public static function invalidatePythonRagCacheForDocs(array $docIds, int $timeoutSeconds = 3): bool
    {
        $cleanIds = array_values(array_unique(array_filter(
            array_map(static fn($id): string => trim((string)$id), $docIds),
            static fn(string $id): bool => $id !== ''
        )));
        if ($cleanIds === []) {
            return false;
        }

        $baseUrl = rtrim(trim((string)(Env::get('AI_SERVICE_URL', '') ?? '')), '/');
        if ($baseUrl === '') {
            return false;
        }

        $internalKey = trim((string)(Env::get('AI_INTERNAL_KEY', '') ?? ''));
        $headers = ['Accept' => 'application/json'];
        if ($internalKey !== '') {
            $headers['X-Internal-Key'] = $internalKey;
            $headers['X-Internal-Service-Key'] = $internalKey;
        }

        try {
            $resp = Http::connectTimeout(2)
                ->timeout(max(1, $timeoutSeconds))
                ->withHeaders($headers)
                ->post($baseUrl . '/index/cache/clear', [
                    'scope' => 'doc_ids',
                    'doc_ids' => $cleanIds,
                ]);
            return $resp->successful();
        } catch (\Throwable) {
            return false;
        }
    }

    /**
     * @param array<string, mixed> $payload
     */
    public static function analyzeRoadmapSummary(array $payload): ?string
    {
        $cfg = self::resolveLlmConfig();
        if (self::isPythonAiConfigured()) {
            $pyPayload = $payload;
            $llmCfg = self::buildPythonLlmConfig($cfg);
            if ($llmCfg !== null) {
                $pyPayload['llm_config'] = $llmCfg;
            }
            $res = self::callPythonAiService('/chat/roadmap-analyze', $pyPayload, 6);
            if ($res !== null && is_string($res['summary'] ?? null) && trim($res['summary']) !== '') {
                return trim($res['summary']);
            }
        }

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

        $approvedDocsCount = $repo->countApprovedKnowledgeDocs();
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
            'approvedDocumentsCount' => $approvedDocsCount,
            'quota' => $quota,
            'limits' => SystemRepository::getDynamicLimits($pdo),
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
     * Pha 1 (Transaction ngắn): kiểm tra quyền/quota, lưu tin user, tăng quota & đọc ngữ cảnh.
     * Transaction đóng hoàn toàn trước khi trả về, đảm bảo Pha 2 (HTTP/SSE) không giữ kết nối DB.
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function prepareChatTurn(string $accountId, array $body): array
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
        $rawHintLevel = $body['hintLevel'] ?? $body['hint_level'] ?? null;
        $requestedHintLevel = null;
        if ($rawHintLevel !== null && $rawHintLevel !== '') {
            if (!is_numeric($rawHintLevel) || !in_array((int)$rawHintLevel, [1, 2, 3], true)) {
                throw new BadRequestException('Bậc gợi ý Socratic không hợp lệ (chỉ nhận 1, 2 hoặc 3)');
            }
            $requestedHintLevel = (int)$rawHintLevel;
        }

        $startTime = microtime(true);

        $txData = UnitOfWork::withTransaction(static function (PDO $pdo) use (
            $accountId,
            $prompt,
            $sessionId,
            $questionId,
            $subjectId,
            $explicitExamMode,
            $requestedHintLevel,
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
            // Đọc tối đa 6 lượt gần nhất (cả user & assistant) TRƯỚC khi chèn tin nhắn hiện tại để tránh trùng lặp câu hỏi.
            $recentHistory = $repo->getRecentSessionHistory($ensuredSessionId, 6);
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
                    'earlyReturn' => [
                        'sessionId' => $ensuredSessionId,
                        'userMessageId' => $userMessageId,
                        'aiMessageId' => $aiMessageId,
                        'reply' => $safetyReply,
                        'sources' => [],
                        'citations' => [],
                        'externalSources' => [],
                        'sourceTier' => 'internal_rag',
                        'accuracyWarning' => null,
                        'grounded' => false,
                        'isExamMode' => false,
                        'mode' => 'safety_guardrail',
                        'providerConfigured' => self::isGeminiConfigured() || self::checkPythonHealth(),
                        'quota' => $repo->getQuota($accountId),
                    ],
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
                    'earlyReturn' => [
                        'sessionId' => $ensuredSessionId,
                        'userMessageId' => $userMessageId,
                        'aiMessageId' => $aiMessageId,
                        'reply' => $scopeReply,
                        'sources' => [],
                        'citations' => [],
                        'externalSources' => [],
                        'sourceTier' => 'internal_rag',
                        'accuracyWarning' => null,
                        'grounded' => false,
                        'isExamMode' => false,
                        'mode' => 'scope_guardrail',
                        'providerConfigured' => self::isGeminiConfigured() || self::checkPythonHealth(),
                        'quota' => $repo->getQuota($accountId),
                    ],
                ];
            }

            $questionContext = ($questionId !== null && $questionId !== '') ? $repo->getQuestionContext($questionId) : null;
            $hasActiveExam = $questionId !== null && $questionId !== '' && $repo->hasActiveAttemptForQuestion($accountId, $questionId);
            $hasHiddenExam = $questionId !== null && $questionId !== '' && $repo->hasHiddenSolutionExamForQuestion($accountId, $questionId);
            $isExamMode = $explicitExamMode || $hasActiveExam || $hasHiddenExam;
            // Chốt chặn chống gian lận phòng thi / đề ẩn đáp án: bậc gợi ý tối đa cấp 2, không lộ đáp án cuối
            $effectiveHintLevel = ($isExamMode && $requestedHintLevel === 3) ? 2 : $requestedHintLevel;
            $resolvedSubject = $subjectId ?? ($questionContext['ma_mon'] ?? null);
            $resolvedTopic = $questionContext['ma_chu_de'] ?? null;

            return [
                'earlyReturn' => null,
                'sessionId' => $ensuredSessionId,
                'userMessageId' => $userMessageId,
                'recentHistory' => $recentHistory,
                'isVip' => !empty($quotaBefore['isVip']),
                'isExamMode' => $isExamMode,
                'hintLevel' => $effectiveHintLevel,
                'contextHint' => $questionContext ? (string)$questionContext['noi_dung'] : '',
                'resolvedSubject' => $resolvedSubject,
                'resolvedTopic' => $resolvedTopic,
                'resolvedGrade' => $questionContext['khoi_lop'] ?? null,
            ];
        }, [UnitOfWork::LOCK_AI_QUOTA_NAMESPACE, UnitOfWork::hashUuidToInt($accountId)]);

        // Đọc hồ sơ học tập (`tien_do_chu_de`) NGOÀI Tx1 để mọi lỗi đọc fail-safe tuyệt đối không làm abort transaction PostgreSQL.
        $studentProfile = null;
        if (empty($txData['earlyReturn'])) {
            try {
                $profileRepo = new AIRepository(DatabaseConnection::getInstance());
                $studentProfile = $profileRepo->getStudentLearningProfileForAi(
                    $accountId,
                    isset($txData['resolvedSubject']) && is_string($txData['resolvedSubject']) ? $txData['resolvedSubject'] : null,
                    isset($txData['resolvedTopic']) && is_string($txData['resolvedTopic']) ? $txData['resolvedTopic'] : null
                );
            } catch (\Throwable) {
                $studentProfile = null;
            }
        }

        $isVipUser = !empty($txData['isVip']);
        $isExamMode = !empty($txData['isExamMode']);

        return $txData + [
            'accountId' => $accountId,
            'prompt' => $prompt,
            'imageBase64' => $imageBase64,
            'imageMime' => $imageMime,
            'audioBase64' => $audioBase64,
            'audioMime' => $audioMime,
            'startTime' => $startTime,
            'studentProfile' => $studentProfile,
            'userAccessTier' => $isVipUser ? 'vip' : 'free',
            'allowedTiers' => $isVipUser ? ['public', 'free', 'vip'] : ['public', 'free'],
            'effectiveAllowExternal' => $isExamMode ? false : $allowExternal,
        ];
    }

    /**
     * Pha 3a (Transaction ngắn): lưu tin nhắn AI, ghi nhật ký `hoat_dong_hoc_tap` và đọc lại hạn mức.
     *
     * @param array<string, mixed> $prep
     * @param array<string, mixed> $outcome
     * @return array<string, mixed>
     */
    public function finalizeChatTurn(array $prep, array $outcome): array
    {
        $accountId = (string)$prep['accountId'];
        $ensuredSessionId = (string)$prep['sessionId'];
        $userMessageId = (int)$prep['userMessageId'];
        $isExamMode = !empty($prep['isExamMode']);
        $startTime = (float)($prep['startTime'] ?? microtime(true));
        $latencyMs = max(0, (int)round((microtime(true) - $startTime) * 1000));

        $replyText = (string)($outcome['reply'] ?? '');
        $realSources = is_array($outcome['sources'] ?? null) ? $outcome['sources'] : [];
        $citationDetails = is_array($outcome['citations'] ?? null) ? $outcome['citations'] : [];
        $externalSources = is_array($outcome['externalSources'] ?? null) ? $outcome['externalSources'] : [];
        $sourceTier = (string)($outcome['sourceTier'] ?? 'internal_rag');
        $accuracyWarning = isset($outcome['accuracyWarning']) && is_string($outcome['accuracyWarning'])
            ? $outcome['accuracyWarning']
            : null;
        $rewrittenQuery = isset($outcome['rewrittenQuery']) && is_string($outcome['rewrittenQuery'])
            ? $outcome['rewrittenQuery']
            : null;
        $confidenceScore = isset($outcome['confidenceScore']) && is_numeric($outcome['confidenceScore'])
            ? (float)$outcome['confidenceScore']
            : null;
        $grounded = !empty($outcome['grounded']);
        $mode = (string)($outcome['mode'] ?? 'rag_local_demo');
        $llmConfigured = !empty($outcome['llmConfigured']);
        $usage = self::extractUsageMetrics(is_array($outcome['usage'] ?? null) ? $outcome['usage'] : null);
        $totalTokens = $usage['totalTokens'];
        $modelUsed = isset($outcome['modelUsed']) && is_string($outcome['modelUsed']) && trim($outcome['modelUsed']) !== ''
            ? trim($outcome['modelUsed'])
            : null;
        $cacheHit = !empty($outcome['cacheHit']);
        $mediaExtraction = is_array($outcome['mediaExtraction'] ?? null) ? $outcome['mediaExtraction'] : null;
        $personalizationSummary = isset($outcome['personalizationSummary']) && is_string($outcome['personalizationSummary']) && trim($outcome['personalizationSummary']) !== ''
            ? trim($outcome['personalizationSummary'])
            : null;

        $effectiveSubject = $prep['resolvedSubject'] ?? null;
        if (($effectiveSubject === null || $effectiveSubject === '') && !empty($outcome['detectedSubject']) && is_string($outcome['detectedSubject'])) {
            try {
                $effectiveSubject = CourseValidator::optionalSubjectId($outcome['detectedSubject']);
            } catch (\Throwable) {
                $effectiveSubject = null;
            }
        }
        $allowedTiers = is_array($prep['allowedTiers'] ?? null) ? $prep['allowedTiers'] : ['public', 'free'];
        $isIdk = self::detectIsIdk($replyText, $grounded, $sourceTier);

        // Gợi ý bài giảng & chủ đề luyện tập bám DB thật:
        // - TUYỆT ĐỐI ẩn khi `isExamMode === true`
        // - KHÔNG gợi ý bài học ngẫu nhiên khi rơi vào IDK / ngoài phạm vi hoặc safety/scope guardrail
        $recommendations = ['lessons' => [], 'practiceTopics' => []];
        if (
            !$isExamMode
            && !$isIdk
            && !in_array($mode, ['safety_guardrail', 'scope_guardrail'], true)
        ) {
            $candidateTopics = [];
            if (!empty($prep['resolvedTopic']) && is_string($prep['resolvedTopic'])) {
                $candidateTopics[] = trim($prep['resolvedTopic']);
            }
            if (is_array($outcome['detectedTopicIds'] ?? null)) {
                foreach ($outcome['detectedTopicIds'] as $tid) {
                    if (is_string($tid) && trim($tid) !== '') {
                        $candidateTopics[] = trim($tid);
                    }
                }
            }
            foreach ($citationDetails as $cit) {
                if (is_array($cit) && !empty($cit['ma_chu_de']) && is_string($cit['ma_chu_de'])) {
                    $candidateTopics[] = trim($cit['ma_chu_de']);
                }
                if (($effectiveSubject === null || $effectiveSubject === '') && is_array($cit) && !empty($cit['ma_mon']) && is_string($cit['ma_mon'])) {
                    try {
                        $effectiveSubject = CourseValidator::optionalSubjectId($cit['ma_mon']);
                    } catch (\Throwable) {
                    }
                }
            }
            $candidateTopics = array_values(array_unique($candidateTopics));
            $hasRelevantContext = $candidateTopics !== [] || ($effectiveSubject !== null && $effectiveSubject !== '');

            if ($hasRelevantContext) {
                // Bổ sung tối đa 2 chủ đề yếu cùng môn từ hồ sơ học sinh khi câu hỏi đã thuộc môn liên quan
                if ($effectiveSubject !== null && is_array($prep['studentProfile']['weakTopics'] ?? null)) {
                    $addedWeak = 0;
                    foreach ($prep['studentProfile']['weakTopics'] as $wt) {
                        if (
                            is_array($wt)
                            && (($wt['ma_mon'] ?? null) === $effectiveSubject)
                            && !empty($wt['ma_chu_de'])
                            && !in_array((string)$wt['ma_chu_de'], $candidateTopics, true)
                        ) {
                            $candidateTopics[] = (string)$wt['ma_chu_de'];
                            $addedWeak++;
                            if ($addedWeak >= 2) {
                                break;
                            }
                        }
                    }
                }
                try {
                    $recRepo = new AIRepository(DatabaseConnection::getInstance());
                    $recommendations = $recRepo->findGroundedRecommendations(
                        $accountId,
                        $effectiveSubject,
                        $candidateTopics,
                        $allowedTiers
                    );
                } catch (\Throwable) {
                    $recommendations = ['lessons' => [], 'practiceTopics' => []];
                }
            }
        }

        $result = UnitOfWork::withTransaction(static function (PDO $pdo) use (
            $accountId,
            $ensuredSessionId,
            $userMessageId,
            $replyText,
            $realSources,
            $citationDetails,
            $externalSources,
            $sourceTier,
            $accuracyWarning,
            $rewrittenQuery,
            $confidenceScore,
            $grounded,
            $isExamMode,
            $mode,
            $llmConfigured,
            $latencyMs,
            $totalTokens,
            $usage,
            $modelUsed,
            $cacheHit,
            $recommendations,
            $mediaExtraction,
            $personalizationSummary
        ): array {
            $repo = new AIRepository($pdo);
            $aiMessageId = $repo->appendMessage($ensuredSessionId, 'ai', $replyText, $realSources, $latencyMs, $totalTokens);

            $pdo->prepare(
                "INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, ma_phien, thoi_luong_giay)
                 VALUES (:acc, 'hoi_ai', :sid, 0)"
            )->execute([':acc' => $accountId, ':sid' => $ensuredSessionId]);

            $payload = [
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
                'latencyMs' => $latencyMs,
                'cacheHit' => $cacheHit,
                'recommendations' => $recommendations,
                'personalizationApplied' => $personalizationSummary !== null,
                'personalizationSummary' => $personalizationSummary,
            ];
            if ($mediaExtraction !== null) {
                $payload['mediaExtraction'] = $mediaExtraction;
            }
            if ($modelUsed !== null) {
                $payload['modelUsed'] = $modelUsed;
            }
            if ($totalTokens !== null) {
                $payload['usage'] = [
                    'promptTokens' => $usage['promptTokens'],
                    'completionTokens' => $usage['completionTokens'],
                    'totalTokens' => $totalTokens,
                ];
            }
            return $payload;
        });

        // Ghi `rag_query_logs` HOÀN TOÀN NGOÀI DB transaction chính và bọc fail-safe để lỗi log tuyệt đối không làm hỏng câu trả lời học sinh.
        $prepForLog = $prep;
        if (($prepForLog['resolvedSubject'] ?? null) === null && $effectiveSubject !== null) {
            $prepForLog['resolvedSubject'] = $effectiveSubject;
        }
        $this->recordRagQueryLogSafely($prepForLog, $outcome, (int)$result['aiMessageId'], $latencyMs);

        return $result;
    }

    /**
     * Chuẩn hóa usage token từ Python (`prompt_tokens`/`completion_tokens`/`total_tokens`),
     * OpenAI (`usage`) hoặc Gemini Native (`usageMetadata`).
     *
     * @param array<string, mixed>|null $rawUsage
     * @return array{promptTokens: ?int, completionTokens: ?int, totalTokens: ?int}
     */
    private static function extractUsageMetrics(?array $rawUsage): array
    {
        if ($rawUsage === null || $rawUsage === []) {
            return ['promptTokens' => null, 'completionTokens' => null, 'totalTokens' => null];
        }

        $parseInt = static function (mixed $v): ?int {
            if ($v === null || is_bool($v) || !is_numeric($v)) {
                return null;
            }
            $n = (int)$v;
            return $n >= 0 ? $n : null;
        };

        $prompt = $parseInt($rawUsage['prompt_tokens'] ?? $rawUsage['promptTokens'] ?? $rawUsage['input_tokens'] ?? $rawUsage['promptTokenCount'] ?? null);
        $completion = $parseInt($rawUsage['completion_tokens'] ?? $rawUsage['completionTokens'] ?? $rawUsage['output_tokens'] ?? $rawUsage['candidatesTokenCount'] ?? null);
        $thoughts = $parseInt($rawUsage['thoughtsTokenCount'] ?? null);
        $total = $parseInt($rawUsage['total_tokens'] ?? $rawUsage['totalTokens'] ?? $rawUsage['totalTokenCount'] ?? null);

        if ($prompt === null && $completion === null && $total === null) {
            return ['promptTokens' => null, 'completionTokens' => null, 'totalTokens' => null];
        }

        $p = $prompt ?? 0;
        if ($completion !== null) {
            $c = $completion + ($thoughts ?? 0);
        } elseif ($total !== null && $total >= $p) {
            $c = $total - $p;
        } else {
            $c = $thoughts ?? 0;
        }
        $t = $total ?? ($p + $c);
        if ($t < $p + $c) {
            $t = $p + $c;
        }

        return [
            'promptTokens' => $p,
            'completionTokens' => $c,
            'totalTokens' => $t,
        ];
    }

    private static function detectIsIdk(string $replyText, bool $grounded, string $sourceTier): bool
    {
        if ($grounded || $sourceTier !== 'internal_rag') {
            return false;
        }
        $lower = mb_strtolower(trim($replyText), 'UTF-8');
        if ($lower === '') {
            return true;
        }
        return str_contains($lower, 'chưa tìm thấy nội dung này')
            || str_contains($lower, 'chưa có tài liệu đã phê duyệt')
            || str_contains($lower, 'không tìm thấy thông tin phù hợp');
    }

    /**
     * Fail-safe persistence cho bảng `rag_query_logs`.
     * Hỗ trợ chế độ bất đồng bộ qua `RecordRagQueryLogJob` khi `RAG_LOG_ASYNC=true`.
     *
     * @param array<string, mixed> $prep
     * @param array<string, mixed> $outcome
     */
    private function recordRagQueryLogSafely(array $prep, array $outcome, int $aiMessageId, int $latencyMs): void
    {
        try {
            $citations = is_array($outcome['citations'] ?? null) ? $outcome['citations'] : [];
            $docIds = [];
            $topScores = [];
            if (is_array($outcome['topScores'] ?? null)) {
                foreach ($outcome['topScores'] as $s) {
                    if (is_numeric($s)) {
                        $topScores[] = round((float)$s, 4);
                    }
                }
            }
            foreach ($citations as $cit) {
                if (!is_array($cit)) {
                    continue;
                }
                $did = trim((string)($cit['ma_tai_lieu'] ?? ''));
                if ($did !== '' && !in_array($did, $docIds, true)) {
                    $docIds[] = $did;
                }
                if ($topScores === [] && isset($cit['diem']) && is_numeric($cit['diem'])) {
                    $topScores[] = round((float)$cit['diem'], 4);
                }
            }

            $usage = self::extractUsageMetrics(is_array($outcome['usage'] ?? null) ? $outcome['usage'] : null);
            $sourceTier = (string)($outcome['sourceTier'] ?? 'internal_rag');
            $grounded = !empty($outcome['grounded']);
            $replyText = (string)($outcome['reply'] ?? '');
            $breakdown = is_array($outcome['latencyBreakdown'] ?? null) ? $outcome['latencyBreakdown'] : [];
            if (!isset($breakdown['total_ms'])) {
                $breakdown['total_ms'] = $latencyMs;
            }

            $entry = [
                'ma_phien' => (string)($prep['sessionId'] ?? ''),
                'ma_tin_nhan_user' => isset($prep['userMessageId']) ? (int)$prep['userMessageId'] : null,
                'ma_tin_nhan_ai' => $aiMessageId,
                'ma_tai_khoan' => (string)($prep['accountId'] ?? ''),
                'query' => (string)($prep['prompt'] ?? ''),
                'rewritten_query' => isset($outcome['rewrittenQuery']) && is_string($outcome['rewrittenQuery'])
                    ? $outcome['rewrittenQuery']
                    : null,
                'ma_mon' => $prep['resolvedSubject'] ?? null,
                'ma_chu_de' => $prep['resolvedTopic'] ?? null,
                'access_tier' => (string)($prep['userAccessTier'] ?? 'free'),
                'is_exam_mode' => !empty($prep['isExamMode']),
                'top_scores' => array_slice($topScores, 0, 5),
                'retrieved_doc_ids' => $docIds,
                'source_tier' => $sourceTier,
                'grounded' => $grounded,
                'is_idk' => self::detectIsIdk($replyText, $grounded, $sourceTier),
                'cache_hit' => !empty($outcome['cacheHit']),
                'mode' => (string)($outcome['mode'] ?? 'live_python_rag'),
                'model_used' => isset($outcome['modelUsed']) && is_string($outcome['modelUsed'])
                    ? $outcome['modelUsed']
                    : null,
                'prompt_tokens' => $usage['promptTokens'],
                'completion_tokens' => $usage['completionTokens'],
                'total_tokens' => $usage['totalTokens'],
                'latency_ms' => $latencyMs,
                'latency_breakdown' => $breakdown,
            ];

            if ($this->ragLogWriter !== null) {
                ($this->ragLogWriter)($entry);
                return;
            }

            $asyncEnabled = in_array(
                strtolower(trim((string)(Env::get('RAG_LOG_ASYNC', 'false') ?? 'false'))),
                ['1', 'true', 'yes', 'on'],
                true
            );
            $queueConn = strtolower(trim((string)config('queue.default', 'sync')));
            $queueFaked = Queue::getFacadeRoot() instanceof QueueFake;
            if ($asyncEnabled && ($queueFaked || $queueConn !== 'sync')) {
                RecordRagQueryLogJob::dispatch($entry);
                return;
            }

            (new AIRepository(DatabaseConnection::getInstance()))->insertRagQueryLog($entry);
        } catch (\Throwable $e) {
            Log::warning('Fail-safe rag_query_logs write skipped due to error.', [
                'aiMessageId' => $aiMessageId,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Pha 3b: Hoàn lại 1 lượt quota khi Pha 2 gặp lỗi trước lúc hoàn tất.
     */
    public function refundChatTurn(string $accountId): void
    {
        try {
            (new AIRepository(DatabaseConnection::getInstance()))->decrementDailyUsage($accountId);
        } catch (\Throwable) {
        }
    }

    /**
     * Tích lũy các chunk SSE thô từ curl/socket, chỉ tách và parse các frame hoàn chỉnh (`\n\n` / `\r\n\r\n`).
     * Bảo toàn nguyên vẹn chuỗi UTF-8 tiếng Việt và JSON bị cắt ngang giữa các gói TCP.
     *
     * @param callable(string, string): void $onFrame
     */
    public static function consumeSseBuffer(string &$buffer, bool $flushRemaining, callable $onFrame): void
    {
        $buffer = str_replace("\r\n", "\n", $buffer);
        while (($pos = strpos($buffer, "\n\n")) !== false) {
            $rawFrame = substr($buffer, 0, $pos);
            $buffer = substr($buffer, $pos + 2);
            self::dispatchRawSseFrame($rawFrame, $onFrame);
        }
        if ($flushRemaining && trim($buffer) !== '') {
            $rawFrame = $buffer;
            $buffer = '';
            self::dispatchRawSseFrame($rawFrame, $onFrame);
        }
    }

    /**
     * @param callable(string, string): void $onFrame
     */
    private static function dispatchRawSseFrame(string $rawFrame, callable $onFrame): void
    {
        $eventName = 'message';
        $dataLines = [];
        foreach (explode("\n", $rawFrame) as $line) {
            if ($line === '' || str_starts_with($line, ':')) {
                continue;
            }
            if (str_starts_with($line, 'event:')) {
                $eventName = trim(substr($line, 6));
                if ($eventName === '') {
                    $eventName = 'message';
                }
            } elseif (str_starts_with($line, 'data:')) {
                $val = substr($line, 5);
                $dataLines[] = str_starts_with($val, ' ') ? substr($val, 1) : $val;
            }
        }
        if ($dataLines === []) {
            return;
        }
        $onFrame($eventName, implode("\n", $dataLines));
    }

    /**
     * @param array<int, array<string, mixed>> $citations
     * @return string[]
     */
    private static function buildSourceLabelsFromCitations(array $citations): array
    {
        $labels = [];
        foreach ($citations as $cit) {
            if (!is_array($cit)) {
                continue;
            }
            $title = trim((string)($cit['ten_tai_lieu'] ?? $cit['ma_tai_lieu'] ?? ''));
            $heading = trim((string)($cit['section_heading'] ?? ''));
            $pageStart = isset($cit['page_start']) && is_numeric($cit['page_start']) ? (int)$cit['page_start'] : null;
            $pageEnd = isset($cit['page_end']) && is_numeric($cit['page_end']) ? (int)$cit['page_end'] : null;
            $metaParts = [];
            if ($heading !== '') {
                $metaParts[] = $heading;
            }
            if ($pageStart !== null && $pageStart >= 1) {
                $metaParts[] = ($pageEnd !== null && $pageEnd > $pageStart)
                    ? "Trang {$pageStart}–{$pageEnd}"
                    : "Trang {$pageStart}";
            }
            $chunkOrder = isset($cit['thu_tu_doan']) && $cit['thu_tu_doan'] !== null
                ? (' (Đoạn #' . ((int)$cit['thu_tu_doan'] + 1) . ')')
                : '';
            $label = $title . (count($metaParts) > 0 ? (' · ' . implode(' · ', $metaParts)) : '') . $chunkOrder;
            if ($title !== '' && !in_array($label, $labels, true)) {
                $labels[] = $label;
            }
        }
        return $labels;
    }

    /**
     * @param array<int, array<string, mixed>> $docs
     * @return array{sources: string[], citations: array<int, array<string, mixed>>}
     */
    private static function buildCitationsFromFallbackDocs(array $docs): array
    {
        $realSources = [];
        $citationDetails = [];
        foreach ($docs as $d) {
            $title = trim((string)($d['ten_tai_lieu'] ?? ''));
            $heading = trim((string)($d['section_heading'] ?? ''));
            $pageStart = isset($d['page_start']) && is_numeric($d['page_start']) ? (int)$d['page_start'] : null;
            $pageEnd = isset($d['page_end']) && is_numeric($d['page_end']) ? (int)$d['page_end'] : null;

            $metaParts = [];
            if ($heading !== '') {
                $metaParts[] = $heading;
            }
            if ($pageStart !== null && $pageStart >= 1) {
                $metaParts[] = ($pageEnd !== null && $pageEnd > $pageStart)
                    ? "Trang {$pageStart}–{$pageEnd}"
                    : "Trang {$pageStart}";
            }
            $srcLabel = $title . (count($metaParts) > 0 ? (' · ' . implode(' · ', $metaParts)) : '');
            if (isset($d['thu_tu_doan']) && $d['thu_tu_doan'] !== null) {
                $srcLabel .= ' (Đoạn #' . ((int)$d['thu_tu_doan'] + 1) . ')';
            } elseif (!empty($d['nguon'])) {
                $srcLabel .= ' (' . trim((string)$d['nguon']) . ')';
            }
            if ($srcLabel !== '' && !in_array($srcLabel, $realSources, true)) {
                $realSources[] = $srcLabel;
            }
            $citationDetails[] = [
                'ma_tai_lieu' => (string)($d['ma_tai_lieu'] ?? ''),
                'ten_tai_lieu' => $title,
                'thu_tu_doan' => isset($d['thu_tu_doan']) && $d['thu_tu_doan'] !== null ? (int)$d['thu_tu_doan'] : null,
                'page_start' => $pageStart,
                'page_end' => $pageEnd,
                'section_heading' => $heading !== '' ? $heading : null,
                'trich_doan' => mb_substr(trim((string)($d['noi_dung'] ?? '')), 0, 240, 'UTF-8'),
            ];
        }
        return ['sources' => $realSources, 'citations' => $citationDetails];
    }

    /**
     * Chuẩn hóa payload `media_extraction` từ Python sang camelCase cho API & UI.
     *
     * @param mixed $raw
     * @return array<string, mixed>|null
     */
    private static function normalizeMediaExtraction(mixed $raw): ?array
    {
        if (!is_array($raw)) {
            return null;
        }
        $extractedText = trim((string)($raw['extracted_text'] ?? $raw['extractedText'] ?? ''));
        $visualContext = trim((string)($raw['visual_context'] ?? $raw['visualContext'] ?? ''));
        $detectedSubject = $raw['detected_subject'] ?? $raw['detectedSubject'] ?? null;
        $rawKws = $raw['topic_keywords'] ?? $raw['topicKeywords'] ?? [];
        $keywords = is_array($rawKws)
            ? array_values(array_filter(array_map(static fn($k): string => trim((string)$k), $rawKws), static fn(string $s): bool => $s !== ''))
            : [];

        if ($extractedText === '' && $visualContext === '' && $detectedSubject === null && $keywords === []) {
            return null;
        }

        return [
            'extractedText' => $extractedText,
            'visualContext' => $visualContext,
            'detectedSubject' => is_string($detectedSubject) && trim($detectedSubject) !== '' ? trim($detectedSubject) : null,
            'topicKeywords' => array_slice($keywords, 0, 5),
            'needsVisualReasoning' => !empty($raw['needs_visual_reasoning'] ?? $raw['needsVisualReasoning'] ?? false),
            'isEnglishSpeaking' => !empty($raw['is_english_speaking'] ?? $raw['isEnglishSpeaking'] ?? false),
        ];
    }

    /**
     * Xây chỉ dẫn sư phạm thích ứng gọn cho nhánh PHP Direct LLM Fallback khi Python service tạm tắt.
     *
     * @param array<string, mixed>|null $studentProfile
     * @return array{instruction: string, summary: ?string}
     */
    private static function buildPhpAdaptiveInstruction(
        ?array $studentProfile,
        ?string $subjectId,
        ?string $topicId,
        bool $isExamMode
    ): array {
        if (!is_array($studentProfile) || $studentProfile === []) {
            return ['instruction' => '', 'summary' => null];
        }
        $candidates = [];
        if (is_array($studentProfile['focusTopic'] ?? null)) {
            $candidates[] = $studentProfile['focusTopic'];
        }
        foreach (['weakTopics', 'strongTopics'] as $k) {
            if (is_array($studentProfile[$k] ?? null)) {
                foreach ($studentProfile[$k] as $item) {
                    if (is_array($item)) {
                        $candidates[] = $item;
                    }
                }
            }
        }
        $chosen = null;
        if ($topicId !== null && $topicId !== '') {
            foreach ($candidates as $c) {
                if (($c['ma_chu_de'] ?? null) === $topicId) {
                    $chosen = $c;
                    break;
                }
            }
        }
        if ($chosen === null && $subjectId !== null && $subjectId !== '') {
            foreach ($candidates as $c) {
                if (($c['ma_mon'] ?? null) === $subjectId) {
                    $chosen = $c;
                    break;
                }
            }
        }
        if ($chosen === null) {
            return ['instruction' => '', 'summary' => null];
        }
        $capDo = (string)($chosen['cap_do'] ?? 'chua_du_du_lieu');
        $ratio = isset($chosen['muc_thanh_thao']) && is_numeric($chosen['muc_thanh_thao']) ? (float)$chosen['muc_thanh_thao'] : null;
        $pctStr = $ratio !== null ? (' (' . (int)round($ratio * 100) . '%)') : '';
        $name = (string)($chosen['ten_chu_de'] ?? $chosen['ma_chu_de'] ?? 'chủ đề liên quan');
        $examNote = $isExamMode ? ' (Chế độ phòng thi: chỉ gợi ý phương pháp, tuyệt đối không đưa đáp án cuối.)' : '';

        if ($capDo === 'yeu' || ($ratio !== null && $ratio < 0.50 && $capDo !== 'chua_du_du_lieu')) {
            return [
                'instruction' => "\nCÁ NHÂN HÓA SƯ PHẠM: Học sinh đang yếu chủ đề \"{$name}\"{$pctStr}. Hãy giảng chậm từng bước, nhắc công thức nền tảng và lưu ý lỗi sai thường gặp.{$examNote}",
                'summary' => "Bồi dưỡng chủ đề yếu: {$name}{$pctStr}",
            ];
        }
        if ($capDo === 'trung_binh') {
            return [
                'instruction' => "\nCÁ NHÂN HÓA SƯ PHẠM: Học sinh ở mức trung bình chủ đề \"{$name}\"{$pctStr}. Giải thích rõ bản chất biến đổi và điểm dễ nhầm.{$examNote}",
                'summary' => "Củng cố chủ đề: {$name}{$pctStr}",
            ];
        }
        if (in_array($capDo, ['kha', 'tot'], true)) {
            return [
                'instruction' => "\nCÁ NHÂN HÓA SƯ PHẠM: Học sinh đã nắm vững chủ đề \"{$name}\"{$pctStr}. Trình bày súc tích, nhấn mạnh mẹo giải nhanh & bẫy Vận dụng.{$examNote}",
                'summary' => "Cô đọng cho chủ đề đã vững: {$name}{$pctStr}",
            ];
        }
        return ['instruction' => '', 'summary' => null];
    }

    /**
     * Xây chỉ thị sư phạm Socratic 3 bậc cho nhánh PHP Direct LLM Fallback.
     */
    private static function buildPhpSocraticHintInstruction(?int $hintLevel, bool $isExamMode): string
    {
        if (!in_array($hintLevel, [1, 2, 3], true)) {
            return '';
        }
        $effective = ($isExamMode && $hintLevel === 3) ? 2 : $hintLevel;
        if ($effective === 1) {
            return "\nTHANG GỢI Ý SOCRATIC BƯỚC 1: Chỉ nhắc công thức, định lý, khái niệm SGK liên quan; TUYỆT ĐỐI KHÔNG giải tiếp và KHÔNG lộ đáp án.";
        }
        if ($effective === 2) {
            return "\nTHANG GỢI Ý SOCRATIC BƯỚC 2: Chỉ gợi ý cách phân tích dữ kiện và bước biến đổi đầu tiên để học sinh tự làm tiếp; KHÔNG tính đáp số cuối.";
        }
        return "\nTHANG GỢI Ý SOCRATIC BƯỚC 3: Chỉ rõ lỗi sai thường gặp, giải chi tiết từng bước bằng LaTeX và đưa mẹo kiểm tra nhanh.";
    }

    /**
     * @param array<string, mixed> $prep
     * @param array{provider: string, apiKey: string, model: string, baseUrl: string, source?: string}|null $cfg
     * @return array<string, mixed>
     */
    private static function buildPythonChatPayload(array $prep, ?array $cfg = null): array
    {
        $pyPayload = [
            'question' => (string)$prep['prompt'],
            'history' => is_array($prep['recentHistory'] ?? null) ? $prep['recentHistory'] : [],
            'top_k' => 3,
            'ma_mon' => $prep['resolvedSubject'] ?? null,
            'ma_chu_de' => $prep['resolvedTopic'] ?? null,
            'khoi_lop' => $prep['resolvedGrade'] ?? null,
            'context_hint' => (string)($prep['contextHint'] ?? ''),
            'is_exam_mode' => !empty($prep['isExamMode']),
            'allow_external' => !empty($prep['effectiveAllowExternal']),
            'access_tier' => (string)($prep['userAccessTier'] ?? 'free'),
        ];
        if (isset($prep['hintLevel']) && in_array((int)$prep['hintLevel'], [1, 2, 3], true)) {
            $pyPayload['hint_level'] = (int)$prep['hintLevel'];
        }
        if (!empty($prep['studentProfile']) && is_array($prep['studentProfile'])) {
            $pyPayload['student_profile'] = $prep['studentProfile'];
        }
        if (!empty($prep['imageBase64'])) {
            $pyPayload['image_base64'] = (string)$prep['imageBase64'];
            $pyPayload['image_mime'] = (string)($prep['imageMime'] ?: 'image/jpeg');
        }
        if (!empty($prep['audioBase64'])) {
            $pyPayload['audio_base64'] = (string)$prep['audioBase64'];
            $pyPayload['audio_mime'] = (string)($prep['audioMime'] ?: 'audio/webm');
        }
        $llmCfg = self::buildPythonLlmConfig($cfg);
        if ($llmCfg !== null) {
            $pyPayload['llm_config'] = $llmCfg;
        }
        return $pyPayload;
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function chat(string $accountId, array $body): array
    {
        $prep = $this->prepareChatTurn($accountId, $body);
        if (is_array($prep['earlyReturn'] ?? null)) {
            return $prep['earlyReturn'];
        }

        $prompt = (string)$prep['prompt'];
        $recentHistory = is_array($prep['recentHistory'] ?? null) ? $prep['recentHistory'] : [];
        $allowedTiers = is_array($prep['allowedTiers'] ?? null) ? $prep['allowedTiers'] : ['public', 'free'];
        $isExamMode = !empty($prep['isExamMode']);
        $contextHint = (string)($prep['contextHint'] ?? '');
        $resolvedSubject = $prep['resolvedSubject'] ?? null;

        // Pha 2 (NGOÀI DB Transaction): gọi Python AI Service / LLM API để không giữ kết nối PostgreSQL suốt 5-25s.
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
        $usage = null;
        $modelUsed = null;
        $cacheHit = false;
        $topScores = [];
        $latencyBreakdown = [];
        $mediaExtraction = null;
        $detectedSubject = null;
        $detectedTopicIds = [];
        $personalizationSummary = null;
        $studentProfile = is_array($prep['studentProfile'] ?? null) ? $prep['studentProfile'] : null;
        $resolvedTopic = isset($prep['resolvedTopic']) && is_string($prep['resolvedTopic']) ? $prep['resolvedTopic'] : null;

        try {
            // 1. Primary path: Python AI Microservice (`/chat` hỗ trợ RAG + đa phương thức ảnh/âm thanh + nguồn ngoài 3 tầng)
            if (self::isPythonAiConfigured()) {
                $pyRes = self::callPythonAiService('/chat', self::buildPythonChatPayload($prep, $cfg));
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
                        $realSources = self::buildSourceLabelsFromCitations($citationDetails);
                    }
                    if (is_array($pyRes['usage'] ?? null)) {
                        $usage = $pyRes['usage'];
                    }
                    if (isset($pyRes['model_used']) && is_string($pyRes['model_used'])) {
                        $modelUsed = $pyRes['model_used'];
                    }
                    $cacheHit = !empty($pyRes['cache_hit']);
                    if (is_array($pyRes['top_scores'] ?? null)) {
                        $topScores = $pyRes['top_scores'];
                    }
                    if (is_array($pyRes['latency_breakdown'] ?? null)) {
                        $latencyBreakdown = $pyRes['latency_breakdown'];
                    }
                    $mediaExtraction = self::normalizeMediaExtraction($pyRes['media_extraction'] ?? null);
                    if (isset($pyRes['detected_subject']) && is_string($pyRes['detected_subject'])) {
                        $detectedSubject = $pyRes['detected_subject'];
                    }
                    if (is_array($pyRes['detected_topic_ids'] ?? null)) {
                        $detectedTopicIds = $pyRes['detected_topic_ids'];
                    }
                    if (isset($pyRes['personalization_summary']) && is_string($pyRes['personalization_summary'])) {
                        $personalizationSummary = $pyRes['personalization_summary'];
                    }
                }
            }

            // 2. Secondary path: Direct Gemini / OpenAI REST API with multi-turn history & PostgreSQL FTS RAG
            if ($replyText === '') {
                $tRet0 = microtime(true);
                $readRepo = new AIRepository(DatabaseConnection::getInstance());
                $docs = $readRepo->retrieveApprovedKnowledgeDocs($prompt, $resolvedSubject, 4, $allowedTiers);
                $retrieveMs = (int)round((microtime(true) - $tRet0) * 1000);
                $built = self::buildCitationsFromFallbackDocs($docs);
                $realSources = $built['sources'];
                $citationDetails = $built['citations'];

                $llmMs = 0;
                if ($llmConfigured) {
                    $adaptivePhp = self::buildPhpAdaptiveInstruction($studentProfile, $resolvedSubject, $resolvedTopic, $isExamMode);
                    $hintLevel = isset($prep['hintLevel']) && is_numeric($prep['hintLevel']) ? (int)$prep['hintLevel'] : null;
                    $socraticHintInstr = self::buildPhpSocraticHintInstruction($hintLevel, $isExamMode);
                    $combinedAdaptive = trim($adaptivePhp['instruction'] . $socraticHintInstr);
                    $tLlm0 = microtime(true);
                    $llmDetailed = $this->callLlmWithRagContextDetailed(
                        $cfg,
                        $prompt,
                        $docs,
                        $recentHistory,
                        $contextHint,
                        $isExamMode,
                        $combinedAdaptive,
                        is_string($prep['imageBase64'] ?? null) ? $prep['imageBase64'] : null,
                        is_string($prep['imageMime'] ?? null) ? $prep['imageMime'] : null,
                        is_string($prep['audioBase64'] ?? null) ? $prep['audioBase64'] : null,
                        is_string($prep['audioMime'] ?? null) ? $prep['audioMime'] : null
                    );
                    $llmMs = (int)round((microtime(true) - $tLlm0) * 1000);
                    if ($llmDetailed !== null && is_string($llmDetailed['text'] ?? null) && trim($llmDetailed['text']) !== '') {
                        $replyText = trim($llmDetailed['text']);
                        $mode = 'live_gemini_rag';
                        $grounded = count($docs) > 0;
                        $usage = is_array($llmDetailed['usage'] ?? null) ? $llmDetailed['usage'] : null;
                        $modelUsed = is_string($llmDetailed['model'] ?? null) ? $llmDetailed['model'] : $cfg['model'];
                        $personalizationSummary = $adaptivePhp['summary'];
                    }
                }

                if ($replyText === '') {
                    $replyText = $this->buildKnowledgeBaseResponse($prompt, $docs);
                    $grounded = count($docs) > 0;
                }
                $latencyBreakdown = [
                    'rewrite_ms' => 0,
                    'extract_ms' => 0,
                    'retrieve_ms' => $retrieveMs,
                    'rerank_ms' => 0,
                    'llm_ms' => $llmMs,
                ];
            }
        } catch (\Throwable $e) {
            $this->refundChatTurn($accountId);
            throw $e;
        }

        // Pha 3 (Transaction ngắn): lưu tin nhắn AI, ghi nhật ký hoạt động học tập và đọc lại hạn mức.
        return $this->finalizeChatTurn($prep, [
            'reply' => $replyText,
            'sources' => $realSources,
            'citations' => $citationDetails,
            'externalSources' => $externalSources,
            'sourceTier' => $sourceTier,
            'accuracyWarning' => $accuracyWarning,
            'rewrittenQuery' => $rewrittenQuery,
            'confidenceScore' => $confidenceScore,
            'grounded' => $grounded,
            'mode' => $mode,
            'llmConfigured' => $llmConfigured,
            'usage' => $usage,
            'modelUsed' => $modelUsed,
            'cacheHit' => $cacheHit,
            'topScores' => $topScores,
            'latencyBreakdown' => $latencyBreakdown,
            'mediaExtraction' => $mediaExtraction,
            'detectedSubject' => $detectedSubject,
            'detectedTopicIds' => $detectedTopicIds,
            'personalizationSummary' => $personalizationSummary,
        ]);
    }

    /**
     * Pha 2 + Pha 3 cho True End-to-End SSE Streaming (`POST /api/ai/chat/stream`).
     * Chạy HOÀN TOÀN NGOÀI DB transaction trong suốt quá trình stream; chỉ mở Tx2 ngắn tại `finalizeChatTurn()`,
     * và đảm bảo hoàn quota (`refundChatTurn`) tối đa 1 lần duy nhất nếu lỗi trước lúc hoàn tất.
     *
     * @param array<string, mixed> $prep Kết quả từ `prepareChatTurn()` (Tx1 đã commit)
     * @param callable(string, array<string, mixed>): void $emit Hàm ghi 1 SSE frame (`event` + JSON `data`) và flush
     */
    public function streamChatTurn(array $prep, callable $emit): void
    {
        if (is_array($prep['earlyReturn'] ?? null)) {
            $early = $prep['earlyReturn'];
            $emit('citations', [
                'sources' => [],
                'citations' => [],
                'externalSources' => [],
                'sourceTier' => 'internal_rag',
                'accuracyWarning' => null,
                'confidenceScore' => null,
                'grounded' => false,
                'isExamMode' => false,
            ]);
            $earlyReply = (string)($early['reply'] ?? '');
            if ($earlyReply !== '') {
                $emit('delta', ['text' => $earlyReply]);
            }
            $emit('done', $early);
            return;
        }

        $accountId = (string)$prep['accountId'];
        $prompt = (string)$prep['prompt'];
        $recentHistory = is_array($prep['recentHistory'] ?? null) ? $prep['recentHistory'] : [];
        $allowedTiers = is_array($prep['allowedTiers'] ?? null) ? $prep['allowedTiers'] : ['public', 'free'];
        $isExamMode = !empty($prep['isExamMode']);
        $contextHint = (string)($prep['contextHint'] ?? '');
        $resolvedSubject = $prep['resolvedSubject'] ?? null;

        $quotaRefunded = false;
        $finalized = false;
        $refundOnce = function () use (&$quotaRefunded, &$finalized, $accountId): void {
            if ($quotaRefunded || $finalized) {
                return;
            }
            $quotaRefunded = true;
            $this->refundChatTurn($accountId);
        };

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
        $fullReply = '';
        $emittedAnyToClient = false;
        $usage = null;
        $modelUsed = null;
        $cacheHit = false;
        $topScores = [];
        $latencyBreakdown = [];
        $mediaExtraction = null;
        $detectedSubject = null;
        $detectedTopicIds = [];
        $personalizationSummary = null;
        $studentProfile = is_array($prep['studentProfile'] ?? null) ? $prep['studentProfile'] : null;
        $resolvedTopic = isset($prep['resolvedTopic']) && is_string($prep['resolvedTopic']) ? $prep['resolvedTopic'] : null;

        try {
            $handledByPython = false;

            // 1. Primary path: Proxy SSE thật từ Python AI Service `POST /chat/stream`
            if (self::isPythonAiConfigured() || $this->pythonStreamTransport !== null) {
                $upstreamError = null;
                $receivedPythonDone = false;

                $onPythonFrame = function (string $eventName, string $rawData) use (
                    &$realSources,
                    &$citationDetails,
                    &$externalSources,
                    &$sourceTier,
                    &$accuracyWarning,
                    &$rewrittenQuery,
                    &$confidenceScore,
                    &$grounded,
                    &$mode,
                    &$fullReply,
                    &$emittedAnyToClient,
                    &$upstreamError,
                    &$receivedPythonDone,
                    &$usage,
                    &$modelUsed,
                    &$cacheHit,
                    &$topScores,
                    &$latencyBreakdown,
                    &$mediaExtraction,
                    &$detectedSubject,
                    &$detectedTopicIds,
                    &$personalizationSummary,
                    $isExamMode,
                    $emit
                ): void {
                    $decoded = json_decode($rawData, true);
                    if (!is_array($decoded)) {
                        return;
                    }

                    if ($eventName === 'citations') {
                        $citationDetails = is_array($decoded['citations'] ?? null) ? $decoded['citations'] : [];
                        $realSources = self::buildSourceLabelsFromCitations($citationDetails);
                        $externalSources = is_array($decoded['external_sources'] ?? null) ? $decoded['external_sources'] : [];
                        $sourceTier = isset($decoded['source_tier']) ? (string)$decoded['source_tier'] : 'internal_rag';
                        $accuracyWarning = isset($decoded['accuracy_warning']) && is_string($decoded['accuracy_warning'])
                            ? $decoded['accuracy_warning']
                            : null;
                        $confidenceScore = isset($decoded['confidence_score']) && is_numeric($decoded['confidence_score'])
                            ? (float)$decoded['confidence_score']
                            : null;
                        $grounded = !empty($decoded['grounded']);
                        $emittedAnyToClient = true;

                        $emit('citations', [
                            'sources' => $realSources,
                            'citations' => $citationDetails,
                            'externalSources' => $externalSources,
                            'sourceTier' => $sourceTier,
                            'accuracyWarning' => $accuracyWarning,
                            'confidenceScore' => $confidenceScore,
                            'grounded' => $grounded,
                            'isExamMode' => $isExamMode,
                        ]);
                        return;
                    }

                    if ($eventName === 'delta' || $eventName === 'token') {
                        $text = isset($decoded['text']) && is_string($decoded['text']) ? $decoded['text'] : '';
                        if ($text !== '') {
                            $fullReply .= $text;
                            $emittedAnyToClient = true;
                            $emit('delta', ['text' => $text]);
                        }
                        return;
                    }

                    if ($eventName === 'done') {
                        $receivedPythonDone = true;
                        $mode = 'live_python_rag';
                        if (isset($decoded['answer']) && is_string($decoded['answer']) && trim($decoded['answer']) !== '') {
                            $fullReply = trim($decoded['answer']);
                        }
                        if (is_array($decoded['citations'] ?? null)) {
                            $citationDetails = $decoded['citations'];
                            $realSources = self::buildSourceLabelsFromCitations($citationDetails);
                        }
                        if (is_array($decoded['external_sources'] ?? null)) {
                            $externalSources = $decoded['external_sources'];
                        }
                        if (isset($decoded['source_tier']) && is_string($decoded['source_tier'])) {
                            $sourceTier = $decoded['source_tier'];
                        }
                        if (array_key_exists('accuracy_warning', $decoded)) {
                            $accuracyWarning = is_string($decoded['accuracy_warning']) ? $decoded['accuracy_warning'] : null;
                        }
                        if (isset($decoded['rewritten_query']) && is_string($decoded['rewritten_query'])) {
                            $rewrittenQuery = $decoded['rewritten_query'];
                        }
                        if (isset($decoded['confidence_score']) && is_numeric($decoded['confidence_score'])) {
                            $confidenceScore = (float)$decoded['confidence_score'];
                        }
                        if (array_key_exists('grounded', $decoded)) {
                            $grounded = !empty($decoded['grounded']);
                        }
                        if (is_array($decoded['usage'] ?? null)) {
                            $usage = $decoded['usage'];
                        }
                        if (isset($decoded['model_used']) && is_string($decoded['model_used'])) {
                            $modelUsed = $decoded['model_used'];
                        }
                        if (array_key_exists('cache_hit', $decoded)) {
                            $cacheHit = !empty($decoded['cache_hit']);
                        }
                        if (is_array($decoded['top_scores'] ?? null)) {
                            $topScores = $decoded['top_scores'];
                        }
                        if (is_array($decoded['latency_breakdown'] ?? null)) {
                            $latencyBreakdown = $decoded['latency_breakdown'];
                        }
                        if (is_array($decoded['media_extraction'] ?? null)) {
                            $mediaExtraction = self::normalizeMediaExtraction($decoded['media_extraction']);
                        }
                        if (isset($decoded['detected_subject']) && is_string($decoded['detected_subject'])) {
                            $detectedSubject = $decoded['detected_subject'];
                        }
                        if (is_array($decoded['detected_topic_ids'] ?? null)) {
                            $detectedTopicIds = $decoded['detected_topic_ids'];
                        }
                        if (isset($decoded['personalization_summary']) && is_string($decoded['personalization_summary'])) {
                            $personalizationSummary = $decoded['personalization_summary'];
                        }
                        return;
                    }

                    if ($eventName === 'error') {
                        $upstreamError = [
                            'message' => (string)($decoded['message'] ?? 'Dịch vụ AI gặp sự cố khi sinh phản hồi.'),
                            'code' => (string)($decoded['code'] ?? 'AI_STREAM_ERROR'),
                        ];
                    }
                };

                $pyRes = $this->streamPythonSse('/chat/stream', self::buildPythonChatPayload($prep, $cfg), $onPythonFrame);

                if (!empty($pyRes['aborted'])) {
                    if (trim($fullReply) === '') {
                        $refundOnce();
                    }
                    return;
                }

                if ($upstreamError !== null) {
                    $refundOnce();
                    $emit('error', [
                        'message' => self::redactSecret((string)($upstreamError['message'] ?? ''), $cfg['apiKey']),
                        'code' => (string)($upstreamError['code'] ?? 'AI_STREAM_ERROR'),
                    ]);
                    return;
                }

                if (!empty($pyRes['ok'])) {
                    if ($receivedPythonDone && trim($fullReply) !== '') {
                        $handledByPython = true;
                    } elseif (trim($fullReply) !== '') {
                        $mode = 'live_python_rag';
                        $handledByPython = true;
                    } else {
                        $refundOnce();
                        $emit('error', [
                            'message' => 'Dịch vụ AI kết thúc luồng nhưng không trả về nội dung.',
                            'code' => 'AI_EMPTY_STREAM',
                        ]);
                        return;
                    }
                } else {
                    // Nếu đã gửi dữ liệu xuống client hoặc Python trả mã lỗi HTTP (>= 400), dừng và hoàn quota thay vì che lỗi.
                    // Chỉ fallback sang đường dự phòng PHP nếu Python không kết nối được (httpStatus === 0) trước khi phát frame nào.
                    if ($emittedAnyToClient || (int)($pyRes['httpStatus'] ?? 0) >= 400) {
                        $refundOnce();
                        $safeErr = self::redactSecret((string)($pyRes['error'] ?? ''), $cfg['apiKey']);
                        $emit('error', [
                            'message' => $safeErr !== '' ? $safeErr : 'Kết nối tới dịch vụ AI bị gián đoạn. Lượt hỏi đã được hoàn lại.',
                            'code' => 'AI_UPSTREAM_STREAM_FAILED',
                        ]);
                        return;
                    }
                }
            }

            // 2. Secondary path: PHP fallback `AIRepository` (unaccent + muc_truy_cap) + Direct Gemini/OpenAI SSE hoặc Local RAG
            if (!$handledByPython) {
                $tRet0 = microtime(true);
                $readRepo = new AIRepository(DatabaseConnection::getInstance());
                $docs = $readRepo->retrieveApprovedKnowledgeDocs($prompt, $resolvedSubject, 4, $allowedTiers);
                $retrieveMs = (int)round((microtime(true) - $tRet0) * 1000);
                $built = self::buildCitationsFromFallbackDocs($docs);
                $realSources = $built['sources'];
                $citationDetails = $built['citations'];
                $grounded = count($docs) > 0;
                $emittedAnyToClient = true;

                $emit('citations', [
                    'sources' => $realSources,
                    'citations' => $citationDetails,
                    'externalSources' => [],
                    'sourceTier' => 'internal_rag',
                    'accuracyWarning' => null,
                    'confidenceScore' => null,
                    'grounded' => $grounded,
                    'isExamMode' => $isExamMode,
                ]);

                $llmMs = 0;
                if ($llmConfigured) {
                    $adaptivePhp = self::buildPhpAdaptiveInstruction($studentProfile, $resolvedSubject, $resolvedTopic, $isExamMode);
                    $hintLevel = isset($prep['hintLevel']) && is_numeric($prep['hintLevel']) ? (int)$prep['hintLevel'] : null;
                    $socraticHintInstr = self::buildPhpSocraticHintInstruction($hintLevel, $isExamMode);
                    $combinedAdaptive = trim($adaptivePhp['instruction'] . $socraticHintInstr);
                    $tLlm0 = microtime(true);
                    $llmRes = $this->streamDirectLlmWithRagContext(
                        $cfg,
                        $prompt,
                        $docs,
                        $recentHistory,
                        $contextHint,
                        $isExamMode,
                        static function (string $deltaText) use (&$fullReply, $emit): void {
                            if ($deltaText !== '') {
                                $fullReply .= $deltaText;
                                $emit('delta', ['text' => $deltaText]);
                            }
                        },
                        $combinedAdaptive,
                        is_string($prep['imageBase64'] ?? null) ? $prep['imageBase64'] : null,
                        is_string($prep['imageMime'] ?? null) ? $prep['imageMime'] : null,
                        is_string($prep['audioBase64'] ?? null) ? $prep['audioBase64'] : null,
                        is_string($prep['audioMime'] ?? null) ? $prep['audioMime'] : null
                    );
                    $llmMs = (int)round((microtime(true) - $tLlm0) * 1000);
                    if (!empty($llmRes['aborted'])) {
                        if (trim($fullReply) === '') {
                            $refundOnce();
                        }
                        return;
                    }
                    if (!empty($llmRes['ok']) && trim($fullReply) !== '') {
                        $mode = 'live_gemini_rag';
                        $usage = is_array($llmRes['usage'] ?? null) ? $llmRes['usage'] : null;
                        $modelUsed = is_string($llmRes['model'] ?? null) ? $llmRes['model'] : $cfg['model'];
                        $personalizationSummary = $adaptivePhp['summary'];
                    } elseif (!empty($llmRes['yieldedAny'])) {
                        $refundOnce();
                        $emit('error', [
                            'message' => (string)($llmRes['error'] ?: 'Luồng LLM bị gián đoạn giữa chừng. Lượt hỏi đã được hoàn lại.'),
                            'code' => 'AI_LLM_STREAM_INTERRUPTED',
                        ]);
                        return;
                    }
                }

                if (trim($fullReply) === '') {
                    $fullReply = $this->buildKnowledgeBaseResponse($prompt, $docs);
                    $words = preg_split('/(\s+)/u', $fullReply, -1, PREG_SPLIT_DELIM_CAPTURE) ?: [$fullReply];
                    foreach (array_chunk($words, 6) as $chunk) {
                        if (connection_aborted()) {
                            return;
                        }
                        $piece = implode('', $chunk);
                        if ($piece !== '') {
                            $emit('delta', ['text' => $piece]);
                        }
                    }
                }
                $latencyBreakdown = [
                    'rewrite_ms' => 0,
                    'extract_ms' => 0,
                    'retrieve_ms' => $retrieveMs,
                    'rerank_ms' => 0,
                    'llm_ms' => $llmMs,
                ];
            }

            $finalReply = trim($fullReply);
            if ($finalReply === '') {
                $refundOnce();
                $emit('error', [
                    'message' => 'Không nhận được câu trả lời từ hệ thống AI. Lượt hỏi đã được hoàn lại.',
                    'code' => 'AI_EMPTY_RESPONSE',
                ]);
                return;
            }

            // Pha 3 (Transaction ngắn sau khi stream kết thúc): lưu tin nhắn AI & đọc hạn mức mới nhất.
            $finalPayload = $this->finalizeChatTurn($prep, [
                'reply' => $finalReply,
                'sources' => $realSources,
                'citations' => $citationDetails,
                'externalSources' => $externalSources,
                'sourceTier' => $sourceTier,
                'accuracyWarning' => $accuracyWarning,
                'rewrittenQuery' => $rewrittenQuery,
                'confidenceScore' => $confidenceScore,
                'grounded' => $grounded,
                'mode' => $mode,
                'llmConfigured' => $llmConfigured,
                'usage' => $usage,
                'modelUsed' => $modelUsed,
                'cacheHit' => $cacheHit,
                'topScores' => $topScores,
                'latencyBreakdown' => $latencyBreakdown,
                'mediaExtraction' => $mediaExtraction,
                'detectedSubject' => $detectedSubject,
                'detectedTopicIds' => $detectedTopicIds,
                'personalizationSummary' => $personalizationSummary,
            ]);
            $finalized = true;
            $emit('done', $finalPayload);
        } catch (\Throwable $e) {
            $refundOnce();
            $emit('error', [
                'message' => 'Hệ thống AI gặp lỗi bất ngờ trong quá trình phản hồi. Lượt hỏi đã được hoàn lại.',
                'code' => 'AI_STREAM_ERROR',
            ]);
        }
    }

    /**
     * Đọc SSE từ Python AI Service bằng `curl` + `CURLOPT_WRITEFUNCTION` và bộ đệm frame hoàn chỉnh.
     *
     * @param array<string, mixed> $payload
     * @param callable(string, string): void $onFrame
     * @return array{ok: bool, httpStatus: int, aborted: bool, error: ?string}
     */
    private function streamPythonSse(string $path, array $payload, callable $onFrame, ?int $timeoutSeconds = null): array
    {
        $timeout = $timeoutSeconds ?? max(15, (int)(Env::get('AI_SERVICE_TIMEOUT_SECONDS', '45') ?? '45'));

        if ($this->pythonStreamTransport !== null) {
            return ($this->pythonStreamTransport)($path, $payload, $onFrame, $timeout);
        }

        $baseUrl = rtrim(trim((string)(Env::get('AI_SERVICE_URL', '') ?? '')), '/');
        if ($baseUrl === '' || !function_exists('curl_init')) {
            return ['ok' => false, 'httpStatus' => 0, 'aborted' => false, 'error' => 'Python AI Service chưa cấu hình'];
        }

        $internalKey = trim((string)(Env::get('AI_INTERNAL_KEY', '') ?? ''));
        $url = $baseUrl . '/' . ltrim($path, '/');

        $headers = [
            'Content-Type: application/json',
            'Accept: text/event-stream',
        ];
        if ($internalKey !== '') {
            $headers[] = 'X-Internal-Key: ' . $internalKey;
            $headers[] = 'X-Internal-Service-Key: ' . $internalKey;
        }

        $ch = curl_init($url);
        if ($ch === false) {
            return ['ok' => false, 'httpStatus' => 0, 'aborted' => false, 'error' => 'Không khởi tạo được cURL'];
        }

        $sseBuffer = '';
        $errorBody = '';
        $httpStatus = 0;
        $aborted = false;

        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}',
            CURLOPT_RETURNTRANSFER => false,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_HEADERFUNCTION => static function ($curl, string $headerLine) use (&$httpStatus): int {
                if (preg_match('#^HTTP/\S+\s+(\d{3})#i', $headerLine, $m)) {
                    $httpStatus = (int)$m[1];
                }
                return strlen($headerLine);
            },
            CURLOPT_WRITEFUNCTION => static function ($curl, string $chunk) use (
                &$sseBuffer,
                &$errorBody,
                &$httpStatus,
                &$aborted,
                $onFrame
            ): int {
                if (connection_aborted()) {
                    $aborted = true;
                    return 0;
                }
                if ($httpStatus === 0) {
                    $httpStatus = (int)curl_getinfo($curl, CURLINFO_HTTP_CODE);
                }
                if ($httpStatus >= 200 && $httpStatus < 300) {
                    $sseBuffer .= $chunk;
                    self::consumeSseBuffer($sseBuffer, false, $onFrame);
                } elseif (strlen($errorBody) < 4096) {
                    $errorBody .= $chunk;
                }
                return strlen($chunk);
            },
        ]);

        curl_exec($ch);
        $curlErrno = curl_errno($ch);
        $curlErr = curl_error($ch);
        if ($httpStatus === 0) {
            $httpStatus = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        }
        curl_close($ch);

        if (!$aborted && $httpStatus >= 200 && $httpStatus < 300 && $sseBuffer !== '') {
            self::consumeSseBuffer($sseBuffer, true, $onFrame);
        }

        $ok = !$aborted && $curlErrno === 0 && $httpStatus >= 200 && $httpStatus < 300;
        $errMsg = null;
        if (!$ok && !$aborted) {
            $errMsg = $curlErr !== '' ? $curlErr : (trim($errorBody) !== '' ? trim($errorBody) : "HTTP {$httpStatus}");
        }

        return [
            'ok' => $ok,
            'httpStatus' => $httpStatus,
            'aborted' => $aborted,
            'error' => $errMsg,
        ];
    }

    /**
     * Stream trực tiếp từ Gemini (`:streamGenerateContent?alt=sse`) hoặc OpenAI (`stream: true`) khi Python không khả dụng.
     *
     * @param array{provider: string, apiKey: string, model: string, baseUrl: string} $cfg
     * @param array<int, array<string, mixed>> $docs
     * @param array<int, array{role: string, content: string}> $history
     * @param callable(string): void $onDelta
     * @return array{ok: bool, yieldedAny: bool, aborted: bool, error: ?string}
     */
    private function streamDirectLlmWithRagContext(
        array $cfg,
        string $prompt,
        array $docs,
        array $history,
        string $contextHint,
        bool $isExamMode,
        callable $onDelta,
        string $adaptiveInstruction = '',
        ?string $imageBase64 = null,
        ?string $imageMime = null,
        ?string $audioBase64 = null,
        ?string $audioMime = null
    ): array {
        if (!function_exists('curl_init') || $cfg['apiKey'] === '') {
            return ['ok' => false, 'yieldedAny' => false, 'aborted' => false, 'error' => 'Chưa cấu hình khóa LLM'];
        }

        $contextBlocks = [];
        foreach ($docs as $doc) {
            $contextBlocks[] = sprintf(
                "Tài liệu: %s (Nguồn: %s)\nNội dung: %s",
                $doc['ten_tai_lieu'] ?? '',
                $doc['nguon'] ?? 'Chương trình THPT',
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

        $systemInstruction = "Bạn là Cosmos, gia sư AI ôn thi tốt nghiệp THPT của hệ thống Astrapeidia. "
            . "Trả lời câu hỏi học thuật THPT bằng tiếng Việt rõ ràng, từng bước, dùng LaTeX ($...$) cho công thức toán/lý/hóa, ưu tiên sử dụng thông tin từ Kho tri thức được cung cấp dưới đây và không tự bịa nguồn trích dẫn. "
            . "Nếu có hình ảnh hoặc đoạn ghi âm đính kèm, hãy đọc kỹ đề bài trong ảnh hoặc lắng nghe trực tiếp đoạn ghi âm để phản hồi chính xác (nếu là luyện nói Tiếng Anh: chép lại, nhận xét phát âm & ngữ pháp)."
            . $adaptiveInstruction
            . $examRule
            . $hintRule
            . "\n\nKHO TRI THỨC ĐÃ DUYỆT:\n" . $contextText;

        $messages = array_slice($history, -8);
        $messages[] = ['role' => 'user', 'content' => $prompt];

        if ($cfg['provider'] === 'openai') {
            $url = $cfg['baseUrl'] ?: 'https://api.openai.com/v1/chat/completions';
            $modelName = $cfg['model'] ?: 'gpt-4o-mini';
            $apiMsgs = [['role' => 'system', 'content' => $systemInstruction]];
            foreach ($messages as $m) {
                $role = ($m['role'] ?? 'user') === 'assistant' ? 'assistant' : 'user';
                $apiMsgs[] = ['role' => $role, 'content' => (string)($m['content'] ?? '')];
            }

            $lastErr = null;
            foreach ([true, false] as $includeUsage) {
                $bodyArr = [
                    'model' => $modelName,
                    'messages' => $apiMsgs,
                    'temperature' => 0.2,
                    'max_tokens' => 1200,
                    'stream' => true,
                ];
                if ($includeUsage) {
                    $bodyArr['stream_options'] = ['include_usage' => true];
                }
                $payload = json_encode($bodyArr, JSON_UNESCAPED_UNICODE);

                $yieldedAny = false;
                $aborted = false;
                $sseBuffer = '';
                $httpStatus = 0;
                $capturedUsage = null;
                $capturedModel = $modelName;

                $ch = curl_init($url);
                if ($ch === false) {
                    return ['ok' => false, 'yieldedAny' => false, 'aborted' => false, 'error' => 'Không khởi tạo được cURL'];
                }
                $frameHandler = static function (string $ev, string $rawData) use (&$yieldedAny, &$capturedUsage, &$capturedModel, $onDelta): void {
                    $trimmed = trim($rawData);
                    if ($trimmed === '' || $trimmed === '[DONE]') {
                        return;
                    }
                    $decoded = json_decode($trimmed, true);
                    if (!is_array($decoded)) {
                        return;
                    }
                    if (!empty($decoded['model']) && is_string($decoded['model'])) {
                        $capturedModel = $decoded['model'];
                    }
                    if (is_array($decoded['usage'] ?? null)) {
                        $capturedUsage = $decoded['usage'];
                    } elseif (is_array($decoded['usageMetadata'] ?? null)) {
                        $capturedUsage = $decoded['usageMetadata'];
                    }
                    $delta = $decoded['choices'][0]['delta']['content'] ?? null;
                    if (is_string($delta) && $delta !== '') {
                        $yieldedAny = true;
                        $onDelta($delta);
                    }
                };
                curl_setopt_array($ch, [
                    CURLOPT_POST => true,
                    CURLOPT_POSTFIELDS => $payload,
                    CURLOPT_RETURNTRANSFER => false,
                    CURLOPT_CONNECTTIMEOUT => 5,
                    CURLOPT_TIMEOUT => 45,
                    CURLOPT_HTTPHEADER => [
                        'Content-Type: application/json',
                        'Accept: text/event-stream',
                        'Authorization: Bearer ' . $cfg['apiKey'],
                    ],
                    CURLOPT_HEADERFUNCTION => static function ($curl, string $headerLine) use (&$httpStatus): int {
                        if (preg_match('#^HTTP/\S+\s+(\d{3})#i', $headerLine, $m)) {
                            $httpStatus = (int)$m[1];
                        }
                        return strlen($headerLine);
                    },
                    CURLOPT_WRITEFUNCTION => static function ($curl, string $chunk) use (&$sseBuffer, &$httpStatus, &$aborted, $frameHandler): int {
                        if (connection_aborted()) {
                            $aborted = true;
                            return 0;
                        }
                        if ($httpStatus >= 200 && $httpStatus < 300) {
                            $sseBuffer .= $chunk;
                            self::consumeSseBuffer($sseBuffer, false, $frameHandler);
                        }
                        return strlen($chunk);
                    },
                ]);
                curl_exec($ch);
                $errno = curl_errno($ch);
                $err = curl_error($ch);
                if ($httpStatus === 0) {
                    $httpStatus = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
                }
                curl_close($ch);
                if (!$aborted && $httpStatus >= 200 && $httpStatus < 300 && $sseBuffer !== '') {
                    self::consumeSseBuffer($sseBuffer, true, $frameHandler);
                }
                if (!$aborted && $errno === 0 && $httpStatus >= 200 && $httpStatus < 300 && $yieldedAny) {
                    return [
                        'ok' => true,
                        'yieldedAny' => true,
                        'aborted' => false,
                        'error' => null,
                        'usage' => $capturedUsage,
                        'model' => $capturedModel,
                    ];
                }
                $lastErr = $err !== '' ? $err : ($httpStatus >= 400 ? "HTTP {$httpStatus}" : null);
                if ($aborted || $yieldedAny || !($includeUsage && in_array($httpStatus, [400, 422], true))) {
                    return [
                        'ok' => false,
                        'yieldedAny' => $yieldedAny,
                        'aborted' => $aborted,
                        'error' => $lastErr,
                        'usage' => $capturedUsage,
                        'model' => $capturedModel,
                    ];
                }
            }
            return ['ok' => false, 'yieldedAny' => false, 'aborted' => false, 'error' => $lastErr];
        }

        // Gemini native SSE streaming (`:streamGenerateContent?alt=sse`) kèm đa phương thức (ảnh/âm thanh) & xoay model chuẩn
        $contents = [];
        $lastMsgIdx = count($messages) - 1;
        foreach ($messages as $idx => $m) {
            $role = ($m['role'] ?? 'user') === 'assistant' ? 'model' : 'user';
            $parts = [['text' => (string)($m['content'] ?? '')]];
            if ($idx === $lastMsgIdx && $role === 'user') {
                if ($imageBase64 !== null && $imageBase64 !== '') {
                    $rawImg = preg_replace('/^data:[^;]+;base64,/', '', $imageBase64) ?? '';
                    if ($rawImg !== '' && strlen($rawImg) < 3_500_000) {
                        $parts[] = [
                            'inline_data' => [
                                'mime_type' => ($imageMime !== null && $imageMime !== '') ? $imageMime : 'image/jpeg',
                                'data' => $rawImg,
                            ],
                        ];
                    }
                }
                if ($audioBase64 !== null && $audioBase64 !== '') {
                    $rawAud = preg_replace('/^data:[^;]+;base64,/', '', $audioBase64) ?? '';
                    if ($rawAud !== '' && strlen($rawAud) < 4_500_000) {
                        $parts[] = [
                            'inline_data' => [
                                'mime_type' => ($audioMime !== null && $audioMime !== '') ? $audioMime : 'audio/webm',
                                'data' => $rawAud,
                            ],
                        ];
                    }
                }
            }
            $contents[] = ['role' => $role, 'parts' => $parts];
        }
        $modelsToTry = self::resolveGeminiModelChain($cfg['model'] ?? null);
        $lastError = null;

        foreach ($modelsToTry as $model) {
            $url = sprintf(
                'https://generativelanguage.googleapis.com/v1beta/models/%s:streamGenerateContent?alt=sse&key=%s',
                urlencode($model),
                urlencode($cfg['apiKey'])
            );
            $payload = json_encode([
                'systemInstruction' => ['parts' => [['text' => $systemInstruction]]],
                'contents' => $contents,
                'generationConfig' => ['temperature' => 0.2, 'maxOutputTokens' => 1200],
            ], JSON_UNESCAPED_UNICODE);

            $yieldedAny = false;
            $aborted = false;
            $sseBuffer = '';
            $httpStatus = 0;
            $capturedUsage = null;

            $ch = curl_init($url);
            if ($ch === false) {
                continue;
            }
            $frameHandler = static function (string $ev, string $rawData) use (&$yieldedAny, &$capturedUsage, $onDelta): void {
                $decoded = json_decode(trim($rawData), true);
                if (!is_array($decoded)) {
                    return;
                }
                if (is_array($decoded['usageMetadata'] ?? null)) {
                    $capturedUsage = $decoded['usageMetadata'];
                }
                $parts = $decoded['candidates'][0]['content']['parts'] ?? [];
                if (!is_array($parts)) {
                    return;
                }
                foreach ($parts as $part) {
                    $t = $part['text'] ?? null;
                    if (is_string($t) && $t !== '') {
                        $yieldedAny = true;
                        $onDelta($t);
                    }
                }
            };
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $payload,
                CURLOPT_RETURNTRANSFER => false,
                CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_TIMEOUT => 45,
                CURLOPT_HTTPHEADER => [
                    'Content-Type: application/json',
                    'Accept: text/event-stream',
                ],
                CURLOPT_HEADERFUNCTION => static function ($curl, string $headerLine) use (&$httpStatus): int {
                    if (preg_match('#^HTTP/\S+\s+(\d{3})#i', $headerLine, $m)) {
                        $httpStatus = (int)$m[1];
                    }
                    return strlen($headerLine);
                },
                CURLOPT_WRITEFUNCTION => static function ($curl, string $chunk) use (&$sseBuffer, &$httpStatus, &$aborted, $frameHandler): int {
                    if (connection_aborted()) {
                        $aborted = true;
                        return 0;
                    }
                    if ($httpStatus >= 200 && $httpStatus < 300) {
                        $sseBuffer .= $chunk;
                        self::consumeSseBuffer($sseBuffer, false, $frameHandler);
                    }
                    return strlen($chunk);
                },
            ]);
            curl_exec($ch);
            $errno = curl_errno($ch);
            $err = curl_error($ch);
            if ($httpStatus === 0) {
                $httpStatus = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            }
            curl_close($ch);
            if (!$aborted && $httpStatus >= 200 && $httpStatus < 300 && $sseBuffer !== '') {
                self::consumeSseBuffer($sseBuffer, true, $frameHandler);
            }

            if ($aborted) {
                return ['ok' => false, 'yieldedAny' => $yieldedAny, 'aborted' => true, 'error' => null];
            }
            if ($errno === 0 && $httpStatus >= 200 && $httpStatus < 300 && $yieldedAny) {
                return [
                    'ok' => true,
                    'yieldedAny' => true,
                    'aborted' => false,
                    'error' => null,
                    'usage' => $capturedUsage,
                    'model' => $model,
                ];
            }
            $lastError = $err !== '' ? $err : "HTTP {$httpStatus}";
            if ($yieldedAny) {
                return ['ok' => false, 'yieldedAny' => true, 'aborted' => false, 'error' => $lastError];
            }
        }

        return ['ok' => false, 'yieldedAny' => false, 'aborted' => false, 'error' => $lastError];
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

        if (!$repo->isAiPersonalizationAllowed($accountId)) {
            throw new ForbiddenException(
                'Bạn đang tắt quyền sử dụng Trợ lý AI cá nhân hóa. Vui lòng bật lại trong Cài đặt quyền riêng tư để sử dụng tính năng này.',
                'AI_CONSENT_REQUIRED'
            );
        }

        $q = null;
        if ($questionId !== '') {
            $q = $repo->getQuestionDetailForExplain($questionId);
            if (
                $q === null
                || (string)($q['trang_thai'] ?? '') !== 'published'
                || (array_key_exists('da_duyet', $q) && !$q['da_duyet'])
                || (isset($q['topic_status']) && (string)$q['topic_status'] !== 'published')
                || (isset($q['subject_status']) && (string)$q['subject_status'] !== 'published')
                || (isset($q['course_status']) && $q['course_status'] !== null && (string)$q['course_status'] !== 'published')
            ) {
                throw new NotFoundException('Không tìm thấy câu hỏi đã xuất bản tương ứng.');
            }
            if (($q['bank_trang_thai'] ?? null) !== null && (string)$q['bank_trang_thai'] !== 'active') {
                throw new NotFoundException('Ngân hàng chứa câu hỏi này hiện không khả dụng.');
            }

            if ($repo->hasActiveAttemptForQuestion($accountId, $questionId)) {
                throw new ForbiddenException(
                    'Không thể xem lời giải chuẩn của câu hỏi khi bạn đang trong phiên làm bài thi chưa nộp.',
                    'EXAM_IN_PROGRESS_SOLUTION_LOCKED'
                );
            }

            if ($repo->hasHiddenSolutionExamForQuestion($accountId, $questionId)) {
                throw new ForbiddenException(
                    'Đề thi chứa câu hỏi này đang áp dụng chính sách ẩn đáp án và lời giải.',
                    'EXAM_SOLUTION_HIDDEN'
                );
            }

            $requiresVip = ((string)($q['muc_truy_cap'] ?? 'free') === 'vip')
                || ((string)($q['bank_muc_truy_cap'] ?? 'free') === 'vip');
            if ($requiresVip && !$repo->hasActiveVip($accountId)) {
                throw new ForbiddenException(
                    'Câu hỏi và lời giải chi tiết này thuộc học liệu gói VIP/PRE. Vui lòng nâng cấp để xem.',
                    'VIP_REQUIRED'
                );
            }
        }

        $qContent = $q ? (string)$q['noi_dung'] : trim((string)($body['questionContent'] ?? ''));
        if ($qContent === '') {
            throw new BadRequestException('Thiếu nội dung câu hỏi cần giải thích');
        }

        // Giữ chỗ quota nguyên tử dưới pg_advisory_xact_lock trước khi gọi dịch vụ AI bên ngoài
        UnitOfWork::withTransaction(static function (PDO $txPdo) use ($accountId): void {
            $txRepo = new AIRepository($txPdo);
            $quotaBefore = $txRepo->getQuota($accountId);
            if ($quotaBefore['remainingToday'] <= 0) {
                throw new ForbiddenException('Bạn đã sử dụng hết hạn mức hỏi AI trong ngày hôm nay.', 'AI_DAILY_QUOTA_EXCEEDED');
            }
            $txRepo->incrementDailyUsage($accountId);
        }, [UnitOfWork::LOCK_AI_QUOTA_NAMESPACE, UnitOfWork::hashUuidToInt($accountId)]);

        $officialExp = $q ? (string)($q['loi_giai'] ?? '') : trim((string)($body['officialExplanation'] ?? ''));
        $correctStr = $q
            ? (json_encode($q['dap_an_dung'], JSON_UNESCAPED_UNICODE) ?: '')
            : trim((string)($body['correctAnswer'] ?? ''));
        $subjectName = $q ? (string)($q['ten_mon'] ?? $q['ma_mon'] ?? '') : '';
        $topicName = $q ? (string)($q['ten_chu_de'] ?? $q['ma_chu_de'] ?? '') : '';

        $explanation = '';
        $mode = 'fallback';
        $cfg = self::resolveLlmConfig();

        try {
            if (self::isPythonAiConfigured()) {
                $explainPayload = [
                    'question_content' => $qContent,
                    'student_answer' => $studentAnswer,
                    'correct_answer' => $correctStr,
                    'official_explanation' => $officialExp,
                    'subject_name' => $subjectName,
                    'topic_name' => $topicName,
                ];
                $llmCfg = self::buildPythonLlmConfig($cfg);
                if ($llmCfg !== null) {
                    $explainPayload['llm_config'] = $llmCfg;
                }
                $pyRes = self::callPythonAiService('/chat/explain-mistake', $explainPayload, 20);
                if ($pyRes !== null && is_string($pyRes['explanation'] ?? null) && trim($pyRes['explanation']) !== '') {
                    $explanation = trim($pyRes['explanation']);
                    $mode = 'live_python_rag';
                }
            }

            if ($explanation === '') {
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
        } catch (\Throwable $e) {
            $this->refundChatTurn($accountId);
            throw $e;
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

        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $updated = $repo->recordFeedback($accountId, $messageId, $helpful, $reportReason);
        if (!$updated) {
            throw new BadRequestException('Không tìm thấy tin nhắn AI thuộc tài khoản của bạn');
        }

        try {
            (new AuditLogRepository($pdo))->record($accountId, 'AI_FEEDBACK_SUBMIT', 'tin_nhan_ai:' . $messageId, [
                'messageId' => $messageId,
                'helpful' => $helpful,
                'reported' => $reportReason !== null && $reportReason !== '',
            ]);
        } catch (\Throwable) {
            // Fail-safe audit logging
        }

        return ['ok' => true];
    }

    // -------------------------------------------------------------------------
    // QTND RAG Document Management & Vector Indexing
    // -------------------------------------------------------------------------

    /**
     * @param array<string, mixed> $query
     * @return array{items: array<int, array<string, mixed>>, total: int, page: int, limit: int, hasMore: bool}
     */
    public function listRagDocuments(array $query = []): array
    {
        $repo = new AIRepository(DatabaseConnection::getInstance());
        return $repo->listRagDocumentsPaginated($query);
    }

    /**
     * @return array{document: array<string, mixed>}
     */
    public function getRagDocument(string $docId): array
    {
        $cleanId = trim($docId);
        if ($cleanId === '') {
            throw new BadRequestException('Thiếu mã tài liệu RAG');
        }
        $repo = new AIRepository(DatabaseConnection::getInstance());
        $doc = $repo->findRagDocument($cleanId);
        if ($doc === null) {
            throw new NotFoundException('Không tìm thấy tài liệu tri thức RAG');
        }
        return ['document' => $doc];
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

        $rawTier = strtolower(trim((string)($body['accessTier'] ?? $body['tier'] ?? $body['muc_truy_cap'] ?? 'free')));
        if ($rawTier === '') {
            $rawTier = 'free';
        }
        if (!in_array($rawTier, ['public', 'free', 'vip'], true)) {
            throw new BadRequestException('Gói truy cập tài liệu không hợp lệ (chỉ nhận public, free hoặc vip)');
        }

        $allowedFileTypes = ['pdf', 'docx', 'pptx', 'txt', 'csv', 'html', 'md'];
        $rawFileType = strtolower(trim((string)($body['fileType'] ?? $body['loai_tep'] ?? 'txt')));
        $safeFileType = in_array($rawFileType, $allowedFileTypes, true) ? $rawFileType : 'txt';
        $topicIdRaw = $body['topicId'] ?? $body['ma_chu_de'] ?? null;
        $topicId = is_string($topicIdRaw) && trim($topicIdRaw) !== '' ? trim($topicIdRaw) : null;

        $hadExistingReadyChunks = false;
        $previousRagVersion = -1;
        $doc = UnitOfWork::withTransaction(function (PDO $pdo) use ($docId, $title, $subjectId, $topicId, $status, $rawTier, $safeFileType, $actorId, $body, &$hadExistingReadyChunks, &$previousRagVersion): array {
            $repo = new AIRepository($pdo);
            $existing = $repo->findRagDocument($docId);
            if ($existing !== null && ($existing['nguon_loai'] ?? 'manual') === LessonRagSyncService::SOURCE_KIND_LESSON) {
                throw new AppError(
                    'Tài liệu này được đồng bộ một chiều từ Bài giảng hệ thống; vui lòng chỉnh sửa trực tiếp tại Quản lý Bài giảng.',
                    409,
                    'RAG_LESSON_SYNC_READONLY'
                );
            }
            if ($existing !== null) {
                $previousRagVersion = (int)($existing['rag_version'] ?? 0);
                $hadExistingReadyChunks = (int)($existing['so_doan'] ?? 0) > 0
                    && in_array((string)($existing['rag_job_state'] ?? ''), ['ready', 'indexed'], true);
            }
            if ($topicId !== null) {
                $topic = $repo->findTopicById($topicId);
                if (!$topic) {
                    throw new BadRequestException('Chủ đề kiến thức không tồn tại.');
                }
                if ($subjectId !== null && strcasecmp((string)$topic['ma_mon'], $subjectId) !== 0) {
                    throw new BadRequestException('Chủ đề kiến thức không thuộc môn học đã chọn.');
                }
            }
            $savedDoc = $repo->upsertRagDocument($docId, [
                'ten_tai_lieu' => $title,
                'noi_dung' => (string)($body['content'] ?? $body['contentSnippet'] ?? $body['noi_dung'] ?? ''),
                'ma_chu_de' => $topicId,
                'ma_mon' => $subjectId,
                'khoi_lop' => isset($body['grade']) ? (int)$body['grade'] : ($body['khoi_lop'] ?? 12),
                'nguon' => $body['source'] ?? $body['nguon'] ?? 'Ban biên tập Astrapeidia',
                'giay_phep' => $body['license'] ?? $body['giay_phep'] ?? 'GDPT 2018',
                'loai_tep' => $safeFileType,
                'duong_dan_tep' => $body['filePath'] ?? $body['duong_dan_tep'] ?? null,
                'trang_thai' => $status,
                'muc_truy_cap' => $rawTier,
            ], $actorId);
            (new AuditLogRepository($pdo))->record($actorId, 'CMS_RAG_DOCUMENT_SAVE', $docId, [
                'status' => $status,
                'subjectId' => $subjectId,
                'topicId' => $topicId,
                'tier' => $rawTier,
            ]);
            return $savedDoc;
        });

        $newRagVersion = (int)($doc['rag_version'] ?? 0);
        $currentJobState = (string)($doc['rag_job_state'] ?? '');
        $needsReindex = !$hadExistingReadyChunks
            || $newRagVersion !== $previousRagVersion
            || $currentJobState === 'stale'
            || (int)($doc['so_doan'] ?? 0) <= 0;

        $indexResult = null;
        if ($needsReindex && (!empty($doc['noi_dung']) || !empty($doc['duong_dan_tep']))) {
            $indexResult = $this->enqueueRagIndexing($docId);
            if (isset($indexResult['so_doan'])) {
                $doc['so_doan'] = (int)$indexResult['so_doan'];
            }
            if (isset($indexResult['rag_job_state'])) {
                $doc['rag_job_state'] = (string)$indexResult['rag_job_state'];
            }
        } elseif (!$needsReindex) {
            // Đổi phân quyền gói (`muc_truy_cap`) hoặc trạng thái không làm thay đổi nội dung chunk:
            // trigger đã đẩy `updated_at` để làm mới chữ ký cache, không cần chạy lại embedding tốn kém.
            $indexResult = [
                'skippedReindex' => true,
                'reason' => 'metadata_only_change',
                'so_doan' => (int)($doc['so_doan'] ?? 0),
                'rag_job_state' => $currentJobState,
            ];
        }
        (new AIRepository(DatabaseConnection::getInstance()))->invalidateSemanticCacheForDoc($docId);
        self::invalidatePythonRagCacheForDocs([$docId]);

        return ['document' => $doc, 'index' => $indexResult];
    }

    /**
     * Uploads and attaches a physical document (PDF/DOCX/PPTX/TXT/CSV) to a manual RAG document
     * via `CmsStorage`, replacing any previous file safely, and enqueues indexing.
     *
     * @return array{document: array<string, mixed>, file: array<string, mixed>, index: array<string, mixed>|null}
     */
    public function uploadRagDocumentFile(string $actorId, string $docId, ?UploadedFile $file): array
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $existing = $repo->findRagDocument($docId);
        if (!$existing) {
            throw new NotFoundException('Không tìm thấy tài liệu tri thức RAG.');
        }
        if (($existing['nguon_loai'] ?? 'manual') === LessonRagSyncService::SOURCE_KIND_LESSON) {
            throw new AppError(
                'Tài liệu này được đồng bộ một chiều từ Bài giảng hệ thống; không thể tải tệp ghi đè.',
                409,
                'RAG_LESSON_SYNC_READONLY'
            );
        }

        $stored = (new AssetUpload())->storeRagDocument($file);
        $oldPath = is_string($existing['duong_dan_tep'] ?? null) ? $existing['duong_dan_tep'] : null;
        $oldDisk = is_string($existing['storage_disk'] ?? null) ? $existing['storage_disk'] : CmsStorage::PRIVATE;

        try {
            $updated = UnitOfWork::withTransaction(static function (PDO $txPdo) use ($docId, $stored, $actorId): array {
                $txRepo = new AIRepository($txPdo);
                $row = $txRepo->attachRagDocumentFile(
                    $docId,
                    $stored['duong_dan_tep'],
                    $stored['ten_tep_goc'],
                    $stored['loai_tep'],
                    $stored['storage_disk']
                );
                if (!$row) {
                    throw new AppError('Không thể gắn tệp vào tài liệu RAG.', 409, 'RAG_LESSON_SYNC_READONLY');
                }
                (new AuditLogRepository($txPdo))->record($actorId, 'RAG_DOCUMENT_FILE_UPLOAD', $docId, [
                    'fileType' => $stored['loai_tep'],
                    'size' => $stored['dung_luong'],
                    'disk' => $stored['storage_disk'],
                    'originalName' => $stored['ten_tep_goc'],
                ]);
                return $row;
            });
        } catch (\Throwable $e) {
            try {
                CmsStorage::deleteSafely($stored['duong_dan_tep'], $stored['storage_disk']);
            } catch (\Throwable $cleanup) {
                report($cleanup);
            }
            throw $e;
        }

        if ($oldPath !== null && $oldPath !== '' && $oldPath !== $stored['duong_dan_tep'] && CmsStorage::validKey($oldPath)) {
            try {
                CmsStorage::deleteSafely($oldPath, $oldDisk);
            } catch (\Throwable $cleanup) {
                report($cleanup);
            }
        }

        // Xóa ngay semantic cache PostgreSQL và RAM cache bên Python (ngoài DB tx, timeout 3s, fail-safe)
        // để tránh trả câu trả lời cũ trong lúc job lập chỉ mục chạy bất đồng bộ hoặc bị trì hoãn.
        try {
            $repo->invalidateSemanticCacheForDoc($docId);
        } catch (\Throwable $cacheErr) {
            report($cacheErr);
        }
        self::invalidatePythonRagCacheForDocs([$docId], 3);

        $indexResult = null;
        if (!in_array((string)($updated['trang_thai'] ?? ''), ['revoked', 'archived'], true)) {
            try {
                $indexResult = $this->enqueueRagIndexing($docId);
                if (isset($indexResult['so_doan'])) {
                    $updated['so_doan'] = (int)$indexResult['so_doan'];
                }
                if (isset($indexResult['rag_job_state'])) {
                    $updated['rag_job_state'] = (string)$indexResult['rag_job_state'];
                }
            } catch (\Throwable $e) {
                // Non-fatal: tệp vật lý đã được lưu an toàn; QTND có thể bấm "Lập chỉ mục lại" khi Python AI Service sẵn sàng
                $indexResult = [
                    'ma_tai_lieu' => $docId,
                    'queued' => false,
                    'rag_job_state' => 'stale',
                    'warning' => $e->getMessage(),
                ];
            }
        }

        return [
            'document' => $updated,
            'file' => $stored,
            'index' => $indexResult,
        ];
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
        $existing = $repo->findRagDocument($docId);
        if (!$existing) {
            throw new NotFoundException('Không tìm thấy tài liệu tri thức RAG');
        }
        if (($existing['nguon_loai'] ?? 'manual') === LessonRagSyncService::SOURCE_KIND_LESSON) {
            throw new AppError(
                'Trạng thái tài liệu đồng bộ từ Bài giảng được quản lý một chiều theo trạng thái xuất bản của Bài giảng.',
                409,
                'RAG_LESSON_SYNC_READONLY'
            );
        }
        $updated = $repo->updateRagDocumentStatus($docId, $status, $actorId);
        if (!$updated) {
            throw new NotFoundException('Không tìm thấy tài liệu tri thức RAG');
        }
        (new AuditLogRepository(DatabaseConnection::getInstance()))->record($actorId, 'CMS_RAG_DOCUMENT_STATUS', $docId, [
            'from' => (string)($existing['trang_thai'] ?? 'draft'),
            'to' => $status,
        ]);
        $repo->invalidateSemanticCacheForDoc($docId);
        self::invalidatePythonRagCacheForDocs([$docId]);

        if ($status === 'approved' && (int)($updated['so_doan'] ?? 0) === 0) {
            $idx = $this->enqueueRagIndexing($docId);
            if (isset($idx['so_doan'])) {
                $updated['so_doan'] = (int)$idx['so_doan'];
            }
            if (isset($idx['rag_job_state'])) {
                $updated['rag_job_state'] = (string)$idx['rag_job_state'];
            }
        }

        return ['document' => $updated];
    }

    /**
     * Enqueues asynchronous indexing via `IndexRagDocumentJob` when using an async queue (`database`/`redis`)
     * or `Queue::fake()`, and falls back to synchronous execution when `QUEUE_CONNECTION=sync`.
     *
     * @return array<string, mixed>
     */
    public function enqueueRagIndexing(string $docId, bool $forceSync = false): array
    {
        $repo = new AIRepository(DatabaseConnection::getInstance());
        $doc = $repo->findRagDocument($docId) ?? throw new NotFoundException('Không tìm thấy tài liệu');
        if (in_array((string)$doc['trang_thai'], ['revoked', 'archived'], true)) {
            throw new BadRequestException('Tài liệu đã thu hồi hoặc lưu trữ');
        }

        $version = (int)($doc['rag_version'] ?? 1);
        $queueConn = strtolower(trim((string) config('queue.default', 'sync')));
        $isQueueFaked = Queue::getFacadeRoot() instanceof QueueFake;

        if (!$forceSync && ($queueConn !== 'sync' || $isQueueFaked)) {
            $repo->markRagJobState($docId, 'running', $version);
            IndexRagDocumentJob::dispatch($docId, $version);
            return [
                'ma_tai_lieu' => $docId,
                'queued' => true,
                'queue_connection' => $queueConn,
                'rag_job_state' => 'running',
                'version' => $version,
                'so_doan' => (int)($doc['so_doan'] ?? 0),
                'embedding_model' => 'queued',
                'engine' => 'async_queue',
            ];
        }

        return $this->runRagIndexingNow($docId, $version) + [
            'queued' => false,
            'rag_job_state' => 'ready',
        ];
    }

    /**
     * Public entry point used by `POST /api/ai/rag/index/{docId}` (dispatches async job or runs sync).
     *
     * @return array<string, mixed>
     */
    public function indexRagDocument(string $docId): array
    {
        return $this->enqueueRagIndexing($docId);
    }

    /**
     * Executes actual RAG indexing (Python `/index/document` or PHP `ts_vector` fallback).
     * Invoked directly in `sync` mode or inside `IndexRagDocumentJob::handle()`.
     *
     * @return array<string, mixed>
     */
    public function runRagIndexingNow(string $docId, ?int $expectedVersion = null): array
    {
        $repo = new AIRepository(DatabaseConnection::getInstance());
        $doc = $repo->findRagDocument($docId) ?? throw new NotFoundException('Không tìm thấy tài liệu');
        if (in_array((string)$doc['trang_thai'], ['revoked', 'archived'], true)) {
            throw new BadRequestException('Tài liệu đã thu hồi hoặc lưu trữ');
        }
        $docVersion = (int)($doc['rag_version'] ?? 1);
        if ($expectedVersion !== null && $docVersion !== $expectedVersion) {
            throw new AppError('Tài liệu đã chuyển sang phiên bản mới hơn', 409, 'RAG_VERSION_CONFLICT');
        }

        if (self::isPythonAiConfigured()) {
            $result = self::callPythonAiService('/index/document', [
                'ma_tai_lieu' => $docId,
                'file_path' => $doc['duong_dan_tep'] ?: null,
                'raw_text' => (string)$doc['noi_dung'],
            ], 120);
            if ($result !== null && isset($result['so_doan'], $result['version'])) {
                return $result + ['engine' => 'python_vector_indexer'];
            }
            // Do not report success or replace a vector index if the remote job failed or timed out.
            throw new AppError('Không xác nhận được job Python; kiểm tra trạng thái trước khi thử lại', 503, 'RAG_INDEX_UNCONFIRMED');
        }

        // Native, transactional keyword-only indexing remains available when Python is not configured.
        return UnitOfWork::withTransaction(function (PDO $pdo) use ($docId, $docVersion): array {
            $stmt = $pdo->prepare(
                "SELECT rag_version, trang_thai, noi_dung, duong_dan_tep, loai_tep,
                        COALESCE(storage_disk, 'cms_private') AS storage_disk,
                        rag_checksum, so_doan, rag_job_state
                 FROM tai_lieu_tri_thuc
                 WHERE ma_tai_lieu = ?
                 FOR UPDATE"
            );
            $stmt->execute([$docId]);
            $current = $stmt->fetch(PDO::FETCH_ASSOC);
            if (
                !$current
                || (int)$current['rag_version'] !== $docVersion
                || in_array((string)$current['trang_thai'], ['revoked', 'archived'], true)
            ) {
                throw new AppError('Tài liệu thay đổi trong quá trình lập chỉ mục', 409, 'RAG_VERSION_CONFLICT');
            }

            $rawParts = [];
            $dbText = trim((string)($current['noi_dung'] ?? ''));
            if ($dbText !== '') {
                $rawParts[] = $dbText;
            }

            $filePath = is_string($current['duong_dan_tep'] ?? null) ? trim($current['duong_dan_tep']) : '';
            $fileType = strtolower(trim((string)($current['loai_tep'] ?? 'txt')));
            if ($filePath !== '' && in_array($fileType, ['txt', 'csv', 'md'], true) && CmsStorage::validKey($filePath)) {
                $disk = CmsStorage::disk((string)($current['storage_disk'] ?? CmsStorage::PRIVATE));
                if ($disk->exists($filePath)) {
                    $fileContent = trim((string) $disk->get($filePath));
                    if ($fileContent !== '') {
                        $rawParts[] = $fileContent;
                    }
                }
            }

            $raw = trim(implode("\n\n", $rawParts));
            if ($raw === '' || strlen($raw) > 2000000) {
                if ($filePath !== '' && in_array($fileType, ['pdf', 'docx', 'pptx'], true)) {
                    throw new BadRequestException('Tài liệu tệp nhị phân (PDF/DOCX/PPTX) cần Python AI Service đang chạy để trích xuất nội dung.');
                }
                throw new BadRequestException('Nội dung trống, vượt giới hạn hoặc cần Python để đọc file');
            }

            $checksum = hash('sha256', $raw);
            $count = (new AIRepository($pdo))->replaceFallbackChunks(
                $docId,
                $this->chunkTextFallback($raw, 600),
                (int)$current['rag_version'],
                $checksum
            );
            return [
                'ma_tai_lieu' => $docId,
                'so_doan' => $count,
                'version' => (int)$current['rag_version'],
                'checksum' => $checksum,
                'embedding_model' => 'pg-tsvector-fallback',
                'engine' => 'php_tsvector_fallback',
            ];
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
            // Tuyệt đối không ghi cleartext api_key vào audit_logs
            (new AuditLogRepository($pdo))->record($actorId, 'AI_CONFIG_UPDATE', 'ai_config', [
                'provider' => $provider,
                'model' => $model !== '' ? $model : null,
                'apiKeyUpdated' => $apiKey !== '',
            ]);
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

        $pythonVerified = false;
        $reply = null;
        if (self::isPythonAiConfigured() && self::checkPythonHealth()) {
            $llmCfg = self::buildPythonLlmConfig($cfg);
            $pyTest = self::callPythonAiService('/chat/test-llm', $llmCfg !== null ? ['llm_config' => $llmCfg] : [], 15);
            if ($pyTest !== null && !empty($pyTest['ok']) && is_string($pyTest['reply'] ?? null) && trim($pyTest['reply']) !== '') {
                $reply = trim($pyTest['reply']);
                $pythonVerified = true;
            }
        }

        if ($reply === null) {
            $reply = self::invokeLlm(
                $cfg,
                'Trả lời đúng 1 câu tiếng Việt ngắn gọn xác nhận kết nối thành công.',
                [['role' => 'user', 'content' => 'Xin chào Cosmos, xác nhận kết nối API AI!']],
                0.0,
                64
            );
        }

        if ($reply === null) {
            return [
                'ok' => false,
                'provider' => $cfg['provider'],
                'model' => $cfg['model'],
                'pythonVerified' => false,
                'message' => 'Không kết nối được tới LLM API. Hãy kiểm tra lại API Key, tên model hoặc mạng Internet.',
            ];
        }

        return [
            'ok' => true,
            'provider' => $cfg['provider'],
            'model' => $cfg['model'],
            'pythonVerified' => $pythonVerified,
            'reply' => $reply,
            'message' => 'Kết nối AI thật thành công!',
        ];
    }

    // -------------------------------------------------------------------------
    // Phase 3.2 — Observability, Token Accounting & Feedback Loop (QTND + QTV)
    // -------------------------------------------------------------------------

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function getObservabilitySummary(array $query): array
    {
        $days = isset($query['days']) && is_numeric($query['days']) ? (int)$query['days'] : 7;
        $rawSubject = $query['subjectId'] ?? null;
        $subjectId = is_string($rawSubject) && trim($rawSubject) !== ''
            ? CourseValidator::optionalSubjectId(trim($rawSubject))
            : null;

        $inPriceRaw = Env::get('AI_PRICE_INPUT_PER_1M', '0.10');
        $outPriceRaw = Env::get('AI_PRICE_OUTPUT_PER_1M', '0.40');
        $inPrice = is_numeric($inPriceRaw) && (float)$inPriceRaw >= 0 ? (float)$inPriceRaw : 0.10;
        $outPrice = is_numeric($outPriceRaw) && (float)$outPriceRaw >= 0 ? (float)$outPriceRaw : 0.40;

        $repo = new AIRepository(DatabaseConnection::getInstance());
        return $repo->getObservabilitySummary($days, $subjectId, $inPrice, $outPrice);
    }

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function listRagQueryLogs(array $query): array
    {
        $page = isset($query['page']) && is_numeric($query['page']) ? max(1, (int)$query['page']) : 1;
        $limit = isset($query['limit']) && is_numeric($query['limit']) ? max(1, min(100, (int)$query['limit'])) : 20;
        $filters = [
            'days' => $query['days'] ?? 30,
            'subjectId' => isset($query['subjectId']) && is_string($query['subjectId']) && trim($query['subjectId']) !== ''
                ? CourseValidator::optionalSubjectId(trim($query['subjectId']))
                : null,
            'sourceTier' => isset($query['sourceTier']) && is_string($query['sourceTier']) ? trim($query['sourceTier']) : null,
            'grounded' => $query['grounded'] ?? null,
            'isIdk' => $query['isIdk'] ?? null,
            'isExamMode' => $query['isExamMode'] ?? null,
            'cacheHit' => $query['cacheHit'] ?? null,
            'search' => isset($query['search']) && is_string($query['search']) ? trim($query['search']) : null,
        ];

        $repo = new AIRepository(DatabaseConnection::getInstance());
        return $repo->listRagQueryLogs($filters, $page, $limit);
    }

    /**
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public function listAiFeedbackIssues(array $query): array
    {
        $page = isset($query['page']) && is_numeric($query['page']) ? max(1, (int)$query['page']) : 1;
        $limit = isset($query['limit']) && is_numeric($query['limit']) ? max(1, min(100, (int)$query['limit'])) : 20;
        $filters = [
            'status' => isset($query['status']) && is_string($query['status']) ? trim($query['status']) : 'open',
            'type' => isset($query['type']) && is_string($query['type']) ? trim($query['type']) : 'all',
            'subjectId' => isset($query['subjectId']) && is_string($query['subjectId']) && trim($query['subjectId']) !== ''
                ? CourseValidator::optionalSubjectId(trim($query['subjectId']))
                : null,
            'search' => isset($query['search']) && is_string($query['search']) ? trim($query['search']) : null,
        ];

        $repo = new AIRepository(DatabaseConnection::getInstance());
        return $repo->listAiFeedbackIssues($filters, $page, $limit);
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function resolveAiFeedbackIssue(string $actorId, int $messageId, array $body): array
    {
        if ($messageId <= 0) {
            throw new BadRequestException('Mã tin nhắn AI không hợp lệ');
        }
        $status = strtolower(trim((string)($body['status'] ?? 'resolved')));
        if (!in_array($status, ['open', 'resolved'], true)) {
            throw new BadRequestException('Trạng thái xử lý phải là open hoặc resolved');
        }
        $note = isset($body['resolutionNote']) && is_string($body['resolutionNote'])
            ? trim($body['resolutionNote'])
            : (isset($body['note']) && is_string($body['note']) ? trim($body['note']) : null);
        $linkedDocId = isset($body['linkedDocId']) && is_string($body['linkedDocId'])
            ? trim($body['linkedDocId'])
            : (isset($body['ma_tai_lieu_bo_sung']) && is_string($body['ma_tai_lieu_bo_sung']) ? trim($body['ma_tai_lieu_bo_sung']) : null);
        if ($linkedDocId === '') {
            $linkedDocId = null;
        }

        return UnitOfWork::withTransaction(static function (PDO $pdo) use ($actorId, $messageId, $status, $note, $linkedDocId): array {
            $repo = new AIRepository($pdo);
            if ($linkedDocId !== null && $repo->findRagDocument($linkedDocId) === null) {
                throw new BadRequestException("Không tìm thấy tài liệu RAG '{$linkedDocId}' để liên kết");
            }
            $updated = $repo->updateAiFeedbackTriage($messageId, $status, $note, $linkedDocId, $actorId);
            if ($updated === null) {
                throw new NotFoundException('Không tìm thấy tin nhắn AI cần xử lý');
            }
            (new AuditLogRepository($pdo))->record(
                $actorId,
                'AI_FEEDBACK_TRIAGE',
                'tin_nhan_ai:' . $messageId,
                [
                    'messageId' => $messageId,
                    'status' => $status,
                    'linkedDocId' => $linkedDocId,
                    'note' => $note,
                ]
            );
            return ['ok' => true, 'item' => $updated];
        });
    }

    /**
     * Xuất các phản hồi AI báo sai / chưa hữu ích sang định dạng Golden QA JSONL khớp schema `EvalCase` (Mục 3.1).
     *
     * @param array<string, mixed> $query
     */
    public function exportAiFeedbackJsonl(array $query): string
    {
        $filters = [
            'messageId' => isset($query['messageId']) && is_numeric($query['messageId']) ? (int)$query['messageId'] : null,
            'status' => isset($query['status']) && is_string($query['status']) ? trim($query['status']) : 'all',
            'type' => isset($query['type']) && is_string($query['type']) ? trim($query['type']) : 'all',
            'subjectId' => isset($query['subjectId']) && is_string($query['subjectId']) && trim($query['subjectId']) !== ''
                ? CourseValidator::optionalSubjectId(trim($query['subjectId']))
                : null,
            'search' => isset($query['search']) && is_string($query['search']) ? trim($query['search']) : null,
        ];
        $limit = isset($query['limit']) && is_numeric($query['limit']) ? max(1, min(500, (int)$query['limit'])) : 200;

        $repo = new AIRepository(DatabaseConnection::getInstance());
        $rows = $repo->listAiFeedbackForJsonlExport($filters, $limit);

        $lines = [];
        foreach ($rows as $row) {
            $question = trim((string)($row['question'] ?? ''));
            if ($question === '') {
                continue;
            }
            $answer = (string)($row['aiAnswer'] ?? '');
            $isExamMode = !empty($row['isExamMode']);
            $hasLatex = (bool)preg_match('/(\$|\\\\frac|\\\\sqrt|\\\\int|\\\\lim|\\\\sum|\\\\vec)/u', $question . ' ' . $answer);

            $category = $isExamMode
                ? 'exam_mode'
                : ($hasLatex ? 'in_domain_latex' : 'in_domain_factual');

            $expectedDocIds = [];
            if (!empty($row['linkedDocId']) && is_string($row['linkedDocId'])) {
                $expectedDocIds = [$row['linkedDocId']];
            } elseif (!empty($row['grounded']) && is_array($row['retrievedDocIds']) && count($row['retrievedDocIds']) > 0) {
                $expectedDocIds = array_values(array_unique(array_map('strval', $row['retrievedDocIds'])));
            }

            $noteParts = ['message_id=' . (int)$row['messageId'], 'triage=' . (string)($row['triageStatus'] ?? 'open')];
            if (!empty($row['reportReason'])) {
                $noteParts[] = 'report=' . trim((string)$row['reportReason']);
            }
            if (!empty($row['resolutionNote'])) {
                $noteParts[] = 'qtnd_note=' . trim((string)$row['resolutionNote']);
            }

            $record = [
                'id' => 'FB_' . (int)$row['messageId'],
                'category' => $category,
                'corpus_scope' => 'extended',
                'subject' => $row['subjectId'] ?: null,
                'topic' => $row['topicId'] ?: null,
                'question' => $question,
                'is_exam_mode' => $isExamMode,
                'allow_external' => false,
                'access_tier' => in_array($row['accessTier'] ?? 'free', ['public', 'free', 'vip'], true)
                    ? (string)$row['accessTier']
                    : 'free',
                'expected_idk' => false,
                'expected_doc_ids' => $expectedDocIds,
                'expected_facts' => [],
                'reference_answer' => '',
                'require_latex' => $hasLatex,
                'needs_curation' => true,
                'notes' => implode(' | ', $noteParts),
            ];

            $encoded = json_encode($record, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if (is_string($encoded)) {
                $lines[] = $encoded;
            }
        }

        return count($lines) > 0 ? implode("\n", $lines) . "\n" : '';
    }

    // -------------------------------------------------------------------------
    // Phase 3.4 — Semantic Cache Management, Model Drift Detection & Rolling Auto-Reindex
    // -------------------------------------------------------------------------

    /**
     * Tổng hợp thông tin Embedding Model runtime từ Python AI Service (fallback an toàn sang env + PostgreSQL probe).
     *
     * @return array<string, mixed>
     */
    private function resolveEmbeddingRuntimeStatus(AIRepository $repo): array
    {
        $pythonConfigured = self::isPythonAiConfigured();
        $pyStatus = $pythonConfigured ? self::callPythonAiServiceGet('/index/embedding-status', 3) : null;

        if (is_array($pyStatus) && !empty($pyStatus['embedding_model'])) {
            $sc = is_array($pyStatus['semantic_cache'] ?? null) ? $pyStatus['semantic_cache'] : [];
            return [
                'pythonReachable' => true,
                'configuredModel' => (string)$pyStatus['embedding_model'],
                'configuredDim' => isset($pyStatus['embedding_dim']) ? (int)$pyStatus['embedding_dim'] : 768,
                'embedProvider' => (string)($pyStatus['embed_provider'] ?? 'gemini'),
                'pgvectorInstalled' => !empty($pyStatus['pgvector_installed']),
                'pgvectorColumnType' => isset($pyStatus['pgvector_column_type']) ? (string)$pyStatus['pgvector_column_type'] : null,
                'pgvectorColumnDim' => isset($pyStatus['pgvector_column_dim']) && $pyStatus['pgvector_column_dim'] !== null ? (int)$pyStatus['pgvector_column_dim'] : null,
                'pgvectorDimCompatible' => !empty($pyStatus['pgvector_dim_compatible']),
                'dimMismatchWarning' => isset($pyStatus['dim_mismatch_warning']) && is_string($pyStatus['dim_mismatch_warning'])
                    ? $pyStatus['dim_mismatch_warning']
                    : null,
                'semanticCacheConfig' => [
                    'enabled' => array_key_exists('enabled', $sc) ? (bool)$sc['enabled'] : true,
                    'threshold' => isset($sc['threshold']) ? (float)$sc['threshold'] : 0.96,
                    'ttlSeconds' => isset($sc['ttl_seconds']) ? (int)$sc['ttl_seconds'] : 86400,
                    'cacheNonGrounded' => !empty($sc['cache_non_grounded']),
                    'pgvectorActive' => !empty($sc['pgvector_cache_active']),
                ],
            ];
        }

        // Fallback khi Python chưa chạy hoặc chưa cấu hình: suy luận cấu hình từ env + probe PostgreSQL
        $embedProvider = strtolower(trim((string)(Env::get('EMBED_PROVIDER', 'gemini') ?? 'gemini')));
        $geminiModel = trim((string)(Env::get('GEMINI_EMBED_MODEL', 'gemini-embedding-001') ?? 'gemini-embedding-001'));
        $geminiDim = max(0, (int)(Env::get('GEMINI_EMBED_DIM', '768') ?? '768'));
        $localModel = trim((string)(Env::get('EMBED_MODEL', 'intfloat/multilingual-e5-base') ?? 'intfloat/multilingual-e5-base'));

        if ($embedProvider === 'local') {
            $model = $localModel;
            $dim = 768;
            $resolvedProvider = 'local';
        } elseif ($pythonConfigured) {
            $model = $geminiDim > 0 ? "{$geminiModel}:{$geminiDim}" : $geminiModel;
            $dim = $geminiDim > 0 ? $geminiDim : 3072;
            $resolvedProvider = 'gemini';
        } else {
            $model = 'pg-tsvector-fallback';
            $dim = 0;
            $resolvedProvider = 'pg_tsvector';
        }

        $docPgvec = $repo->probePgvectorColumn('tai_lieu_tri_thuc_doan', 'embedding_vec');
        $cachePgvec = $repo->probePgvectorColumn('rag_semantic_cache', 'query_embedding_vec');
        $pgvecCompat = $docPgvec['installed'] && ($docPgvec['dim'] === null || $dim === 0 || $docPgvec['dim'] === $dim);
        $dimWarn = null;
        if ($docPgvec['installed'] && $docPgvec['dim'] !== null && $dim > 0 && $docPgvec['dim'] !== $dim) {
            $dimWarn = "Mô hình embedding hiện hành có {$dim} chiều nhưng cột pgvector `embedding_vec` đang là {$docPgvec['type']}({$docPgvec['dim']}). Hệ thống đang tự động chạy an toàn ở chế độ JSONB + NumPy fallback.";
        }

        return [
            'pythonReachable' => false,
            'configuredModel' => $model,
            'configuredDim' => $dim,
            'embedProvider' => $resolvedProvider,
            'pgvectorInstalled' => $docPgvec['installed'],
            'pgvectorColumnType' => $docPgvec['type'],
            'pgvectorColumnDim' => $docPgvec['dim'],
            'pgvectorDimCompatible' => $pgvecCompat,
            'dimMismatchWarning' => $dimWarn,
            'semanticCacheConfig' => [
                'enabled' => strtolower(trim((string)(Env::get('SEMANTIC_CACHE_ENABLED', 'true') ?? 'true'))) !== 'false',
                'threshold' => (float)(Env::get('SEMANTIC_CACHE_THRESHOLD', '0.96') ?? '0.96'),
                'ttlSeconds' => (int)(Env::get('SEMANTIC_CACHE_TTL_SECONDS', '86400') ?? '86400'),
                'cacheNonGrounded' => in_array(strtolower(trim((string)(Env::get('SEMANTIC_CACHE_CACHE_NON_GROUNDED', 'false') ?? 'false'))), ['1', 'true', 'yes'], true),
                'pgvectorActive' => $cachePgvec['installed'] && ($cachePgvec['dim'] === null || $dim === 0 || $cachePgvec['dim'] === $dim),
            ],
        ];
    }

    /**
     * `GET /api/ai/observability/rag-health` — Trạng thái Model Drift, Semantic Cache & Auto-Reindex Runs.
     *
     * @return array<string, mixed>
     */
    public function getRagHealth(string $actorId): array
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $staleMins = max(5, (int)(Env::get('RAG_REINDEX_STALE_MINUTES', '30') ?? '30'));
        $repo->recoverStaleReindexRuns($staleMins);

        $runtime = $this->resolveEmbeddingRuntimeStatus($repo);
        $requirePgvec = !empty($runtime['pgvectorDimCompatible']) && ($runtime['embedProvider'] ?? '') !== 'pg_tsvector';
        $drift = $repo->getEmbeddingModelDistribution((string)$runtime['configuredModel'], $requirePgvec);
        $cacheStats = $repo->getSemanticCacheStats((string)$runtime['configuredModel']);
        $activeRun = $repo->getActiveReindexRun();
        $recentRuns = $repo->listRecentReindexRuns(5);

        $canManage = false;
        try {
            $canManage = (new AccountRepository($pdo))->hasPermission($actorId, 'system.config');
        } catch (\Throwable) {
            $canManage = false;
        }

        return [
            'embedding' => [
                'configuredModel' => $runtime['configuredModel'],
                'configuredDim' => $runtime['configuredDim'],
                'embedProvider' => $runtime['embedProvider'],
                'pythonAiConfigured' => self::isPythonAiConfigured(),
                'pythonReachable' => $runtime['pythonReachable'],
                'pgvectorInstalled' => $runtime['pgvectorInstalled'],
                'pgvectorColumnType' => $runtime['pgvectorColumnType'],
                'pgvectorColumnDim' => $runtime['pgvectorColumnDim'],
                'pgvectorDimCompatible' => $runtime['pgvectorDimCompatible'],
                'dimMismatchWarning' => $runtime['dimMismatchWarning'],
            ] + $drift,
            'semanticCache' => $runtime['semanticCacheConfig'] + $cacheStats,
            'reindex' => [
                'activeRun' => $activeRun,
                'recentRuns' => $recentRuns,
            ],
            'permissions' => [
                'canManageCache' => $canManage,
                'canTriggerReindex' => $canManage,
            ],
        ];
    }

    /**
     * `POST /api/ai/observability/cache/clear` (chỉ QTV có `system.config`, có Audit Log).
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function clearSemanticCache(string $actorId, array $body): array
    {
        $scope = strtolower(trim((string)($body['scope'] ?? 'all')));
        if (!in_array($scope, ['all', 'expired', 'mismatched_model'], true)) {
            throw new BadRequestException('Phạm vi xóa cache không hợp lệ (all, expired hoặc mismatched_model)');
        }

        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $runtime = $this->resolveEmbeddingRuntimeStatus($repo);
        $currentModel = (string)$runtime['configuredModel'];

        $deleted = UnitOfWork::withTransaction(static function (PDO $txPdo) use ($actorId, $scope, $currentModel): int {
            $txRepo = new AIRepository($txPdo);
            $count = $txRepo->clearSemanticCache($scope, $currentModel);
            (new AuditLogRepository($txPdo))->record(
                $actorId,
                'AI_SEMANTIC_CACHE_CLEAR',
                'rag_semantic_cache',
                [
                    'scope' => $scope,
                    'configuredModel' => $currentModel,
                    'deletedEntries' => $count,
                ]
            );
            return $count;
        });

        // Đồng bộ xóa RAM cache cục bộ trên Python AI Service (fail-safe)
        if (self::isPythonAiConfigured()) {
            try {
                self::callPythonAiService('/index/cache/clear', ['scope' => $scope], 4);
            } catch (\Throwable) {
            }
        }

        return [
            'ok' => true,
            'scope' => $scope,
            'deletedEntries' => $deleted,
            'cacheStats' => $repo->getSemanticCacheStats($currentModel),
        ];
    }

    /**
     * `POST /api/ai/observability/reindex` — Kích hoạt Rolling Auto-Reindex bất đồng bộ với khóa chống chạy trùng PostgreSQL.
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function triggerRagReindex(string $actorId, array $body): array
    {
        $mode = strtolower(trim((string)($body['mode'] ?? 'mismatched_only')));
        if (!in_array($mode, ['mismatched_only', 'all'], true)) {
            throw new BadRequestException('Chế độ reindex không hợp lệ (chỉ nhận mismatched_only hoặc all)');
        }

        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $staleMins = max(5, (int)(Env::get('RAG_REINDEX_STALE_MINUTES', '30') ?? '30'));
        $repo->recoverStaleReindexRuns($staleMins);

        $runtime = $this->resolveEmbeddingRuntimeStatus($repo);
        $targetModel = (string)$runtime['configuredModel'];
        $targetDim = isset($runtime['configuredDim']) && (int)$runtime['configuredDim'] > 0 ? (int)$runtime['configuredDim'] : null;
        $requirePgvec = !empty($runtime['pgvectorDimCompatible']) && ($runtime['embedProvider'] ?? '') !== 'pg_tsvector';

        $docIds = $repo->listApprovedDocIdsForReindex($mode, $targetModel, $requirePgvec);
        $runUuid = (string)Str::uuid();

        // Không có tài liệu nào cần reindex -> ghi nhận hoàn tất ngay (vẫn dọn cache lệch model)
        if ($docIds === []) {
            $run = UnitOfWork::withTransaction(static function (PDO $txPdo) use ($actorId, $runUuid, $mode, $targetModel, $targetDim): array {
                $txRepo = new AIRepository($txPdo);
                $txRepo->clearSemanticCache($mode === 'all' ? 'all' : 'mismatched_model', $targetModel);
                $created = $txRepo->createReindexRun($runUuid, $mode, $targetModel, $targetDim, [], $actorId, 'completed', true);
                (new AuditLogRepository($txPdo))->record(
                    $actorId,
                    'AI_RAG_REINDEX_TRIGGERED',
                    'rag_reindex_runs:' . $runUuid,
                    [
                        'mode' => $mode,
                        'targetModel' => $targetModel,
                        'totalDocs' => 0,
                        'queued' => false,
                    ]
                );
                return $created;
            });

            return [
                'queued' => false,
                'message' => 'Tất cả tài liệu đã duyệt hiện đều khớp mô hình embedding hiện hành; không có tài liệu nào cần lập chỉ mục lại.',
                'run' => $run,
            ];
        }

        // Tạo bản ghi `rag_reindex_runs` được bảo vệ nguyên tử bởi unique partial index `rag_reindex_runs_active_singleton_uidx`
        try {
            $run = UnitOfWork::withTransaction(static function (PDO $txPdo) use ($actorId, $runUuid, $mode, $targetModel, $targetDim, $docIds): array {
                $txRepo = new AIRepository($txPdo);
                $created = $txRepo->createReindexRun($runUuid, $mode, $targetModel, $targetDim, $docIds, $actorId, 'queued', false);
                (new AuditLogRepository($txPdo))->record(
                    $actorId,
                    'AI_RAG_REINDEX_TRIGGERED',
                    'rag_reindex_runs:' . $runUuid,
                    [
                        'mode' => $mode,
                        'targetModel' => $targetModel,
                        'totalDocs' => count($docIds),
                    ]
                );
                return $created;
            });
        } catch (\PDOException $e) {
            if ((string)$e->getCode() === '23505') {
                throw new AppError(
                    'Đang có một tiến trình lập chỉ mục lại RAG khác đang chạy hoặc chờ xử lý. Vui lòng đợi hoàn tất trước khi kích hoạt lượt mới.',
                    409,
                    'RAG_REINDEX_ALREADY_RUNNING',
                    ['activeRun' => $repo->getActiveReindexRun()]
                );
            }
            throw $e;
        }

        $queueConn = strtolower(trim((string)config('queue.default', 'sync')));
        $isQueueFaked = Queue::getFacadeRoot() instanceof QueueFake;
        $isAsync = ($queueConn !== 'sync') || $isQueueFaked;

        ReindexRagBatchJob::dispatch($runUuid);

        // Nếu đang ở chế độ sync thật, đọc lại bản ghi đã hoàn tất để trả kết quả mới nhất
        $latestRun = $isAsync ? $run : ($repo->findReindexRunByUuid($runUuid, false) ?? $run);

        return [
            'queued' => $isAsync,
            'queueConnection' => $queueConn,
            'message' => $isAsync
                ? sprintf('Đã đưa %d tài liệu vào hàng đợi lập chỉ mục lại cuốn chiếu.', count($docIds))
                : sprintf('Đã hoàn tất lập chỉ mục lại cuốn chiếu %d tài liệu.', count($docIds)),
            'run' => $latestRun,
        ];
    }

    /**
     * `GET /api/ai/observability/reindex/{runUuid}` — Đọc tiến độ chi tiết của 1 lượt reindex.
     *
     * @return array<string, mixed>
     */
    public function getRagReindexRun(string $runUuid): array
    {
        $repo = new AIRepository(DatabaseConnection::getInstance());
        $staleMins = max(5, (int)(Env::get('RAG_REINDEX_STALE_MINUTES', '30') ?? '30'));
        $repo->recoverStaleReindexRuns($staleMins);
        $run = $repo->findReindexRunByUuid($runUuid, false);
        if ($run === null) {
            throw new NotFoundException('Không tìm thấy tiến trình lập chỉ mục lại RAG');
        }
        return ['run' => $run];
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
        $detailed = $this->callLlmWithRagContextDetailed($cfg, $prompt, $docs, $history, $contextHint, $isExamMode);
        return $detailed !== null ? $detailed['text'] : null;
    }

    /**
     * @param array{provider: string, apiKey: string, model: string, baseUrl: string} $cfg
     * @param array<int, array<string, mixed>> $docs
     * @param array<int, array{role: string, content: string}> $history
     * @return array{text: string, usage: ?array<string, mixed>, model: string}|null
     */
    private function callLlmWithRagContextDetailed(
        array $cfg,
        string $prompt,
        array $docs,
        array $history = [],
        string $contextHint = '',
        bool $isExamMode = false,
        string $adaptiveInstruction = '',
        ?string $imageBase64 = null,
        ?string $imageMime = null,
        ?string $audioBase64 = null,
        ?string $audioMime = null
    ): ?array {
        $contextBlocks = [];
        foreach ($docs as $doc) {
            $contextBlocks[] = sprintf(
                "Tài liệu: %s (Nguồn: %s)\nNội dung: %s",
                $doc['ten_tai_lieu'] ?? '',
                $doc['nguon'] ?? 'Chương trình THPT',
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

        $systemInstruction = "Bạn là Cosmos, gia sư AI ôn thi tốt nghiệp THPT của hệ thống Astrapeidia. "
            . "Trả lời câu hỏi học thuật THPT bằng tiếng Việt rõ ràng, từng bước, dùng LaTeX ($...$) cho công thức toán/lý/hóa, ưu tiên sử dụng thông tin từ Kho tri thức được cung cấp dưới đây và không tự bịa nguồn trích dẫn. "
            . "Nếu có hình ảnh hoặc đoạn ghi âm đính kèm, hãy đọc kỹ đề bài trong ảnh hoặc lắng nghe trực tiếp đoạn ghi âm để phản hồi chính xác (nếu là luyện nói Tiếng Anh: chép lại, nhận xét phát âm & ngữ pháp)."
            . $adaptiveInstruction
            . $examRule
            . $hintRule
            . "\n\nKHO TRI THỨC ĐÃ DUYỆT:\n" . $contextText;

        $messages = array_slice($history, -8);
        $messages[] = ['role' => 'user', 'content' => $prompt];

        return self::invokeLlmDetailed(
            $cfg,
            $systemInstruction,
            $messages,
            0.2,
            1200,
            $imageBase64,
            $imageMime,
            $audioBase64,
            $audioMime
        );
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
        $detailed = self::invokeLlmDetailed($cfg, $systemInstruction, $messages, $temperature, $maxOutputTokens);
        return $detailed !== null ? $detailed['text'] : null;
    }

    /**
     * @param array{provider: string, apiKey: string, model: string, baseUrl: string} $cfg
     * @param array<int, array{role: string, content: string}> $messages
     * @return array{text: string, usage: ?array<string, mixed>, model: string}|null
     */
    private static function invokeLlmDetailed(
        array $cfg,
        string $systemInstruction,
        array $messages,
        float $temperature,
        int $maxOutputTokens,
        ?string $imageBase64 = null,
        ?string $imageMime = null,
        ?string $audioBase64 = null,
        ?string $audioMime = null
    ): ?array {
        if (!function_exists('curl_init') || $cfg['apiKey'] === '') {
            return null;
        }

        if ($cfg['provider'] === 'openai') {
            $url = $cfg['baseUrl'] ?: 'https://api.openai.com/v1/chat/completions';
            $modelName = $cfg['model'] ?: 'gpt-4o-mini';
            $apiMsgs = [['role' => 'system', 'content' => $systemInstruction]];
            foreach ($messages as $m) {
                $role = ($m['role'] ?? 'user') === 'assistant' ? 'assistant' : 'user';
                $apiMsgs[] = ['role' => $role, 'content' => (string)($m['content'] ?? '')];
            }
            $payload = json_encode([
                'model' => $modelName,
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
            if (!is_string($text) || trim($text) === '') {
                return null;
            }
            $usage = is_array($decoded['usage'] ?? null)
                ? $decoded['usage']
                : (is_array($decoded['usageMetadata'] ?? null) ? $decoded['usageMetadata'] : null);
            return [
                'text' => trim($text),
                'usage' => $usage,
                'model' => is_string($decoded['model'] ?? null) ? $decoded['model'] : $modelName,
            ];
        }

        // Gemini native REST API with multimodal (image/audio) & automatic model fallback
        $contents = [];
        $lastIdx = count($messages) - 1;
        foreach ($messages as $idx => $m) {
            $role = ($m['role'] ?? 'user') === 'assistant' ? 'model' : 'user';
            $parts = [['text' => (string)($m['content'] ?? '')]];
            if ($idx === $lastIdx && $role === 'user') {
                if ($imageBase64 !== null && $imageBase64 !== '') {
                    $rawImg = preg_replace('/^data:[^;]+;base64,/', '', $imageBase64) ?? '';
                    if ($rawImg !== '' && strlen($rawImg) < 3_500_000) {
                        $parts[] = [
                            'inline_data' => [
                                'mime_type' => ($imageMime !== null && $imageMime !== '') ? $imageMime : 'image/jpeg',
                                'data' => $rawImg,
                            ],
                        ];
                    }
                }
                if ($audioBase64 !== null && $audioBase64 !== '') {
                    $rawAud = preg_replace('/^data:[^;]+;base64,/', '', $audioBase64) ?? '';
                    if ($rawAud !== '' && strlen($rawAud) < 4_500_000) {
                        $parts[] = [
                            'inline_data' => [
                                'mime_type' => ($audioMime !== null && $audioMime !== '') ? $audioMime : 'audio/webm',
                                'data' => $rawAud,
                            ],
                        ];
                    }
                }
            }
            $contents[] = ['role' => $role, 'parts' => $parts];
        }

        $modelsToTry = self::resolveGeminiModelChain($cfg['model'] ?? null);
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
                CURLOPT_HTTPHEADER => [
                    'Content-Type: application/json',
                    'x-goog-api-key: ' . $cfg['apiKey'],
                ],
            ]);
            $raw = curl_exec($ch);
            $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);

            if (is_string($raw) && $status >= 200 && $status < 300) {
                $decoded = json_decode($raw, true);
                $candParts = $decoded['candidates'][0]['content']['parts'] ?? [];
                $textChunks = [];
                if (is_array($candParts)) {
                    foreach ($candParts as $p) {
                        if (is_array($p) && is_string($p['text'] ?? null)) {
                            $textChunks[] = $p['text'];
                        }
                    }
                }
                $text = trim(implode('', $textChunks));
                if ($text !== '') {
                    return [
                        'text' => $text,
                        'usage' => is_array($decoded['usageMetadata'] ?? null) ? $decoded['usageMetadata'] : null,
                        'model' => $model,
                    ];
                }
            }
        }

        return null;
    }
}
