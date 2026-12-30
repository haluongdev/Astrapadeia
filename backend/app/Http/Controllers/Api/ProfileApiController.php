<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Scholyx\Modules\Profile\Controllers\ProfileController;

final class ProfileApiController
{
    public function __construct(private readonly ProfileController $controller)
    {
    }

    public function get(Request $request): JsonResponse
    {
        return $this->controller->get($request);
    }

    public function update(Request $request): JsonResponse
    {
        return $this->controller->update($request);
    }

    public function changePassword(Request $request): JsonResponse
    {
        return $this->controller->changePassword($request);
    }

    public function requestDeletion(Request $request): JsonResponse
    {
        return $this->controller->requestDeletion($request);
    }

    public function exportMyData(Request $request): JsonResponse
    {
        return $this->controller->exportMyData($request);
    }
}
