<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Scholyx\Modules\System\Controllers\SystemController;

final class SystemApiController
{
    public function __construct(private readonly SystemController $controller)
    {
    }

    public function overview(Request $request): JsonResponse
    {
        return $this->controller->overview($request);
    }

    public function audit(Request $request): JsonResponse
    {
        return $this->controller->audit($request);
    }

    public function auditCsv(Request $request): Response
    {
        return $this->controller->auditCsv($request);
    }

    public function deletionRequests(Request $request): JsonResponse
    {
        return $this->controller->deletionRequests($request);
    }

    public function listSettings(Request $request): JsonResponse
    {
        return $this->controller->listSettings($request);
    }

    public function updateSetting(Request $request): JsonResponse
    {
        return $this->controller->updateSetting($request);
    }

    public function reviewDeletion(Request $request): JsonResponse
    {
        return $this->controller->reviewDeletion($request);
    }

    public function listNotifications(Request $request): JsonResponse
    {
        return $this->controller->listNotifications($request);
    }

    public function markNotificationRead(Request $request): JsonResponse
    {
        return $this->controller->markNotificationRead($request);
    }

    public function listFeedback(Request $request): JsonResponse
    {
        return $this->controller->listFeedback($request);
    }

    public function createFeedback(Request $request): JsonResponse
    {
        return $this->controller->createFeedback($request);
    }

    public function replyFeedback(Request $request): JsonResponse
    {
        return $this->controller->replyFeedback($request);
    }
}
