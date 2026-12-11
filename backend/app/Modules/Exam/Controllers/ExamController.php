<?php

declare(strict_types=1);

namespace Scholyx\Modules\Exam\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Exam\Services\ExamService;

final class ExamController
{
    public function __construct(private readonly ExamService $service = new ExamService())
    {
    }

    public function list(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->listExams($req->query()));
    }

    public function detail(Request $req): JsonResponse
    {
        $account = ScholyxRequestInput::account($req);
        return ScholyxJsonResponse::make($this->service->getExamDetail(ScholyxRequestInput::route($req, 'examId'), $account['id'] ?? null));
    }

    public function activeSession(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->getActiveExamSession(ScholyxRequestInput::actorId($req), $req->query('examId')));
    }

    public function startOrRecover(Request $req): JsonResponse
    {
        $examId = ScholyxRequestInput::route($req, 'examId') ?? (ScholyxRequestInput::body($req)['examId'] ?? null);
        $result = $this->service->startOrRecoverAttempt(ScholyxRequestInput::actorId($req), $examId);
        return ScholyxJsonResponse::make($result, !empty($result['recovered']) ? 200 : 201);
    }

    public function submitAttempt(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->submitAttempt(ScholyxRequestInput::actorId($req), ScholyxRequestInput::route($req, 'attemptId'), ScholyxRequestInput::body($req)));
    }

    public function attemptResult(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->getExamAttemptResult(ScholyxRequestInput::actorId($req), ScholyxRequestInput::route($req, 'attemptId')));
    }

    public function statistics(Request $req): JsonResponse
    {
        $account = ScholyxRequestInput::account($req);
        return ScholyxJsonResponse::make($this->service->getExamStatistics(
            ScholyxRequestInput::route($req, 'examId'),
            $account['id'] ?? null,
            $req->query('attemptId')
        ));
    }

    public function leaderboard(Request $req): JsonResponse
    {
        $account = ScholyxRequestInput::account($req);
        return ScholyxJsonResponse::make($this->service->getExamLeaderboard(
            ScholyxRequestInput::route($req, 'examId'),
            $account['id'] ?? null
        ));
    }
}
