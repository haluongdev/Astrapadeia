<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Cms\Services\CmsService;

final class CmsController
{
    public function __construct(private readonly CmsService $service = new CmsService())
    {
    }

    public function list(Request $req): JsonResponse
    {
        $kind = (string)ScholyxRequestInput::route($req, 'kind', '');
        return ScholyxJsonResponse::noStore($this->service->list($kind, $req->query()));
    }

    public function upsert(Request $req): JsonResponse
    {
        $kind = (string)ScholyxRequestInput::route($req, 'kind', '');
        $id = (string)ScholyxRequestInput::route($req, 'id', '');
        return ScholyxJsonResponse::make($this->service->upsert(ScholyxRequestInput::actorId($req), $kind, $id, ScholyxRequestInput::body($req)));
    }

    public function remove(Request $req): JsonResponse
    {
        $kind = (string)ScholyxRequestInput::route($req, 'kind', '');
        $id = (string)ScholyxRequestInput::route($req, 'id', '');
        return ScholyxJsonResponse::make($this->service->remove(ScholyxRequestInput::actorId($req), $kind, $id));
    }
}
