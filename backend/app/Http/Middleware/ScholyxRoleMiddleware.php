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

    public function __construct(private readonly AccountRepository $accounts) {}

    public function handle(Request $request, Closure $next, string $role): Response
    {
        $normalizedRole = self::ROLE_ALIASES[$role] ?? $role;
        $account = ScholyxRequestInput::account($request);
        if (empty($account['id'])) {
            throw new UnauthorizedException('Vui lòng đăng nhập', 'UNAUTHORIZED');
        }
        if (!$this->accounts->hasRole((string) $account['id'], $normalizedRole)) {
            throw new ForbiddenException('Không có quyền truy cập', 'FORBIDDEN');
        }

        return $next($request);
    }
}
