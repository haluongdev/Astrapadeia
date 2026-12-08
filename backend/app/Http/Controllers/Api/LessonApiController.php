<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Scholyx\Modules\Lesson\Controllers\LessonController;

final class LessonApiController
{
    public function __construct(private readonly LessonController $controller)
    {
    }

    public function list(Request $request): JsonResponse
    {
        return $this->controller->list($request);
    }

    public function myProgress(Request $request): JsonResponse
    {
        return $this->controller->myProgress($request);
    }

    public function continueLearning(Request $request): JsonResponse
    {
        return $this->controller->continueLearning($request);
    }

    public function detail(Request $request): JsonResponse
    {
        return $this->controller->detail($request);
    }

    public function saveProgress(Request $request): JsonResponse
    {
        return $this->controller->saveProgress($request);
    }
}
