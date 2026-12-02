<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Practice\Controllers\PracticeController;

final class PracticeApiController
{
    public function __construct(private readonly PracticeController $controller = new PracticeController())
    {
    }

    public function listExercises(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->listExercises(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function getQuota(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->getQuota(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function getActiveSession(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->getActiveSession(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function getSessionById(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->getSessionById(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function abandonSession(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->abandonSession(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function startSession(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->startSession(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function saveAnswers(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->saveAnswers(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function submitSession(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->submitSession(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function listMistakes(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->listMistakes(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function resolveMistake(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->resolveMistake(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
