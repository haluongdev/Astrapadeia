<?php

declare(strict_types=1);

namespace App\Auth;

use Closure;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Contracts\Auth\Guard;
use Illuminate\Http\Request;
use Scholyx\Modules\Auth\Repositories\SessionRepository;
use Scholyx\Shared\Security\Hash;
use Throwable;

final class ScholyxGuard implements Guard
{
    private const RESULT = 'scholyx.auth.result';
    public const TOKEN_PRESENT = 'scholyx.auth.token_present';

    /** @param Closure(): Request $request @param Closure(): SessionRepository $sessions */
    public function __construct(private readonly Closure $request, private readonly Closure $sessions) {}

    public function user(): ?Authenticatable
    {
        $result = $this->resolve(($this->request)());
        return $result instanceof Authenticatable ? $result : null;
    }

    public function check(): bool
    {
        $result = $this->resolve(($this->request)());
        // Public consumers remain guests on database failure; protected routes fail closed
        // through the existing renderer instead of misreporting an expired session.
        if ($result instanceof Throwable) {
            throw $result;
        }
        return $result !== null;
    }

    public function guest(): bool { return $this->user() === null; }
    public function id(): int|string|null { return $this->user()?->getAuthIdentifier(); }

    public function validate(#[\SensitiveParameter] array $credentials = []): bool
    {
        // Like Laravel's RequestGuard, only accept explicit request credentials, not passwords.
        $request = $credentials['request'] ?? null;
        if (!$request instanceof Request) {
            return false;
        }
        if ($request === ($this->request)()) {
            return $this->user() !== null;
        }
        $token = $this->token($request);
        return $token !== null && trim($token) !== ''
            && ($this->sessions)()->resolveActive(Hash::sha256($token)) !== null;
    }

    public function hasUser(): bool
    {
        return ($this->request)()->attributes->get(self::RESULT) instanceof Authenticatable;
    }

    public function setUser(Authenticatable $user): static
    {
        ($this->request)()->attributes->set(self::RESULT, $user);
        return $this;
    }

    private function resolve(Request $request): Authenticatable|Throwable|null
    {
        if ($request->attributes->has(self::RESULT)) {
            return $request->attributes->get(self::RESULT);
        }

        $token = $this->token($request);
        $present = $token !== null && trim($token) !== '';
        $request->attributes->set(self::TOKEN_PRESENT, $present);
        $result = null;
        if ($present) {
            try {
                $sessions = ($this->sessions)();
                $account = $sessions->resolveActive(Hash::sha256($token));
                if ($account !== null) {
                    $sessions->touch((string) $account['sid']);
                    $result = new ScholyxAuthenticatedUser($account);
                }
            } catch (Throwable $failure) {
                $result = $failure;
            }
        }
        // Cache hits, misses and failures only on the current Laravel request.
        $request->attributes->set(self::RESULT, $result);
        return $result;
    }

    private function token(Request $request): ?string
    {
        $name = (string) config('scholyx.session_cookie');
        $token = $request->cookie($name);
        if (is_string($token)) {
            return $token;
        }

        // Preserve header-only dispatch and names normalized by the PHP cookie bag.
        foreach (explode(';', $request->header('Cookie', '')) as $pair) {
            $parts = explode('=', trim($pair), 2);
            if (count($parts) === 2 && urldecode(trim($parts[0])) === $name) {
                return urldecode(trim($parts[1]));
            }
        }
        return null;
    }
}
