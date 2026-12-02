<?php

declare(strict_types=1);

namespace Scholyx\Modules\Practice\Controllers;

use Scholyx\Modules\Practice\Services\PracticeService;
use Scholyx\Shared\Http\Request;
use Scholyx\Shared\Http\Response;

final class PracticeController
{
    public function __construct(private readonly PracticeService $service = new PracticeService())
    {
    }

    public function listExercises(Request $req): Response
    {
        return Response::json($this->service->listExercises([
            'subjectId' => $req->queryParam('subjectId'),
            'topicId' => $req->queryParam('topicId'),
        ]));
    }

    public function getQuota(Request $req): Response
    {
        return Response::json($this->service->getQuota($req->actorId()));
    }

    public function getActiveSession(Request $req): Response
    {
        return Response::json($this->service->getActiveSession($req->actorId()));
    }

    public function getSessionById(Request $req): Response
    {
        return Response::json($this->service->getSessionById($req->actorId(), $req->param('attemptId')));
    }

    public function abandonSession(Request $req): Response
    {
        return Response::json($this->service->abandonSession($req->actorId(), $req->param('attemptId')));
    }

    public function startSession(Request $req): Response
    {
        $result = $this->service->startSession($req->actorId(), $req->body);
        return Response::json($result, 201);
    }

    public function saveAnswers(Request $req): Response
    {
        $result = $this->service->saveAnswers($req->actorId(), $req->param('attemptId'), $req->body);
        return Response::json($result);
    }

    public function submitSession(Request $req): Response
    {
        $result = $this->service->submitSession($req->actorId(), $req->param('attemptId'), $req->body);
        return Response::json($result);
    }

    public function listMistakes(Request $req): Response
    {
        $includeResolved = (string)$req->queryParam('includeResolved', 'false') === 'true';
        return Response::json($this->service->listMistakes($req->actorId(), $includeResolved));
    }

    public function resolveMistake(Request $req): Response
    {
        return Response::json($this->service->resolveMistake($req->actorId(), $req->param('questionId')));
    }
}
