<?php

declare(strict_types=1);

namespace Scholyx\Modules\Admin\Controllers;

use Scholyx\Modules\Admin\Services\AdminAccountService;
use Scholyx\Modules\Admin\Services\InvitationService;
use Scholyx\Modules\Admin\Services\RbacService;
use Scholyx\Shared\Http\Request;
use Scholyx\Shared\Http\Response;

final class AdminController
{
    public function __construct(
        private readonly AdminAccountService $accountService = new AdminAccountService(),
        private readonly RbacService $rbacService = new RbacService(),
        private readonly InvitationService $invitationService = new InvitationService()
    ) {
    }

    public function listAccounts(Request $req): Response
    {
        return Response::noStoreJson($this->accountService->list($req->query));
    }

    public function recentAudit(Request $req): Response
    {
        return Response::noStoreJson($this->accountService->recentAudit());
    }

    public function manageAccount(Request $req): Response
    {
        return Response::json(
            $this->accountService->manage(
                $req->actorId(),
                (string)$req->param('id', ''),
                (string)$req->param('action', ''),
                $req->body
            )
        );
    }

    public function inviteInternal(Request $req): Response
    {
        return Response::json($this->invitationService->inviteInternal($req->actorId(), $req->body));
    }

    public function requestReset(Request $req): Response
    {
        return Response::json($this->invitationService->requestReset($req->actorId(), (string)$req->param('id', '')));
    }

    public function rbacOverview(Request $req): Response
    {
        return Response::noStoreJson($this->rbacService->overview());
    }

    public function rbacEffective(Request $req): Response
    {
        return Response::json($this->rbacService->effectivePermissions((string)$req->param('id', '')));
    }

    public function createRole(Request $req): Response
    {
        return Response::json(
            $this->rbacService->createRole($req->actorId(), $req->body['id'] ?? null, $req->body['description'] ?? null),
            201
        );
    }

    public function updateRole(Request $req): Response
    {
        return Response::json(
            $this->rbacService->updateRole($req->actorId(), (string)$req->param('id', ''), $req->body['description'] ?? null)
        );
    }

    public function deleteRole(Request $req): Response
    {
        return Response::json($this->rbacService->deleteRole($req->actorId(), (string)$req->param('id', '')));
    }

    public function setPermissions(Request $req): Response
    {
        return Response::json(
            $this->rbacService->setPermissions($req->actorId(), (string)$req->param('id', ''), $req->body['permissions'] ?? null)
        );
    }

    public function changeAccountRole(Request $req): Response
    {
        $accountId = $req->param('id') ?? ($req->body['accountId'] ?? null);
        $role = $req->body['role'] ?? ($req->body['roleId'] ?? null);
        $mode = $req->body['mode'] ?? ($req->body['action'] ?? null);
        return Response::json($this->rbacService->changeAssignment($req->actorId(), $accountId, $role, $mode));
    }
}
