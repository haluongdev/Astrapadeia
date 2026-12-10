<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use App\Auth\ScholyxAuthenticatedUser;
use App\Auth\ScholyxGuard;
use App\Http\Middleware\ScholyxRoleMiddleware;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;
use PDO;
use Scholyx\Modules\Auth\Repositories\SessionRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Scholyx\Tests\TestCaseHelper;

final class ScholyxGuardTest extends TestCaseHelper
{
    public function testCachedGuardAcrossRequestsAndOneRepositoryResolutionPerRequest(): void
    {
        $one = $this->createAuthenticatedUser();
        $two = $this->createAuthenticatedUser();
        $app = self::ensureBooted();
        $repo = $app->make(SessionRepository::class);
        $resolutions = 0;
        $app->bind(SessionRepository::class, static function () use (&$resolutions, $repo) {
            ++$resolutions;
            return $repo;
        });
        $previous = config('scholyx.session_cookie');
        config(['scholyx.session_cookie' => 'fixture_session']);
        $default = Auth::getDefaultDriver();
        try {
            $guard = Auth::guard('scholyx');
            self::assertInstanceOf(ScholyxGuard::class, $guard);
            self::assertFalse($guard->validate());
            foreach ([$one, $two] as $i => $fixture) {
                $token = $fixture['sessionToken'];
                $stmt = DatabaseConnection::getInstance()->prepare("UPDATE sessions SET last_seen_at=NOW()-INTERVAL '1 minute' WHERE token_hash=? RETURNING last_seen_at");
                $stmt->execute([hash('sha256', $token)]);
                $before = $stmt->fetchColumn();
                $resp = $this->httpResponse('GET', '/api/auth/me', cookies: ['fixture_session' => $token]);
                self::assertSame(200, $resp->getStatusCode());
                self::assertSame($default, Auth::getDefaultDriver());
                self::assertSame($guard, Auth::guard('scholyx'));
                $req = $app->make('request');
                $user = $req->user('scholyx');
                self::assertInstanceOf(ScholyxAuthenticatedUser::class, $user);
                self::assertSame($user, $guard->user());
                self::assertSame($fixture['accountId'], $guard->id());
                self::assertTrue($guard->check());
                self::assertTrue($guard->hasUser());
                self::assertTrue($guard->validate(['request' => $req]));
                self::assertSame($fixture['accountId'], ScholyxRequestInput::actorId($req));
                self::assertSame($i + 1, $resolutions);
                $stmt = DatabaseConnection::getInstance()->prepare('SELECT last_seen_at, ctid FROM sessions WHERE token_hash=?');
                $stmt->execute([hash('sha256', $token)]);
                $touched = $stmt->fetch();
                self::assertGreaterThan($before, $touched['last_seen_at']);
                $guard->user();
                $stmt->execute([hash('sha256', $token)]);
                self::assertSame($touched, $stmt->fetch());
            }
            foreach ([[], ['fixture_session' => ''], ['fixture_session' => 'not-a-session']] as $cookies) {
                self::assertSame(200, $this->httpResponse('GET', '/api/ai/status', cookies: $cookies)->getStatusCode());
                self::assertTrue($guard->guest());
                self::assertFalse($guard->hasUser());
                self::assertNull($guard->id());
            }
            self::assertSame(3, $resolutions);
        } finally {
            config(['scholyx.session_cookie' => $previous]);
            $app->bind(SessionRepository::class, static fn ($app) => new SessionRepository($app->make(PDO::class)));
            $this->cleanupTestAccount($one['accountId']);
            $this->cleanupTestAccount($two['accountId']);
        }
    }

    public function testSessionPolicyAndOtherDeviceRevocation(): void
    {
        $fixture = $this->createAuthenticatedUser();
        $id = $fixture['accountId'];
        $pdo = DatabaseConnection::getInstance();
        $repo = new SessionRepository($pdo);
        $token = $fixture['sessionToken'];
        $hash = hash('sha256', $token);
        try {
            $pdo->beginTransaction();
            $pdo->exec("DELETE FROM system_settings WHERE key='session_idle_minutes'");
            $stmt = $pdo->prepare('SELECT token_hash, EXTRACT(EPOCH FROM expires_at-created_at)::int AS ttl FROM sessions WHERE account_id=?');
            $stmt->execute([$id]);
            self::assertSame(['token_hash' => $hash, 'ttl' => 43200], $stmt->fetch());
            $update = $pdo->prepare("UPDATE sessions SET last_seen_at=NOW()-INTERVAL '31 minutes' WHERE token_hash=?");
            $update->execute([$hash]);
            self::assertSame(401, $this->request('GET', '/api/auth/me', cookies: $fixture['cookies'])['status']);
            $pdo->exec("INSERT INTO system_settings(key, value) VALUES ('session_idle_minutes', '40')");
            self::assertSame(200, $this->request('GET', '/api/auth/me', cookies: $fixture['cookies'])['status']);
            $status = $pdo->prepare("UPDATE accounts SET status=? WHERE id=?");
            $status->execute(['disabled', $id]);
            self::assertSame(401, $this->request('GET', '/api/auth/me', cookies: $fixture['cookies'])['status']);
            $status->execute(['active', $id]);
            $other = bin2hex(random_bytes(32));
            $repo->create($id, hash('sha256', $other));
            self::assertSame(200, $this->request('POST', '/api/auth/logout', cookies: $fixture['cookies'])['status']);
            self::assertSame(401, $this->request('GET', '/api/auth/me', cookies: $fixture['cookies'])['status']);
            $otherCookies = ['sx_session' => $other];
            self::assertSame(200, $this->request('GET', '/api/auth/me', cookies: $otherCookies)['status']);
            $repo->revokeAllForAccount($id);
            self::assertSame(401, $this->request('GET', '/api/auth/me', cookies: $otherCookies)['status']);
        } finally {
            if ($pdo->inTransaction()) { $pdo->rollBack(); }
            $this->cleanupTestAccount($id);
        }
    }

    public function testHtmlAcceptStillReturnsContractAndDatabaseFailureDoesNotAuthenticate(): void
    {
        $res = $this->httpResponse('GET', '/api/auth/me', headers: ['Accept' => 'text/html', 'X-Request-Id' => 'g4-auth']);
        self::assertSame(401, $res->getStatusCode());
        self::assertFalse($res->headers->has('Location'));
        self::assertSame('g4-auth', $res->headers->get('X-Request-Id'));
        self::assertSame('nosniff', $res->headers->get('X-Content-Type-Options'));
        self::assertSame(['error' => 'Vui lòng đăng nhập để tiếp tục', 'code' => 'UNAUTHORIZED'], json_decode($res->getContent(), true));
        $app = self::ensureBooted();
        $app->bind(SessionRepository::class, static fn () => throw new \RuntimeException('fixture unavailable'));
        try {
            $cookies = ['sx_session' => 'fixture'];
            self::assertSame(200, $this->request('GET', '/api/ai/status', cookies: $cookies)['status']);
            self::assertNull(Auth::guard('scholyx')->user());
            self::assertSame(500, $this->request('GET', '/api/auth/me', cookies: $cookies)['status']);
        } finally {
            $app->bind(SessionRepository::class, static fn ($app) => new SessionRepository($app->make(PDO::class)));
        }
    }

    public function testLoginFailureInactiveAndAuditContracts(): void
    {
        $fixture = $this->createAuthenticatedUser();
        $pdo = DatabaseConnection::getInstance();
        $id = $fixture['accountId'];
        $body = ['identifier' => $fixture['email'], 'password' => 'StrongPass!2026'];
        try {
            $uri = '/api/auth/login';
            $bad = $this->request('POST', $uri, body: array_replace($body, ['password' => 'wrong-password']));
            self::assertSame(401, $bad['status']);
            self::assertSame(['error' => 'Thông tin đăng nhập không chính xác', 'code' => 'UNAUTHORIZED'], $bad['body']);
            self::assertSame([], $bad['cookies']);
            $update = $pdo->prepare('UPDATE accounts SET status=? WHERE id=?');
            $update->execute(['disabled', $id]);
            $disabled = $this->request('POST', $uri, body: $body);
            self::assertSame(403, $disabled['status']);
            self::assertSame([], $disabled['cookies']);
            $update->execute(['active', $id]);
            $ok = $this->request('POST', $uri, body: $body);
            self::assertSame(200, $ok['status']);
            self::assertSame(['user'], array_keys($ok['body']));
            $audit = $pdo->prepare("SELECT action, COUNT(*)::int FROM audit_logs WHERE actor_id=? AND action IN ('LOGIN_FAILED','LOGIN_SUCCESS') GROUP BY action ORDER BY action");
            $audit->execute([$id]);
            self::assertSame(['LOGIN_FAILED' => 1, 'LOGIN_SUCCESS' => 1], $audit->fetchAll(PDO::FETCH_KEY_PAIR));
        } finally {
            $this->cleanupTestAccount($id);
        }
    }

    public function testRoleAliasesAndQtvGateDoNotWeakenExactPermissionChecks(): void
    {
        $fixture = $this->createAuthenticatedUser(['qtv', 'qtnd']);
        try {
            $this->httpResponse('GET', '/api/auth/me', cookies: $fixture['cookies']);
            $app = self::ensureBooted();
            $req = $app->make('request');
            $middleware = $app->make(ScholyxRoleMiddleware::class);
            foreach (['admin', 'giao_vien', 'hoc_sinh'] as $role) {
                self::assertSame(204, $middleware->handle($req, static fn () => response('', 204), $role)->getStatusCode());
            }
            self::assertTrue(Gate::forUser(Auth::guard('scholyx')->user())->allows('g4.fixture.unspecified'));
            $this->expectException(ForbiddenException::class);
            $app->make(\App\Http\Middleware\ScholyxPermissionMiddleware::class)->authorize(ScholyxRequestInput::account($req), 'g4.fixture.unspecified');
        } finally {
            $this->cleanupTestAccount($fixture['accountId']);
        }
    }
}
