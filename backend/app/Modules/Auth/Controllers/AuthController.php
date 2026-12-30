<?php

declare(strict_types=1);

namespace Scholyx\Modules\Auth\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Auth\Repositories\SessionRepository;
use Scholyx\Modules\Auth\Services\AuthService;
use Scholyx\Shared\Config\Env;
use Symfony\Component\HttpFoundation\Cookie;

final class AuthController
{
    public function __construct(private readonly AuthService $service = new AuthService())
    {
    }

    public function publicConfig(): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->getPublicConfig());
    }

    public function register(Request $req): JsonResponse
    {
        $result = $this->service->register(ScholyxRequestInput::body($req));
        $payload = [
            'status' => 'pending',
            'message' => 'Đã tạo tài khoản chờ kích hoạt',
            'deliveryMode' => $result['deliveryMode'],
            'deliveryMessage' => $result['deliveryMessage'],
        ];
        if (ScholyxRequestInput::isLocalDemoRequest($req)) {
            $payload['devOtp'] = $result['code'];
        }
        return ScholyxJsonResponse::noStore($payload, 201);
    }

    public function resendOtp(Request $req): JsonResponse
    {
        $result = $this->service->resendOtp(ScholyxRequestInput::body($req)['email'] ?? null, ScholyxRequestInput::body($req)['purpose'] ?? null);
        $exposeDevCode = ScholyxRequestInput::isLocalDemoRequest($req) && $result !== null;
        $payload = [
            'ok' => true,
            'message' => AuthService::RESEND_OTP_MESSAGE,
        ];
        if ($result !== null) {
            $payload['deliveryMode'] = $result['deliveryMode'];
            $payload['deliveryMessage'] = $result['deliveryMessage'];
        }
        if ($exposeDevCode) {
            $payload['devOtp'] = $result['code'];
        }
        return ScholyxJsonResponse::noStore($payload);
    }

    public function activate(Request $req): JsonResponse
    {
        $this->service->activate(ScholyxRequestInput::body($req)['email'] ?? null, ScholyxRequestInput::body($req)['code'] ?? null);
        return ScholyxJsonResponse::make([
            'status' => 'active',
            'message' => 'Kích hoạt tài khoản thành công',
        ]);
    }

    public function forgotPassword(Request $req): JsonResponse
    {
        $result = $this->service->forgotPassword(ScholyxRequestInput::body($req)['email'] ?? null);
        $exposeDevCode = ScholyxRequestInput::isLocalDemoRequest($req) && $result !== null;
        $payload = [
            'message' => AuthService::RESET_REQUEST_MESSAGE,
        ];
        if ($result !== null) {
            $payload['deliveryMode'] = $result['deliveryMode'];
        }
        if ($exposeDevCode) {
            $payload['devOtp'] = $result['code'];
        }
        return ScholyxJsonResponse::noStore($payload);
    }

    public function resetPassword(Request $req): JsonResponse
    {
        $this->service->resetPassword(
            ScholyxRequestInput::body($req)['email'] ?? null,
            ScholyxRequestInput::body($req)['code'] ?? null,
            ScholyxRequestInput::body($req)['newPassword'] ?? null
        );
        return ScholyxJsonResponse::make([
            'ok' => true,
            'message' => 'Đặt lại mật khẩu thành công',
        ]);
    }

    public function login(Request $req): JsonResponse
    {
        $res = $this->service->login(ScholyxRequestInput::body($req)['identifier'] ?? null, ScholyxRequestInput::body($req)['password'] ?? null);
        $cookieName = (string) config('scholyx.session_cookie');
        $ttl = SessionRepository::SESSION_TTL_HOURS * 3600;

        return ScholyxJsonResponse::make(['user' => $res['user']])->withCookie(Cookie::create(
            $cookieName, $res['token'], time() + $ttl, secure: Env::isProduction()
        ));
    }

    public function me(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make([
            'user' => $this->service->publicAccountWithRole(ScholyxRequestInput::account($req) ?? []),
        ]);
    }

    public function logout(Request $req): JsonResponse
    {
        $account = ScholyxRequestInput::account($req);
        $sid = isset($account['sid']) ? (string)$account['sid'] : null;
        $this->service->logout($sid);
        return ScholyxJsonResponse::make([
            'ok' => true,
            'message' => 'Đăng xuất thành công',
        ])->withCookie(Cookie::create(
            (string) config('scholyx.session_cookie'), '', time() - 3600, secure: false
        ));
    }

    public function devOtpInbox(Request $req): JsonResponse
    {
        if (!ScholyxRequestInput::isLocalDemoRequest($req)) {
            return ScholyxJsonResponse::make(['error' => 'Not found'], 404);
        }
        try {
            $code = $this->service->devOtpFor(ScholyxRequestInput::body($req)['email'] ?? null);
        } catch (\Throwable) {
            return ScholyxJsonResponse::make(['error' => 'Invalid email'], 400);
        }
        if ($code === null) {
            return ScholyxJsonResponse::make(['error' => 'No active development OTP found'], 404);
        }
        return ScholyxJsonResponse::noStore(['code' => $code]);
    }
}
