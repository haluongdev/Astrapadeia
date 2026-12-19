<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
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

    public function saveRagDocument(Request $request): JsonResponse
    {
        return $this->controller->saveRagDocument($request);
    }

    public function updateRagDocumentStatus(Request $request): JsonResponse
    {
        return $this->controller->updateRagDocumentStatus($request);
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

    /**
     * Server-Sent Events (SSE) Streaming endpoint (`POST /api/ai/chat/stream`) for AI Tutor.
     * Preserves all quota, safety, and RAG citations while streaming chunks in SSE format.
     */
    public function streamChat(Request $request): StreamedResponse
    {
        $result = $this->service->chat(ScholyxRequestInput::actorId($request), ScholyxRequestInput::body($request));

        return new StreamedResponse(static function () use ($result): void {
            $reply = (string)($result['reply'] ?? '');
            $words = preg_split('/(\s+)/u', $reply, -1, PREG_SPLIT_DELIM_CAPTURE) ?: [$reply];
            $chunks = array_chunk($words, 6);

            foreach ($chunks as $chunk) {
                $tokenText = implode('', $chunk);
                echo 'event: token' . "\n";
                echo 'data: ' . json_encode(['text' => $tokenText], JSON_UNESCAPED_UNICODE) . "\n\n";
                if (ob_get_level() > 0) {
                    @ob_flush();
                }
                flush();
            }

            echo 'event: done' . "\n";
            echo 'data: ' . json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n\n";
            if (ob_get_level() > 0) {
                @ob_flush();
            }
            flush();
        }, 200, [
            'Content-Type' => 'text/event-stream; charset=utf-8',
            'Cache-Control' => 'no-cache, no-store, must-revalidate',
            'Connection' => 'keep-alive',
            'X-Accel-Buffering' => 'no',
        ]);
    }
}
