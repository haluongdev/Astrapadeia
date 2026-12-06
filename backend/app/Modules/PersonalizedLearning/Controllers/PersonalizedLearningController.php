<?php

declare(strict_types=1);

namespace Scholyx\Modules\PersonalizedLearning\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\PersonalizedLearning\Services\ComprehensiveReviewService;
use Scholyx\Modules\PersonalizedLearning\Services\PersonalizedLearningService;

final class PersonalizedLearningController
{
    public function __construct(
        private readonly PersonalizedLearningService $service = new PersonalizedLearningService(),
        private readonly ComprehensiveReviewService $reviewService = new ComprehensiveReviewService()
    ) {
    }

    public function getRoadmap(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->getMyRoadmap(ScholyxRequestInput::actorId($req)));
    }

    public function generateRoadmap(Request $req): JsonResponse
    {
        $result = $this->service->generateOrRefreshRoadmap(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req));
        return ScholyxJsonResponse::make($result, 201);
    }

    public function updateTaskStatus(Request $req): JsonResponse
    {
        $result = $this->service->updateTaskStatus(
            ScholyxRequestInput::actorId($req),
            ScholyxRequestInput::route($req, 'taskId'),
            ScholyxRequestInput::body($req)['status'] ?? null
        );
        return ScholyxJsonResponse::make($result);
    }

    public function getComprehensiveReview(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->reviewService->getComprehensiveReviewOverview(ScholyxRequestInput::actorId($req), $req->query())
        );
    }

    public function getCountdown(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->reviewService->buildExamCountdown());
    }
}
