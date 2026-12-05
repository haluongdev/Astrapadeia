<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Profile\Controllers\ProfileController;

final class ProfileApiController
{
    public function __construct(private readonly ProfileController $controller = new ProfileController())
    {
    }

    public function get(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->get(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function update(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->update(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function requestDeletion(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->requestDeletion(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function exportMyData(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->exportMyData(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
