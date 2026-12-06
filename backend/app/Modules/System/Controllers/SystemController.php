<?php

declare(strict_types=1);

namespace Scholyx\Modules\System\Controllers;

use Scholyx\Modules\System\Services\SystemService;
use Scholyx\Shared\Http\Request;
use Scholyx\Shared\Http\Response;

final class SystemController
{
    public function __construct(private readonly SystemService $service = new SystemService())
    {
    }

    public function overview(Request $req): Response
    {
        return Response::noStoreJson($this->service->overview());
    }

    public function audit(Request $req): Response
    {
        return Response::noStoreJson($this->service->audit($req->query));
    }

    public function auditCsv(Request $req): Response
    {
        $csv = $this->service->auditCsv($req->query);
        return Response::csv('scholyx-audit-logs.csv', $csv);
    }

    public function deletionRequests(Request $req): Response
    {
        return Response::noStoreJson($this->service->deletionRequests());
    }

    public function listSettings(Request $req): Response
    {
        return Response::noStoreJson($this->service->listSettings());
    }

    public function updateSetting(Request $req): Response
    {
        return Response::json(
            $this->service->updateSetting(
                $req->actorId(),
                (string)$req->param('key', ''),
                $req->body['value'] ?? null
            )
        );
    }

    public function reviewDeletion(Request $req): Response
    {
        return Response::json(
            $this->service->reviewDeletion(
                $req->actorId(),
                (string)$req->param('id', ''),
                $req->body
            )
        );
    }
}
