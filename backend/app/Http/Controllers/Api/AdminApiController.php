<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Admin\Controllers\AdminController;

final class AdminApiController
{
    public function __construct(private readonly AdminController $controller = new AdminController())
    {
    }

    public function listAccounts(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->listAccounts(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function recentAudit(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->recentAudit(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function requestReset(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->requestReset(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function manageAccount(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->manageAccount(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function inviteInternal(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->inviteInternal(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function rbacOverview(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->rbacOverview(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function rbacEffective(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->rbacEffective(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function createRole(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->createRole(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function updateRole(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->updateRole(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function deleteRole(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->deleteRole(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function setPermissions(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->setPermissions(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function changeAccountRole(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->changeAccountRole(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
