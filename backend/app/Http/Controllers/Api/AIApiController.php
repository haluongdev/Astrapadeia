<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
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

    public function status(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->status(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function history(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->history(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function chat(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->chat(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function feedback(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->feedback(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function listRagDocuments(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->listRagDocuments(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function saveRagDocument(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->saveRagDocument(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function updateRagDocumentStatus(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->updateRagDocumentStatus(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function indexRagDocument(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->indexRagDocument(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function generateDraftQuestions(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->generateDraftQuestions(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function listDraftQuestions(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->listDraftQuestions(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function approveDraftQuestion(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->approveDraftQuestion(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function rejectDraftQuestion(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->rejectDraftQuestion(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    /**
     * Server-Sent Events (SSE) Streaming endpoint (`POST /api/ai/chat/stream`) for AI Tutor.
     * Preserves all quota, safety, and RAG citations while streaming chunks in SSE format.
     */
    public function streamChat(Request $request): StreamedResponse
    {
        $domainReq = ScholyxHttpBridge::toDomainRequest($request);
        $result = $this->service->chat($domainReq->actorId(), $domainReq->body);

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
