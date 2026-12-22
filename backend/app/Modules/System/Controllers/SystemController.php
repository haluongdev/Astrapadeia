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
        return ScholyxJsonResponse::make($this->service->deletionRequests($req->query()), headers: [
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
        return ScholyxJsonResponse::make(
            $this->service->updateSetting(
                ScholyxRequestInput::actorId($req),
                (string)ScholyxRequestInput::route($req, 'key', ''),
                ScholyxRequestInput::body($req)['value'] ?? null
            )
        );
    }

    public function reviewDeletion(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->service->reviewDeletion(
                ScholyxRequestInput::actorId($req),
                (string)ScholyxRequestInput::route($req, 'id', ''),
                ScholyxRequestInput::body($req)
            )
        );
    }

    public function listNotifications(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->service->listNotifications(ScholyxRequestInput::actorId($req)),
            headers: [
                'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
                'Pragma' => 'no-cache',
            ]
        );
    }

    public function markNotificationRead(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->service->markNotificationRead(
                ScholyxRequestInput::actorId($req),
                (string)ScholyxRequestInput::route($req, 'id', 'all')
            )
        );
    }

    public function listFeedback(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->service->listFeedback(ScholyxRequestInput::actorId($req)),
            headers: [
                'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
                'Pragma' => 'no-cache',
            ]
        );
    }

    public function createFeedback(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->service->createFeedback(
                ScholyxRequestInput::actorId($req),
                ScholyxRequestInput::body($req)
            ),
            201
        );
    }

    public function replyFeedback(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make(
            $this->service->replyFeedback(
                ScholyxRequestInput::actorId($req),
                (string)ScholyxRequestInput::route($req, 'id', ''),
                ScholyxRequestInput::body($req)
            )
        );
    }
}
