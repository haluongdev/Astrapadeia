<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Middleware\ScholyxPermissionMiddleware;
use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Scholyx\Modules\Cms\Controllers\CmsController;
use Scholyx\Modules\Cms\Services\CmsService;
use Scholyx\Shared\Exceptions\NotFoundException;

final class CmsApiController
{
    public function __construct(
        private readonly CmsController $controller,
        private readonly ScholyxPermissionMiddleware $permissions,
    ) {}

    public function catalog(): JsonResponse
    {
        return ScholyxJsonResponse::noStore([
            'subjects' => DB::connection('pgsql')->table('mon_hoc')->orderBy('thu_tu')->get(['ma_mon', 'ten_mon']),
            'topics' => DB::connection('pgsql')->table('chu_de')->orderBy('thu_tu')->get(['ma_chu_de', 'ma_mon', 'ten_chu_de', 'trang_thai', 'khoi_lop']),
            'lessons' => DB::connection('pgsql')->table('bai_giang')
                ->orderBy('thu_tu')
                ->orderBy('tieu_de')
                ->get(['ma_bai_giang', 'ma_chu_de', 'tieu_de', 'trang_thai']),
            'uploaders' => DB::connection('pgsql')->table('cms_assets as a')
                ->join('accounts as uploader', 'uploader.id', '=', 'a.nguoi_tai_len')
                ->whereNotNull('uploader.full_name')
                ->distinct()
                ->orderBy('uploader.full_name')
                ->get(['uploader.id', 'uploader.full_name']),
        ]);
    }

    public function lesson(string $id): JsonResponse
    {
        $items = app(CmsService::class)->list('lessons', [], $id)['items'];
        if (!$items) {
            throw new NotFoundException('Không tìm thấy bài giảng');
        }
        return ScholyxJsonResponse::noStore(['item' => $items[0]]);
    }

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
