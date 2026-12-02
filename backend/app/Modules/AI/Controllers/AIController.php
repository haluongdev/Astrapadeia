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
}
