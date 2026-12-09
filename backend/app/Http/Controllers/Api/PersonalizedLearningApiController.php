<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\PersonalizedLearning\Controllers\PersonalizedLearningController;

final class PersonalizedLearningApiController
{
    public function __construct(private readonly PersonalizedLearningController $controller)
    {
    }

    public function getRoadmap(Request $request): JsonResponse
    {
        return $this->controller->getRoadmap($request);
    }

    public function generateRoadmap(Request $request): JsonResponse
    {
        return $this->controller->generateRoadmap($request);
    }

    public function updateTaskStatus(Request $request): JsonResponse
    {
        return $this->controller->updateTaskStatus($request);
    }

    public function getComprehensiveReview(Request $request): JsonResponse
    {
        return $this->controller->getComprehensiveReview($request);
    }

    public function getCountdown(Request $request): JsonResponse
    {
        return $this->controller->getCountdown($request);
    }
}
