<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Scholyx\Modules\Analytics\Controllers\AnalyticsController;

final class AnalyticsApiController
{
    public function __construct(private readonly AnalyticsController $controller)
    {
    }

    public function studentAnalytics(Request $request): JsonResponse
    {
        return $this->controller->studentAnalytics($request);
    }
}
