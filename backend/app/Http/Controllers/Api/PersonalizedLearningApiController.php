<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\PersonalizedLearning\Controllers\PersonalizedLearningController;

final class PersonalizedLearningApiController
{
    public function __construct(private readonly PersonalizedLearningController $controller = new PersonalizedLearningController())
    {
    }

    public function getRoadmap(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->getRoadmap(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function generateRoadmap(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->generateRoadmap(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function updateTaskStatus(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->updateTaskStatus(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function getComprehensiveReview(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->getComprehensiveReview(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function getCountdown(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->getCountdown(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
