<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\System\Controllers\SystemController;

final class SystemApiController
{
    public function __construct(private readonly SystemController $controller = new SystemController())
    {
    }

    public function overview(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->overview(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function audit(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->audit(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function auditCsv(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->auditCsv(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function deletionRequests(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->deletionRequests(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function listSettings(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->listSettings(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function updateSetting(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->updateSetting(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function reviewDeletion(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->reviewDeletion(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
