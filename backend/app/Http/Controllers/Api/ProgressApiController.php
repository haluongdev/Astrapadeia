<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Scholyx\Modules\Progress\Controllers\ProgressController;

final class ProgressApiController
{
    public function __construct(private readonly ProgressController $controller)
    {
    }

    public function dashboard(Request $request): JsonResponse
    {
        return $this->controller->dashboard($request);
    }

    public function recordActivity(Request $request): JsonResponse
    {
        return $this->controller->recordActivity($request);
    }
}
