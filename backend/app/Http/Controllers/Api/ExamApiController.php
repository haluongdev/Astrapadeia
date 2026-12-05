<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Exam\Controllers\ExamController;

final class ExamApiController
{
    public function __construct(private readonly ExamController $controller = new ExamController())
    {
    }

    public function list(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->list(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function activeSession(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->activeSession(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function attemptResult(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->attemptResult(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function submitAttempt(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->submitAttempt(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function detail(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->detail(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function statistics(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->statistics(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function leaderboard(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->leaderboard(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function startOrRecover(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->startOrRecover(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
