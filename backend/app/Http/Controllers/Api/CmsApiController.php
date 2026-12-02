<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Cms\Controllers\CmsController;
use Scholyx\Modules\Cms\Services\CmsService;
use Scholyx\Shared\Exceptions\NotFoundException;
use Scholyx\Shared\Middleware\PermissionMiddleware;

final class CmsApiController
{
    public function __construct(private readonly CmsController $controller = new CmsController())
    {
    }

    private function guardKind(\Scholyx\Shared\Http\Request $domainReq): void
    {
        $kind = (string)$domainReq->param('kind', '');
        if (!isset(CmsService::CMS_KIND_PERMISSIONS[$kind])) {
            throw new NotFoundException('Unknown CMS resource', 'NOT_FOUND');
        }
        $permMw = PermissionMiddleware::requirePermission(CmsService::CMS_KIND_PERMISSIONS[$kind]);
        $permMw($domainReq);
    }

    public function list(Request $request): Response
    {
        $domainReq = ScholyxHttpBridge::toDomainRequest($request);
        $this->guardKind($domainReq);
        return ScholyxHttpBridge::toIlluminateResponse($this->controller->list($domainReq));
    }

    public function upsert(Request $request): Response
    {
        $domainReq = ScholyxHttpBridge::toDomainRequest($request);
        $this->guardKind($domainReq);
        return ScholyxHttpBridge::toIlluminateResponse($this->controller->upsert($domainReq));
    }

    public function remove(Request $request): Response
    {
        $domainReq = ScholyxHttpBridge::toDomainRequest($request);
        $this->guardKind($domainReq);
        return ScholyxHttpBridge::toIlluminateResponse($this->controller->remove($domainReq));
    }
}
