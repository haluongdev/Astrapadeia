<?php

declare(strict_types=1);

namespace Scholyx\Modules\AI\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\AI\Services\AIService;

final class AIController
{
    public function __construct(private readonly AIService $service = new AIService())
    {
    }

    public function status(Request $req): JsonResponse
    {
        $account = ScholyxRequestInput::account($req);
        return ScholyxJsonResponse::noStore($this->service->getStatus($account['id'] ?? null));
    }

    public function history(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->getHistory(ScholyxRequestInput::actorId($req)));
    }

    public function chat(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->service->chat(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req))
        );
    }

    public function feedback(Request $req): JsonResponse
    {
        $messageId = (int)ScholyxRequestInput::route($req, 'messageId', '0');
        return ScholyxJsonResponse::make(
            $this->service->submitFeedback(ScholyxRequestInput::actorId($req), $messageId, ScholyxRequestInput::body($req))
        );
    }

    public function explainMistake(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->service->explainMistake(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req))
        );
    }

    public function listRagDocuments(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->listRagDocuments($req->query()));
    }

    public function getRagDocument(Request $req): JsonResponse
    {
        $docId = (string)ScholyxRequestInput::route($req, 'docId', '');
        return ScholyxJsonResponse::noStore($this->service->getRagDocument($docId));
    }

    public function saveRagDocument(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->service->saveRagDocument(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req))
        );
    }

    public function updateRagDocumentStatus(Request $req): JsonResponse
    {
        $docId = (string)ScholyxRequestInput::route($req, 'docId', '');
        $body = ScholyxRequestInput::body($req);
        $status = (string)($body['status'] ?? '');
        return ScholyxJsonResponse::make(
            $this->service->updateRagDocumentStatus(ScholyxRequestInput::actorId($req), $docId, $status)
        );
    }

    public function uploadRagDocumentFile(Request $req): JsonResponse
    {
        $docId = (string)ScholyxRequestInput::route($req, 'docId', '');
        return ScholyxJsonResponse::make(
            $this->service->uploadRagDocumentFile(
                ScholyxRequestInput::actorId($req),
                $docId,
                $req->file('file')
            )
        );
    }

    public function indexRagDocument(Request $req): JsonResponse
    {
        $docId = (string)ScholyxRequestInput::route($req, 'docId', '');
        $result = $this->service->enqueueRagIndexing($docId);
        return ScholyxJsonResponse::make($result, !empty($result['queued']) ? 202 : 200);
    }

    public function generateDraftQuestions(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->service->generateDraftQuestions(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req)),
            201
        );
    }

    public function listDraftQuestions(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->listDraftQuestions());
    }

    public function updateDraftQuestion(Request $req): JsonResponse
    {
        $questionId = (string)ScholyxRequestInput::route($req, 'questionId', '');
        return ScholyxJsonResponse::noStore(
            $this->service->updateDraftQuestion(ScholyxRequestInput::actorId($req), $questionId, ScholyxRequestInput::body($req))
        );
    }

    public function approveDraftQuestion(Request $req): JsonResponse
    {
        $questionId = (string)ScholyxRequestInput::route($req, 'questionId', '');
        return ScholyxJsonResponse::make(
            $this->service->approveDraftQuestion(ScholyxRequestInput::actorId($req), $questionId, ScholyxRequestInput::body($req))
        );
    }

    public function rejectDraftQuestion(Request $req): JsonResponse
    {
        $questionId = (string)ScholyxRequestInput::route($req, 'questionId', '');
        return ScholyxJsonResponse::make(
            $this->service->rejectDraftQuestion(ScholyxRequestInput::actorId($req), $questionId)
        );
    }

    public function getQuickMatrixAvailability(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->service->getQuickMatrixAvailability($req->query())
        );
    }

    public function generateExamFromMatrix(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->service->generateExamFromMatrix(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req)),
            201
        );
    }

    public function getAiConfig(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->getAiConfig());
    }

    public function updateAiConfig(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->service->updateAiConfig(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req))
        );
    }

    public function testAiConnection(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->testAiConnection(ScholyxRequestInput::body($req)));
    }

    public function observabilitySummary(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->getObservabilitySummary($req->query()));
    }

    public function observabilityLogs(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->listRagQueryLogs($req->query()));
    }

    public function observabilityFeedback(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->listAiFeedbackIssues($req->query()));
    }

    public function resolveObservabilityFeedback(Request $req): JsonResponse
    {
        $messageId = (int)ScholyxRequestInput::route($req, 'messageId', '0');
        return ScholyxJsonResponse::make(
            $this->service->resolveAiFeedbackIssue(
                ScholyxRequestInput::actorId($req),
                $messageId,
                ScholyxRequestInput::body($req)
            )
        );
    }

    public function exportObservabilityFeedbackJsonl(Request $req): Response
    {
        $jsonl = $this->service->exportAiFeedbackJsonl($req->query());
        return new Response($jsonl, 200, [
            'Content-Type' => 'application/x-ndjson; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="ai-feedback-golden-qa.jsonl"',
            'Cache-Control' => 'no-store',
        ]);
    }

    public function ragHealth(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->service->getRagHealth(ScholyxRequestInput::actorId($req))
        );
    }

    public function clearSemanticCache(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->service->clearSemanticCache(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req))
        );
    }

    public function triggerRagReindex(Request $req): JsonResponse
    {
        $res = $this->service->triggerRagReindex(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req));
        return ScholyxJsonResponse::make($res, !empty($res['queued']) ? 202 : 200);
    }

    public function getRagReindexRun(Request $req): JsonResponse
    {
        $runUuid = (string)ScholyxRequestInput::route($req, 'runUuid', '');
        return ScholyxJsonResponse::noStore($this->service->getRagReindexRun($runUuid));
    }
}
