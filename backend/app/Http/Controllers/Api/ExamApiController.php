<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Exam\Controllers\ExamController;

final class ExamApiController
{
    public function __construct(private readonly ExamController $controller)
    {
    }

    public function list(Request $request): JsonResponse
    {
        return $this->controller->list($request);
    }

    public function activeSession(Request $request): JsonResponse
    {
        return $this->controller->activeSession($request);
    }

    public function attemptResult(Request $request): JsonResponse
    {
        return $this->controller->attemptResult($request);
    }

    public function submitAttempt(Request $request): JsonResponse
    {
        return $this->controller->submitAttempt($request);
    }

    public function detail(Request $request): JsonResponse
    {
        return $this->controller->detail($request);
    }

    public function statistics(Request $request): JsonResponse
    {
        return $this->controller->statistics($request);
    }

    public function leaderboard(Request $request): JsonResponse
    {
        return $this->controller->leaderboard($request);
    }

    public function startOrRecover(Request $request): JsonResponse
    {
        return $this->controller->startOrRecover($request);
    }
}
