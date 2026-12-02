<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Lesson\Controllers\LessonController;

final class LessonApiController
{
    public function __construct(private readonly LessonController $controller = new LessonController())
    {
    }

    public function list(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->list(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function myProgress(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->myProgress(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function continueLearning(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->continueLearning(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function detail(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->detail(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function saveProgress(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->saveProgress(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
