<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Middleware\ScholyxPermissionMiddleware;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Cms\Controllers\CmsController;
use Scholyx\Modules\Cms\Services\CmsService;
use Scholyx\Shared\Exceptions\NotFoundException;

final class CmsApiController
{
    public function __construct(
        private readonly CmsController $controller,
        private readonly ScholyxPermissionMiddleware $permissions,
    ) {}

    private function guardKind(Request $request): void
    {
        $kind = (string)ScholyxRequestInput::route($request, 'kind', '');
        if (!isset(CmsService::CMS_KIND_PERMISSIONS[$kind])) {
            throw new NotFoundException('Unknown CMS resource', 'NOT_FOUND');
        }
        $this->permissions->authorize(ScholyxRequestInput::account($request), CmsService::CMS_KIND_PERMISSIONS[$kind]);
    }

    public function list(Request $request): JsonResponse
    {
        $this->guardKind($request);
        return $this->controller->list($request);
    }

    public function upsert(Request $request): JsonResponse
    {
        $this->guardKind($request);
        return $this->controller->upsert($request);
    }

    public function remove(Request $request): JsonResponse
    {
        $this->guardKind($request);
        return $this->controller->remove($request);
    }
}
