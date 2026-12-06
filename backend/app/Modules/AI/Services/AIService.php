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
 * AIService — Hybrid AI Orchestrator (Python FastAPI RAG/Quiz Microservice + Gemini REST Fallback + PostgreSQL Local RAG).
 *
 * - Keeps PHP as the single gateway (Auth, RBAC, daily quota `han_muc_ai_ngay`, `phien_hoi_thoai`, `tin_nhan_ai`).
 * - Delegates semantic vector RAG, multi-turn chat, document chunking/indexing, and 3-format THPT question generation
 *   to the internal Python AI service (`AI_SERVICE_URL` + `X-Internal-Key`) when available.
 * - Falls back gracefully to Gemini REST API or PostgreSQL `tai_lieu_tri_thuc` keyword RAG when Python AI service is offline.
 * - Strictly enforces `da_duyet = true AND trang_thai = 'approved'` for RAG retrieval, and `da_duyet = false` for AI-generated draft questions.
 */
final class AIService
{
    public static function isGeminiConfigured(): bool
    {
        $key = trim((string)(Env::get('GEMINI_API_KEY', '') ?? ''));
        return $key !== '' && strlen($key) >= 20;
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
     * Returns null when not configured or unreachable so callers can gracefully fall back.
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
     * @return array<string, mixed>
     */
    public function getStatus(?string $accountId = null): array
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $aiEnabled = $repo->isAiEnabledInSystemSettings();
        $geminiConfigured = self::isGeminiConfigured();
        $pythonConfigured = self::isPythonAiConfigured();
        $pythonReachable = $pythonConfigured && self::checkPythonHealth();

        $approvedDocs = $repo->retrieveApprovedKnowledgeDocs('', null, 10);
        $quota = $accountId ? $repo->getQuota($accountId) : null;

        if ($pythonReachable) {
            $provider = 'python_rag_service';
            $mode = 'live_python_rag';
            $notice = 'Trợ lý AI đang kết nối Python AI Service (Vector RAG đa ngữ + Gemini/LLM).';
        } elseif ($geminiConfigured) {
            $provider = 'gemini';
            $mode = 'live_gemini_rag';
            $notice = 'Trợ lý AI đã kết nối Gemini API kèm truy xuất kho tri thức RAG PostgreSQL.';
        } else {
            $provider = 'local_rag_knowledge_base';
            $mode = 'rag_local_demo';
            $notice = 'Chưa cấu hình GEMINI_API_KEY hoặc AI_SERVICE_URL chưa chạy. Hệ thống đang hoạt động ở Chế độ Tra cứu Kho Tri thức Nội bộ (RAG Local Demo) từ các tài liệu đã duyệt trong PostgreSQL.';
        }

        return [
            'enabled' => $aiEnabled,
            'provider' => $provider,
            'providerConfigured' => $pythonReachable || $geminiConfigured,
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

        if ($prompt === '' || mb_strlen($prompt) > 2000) {
            throw new BadRequestException('Nội dung câu hỏi không hợp lệ (tối đa 2000 ký tự)');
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
            $recentHistory = $repo->getRecentSessionHistory($ensuredSessionId, 10);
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
                    'providerConfigured' => self::isGeminiConfigured() || self::isPythonAiConfigured(),
                    'quota' => $repo->getQuota($accountId),
                ];
            }

            if (
                str_contains($lower, 'chứng khoán')
                || str_contains($lower, 'bitcoin')
                || str_contains($lower, 'đánh bạc')
                || str_contains($lower, 'cá độ')
            ) {
                $scopeReply = 'Trợ lý Cosmos được thiết kế chuyên biệt để hỗ trợ học tập và ôn thi tốt nghiệp THPT theo Chương trình GDPT 2018. Yêu cầu này nằm ngoài phạm vi học tập THPT, bạn hãy đặt câu hỏi liên quan đến kiến thức môn học nhé!';
                $latencyMs = (int)round((microtime(true) - $startTime) * 1000);
                $aiMessageId = $repo->appendMessage($ensuredSessionId, 'ai', $scopeReply, [], $latencyMs);

                return [
                    'sessionId' => $ensuredSessionId,
                    'userMessageId' => $userMessageId,
                    'aiMessageId' => $aiMessageId,
                    'reply' => $scopeReply,
                    'sources' => [],
                    'mode' => 'scope_guardrail',
                    'providerConfigured' => self::isGeminiConfigured() || self::isPythonAiConfigured(),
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
            $rewrittenQuery = null;
            $confidenceScore = null;
            $grounded = false;
            $geminiConfigured = self::isGeminiConfigured();
            $mode = 'rag_local_demo';
            $replyText = '';

            // 1. Primary path: Python AI Microservice (`/chat` with vector RAG + multi-turn history)
            if (self::isPythonAiConfigured()) {
                $pyRes = self::callPythonAiService('/chat', [
                    'question' => $prompt,
                    'history' => $recentHistory,
                    'top_k' => 5,
                    'ma_mon' => $resolvedSubject,
                    'ma_chu_de' => $resolvedTopic,
                    'khoi_lop' => $resolvedGrade,
                    'context_hint' => $contextHint,
                    'is_exam_mode' => $isExamMode,
                ]);
                if ($pyRes !== null && is_string($pyRes['answer'] ?? null) && trim($pyRes['answer']) !== '') {
                    $replyText = trim($pyRes['answer']);
                    $mode = 'live_python_rag';
                    $rewrittenQuery = isset($pyRes['rewritten_query']) ? (string)$pyRes['rewritten_query'] : null;
                    $confidenceScore = isset($pyRes['confidence_score']) ? (float)$pyRes['confidence_score'] : null;
                    $grounded = !empty($pyRes['grounded']);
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

            // 2. Secondary path: Direct Gemini REST API / Local PostgreSQL Keyword RAG
            if ($replyText === '') {
                $docs = $repo->retrieveApprovedKnowledgeDocs($prompt, $resolvedSubject, 3);
                foreach ($docs as $d) {
                    $srcLabel = trim((string)($d['ten_tai_lieu'] ?? ''));
                    if (!empty($d['nguon'])) {
                        $srcLabel .= ' (' . trim((string)$d['nguon']) . ')';
                    }
                    if ($srcLabel !== '' && !in_array($srcLabel, $realSources, true)) {
                        $realSources[] = $srcLabel;
                    }
                }

                if ($geminiConfigured) {
                    $geminiReply = $this->callGeminiWithRagContext($prompt, $docs, $contextHint, $isExamMode);
                    if ($geminiReply !== null) {
                        $replyText = $geminiReply;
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
                'rewrittenQuery' => $rewrittenQuery,
                'confidenceScore' => $confidenceScore,
                'grounded' => $grounded,
                'isExamMode' => $isExamMode,
                'mode' => $mode,
                'providerConfigured' => ($mode === 'live_python_rag') || $geminiConfigured,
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
     * Indexes a RAG document via Python `/index/document` (semantic embedding + pgvector/jsonb),
     * falling back to PHP paragraph chunking + PostgreSQL `ts_vector` if Python AI Service is offline.
     *
     * @return array<string, mixed>
     */
    public function indexRagDocument(string $docId): array
    {
        $pdo = DatabaseConnection::getInstance();
        $repo = new AIRepository($pdo);
        $doc = $repo->findRagDocument($docId);
        if (!$doc) {
            throw new NotFoundException('Không tìm thấy tài liệu tri thức để lập chỉ mục');
        }

        if (self::isPythonAiConfigured()) {
            $pyRes = self::callPythonAiService('/index/document', [
                'ma_tai_lieu' => $docId,
                'file_path' => $doc['duong_dan_tep'] ?: null,
                'raw_text' => (string)($doc['noi_dung'] ?? ''),
            ], 60);

            if ($pyRes !== null && isset($pyRes['so_doan'])) {
                $chunkCount = (int)$pyRes['so_doan'];
                $repo->updateRagIndexStats($docId, $chunkCount);
                return [
                    'ma_tai_lieu' => $docId,
                    'so_doan' => $chunkCount,
                    'embedding_model' => (string)($pyRes['embedding_model'] ?? 'intfloat/multilingual-e5-base'),
                    'engine' => 'python_vector_indexer',
                ];
            }
        }

        $rawText = trim((string)($doc['noi_dung'] ?? ''));
        if ($rawText === '') {
            return [
                'ma_tai_lieu' => $docId,
                'so_doan' => 0,
                'embedding_model' => 'none',
                'engine' => 'php_fallback',
            ];
        }

        $chunks = $this->chunkTextFallback($rawText, 600);
        $chunkCount = $repo->replaceFallbackChunks($docId, $chunks);

        return [
            'ma_tai_lieu' => $docId,
            'so_doan' => $chunkCount,
            'embedding_model' => 'pg-tsvector-fallback',
            'engine' => 'php_tsvector_fallback',
        ];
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

        if (count($generatedItems) === 0 && self::isGeminiConfigured()) {
            $engine = 'gemini_rest_fallback';
            $generatedItems = $this->generateQuestionsWithGeminiFallback(
                $doc,
                $count,
                $format,
                $levels ? $levels[0] : 'hieu'
            );
        }

        if (count($generatedItems) === 0) {
            throw new BadRequestException(
                'Không thể sinh câu hỏi tự động: Python AI Service chưa chạy và GEMINI_API_KEY chưa được cấu hình.'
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
    // Helpers & Fallbacks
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
    private function callGeminiWithRagContext(
        string $prompt,
        array $docs,
        string $contextHint = '',
        bool $isExamMode = false
    ): ?string {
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

        $systemInstruction = "Bạn là Cosmos, trợ lý học tập ôn thi tốt nghiệp THPT của hệ thống Astrapeidia (Chương trình GDPT 2018). "
            . "Chỉ trả lời các câu hỏi học thuật THPT bằng tiếng Việt rõ ràng, chính xác, ưu tiên sử dụng thông tin từ Kho tri thức được cung cấp dưới đây và không tự bịa nguồn trích dẫn."
            . $examRule
            . $hintRule
            . "\n\nKHO TRI THỨC ĐÃ DUYỆT:\n" . $contextText;

        return $this->invokeGemini($apiKey, $model, $systemInstruction, $prompt, 0.2, 1024);
    }

    /**
     * @param array<string, mixed> $doc
     * @return array<int, array<string, mixed>>
     */
    private function generateQuestionsWithGeminiFallback(array $doc, int $count, string $format, string $level): array
    {
        $apiKey = trim((string)(Env::get('GEMINI_API_KEY', '') ?? ''));
        $model = trim((string)(Env::get('GEMINI_MODEL', 'gemini-2.0-flash') ?? 'gemini-2.0-flash'));
        if ($apiKey === '') {
            return [];
        }

        $content = mb_substr((string)($doc['noi_dung'] ?? ''), 0, 5000, 'UTF-8');
        $prompt = sprintf(
            "Tạo %d câu hỏi tiếng Việt chuẩn đề thi THPT (dạng '%s', mức '%s') dựa trên tài liệu '%s'. "
            . "Trả về JSON array, mỗi phần tử gồm: dinh_dang_cau, muc_do, noi_dung, loi_giai, và:\n"
            . "- Nếu nhieu_lua_chon: du_lieu_cau_hoi: {\"phuong_an\":[4 chuỗi]}, dap_an_dung: {\"index\":0..3,\"dap_an\":\"A|B|C|D\"}\n"
            . "- Nếu dung_sai: du_lieu_cau_hoi: {\"menh_de\":[{\"id\":\"a\",\"text\":\"...\"},...]}, dap_an_dung: {\"menh_de\":{\"a\":true,\"b\":false,\"c\":true,\"d\":false}}\n"
            . "- Nếu tra_loi_ngan: du_lieu_cau_hoi: {\"don_vi\":\"\"}, dap_an_dung: {\"gia_tri\":\"...\"}\n\nTÀI LIỆU:\n%s",
            $count,
            $format,
            $level,
            (string)($doc['ten_tai_lieu'] ?? ''),
            $content
        );

        $raw = $this->invokeGemini($apiKey, $model, 'Chỉ trả về JSON array hợp lệ.', $prompt, 0.2, 2048);
        if ($raw === null) {
            return [];
        }
        $cleaned = preg_replace('/^```(?:json)?\s*|\s*```$/im', '', trim($raw)) ?? $raw;
        $decoded = json_decode($cleaned, true);
        return is_array($decoded) ? $decoded : [];
    }

    private function invokeGemini(
        string $apiKey,
        string $model,
        string $systemInstruction,
        string $userPrompt,
        float $temperature,
        int $maxOutputTokens
    ): ?string {
        if (!function_exists('curl_init')) {
            return null;
        }
        $url = sprintf(
            'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s',
            urlencode($model),
            urlencode($apiKey)
        );
        $payload = json_encode([
            'systemInstruction' => ['parts' => [['text' => $systemInstruction]]],
            'contents' => [['role' => 'user', 'parts' => [['text' => $userPrompt]]]],
            'generationConfig' => ['temperature' => $temperature, 'maxOutputTokens' => $maxOutputTokens],
        ], JSON_UNESCAPED_UNICODE);

        $ch = curl_init($url);
        if ($ch === false) {
            return null;
        }
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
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
