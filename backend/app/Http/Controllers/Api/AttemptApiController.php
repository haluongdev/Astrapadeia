<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Attempt\Controllers\AttemptController;

final class AttemptApiController
{
    public function __construct(private readonly AttemptController $controller)
    {
    }

    public function myAttempts(Request $request): JsonResponse
    {
        return $this->controller->myAttempts($request);
    }

    public function detail(Request $request): JsonResponse
    {
        return $this->controller->detail($request);
    }

    public function saveAnswers(Request $request): JsonResponse
    {
        return $this->controller->saveAnswers($request);
    }

    public function submit(Request $request): JsonResponse
    {
        return $this->controller->submit($request);
    }
}
