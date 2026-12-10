<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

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
        $this->assertSame((string) config('scholyx.session_cookie'), $cookie['name']);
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
            (string) config('scholyx.session_cookie') => $cookie['value'],
        ]);
        $this->assertSame(200, $meRes['status']);
        $this->assertSame($this->user['accountId'], $meRes['body']['user']['id']);

        // Verify POST /api/auth/logout revokes session in PostgreSQL
        $logoutRes = $this->request('POST', '/api/auth/logout', [], [], [], [
            (string) config('scholyx.session_cookie') => $cookie['value'],
        ]);
        $this->assertSame(200, $logoutRes['status']);

        $afterLogoutRes = $this->request('GET', '/api/auth/me', [], null, [], [
            (string) config('scholyx.session_cookie') => $cookie['value'],
        ]);
        $this->assertSame(401, $afterLogoutRes['status']);
    }

    public function testRejectedLoginPersistsAuditWithoutCreatingSession(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $sessions = $pdo->prepare('SELECT count(*) FROM sessions WHERE account_id = :id');
        $sessions->execute([':id' => $this->user['accountId']]);
        $before = $sessions->fetchColumn();

        $response = $this->request('POST', '/api/auth/login', [], [
            'identifier' => $this->user['email'],
            'password' => 'not-the-fixture-password',
        ]);
        $this->assertSame(401, $response['status']);
        $this->assertEmpty($response['cookies']);
        $sessions->execute([':id' => $this->user['accountId']]);
        $this->assertSame($before, $sessions->fetchColumn());

        $audit = $pdo->prepare("SELECT count(*) FROM audit_logs WHERE actor_id = :id AND action = 'LOGIN_FAILED'");
        $audit->execute([':id' => $this->user['accountId']]);
        $this->assertSame(1, (int) $audit->fetchColumn());
    }

    public function testProtectedEndpointRejectsMissingOrInvalidSessionWith401(): void
    {
        $unauthRes = $this->request('GET', '/api/profile');
        $this->assertSame(401, $unauthRes['status']);
        $this->assertSame('UNAUTHORIZED', $unauthRes['body']['code']);

        $badCookieRes = $this->request('GET', '/api/profile', [], null, [], [
            (string) config('scholyx.session_cookie') => 'invalid_random_token_value',
        ]);
        $this->assertSame(401, $badCookieRes['status']);
        $this->assertSame('UNAUTHORIZED', $badCookieRes['body']['code']);
    }

    public function testRegistrationStillSucceedsWhenLegacyRegistrationFlagIsFalseInDb(): void
    {
        $pdo = DatabaseConnection::getInstance();
        $origReg = $pdo->query("SELECT key, value, updated_by, updated_at FROM system_settings WHERE key = 'registration_enabled' LIMIT 1")->fetch(\PDO::FETCH_ASSOC);
        $newEmail = sprintf('reg_prompt5_%s@scholyx.local', bin2hex(random_bytes(4)));
        $newAccountId = null;

        try {
            $pdo->exec("INSERT INTO system_settings(key, value, updated_at) VALUES ('registration_enabled', 'false'::jsonb, NOW()) ON CONFLICT (key) DO UPDATE SET value = 'false'::jsonb, updated_at = NOW()");

            $regRes = $this->request('POST', '/api/auth/register', [], [
                'fullName' => 'Hoc Sinh Dang Ky Moi',
                'email' => $newEmail,
                'grade' => 12,
                'password' => 'StrongPass!2026',
                'agreeTerms' => true,
                'agreePrivacy' => true,
                'termsVersion' => '1.0',
                'privacyVersion' => '1.0',
            ]);
            $this->assertSame(201, $regRes['status'], $regRes['rawBody']);
            $this->assertSame('pending', $regRes['body']['status'] ?? null);

            $stmt = $pdo->prepare('SELECT id FROM accounts WHERE email = :email LIMIT 1');
            $stmt->execute([':email' => $newEmail]);
            $found = $stmt->fetchColumn();
            $this->assertNotFalse($found);
            $newAccountId = (string)$found;
        } finally {
            if ($newAccountId !== null) {
                $this->cleanupTestAccount($newAccountId);
            }
            if ($origReg) {
                $pdo->prepare('INSERT INTO system_settings(key, value, updated_by, updated_at) VALUES (:k, CAST(:v AS jsonb), :uby, :uat) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at')
                    ->execute([':k' => 'registration_enabled', ':v' => $origReg['value'], ':uby' => $origReg['updated_by'], ':uat' => $origReg['updated_at']]);
            } else {
                $pdo->exec("DELETE FROM system_settings WHERE key = 'registration_enabled'");
            }
        }
    }
}
