<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Http\Support\ScholyxHttpBridge;
use Closure;
use Illuminate\Http\Request;
use Scholyx\Shared\Config\Env;
use Scholyx\Shared\Http\Response as ScholyxResponse;
use Scholyx\Shared\Middleware\AuthMiddleware;
use Scholyx\Shared\Middleware\RequestMiddleware;
use Symfony\Component\HttpFoundation\Response;

/**
 * Laravel Global API Security, CORS, CSRF Origin/Sec-Fetch-Site & Optional Session Resolution Middleware.
 */
final class ScholyxSecurityAndCorsMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        if (strtoupper($request->getMethod()) === 'OPTIONS') {
            $domainReq = ScholyxHttpBridge::toDomainRequest($request);
            $domainRes = RequestMiddleware::applySecurityAndCorsHeaders($domainReq, new ScholyxResponse(null, 204));
            return ScholyxHttpBridge::toIlluminateResponse($domainRes);
        }

        $domainReq = ScholyxHttpBridge::toDomainRequest($request);

        // Enforce CSRF Origin & Sec-Fetch-Site validation on state-changing requests
        // (Except external payment webhooks which authenticate via HMAC signature headers)
        if (!str_starts_with($domainReq->path, '/api/payments/webhooks/')) {
            RequestMiddleware::validateCsrf($domainReq);
        }

        // Resolve optional authenticated account from `sx_session` cookie
        $account = AuthMiddleware::resolveOptionalAccount($domainReq);
        if (is_array($account)) {
            $request->attributes->set(ScholyxHttpBridge::ATTR_SCHOLYX_ACCOUNT, $account);
        }

        /** @var Response $response */
        $response = $next($request);

        return self::applyHeadersToSymfonyResponse($domainReq, $response);
    }

    public static function applyHeadersToSymfonyResponse(\Scholyx\Shared\Http\Request $req, Response $response): Response
    {
        $allowedOrigins = array_values(array_filter(array_map([RequestMiddleware::class, 'normalizeOrigin'], Env::corsAllowedOrigins())));
        $primaryOrigin = RequestMiddleware::normalizeOrigin(Env::frontendOrigin()) ?? 'http://localhost:3000';
        $reqOrigin = $req->header('origin');
        $normalizedReqOrigin = $reqOrigin ? RequestMiddleware::normalizeOrigin($reqOrigin) : null;

        $corsOrigin = ($normalizedReqOrigin && in_array($normalizedReqOrigin, $allowedOrigins, true))
            ? $normalizedReqOrigin
            : $primaryOrigin;

        $response->headers->set('Access-Control-Allow-Origin', $corsOrigin);
        $response->headers->set('Access-Control-Allow-Credentials', 'true');
        $response->headers->set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        $response->headers->set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Request-Id, X-Webhook-Signature');
        $response->headers->set('Vary', 'Origin');
        $response->headers->set('X-Request-Id', $req->requestId);
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'SAMEORIGIN');
        $response->headers->set('Referrer-Policy', 'no-referrer');

        return $response;
    }
}
