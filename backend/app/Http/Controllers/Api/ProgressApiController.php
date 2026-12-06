<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Progress\Controllers\ProgressController;

final class ProgressApiController
{
    public function __construct(private readonly ProgressController $controller = new ProgressController())
    {
    }

    public function dashboard(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->dashboard(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function recordActivity(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->recordActivity(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
