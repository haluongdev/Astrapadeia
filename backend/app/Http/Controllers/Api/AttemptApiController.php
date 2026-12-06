<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Attempt\Controllers\AttemptController;

final class AttemptApiController
{
    public function __construct(private readonly AttemptController $controller = new AttemptController())
    {
    }

    public function myAttempts(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->myAttempts(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function detail(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->detail(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function saveAnswers(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->saveAnswers(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function submit(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->submit(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
