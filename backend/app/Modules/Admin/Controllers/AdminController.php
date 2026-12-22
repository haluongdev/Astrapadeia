<?php

declare(strict_types=1);

namespace Scholyx\Modules\Admin\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Admin\Services\AdminAccountService;
use Scholyx\Modules\Admin\Services\InvitationService;
use Scholyx\Modules\Admin\Services\RbacService;

final class AdminController
{
    public function __construct(
        private readonly AdminAccountService $accountService = new AdminAccountService(),
        private readonly RbacService $rbacService = new RbacService(),
        private readonly InvitationService $invitationService = new InvitationService()
    ) {
    }

    public function listAccounts(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->accountService->list($req->query()));
    }

    public function recentAudit(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->accountService->recentAudit());
    }

    public function manageAccount(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->accountService->manage(
                ScholyxRequestInput::actorId($req),
                (string)ScholyxRequestInput::route($req, 'id', ''),
                (string)ScholyxRequestInput::route($req, 'action', ''),
                ScholyxRequestInput::body($req)
            )
        );
    }

    public function inviteInternal(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->invitationService->inviteInternal(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req)));
    }

    public function requestReset(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->invitationService->requestReset(ScholyxRequestInput::actorId($req), (string)ScholyxRequestInput::route($req, 'id', '')));
    }

    public function rbacOverview(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->rbacService->overview($req->query()));
    }

    public function rbacEffective(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->rbacService->effectivePermissions((string)ScholyxRequestInput::route($req, 'id', '')));
    }

    public function createRole(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->rbacService->createRole(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req)['id'] ?? null, ScholyxRequestInput::body($req)['description'] ?? null),
            201
        );
    }

    public function updateRole(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->rbacService->updateRole(ScholyxRequestInput::actorId($req), (string)ScholyxRequestInput::route($req, 'id', ''), ScholyxRequestInput::body($req)['description'] ?? null)
        );
    }

    public function deleteRole(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->rbacService->deleteRole(ScholyxRequestInput::actorId($req), (string)ScholyxRequestInput::route($req, 'id', '')));
    }

    public function setPermissions(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->rbacService->setPermissions(ScholyxRequestInput::actorId($req), (string)ScholyxRequestInput::route($req, 'id', ''), ScholyxRequestInput::body($req)['permissions'] ?? null)
        );
    }

    public function changeAccountRole(Request $req): JsonResponse
    {
        $accountId = ScholyxRequestInput::route($req, 'id') ?? (ScholyxRequestInput::body($req)['accountId'] ?? null);
        $role = ScholyxRequestInput::body($req)['role'] ?? (ScholyxRequestInput::body($req)['roleId'] ?? null);
        $mode = ScholyxRequestInput::body($req)['mode'] ?? (ScholyxRequestInput::body($req)['action'] ?? null);
        return ScholyxJsonResponse::make($this->rbacService->changeAssignment(ScholyxRequestInput::actorId($req), $accountId, $role, $mode));
    }
}
