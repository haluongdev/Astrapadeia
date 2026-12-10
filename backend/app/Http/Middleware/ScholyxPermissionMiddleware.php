<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Http\Support\ScholyxRequestInput;
use Closure;
use Illuminate\Http\Request;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Shared\Exceptions\UnauthorizedException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Laravel Route Middleware (`scholyx.permission:xxx`) enforcing server-side RBAC permissions in PostgreSQL.
 */
final class ScholyxPermissionMiddleware
{
    public function __construct(private readonly AccountRepository $accounts) {}

    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $this->authorize(ScholyxRequestInput::account($request), $permission);

        return $next($request);
    }

    /** Check the exact permission, without the global QTV Gate override. */
    public function authorize(?array $account, string $permission): void
    {
        if (empty($account['id'])) {
            throw new UnauthorizedException('Vui lòng đăng nhập để tiếp tục', 'UNAUTHORIZED');
        }
        if (!$this->accounts->hasPermission((string) $account['id'], $permission)) {
            throw new ForbiddenException('Không có quyền: ' . $permission, 'FORBIDDEN');
        }
    }
}
