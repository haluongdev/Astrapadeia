<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Admin\Controllers\AdminController;

final class AdminApiController
{
    public function __construct(private readonly AdminController $controller)
    {
    }

    public function listAccounts(Request $request): JsonResponse
    {
        return $this->controller->listAccounts($request);
    }

    public function recentAudit(Request $request): JsonResponse
    {
        return $this->controller->recentAudit($request);
    }

    public function requestReset(Request $request): JsonResponse
    {
        return $this->controller->requestReset($request);
    }

    public function manageAccount(Request $request): JsonResponse
    {
        return $this->controller->manageAccount($request);
    }

    public function inviteInternal(Request $request): JsonResponse
    {
        return $this->controller->inviteInternal($request);
    }

    public function rbacOverview(Request $request): JsonResponse
    {
        return $this->controller->rbacOverview($request);
    }

    public function rbacEffective(Request $request): JsonResponse
    {
        return $this->controller->rbacEffective($request);
    }

    public function createRole(Request $request): JsonResponse
    {
        return $this->controller->createRole($request);
    }

    public function updateRole(Request $request): JsonResponse
    {
        return $this->controller->updateRole($request);
    }

    public function deleteRole(Request $request): JsonResponse
    {
        return $this->controller->deleteRole($request);
    }

    public function setPermissions(Request $request): JsonResponse
    {
        return $this->controller->setPermissions($request);
    }

    public function changeAccountRole(Request $request): JsonResponse
    {
        return $this->controller->changeAccountRole($request);
    }
}
