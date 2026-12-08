<?php

declare(strict_types=1);

namespace Scholyx\Modules\Attempt\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Attempt\Services\AttemptService;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Shared\Database\DatabaseConnection;

final class AttemptController
{
    public function __construct(private readonly AttemptService $service = new AttemptService())
    {
    }

    public function myAttempts(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->listMyAttempts(ScholyxRequestInput::actorId($req)));
    }

    public function detail(Request $req): JsonResponse
    {
        $accountId = ScholyxRequestInput::actorId($req);
        $canGrade = (new AccountRepository(DatabaseConnection::getInstance()))->hasPermission($accountId, 'cms.grading');
        return ScholyxJsonResponse::make($this->service->getAttemptDetail($accountId, ScholyxRequestInput::route($req, 'attemptId'), $canGrade));
    }

    public function saveAnswers(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->saveAnswers(ScholyxRequestInput::actorId($req), ScholyxRequestInput::route($req, 'attemptId'), ScholyxRequestInput::body($req)));
    }

    public function submit(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->submitAttempt(ScholyxRequestInput::actorId($req), ScholyxRequestInput::route($req, 'attemptId'), ScholyxRequestInput::body($req)));
    }
}
