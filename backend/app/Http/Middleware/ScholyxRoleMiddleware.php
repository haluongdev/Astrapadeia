<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Http\Support\ScholyxHttpBridge;
use Closure;
use Illuminate\Http\Request;
use Scholyx\Shared\Middleware\PermissionMiddleware;
use Symfony\Component\HttpFoundation\Response;

/**
 * Laravel Route Middleware (`scholyx.role:xxx`) enforcing server-side RBAC role membership in PostgreSQL.
 * Also supports role aliases (`admin` -> `qtv`, `giao_vien` -> `qtnd`, `hoc_sinh` -> `student`).
 */
final class ScholyxRoleMiddleware
{
    private const ROLE_ALIASES = [
        'admin' => 'qtv',
        'giao_vien' => 'qtnd',
        'hoc_sinh' => 'student',
    ];

    public function handle(Request $request, Closure $next, string $role): Response
    {
        $normalizedRole = self::ROLE_ALIASES[$role] ?? $role;
        $domainReq = ScholyxHttpBridge::toDomainRequest($request);
        $guard = PermissionMiddleware::requireRole($normalizedRole);
        $guard($domainReq);

        return $next($request);
    }
}
