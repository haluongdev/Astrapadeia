<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Grading\Controllers\GradingController;

final class GradingApiController
{
    public function __construct(private readonly GradingController $controller = new GradingController())
    {
    }

    public function listQueue(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->listQueue(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function history(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->history(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function regrade(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->regrade(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
