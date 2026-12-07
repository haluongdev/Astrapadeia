<?php

declare(strict_types=1);

namespace Scholyx\Modules\AI\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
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
        return ScholyxJsonResponse::noStore($this->service->chat(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req)));
    }

    public function feedback(Request $req): JsonResponse
    {
        $messageId = (int)ScholyxRequestInput::route($req, 'messageId', '0');
        return ScholyxJsonResponse::make($this->service->submitFeedback(ScholyxRequestInput::actorId($req), $messageId, ScholyxRequestInput::body($req)));
    }
}
