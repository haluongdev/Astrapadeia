<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxJsonResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Cms\Services\CmsAuditService;

final class CmsAuditApiController
{
    public function __construct(private readonly CmsAuditService $audit = new CmsAuditService())
    {
    }

    public function index(Request $request): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->audit->list($request->query()));
    }
}
