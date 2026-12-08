<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Http\Support\ScholyxHttpBridge;
use Closure;
use Illuminate\Http\Request;
use Scholyx\Shared\Middleware\AuthMiddleware;
use Symfony\Component\HttpFoundation\Response;

/**
 * Laravel Route Middleware (`scholyx.auth`) enforcing active `sx_session` cookie authentication.
 */
final class ScholyxAuthMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $domainReq = ScholyxHttpBridge::toDomainRequest($request);
        $guard = AuthMiddleware::requireAuth();
        $guard($domainReq);

        if (is_array($domainReq->account)) {
            $request->attributes->set(ScholyxHttpBridge::ATTR_SCHOLYX_ACCOUNT, $domainReq->account);
        }

        return $next($request);
    }
}
