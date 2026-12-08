<?php

declare(strict_types=1);

namespace Scholyx\Modules\Analytics\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Analytics\Services\AnalyticsService;

final class AnalyticsController
{
    public function __construct(private readonly AnalyticsService $service = new AnalyticsService())
    {
    }

    public function studentAnalytics(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->getStudentAnalytics(ScholyxRequestInput::actorId($req), $req->query('subjectId')));
    }
}
