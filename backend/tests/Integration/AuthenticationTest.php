<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Scholyx\Shared\Config\Env;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Security\Hash;
use Scholyx\Tests\TestCaseHelper;

final class AuthenticationTest extends TestCaseHelper
{
    private array $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = $this->createAuthenticatedUser(['student']);
    }

    protected function tearDown(): void
    {
        $this->cleanupTestAccount($this->user['accountId']);
        parent::tearDown();
    }

    public function testLoginSetsHttpOnlySessionCookieAndSessionEndpointReturnsUser(): void
    {
        $loginRes = $this->request('POST', '/api/auth/login', [], [
            'identifier' => $this->user['email'],
            'password' => 'StrongPass!2026',
        ]);

        $this->assertSame(200, $loginRes['status'], 'Login failed: ' . $loginRes['rawBody']);
        $this->assertArrayHasKey('user', $loginRes['body']);
        $this->assertSame($this->user['email'], $loginRes['body']['user']['email']);
        $this->assertSame('student', $loginRes['body']['user']['role']);

        // Verify sx_session cookie was set with HttpOnly & SameSite=Lax
        $this->assertNotEmpty($loginRes['cookies']);
        $cookie = $loginRes['cookies'][0];
        $this->assertSame(Env::sessionCookieName(), $cookie['name']);
        $this->assertTrue((bool)$cookie['options']['httponly']);
        $this->assertSame('Lax', $cookie['options']['samesite']);

        // Verify token is stored hashed with SHA-256 in PostgreSQL sessions table
        $tokenHash = Hash::sha256($cookie['value']);
        $pdo = DatabaseConnection::getInstance();
        $stmt = $pdo->prepare('SELECT id, account_id, revoked_at FROM sessions WHERE token_hash = :hash LIMIT 1');
        $stmt->execute([':hash' => $tokenHash]);
        $dbSession = $stmt->fetch(\PDO::FETCH_ASSOC);
        $this->assertNotEmpty($dbSession);
        $this->assertSame($this->user['accountId'], $dbSession['account_id']);
        $this->assertNull($dbSession['revoked_at']);

        // Verify GET /api/auth/me with cookie returns authenticated user
        $meRes = $this->request('GET', '/api/auth/me', [], null, [], [
            Env::sessionCookieName() => $cookie['value'],
        ]);
        $this->assertSame(200, $meRes['status']);
        $this->assertSame($this->user['accountId'], $meRes['body']['user']['id']);

        // Verify POST /api/auth/logout revokes session in PostgreSQL
        $logoutRes = $this->request('POST', '/api/auth/logout', [], [], [], [
            Env::sessionCookieName() => $cookie['value'],
        ]);
        $this->assertSame(200, $logoutRes['status']);

        $afterLogoutRes = $this->request('GET', '/api/auth/me', [], null, [], [
            Env::sessionCookieName() => $cookie['value'],
        ]);
        $this->assertSame(401, $afterLogoutRes['status']);
    }

    public function testProtectedEndpointRejectsMissingOrInvalidSessionWith401(): void
    {
        $unauthRes = $this->request('GET', '/api/profile');
        $this->assertSame(401, $unauthRes['status']);
        $this->assertSame('UNAUTHORIZED', $unauthRes['body']['code']);

        $badCookieRes = $this->request('GET', '/api/profile', [], null, [], [
            Env::sessionCookieName() => 'invalid_random_token_value',
        ]);
        $this->assertSame(401, $badCookieRes['status']);
        $this->assertSame('UNAUTHORIZED', $badCookieRes['body']['code']);
    }
}
