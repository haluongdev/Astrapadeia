<?php

declare(strict_types=1);

namespace Scholyx\Modules\Practice\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Practice\Services\PracticeService;

final class PracticeController
{
    public function __construct(private readonly PracticeService $service = new PracticeService())
    {
    }

    public function listExercises(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->listExercises([
            'subjectId' => $req->query('subjectId'),
            'topicId' => $req->query('topicId'),
        ]));
    }

    public function getQuota(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->getQuota(ScholyxRequestInput::actorId($req)));
    }

    public function getActiveSession(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->getActiveSession(ScholyxRequestInput::actorId($req)));
    }

    public function getSessionById(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->getSessionById(ScholyxRequestInput::actorId($req), ScholyxRequestInput::route($req, 'attemptId')));
    }

    public function abandonSession(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->abandonSession(ScholyxRequestInput::actorId($req), ScholyxRequestInput::route($req, 'attemptId')));
    }

    public function startSession(Request $req): JsonResponse
    {
        $result = $this->service->startSession(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req));
        return ScholyxJsonResponse::make($result, 201);
    }

    public function saveAnswers(Request $req): JsonResponse
    {
        $result = $this->service->saveAnswers(ScholyxRequestInput::actorId($req), ScholyxRequestInput::route($req, 'attemptId'), ScholyxRequestInput::body($req));
        return ScholyxJsonResponse::make($result);
    }

    public function submitSession(Request $req): JsonResponse
    {
        $result = $this->service->submitSession(ScholyxRequestInput::actorId($req), ScholyxRequestInput::route($req, 'attemptId'), ScholyxRequestInput::body($req));
        return ScholyxJsonResponse::make($result);
    }

    public function listMistakes(Request $req): JsonResponse
    {
        $includeResolved = (string)$req->query('includeResolved', 'false') === 'true';
        return ScholyxJsonResponse::make($this->service->listMistakes(ScholyxRequestInput::actorId($req), $includeResolved));
    }

    public function resolveMistake(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->resolveMistake(ScholyxRequestInput::actorId($req), ScholyxRequestInput::route($req, 'questionId')));
    }

    public function getPlacementQuestions(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->getPlacementQuestions(
            ScholyxRequestInput::actorId($req),
            [
                'subjectId' => $req->query('subjectId'),
                'limit' => $req->query('limit'),
            ]
        ));
    }

    public function gradePlacement(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->gradePlacement(
            ScholyxRequestInput::actorId($req),
            ScholyxRequestInput::body($req)
        ));
    }
}
