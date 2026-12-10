<?php

declare(strict_types=1);

namespace Scholyx\Modules\System\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\System\Services\SystemService;

final class SystemController
{
    public function __construct(private readonly SystemService $service = new SystemService())
    {
    }

    public function overview(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->overview($req->query()), headers: [
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
            'Pragma' => 'no-cache',
        ]);
    }

    public function audit(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->audit($req->query()), headers: [
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
            'Pragma' => 'no-cache',
        ]);
    }

    public function auditCsv(Request $req): Response
    {
        $csv = $this->service->auditCsv($req->query());
        return response("\xEF\xBB\xBF" . $csv, 200, [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
            'Content-Disposition' => 'attachment; filename="scholyx-audit-logs.csv"',
        ]);
    }

    public function deletionRequests(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->deletionRequests(), headers: [
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
            'Pragma' => 'no-cache',
        ]);
    }

    public function listSettings(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->listSettings(), headers: [
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
            'Pragma' => 'no-cache',
        ]);
    }

    public function updateSetting(Request $req): JsonResponse
    {
        $requestId = $req->attributes->get(ScholyxRequestInput::REQUEST_ID);
        return ScholyxJsonResponse::make(
            $this->service->updateSetting(
                ScholyxRequestInput::actorId($req),
                (string)ScholyxRequestInput::route($req, 'key', ''),
                ScholyxRequestInput::body($req)['value'] ?? null,
                is_string($requestId) && $requestId !== '' ? $requestId : null
            )
        );
    }

    public function reviewDeletion(Request $req): JsonResponse
    {
        $requestId = $req->attributes->get(ScholyxRequestInput::REQUEST_ID);
        return ScholyxJsonResponse::make(
            $this->service->reviewDeletion(
                ScholyxRequestInput::actorId($req),
                (string)ScholyxRequestInput::route($req, 'id', ''),
                ScholyxRequestInput::body($req),
                is_string($requestId) && $requestId !== '' ? $requestId : null
            )
        );
    }
}
