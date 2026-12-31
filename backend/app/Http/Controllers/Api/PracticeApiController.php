<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Practice\Controllers\PracticeController;

final class PracticeApiController
{
    public function __construct(private readonly PracticeController $controller)
    {
    }

    public function listExercises(Request $request): JsonResponse
    {
        return $this->controller->listExercises($request);
    }

    public function getQuota(Request $request): JsonResponse
    {
        return $this->controller->getQuota($request);
    }

    public function getActiveSession(Request $request): JsonResponse
    {
        return $this->controller->getActiveSession($request);
    }

    public function getSessionById(Request $request): JsonResponse
    {
        return $this->controller->getSessionById($request);
    }

    public function abandonSession(Request $request): JsonResponse
    {
        return $this->controller->abandonSession($request);
    }

    public function startSession(Request $request): JsonResponse
    {
        return $this->controller->startSession($request);
    }

    public function saveAnswers(Request $request): JsonResponse
    {
        return $this->controller->saveAnswers($request);
    }

    public function submitSession(Request $request): JsonResponse
    {
        return $this->controller->submitSession($request);
    }

    public function listMistakes(Request $request): JsonResponse
    {
        return $this->controller->listMistakes($request);
    }

    public function resolveMistake(Request $request): JsonResponse
    {
        return $this->controller->resolveMistake($request);
    }

    public function getPlacementQuestions(Request $request): JsonResponse
    {
        return $this->controller->getPlacementQuestions($request);
    }

    public function gradePlacement(Request $request): JsonResponse
    {
        return $this->controller->gradePlacement($request);
    }
}
