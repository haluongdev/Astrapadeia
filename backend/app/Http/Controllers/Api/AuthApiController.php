<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Admin\Services\InvitationService;
use Scholyx\Modules\Auth\Controllers\AuthController;

final class AuthApiController
{
    public function __construct(
        private readonly AuthController $controller,
        private readonly InvitationService $invitations
    ) {
    }

    public function publicConfig(): JsonResponse
    {
        return $this->controller->publicConfig();
    }

    public function register(Request $request): JsonResponse
    {
        return $this->controller->register($request);
    }

    public function resendOtp(Request $request): JsonResponse
    {
        return $this->controller->resendOtp($request);
    }

    public function activate(Request $request): JsonResponse
    {
        return $this->controller->activate($request);
    }

    public function devOtpInbox(Request $request): JsonResponse
    {
        return $this->controller->devOtpInbox($request);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        return $this->controller->forgotPassword($request);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        return $this->controller->resetPassword($request);
    }

    public function login(Request $request): JsonResponse
    {
        return $this->controller->login($request);
    }

    public function me(Request $request): JsonResponse
    {
        return $this->controller->me($request);
    }

    public function logout(Request $request): JsonResponse
    {
        return $this->controller->logout($request);
    }

    public function adminPasswordLink(Request $request): JsonResponse
    {
        return ScholyxJsonResponse::make($this->invitations->consumeLink(ScholyxRequestInput::body($request)));
    }
}
