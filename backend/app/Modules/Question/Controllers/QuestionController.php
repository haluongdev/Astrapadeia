<?php

declare(strict_types=1);

namespace Scholyx\Modules\Question\Controllers;

use Scholyx\Modules\Question\Services\QuestionService;
use Scholyx\Shared\Http\Request;
use Scholyx\Shared\Http\Response;
use Scholyx\Shared\Middleware\AuthMiddleware;

final class QuestionController
{
    public function list(Request $req): Response
    {
        $account = AuthMiddleware::resolveOptionalAccount($req);
        $data = (new QuestionService())->listQuestions($req->query, $account !== null);
        return Response::json($data);
    }
}
