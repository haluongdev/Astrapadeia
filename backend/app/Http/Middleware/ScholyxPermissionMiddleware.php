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

    public function handle(Request $request, Closure $next, string ...$permissions): Response
    {
        $this->authorizeAny(ScholyxRequestInput::account($request), $permissions);

        return $next($request);
    }

    /** Check the exact permission, without the global QTV Gate override. */
    public function authorize(?array $account, string $permission): void
    {
        $this->authorizeAny($account, [$permission]);
    }

    /**
     * Check that the account holds at least one of the specified permissions (any-of OR semantics).
     * When a single permission is passed, behavior is 100% identical to exact permission matching.
     *
     * @param string[] $permissions
     */
    public function authorizeAny(?array $account, array $permissions): void
    {
        if (empty($account['id'])) {
            throw new UnauthorizedException('Vui lòng đăng nhập để tiếp tục', 'UNAUTHORIZED');
        }
        $clean = [];
        foreach ($permissions as $raw) {
            foreach (explode('|', $raw) as $part) {
                $trimmed = trim($part);
                if ($trimmed !== '') {
                    $clean[] = $trimmed;
                }
            }
        }
        if ($clean === []) {
            throw new ForbiddenException('Không có quyền truy cập', 'FORBIDDEN');
        }
        $accountId = (string) $account['id'];
        foreach ($clean as $perm) {
            if ($this->accounts->hasPermission($accountId, $perm)) {
                return;
            }
        }
        throw new ForbiddenException('Không có quyền: ' . implode(' hoặc ', $clean), 'FORBIDDEN');
    }
}
