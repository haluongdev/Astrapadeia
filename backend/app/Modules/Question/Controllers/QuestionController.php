<?php

declare(strict_types=1);

namespace Scholyx\Modules\Question\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Question\Services\QuestionService;

final class QuestionController
{
    public function list(Request $req): JsonResponse
    {
        $account = ScholyxRequestInput::account($req);
        $data = (new QuestionService())->listQuestions($req->query(), $account !== null);
        return ScholyxJsonResponse::make($data);
    }
}
