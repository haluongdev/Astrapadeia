<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\AI\Controllers\AIController;
use Scholyx\Modules\AI\Services\AIService;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class AIApiController
{
    public function __construct(
        private readonly AIController $controller = new AIController(),
        private readonly AIService $service = new AIService()
    ) {
    }

    public function status(Request $request): JsonResponse
    {
        return $this->controller->status($request);
    }

    public function history(Request $request): JsonResponse
    {
        return $this->controller->history($request);
    }

    public function chat(Request $request): JsonResponse
    {
        return $this->controller->chat($request);
    }

    public function feedback(Request $request): JsonResponse
    {
        return $this->controller->feedback($request);
    }

    public function explainMistake(Request $request): JsonResponse
    {
        return $this->controller->explainMistake($request);
    }

    public function listRagDocuments(Request $request): JsonResponse
    {
        return $this->controller->listRagDocuments($request);
    }

    public function getRagDocument(Request $request): JsonResponse
    {
        return $this->controller->getRagDocument($request);
    }

    public function saveRagDocument(Request $request): JsonResponse
    {
        return $this->controller->saveRagDocument($request);
    }

    public function updateRagDocumentStatus(Request $request): JsonResponse
    {
        return $this->controller->updateRagDocumentStatus($request);
    }

    public function uploadRagDocumentFile(Request $request): JsonResponse
    {
        return $this->controller->uploadRagDocumentFile($request);
    }

    public function indexRagDocument(Request $request): JsonResponse
    {
        return $this->controller->indexRagDocument($request);
    }

    public function generateDraftQuestions(Request $request): JsonResponse
    {
        return $this->controller->generateDraftQuestions($request);
    }

    public function listDraftQuestions(Request $request): JsonResponse
    {
        return $this->controller->listDraftQuestions($request);
    }

    public function updateDraftQuestion(Request $request): JsonResponse
    {
        return $this->controller->updateDraftQuestion($request);
    }

    public function approveDraftQuestion(Request $request): JsonResponse
    {
        return $this->controller->approveDraftQuestion($request);
    }

    public function rejectDraftQuestion(Request $request): JsonResponse
    {
        return $this->controller->rejectDraftQuestion($request);
    }

    public function getQuickMatrixAvailability(Request $request): JsonResponse
    {
        return $this->controller->getQuickMatrixAvailability($request);
    }

    public function generateExamFromMatrix(Request $request): JsonResponse
    {
        return $this->controller->generateExamFromMatrix($request);
    }

    public function getAiConfig(Request $request): JsonResponse
    {
        return $this->controller->getAiConfig($request);
    }

    public function updateAiConfig(Request $request): JsonResponse
    {
        return $this->controller->updateAiConfig($request);
    }

    public function testAiConnection(Request $request): JsonResponse
    {
        return $this->controller->testAiConnection($request);
    }

    public function observabilitySummary(Request $request): JsonResponse
    {
        return $this->controller->observabilitySummary($request);
    }

    public function observabilityLogs(Request $request): JsonResponse
    {
        return $this->controller->observabilityLogs($request);
    }

    public function observabilityFeedback(Request $request): JsonResponse
    {
        return $this->controller->observabilityFeedback($request);
    }

    public function resolveObservabilityFeedback(Request $request): JsonResponse
    {
        return $this->controller->resolveObservabilityFeedback($request);
    }

    public function exportObservabilityFeedbackJsonl(Request $request): Response
    {
        return $this->controller->exportObservabilityFeedbackJsonl($request);
    }

    public function ragHealth(Request $request): JsonResponse
    {
        return $this->controller->ragHealth($request);
    }

    public function clearSemanticCache(Request $request): JsonResponse
    {
        return $this->controller->clearSemanticCache($request);
    }

    public function triggerRagReindex(Request $request): JsonResponse
    {
        return $this->controller->triggerRagReindex($request);
    }

    public function getRagReindexRun(Request $request): JsonResponse
    {
        return $this->controller->getRagReindexRun($request);
    }

    /**
     * Server-Sent Events (SSE) Streaming endpoint (`POST /api/ai/chat/stream`) for AI Tutor.
     * Kiến trúc 3 pha không giữ DB transaction trong lúc stream:
     * - Pha 1 (`prepareChatTurn`): chạy TRƯỚC khi mở `StreamedResponse` -> chặn 400/403 trước khi gửi header SSE.
     * - Pha 2 (`streamChatTurn`): proxy SSE thật ngoài DB transaction, flush từng frame ngay lập tức.
     * - Pha 3 (`finalizeChatTurn` / `refundChatTurn`): lưu tin nhắn AI sau khi stream xong hoặc hoàn quota tối đa 1 lần khi lỗi.
     */
    public function streamChat(Request $request): StreamedResponse
    {
        $service = app(AIService::class);
        $prep = $service->prepareChatTurn(
            ScholyxRequestInput::actorId($request),
            ScholyxRequestInput::body($request)
        );

        return new StreamedResponse(static function () use ($service, $prep): void {
            @ini_set('zlib.output_compression', '0');
            @ini_set('implicit_flush', '1');
            if (function_exists('set_time_limit')) {
                @set_time_limit(0);
            }

            // Xóa hết PHP output buffer đang mở ở HTTP SAPI (FPM/Apache/cli-server) để SSE flush tức thì.
            // Giữ nguyên buffer của PHPUnit khi chạy trong CLI (`PHP_SAPI === 'cli'`).
            $isCliTest = PHP_SAPI === 'cli' || PHP_SAPI === 'phpdbg';
            if (!$isCliTest) {
                while (ob_get_level() > 0) {
                    @ob_end_flush();
                }
            }

            $emit = static function (string $event, array $data) use ($isCliTest): void {
                echo 'event: ' . $event . "\n";
                echo 'data: ' . (json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}') . "\n\n";
                if (!$isCliTest && ob_get_level() > 0) {
                    @ob_flush();
                }
                flush();
            };

            $service->streamChatTurn($prep, $emit);
        }, 200, [
            'Content-Type' => 'text/event-stream; charset=utf-8',
            'Cache-Control' => 'no-cache, no-store, must-revalidate',
            'Connection' => 'keep-alive',
            'X-Accel-Buffering' => 'no',
        ]);
    }
}
