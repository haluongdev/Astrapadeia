<?php

declare(strict_types=1);

namespace Scholyx\Modules\Profile\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Profile\Services\ProfileService;

final class ProfileController
{
    public function __construct(private readonly ProfileService $service = new ProfileService())
    {
    }

    public function get(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->getProfile(ScholyxRequestInput::account($req) ?? []), headers: [
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
            'Pragma' => 'no-cache',
        ]);
    }

    public function update(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->updateProfile(ScholyxRequestInput::account($req) ?? [], ScholyxRequestInput::body($req)), headers: [
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
            'Pragma' => 'no-cache',
        ]);
    }

    public function changePassword(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->service->changePassword(ScholyxRequestInput::account($req) ?? [], ScholyxRequestInput::body($req))
        );
    }

    public function requestDeletion(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->requestDeletion(ScholyxRequestInput::account($req) ?? []), 202);
    }

    public function exportMyData(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->exportMyData(ScholyxRequestInput::account($req) ?? []), headers: [
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
            'Content-Disposition' => 'attachment; filename="scholyx-personal-data.json"',
        ]);
    }
}
