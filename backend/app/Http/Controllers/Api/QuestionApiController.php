<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Scholyx\Modules\Question\Controllers\QuestionController;

final class QuestionApiController
{
    public function __construct(private readonly QuestionController $controller)
    {
    }

    public function list(Request $request): JsonResponse
    {
        return $this->controller->list($request);
    }
}
