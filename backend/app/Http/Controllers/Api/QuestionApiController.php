<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Question\Controllers\QuestionController;

final class QuestionApiController
{
    public function __construct(private readonly QuestionController $controller = new QuestionController())
    {
    }

    public function list(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->list(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
