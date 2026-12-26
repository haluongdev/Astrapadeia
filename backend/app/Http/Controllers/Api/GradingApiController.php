<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Grading\Controllers\GradingController;

final class GradingApiController
{
    public function __construct(private readonly GradingController $controller)
    {
    }

    public function listQueue(Request $request): JsonResponse
    {
        return $this->controller->listQueue($request);
    }

    public function history(Request $request): JsonResponse
    {
        return $this->controller->history($request);
    }

    public function attemptAnswers(Request $request): JsonResponse
    {
        return $this->controller->attemptAnswers($request);
    }

    public function regrade(Request $request): JsonResponse
    {
        return $this->controller->regrade($request);
    }
}
