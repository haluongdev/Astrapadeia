<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Analytics\Controllers\AnalyticsController;

final class AnalyticsApiController
{
    public function __construct(private readonly AnalyticsController $controller = new AnalyticsController())
    {
    }

    public function studentAnalytics(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->studentAnalytics(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
