<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Http\Support\ScholyxHttpBridge;
use Closure;
use Illuminate\Http\Request;
use Scholyx\Shared\Middleware\PermissionMiddleware;
use Symfony\Component\HttpFoundation\Response;

/**
 * Laravel Route Middleware (`scholyx.permission:xxx`) enforcing server-side RBAC permissions in PostgreSQL.
 */
final class ScholyxPermissionMiddleware
{
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $domainReq = ScholyxHttpBridge::toDomainRequest($request);
        $guard = PermissionMiddleware::requirePermission($permission);
        $guard($domainReq);

        return $next($request);
    }
}
