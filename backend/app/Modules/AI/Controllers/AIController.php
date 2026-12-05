<?php

declare(strict_types=1);

namespace Scholyx\Modules\AI\Controllers;

use Scholyx\Modules\AI\Services\AIService;
use Scholyx\Shared\Http\Request;
use Scholyx\Shared\Http\Response;
use Scholyx\Shared\Middleware\AuthMiddleware;

final class AIController
{
    public function __construct(private readonly AIService $service = new AIService())
    {
    }

    public function status(Request $req): Response
    {
        $account = AuthMiddleware::resolveOptionalAccount($req);
        return Response::noStoreJson($this->service->getStatus($account['id'] ?? null));
    }

    public function history(Request $req): Response
    {
        return Response::noStoreJson($this->service->getHistory($req->actorId()));
    }

    public function chat(Request $req): Response
    {
        return Response::noStoreJson($this->service->chat($req->actorId(), $req->body));
    }

    public function feedback(Request $req): Response
    {
        $messageId = (int)$req->param('messageId', '0');
        return Response::json($this->service->submitFeedback($req->actorId(), $messageId, $req->body));
    }

    public function listRagDocuments(Request $req): Response
    {
        return Response::noStoreJson($this->service->listRagDocuments());
    }

    public function saveRagDocument(Request $req): Response
    {
        return Response::json($this->service->saveRagDocument($req->actorId(), $req->body));
    }

    public function updateRagDocumentStatus(Request $req): Response
    {
        $docId = (string)$req->param('docId', '');
        $status = (string)($req->body['status'] ?? '');
        return Response::json($this->service->updateRagDocumentStatus($req->actorId(), $docId, $status));
    }

    public function indexRagDocument(Request $req): Response
    {
        $docId = (string)$req->param('docId', '');
        return Response::json($this->service->indexRagDocument($docId));
    }

    public function generateDraftQuestions(Request $req): Response
    {
        return Response::json($this->service->generateDraftQuestions($req->actorId(), $req->body), 201);
    }

    public function listDraftQuestions(Request $req): Response
    {
        return Response::noStoreJson($this->service->listDraftQuestions());
    }

    public function approveDraftQuestion(Request $req): Response
    {
        $questionId = (string)$req->param('questionId', '');
        return Response::json($this->service->approveDraftQuestion($questionId));
    }

    public function rejectDraftQuestion(Request $req): Response
    {
        $questionId = (string)$req->param('questionId', '');
        return Response::json($this->service->rejectDraftQuestion($questionId));
    }
}
