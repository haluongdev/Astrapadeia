<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Admin\Services\InvitationService;
use Scholyx\Modules\Auth\Controllers\AuthController;
use Scholyx\Shared\Http\Response as ScholyxResponse;

final class AuthApiController
{
    public function __construct(
        private readonly AuthController $controller = new AuthController(),
        private readonly InvitationService $invitations = new InvitationService()
    ) {
    }

    public function register(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->register(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function resendOtp(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->resendOtp(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function activate(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->activate(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function devOtpInbox(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->devOtpInbox(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function forgotPassword(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->forgotPassword(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function resetPassword(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->resetPassword(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function login(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->login(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function me(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->me(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function logout(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->logout(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function adminPasswordLink(Request $request): Response
    {
        $domainReq = ScholyxHttpBridge::toDomainRequest($request);
        $domainRes = ScholyxResponse::json($this->invitations->consumeLink($domainReq->body));
        return ScholyxHttpBridge::toIlluminateResponse($domainRes);
    }
}
