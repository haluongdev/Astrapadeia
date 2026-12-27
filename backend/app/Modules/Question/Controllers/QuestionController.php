<?php

declare(strict_types=1);

namespace Scholyx\Modules\Question\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Modules\Practice\Repositories\PracticeRepository;
use Scholyx\Modules\Question\Services\QuestionService;
use Scholyx\Shared\Database\DatabaseConnection;

final class QuestionController
{
    public function list(Request $req): JsonResponse
    {
        $account = ScholyxRequestInput::account($req);
        $accountId = !empty($account['id']) ? (string)$account['id'] : null;

        $canViewAnswers = false;
        $includeVip = false;

        if ($accountId !== null) {
            $pdo = DatabaseConnection::getInstance();
            $canViewAnswers = (new AccountRepository($pdo))->hasPermission($accountId, 'cms.questions');
            $includeVip = $canViewAnswers
                || (new PracticeRepository($pdo))->hasActiveVipEntitlement($accountId);
        }

        $data = (new QuestionService())->listQuestions($req->query(), $canViewAnswers, $includeVip);
        return ScholyxJsonResponse::make($data);
    }

    public function publicTrial(Request $req): JsonResponse
    {
        $data = (new QuestionService())->listPublicTrialQuestions($req->query());
        return ScholyxJsonResponse::make($data);
    }

    public function gradePublicTrial(Request $req): JsonResponse
    {
        $data = (new QuestionService())->gradePublicTrialAnswers(ScholyxRequestInput::body($req));
        return ScholyxJsonResponse::make($data);
    }
}
