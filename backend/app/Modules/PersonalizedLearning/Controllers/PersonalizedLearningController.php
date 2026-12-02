<?php

declare(strict_types=1);

namespace Scholyx\Modules\PersonalizedLearning\Controllers;

use Scholyx\Modules\PersonalizedLearning\Services\ComprehensiveReviewService;
use Scholyx\Modules\PersonalizedLearning\Services\PersonalizedLearningService;
use Scholyx\Shared\Http\Request;
use Scholyx\Shared\Http\Response;

final class PersonalizedLearningController
{
    public function __construct(
        private readonly PersonalizedLearningService $service = new PersonalizedLearningService(),
        private readonly ComprehensiveReviewService $reviewService = new ComprehensiveReviewService()
    ) {
    }

    public function getRoadmap(Request $req): Response
    {
        return Response::json($this->service->getMyRoadmap($req->actorId()));
    }

    public function generateRoadmap(Request $req): Response
    {
        $result = $this->service->generateOrRefreshRoadmap($req->actorId(), $req->body);
        return Response::json($result, 201);
    }

    public function updateTaskStatus(Request $req): Response
    {
        $result = $this->service->updateTaskStatus(
            $req->actorId(),
            $req->param('taskId'),
            $req->body['status'] ?? null
        );
        return Response::json($result);
    }

    public function getComprehensiveReview(Request $req): Response
    {
        return Response::noStoreJson(
            $this->reviewService->getComprehensiveReviewOverview($req->actorId(), $req->query)
        );
    }

    public function getCountdown(Request $req): Response
    {
        return Response::noStoreJson($this->reviewService->buildExamCountdown());
    }
}
