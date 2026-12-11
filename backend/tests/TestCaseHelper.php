<?php

declare(strict_types=1);

namespace Scholyx\Tests;

use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Foundation\Application;
use Illuminate\Http\Request as IlluminateRequest;
use PDO;
use PHPUnit\Framework\TestCase;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Modules\Auth\Repositories\SessionRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Security\Hash;
use Symfony\Component\HttpFoundation\Cookie as SymfonyCookie;
use Symfony\Component\HttpFoundation\Response;

/**
 * Base TestCaseHelper for Scholyx Laravel 13 Backend Tests.
 * Boots the real Laravel 13 Application (`bootstrap/app.php`) and dispatches HTTP requests
 * through the full Laravel HTTP Kernel (`Illuminate\Contracts\Http\Kernel` -> Middleware -> Router -> Controller -> PostgreSQL).
 */
abstract class TestCaseHelper extends TestCase
{
    protected static ?Application $laravelApp = null;

    public static function ensureBooted(): Application
    {

        if (self::$laravelApp === null) {
            /** @var Application $app */
            $app = require dirname(__DIR__) . '/bootstrap/app.php';
            $app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            self::$laravelApp = $app;
        }
        return self::$laravelApp;
    }

    protected function setUp(): void
    {
        parent::setUp();
        self::ensureBooted();
    }

    /**
     * Dispatches an in-memory HTTP request through the full Laravel 13 HTTP Kernel
     * (Middleware -> Router -> Controller -> Service -> PostgreSQL).
     *
     * @param array<string, mixed> $query
     * @param array<string, mixed>|null $body
     * @param array<string, string> $headers
     * @param array<string, string> $cookies
     * @return array{status: int, body: array<string, mixed>, rawBody: string, headers: array<string, string>, cookies: array<int, array<string, mixed>>}
     */
    protected function request(
        string $method,
        string $uri,
        array $query = [],
        ?array $body = null,
        array $headers = [],
        array $cookies = []
    ): array {
        $response = $this->httpResponse($method, $uri, $query, $body, $headers, $cookies);

        $rawBody = (string)$response->getContent();
        $decoded = json_decode($rawBody, true);

        $normalizedHeaders = [];
        foreach ($response->headers->allPreserveCaseWithoutCookies() as $hName => $hValues) {
            if (is_array($hValues) && isset($hValues[0])) {
                $normalizedHeaders[(string)$hName] = (string)$hValues[0];
            }
        }

        $normalizedCookies = [];
        /** @var SymfonyCookie $c */
        foreach ($response->headers->getCookies() as $c) {
            $sameSite = (string)($c->getSameSite() ?? 'Lax');
            $normalizedCookies[] = [
                'name' => $c->getName(),
                'value' => (string)$c->getValue(),
                'options' => [
                    'expires' => $c->getExpiresTime(),
                    'path' => $c->getPath(),
                    'domain' => (string)$c->getDomain(),
                    'secure' => $c->isSecure(),
                    'httponly' => $c->isHttpOnly(),
                    'samesite' => ucfirst(strtolower($sameSite)),
                ],
            ];
        }

        return [
            'status' => $response->getStatusCode(),
            'body' => is_array($decoded) ? $decoded : [],
            'rawBody' => $rawBody,
            'headers' => $normalizedHeaders,
            'cookies' => $normalizedCookies,
        ];
    }

    /** Dispatches through the full kernel without flattening headers or consuming a stream. */
    protected function httpResponse(
        string $method,
        string $uri,
        array $query = [],
        ?array $body = null,
        array $headers = [],
        array $cookies = []
    ): Response {
        $app = self::ensureBooted();

        $defaultHeaders = [
            'origin' => 'http://localhost:5173',
            'user-agent' => 'PHPUnit-Laravel13-TestSuite/1.0',
        ];
        $mergedHeaders = array_merge($defaultHeaders, array_change_key_case($headers, CASE_LOWER));

        $server = [
            'REQUEST_METHOD' => strtoupper($method),
            'REQUEST_URI' => $uri . (!empty($query) ? (str_contains($uri, '?') ? '&' : '?') . http_build_query($query) : ''),
            'REMOTE_ADDR' => '127.0.0.1',
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ];

        foreach ($mergedHeaders as $k => $v) {
            $serverKey = 'HTTP_' . strtoupper(str_replace('-', '_', (string)$k));
            $server[$serverKey] = (string)$v;
            if ($k === 'content-type') {
                $server['CONTENT_TYPE'] = (string)$v;
            }
        }

        if (!empty($cookies)) {
            $cookiePairs = [];
            foreach ($cookies as $ck => $cv) {
                $cookiePairs[] = rawurlencode((string)$ck) . '=' . rawurlencode((string)$cv);
            }
            $server['HTTP_COOKIE'] = implode('; ', $cookiePairs);
        }

        $rawContent = $body !== null ? (json_encode($body, JSON_UNESCAPED_UNICODE) ?: '{}') : '';

        $illuminateRequest = IlluminateRequest::create(
            $server['REQUEST_URI'],
            strtoupper($method),
            $query,
            $cookies,
            [],
            $server,
            $rawContent
        );

        /** @var HttpKernel $kernel */
        $kernel = $app->make(HttpKernel::class);
        $response = $kernel->handle($illuminateRequest);
        $kernel->terminate($illuminateRequest, $response);
        return $response;
    }

    /**
     * Creates a test user account with the given roles (`student`, `qtnd`, `qtv`) and an active session cookie `sx_session`.
     *
     * @param array<int, string> $roles
     * @param array<string, mixed> $profileData
     * @return array{accountId: string, email: string, sessionToken: string, cookies: array<string, string>}
     */
    protected function createAuthenticatedUser(
        array $roles = ['student'],
        array $profileData = []
    ): array {
        $pdo = DatabaseConnection::getInstance();
        $accountRepo = new AccountRepository($pdo);
        $sessionRepo = new SessionRepository($pdo);

        $email = sprintf('test_%s_%d@scholyx.local', bin2hex(random_bytes(4)), time());
        $passwordHash = Hash::hashPassword('StrongPass!2026');
        $fullName = (string)($profileData['fullName'] ?? 'Học sinh Kiểm thử SCHOLYX');
        $grade = (int)($profileData['grade'] ?? $profileData['gradeLevel'] ?? 12);

        $accountId = $accountRepo->createStudent([
            'fullName' => $fullName,
            'email' => $email,
            'grade' => $grade,
            'passwordHash' => $passwordHash,
            'termsVersion' => '2026-01',
            'privacyVersion' => '2026-01',
        ]);
        $accountRepo->activate($accountId);

        foreach ($roles as $roleId) {
            if ($roleId !== 'student') {
                $stmt = $pdo->prepare(
                    'INSERT INTO account_roles(account_id, role_id) VALUES (:acc, :role) ON CONFLICT DO NOTHING'
                );
                $stmt->execute([':acc' => $accountId, ':role' => $roleId]);
            }
        }

        $selectedSubjects = $profileData['selectedSubjects'] ?? $profileData['targetSubjects'] ?? ['toan', 'vat_ly', 'hoa_hoc', 'tieng_anh'];
        $targetScores = $profileData['targetScores'] ?? ['toan' => 8.5, 'vat_ly' => 8.25, 'hoa_hoc' => 8.0, 'tieng_anh' => 8.0];
        $targetExamDate = $profileData['targetExamDate'] ?? '2026-06-11';

        $profStmt = $pdo->prepare(
            "UPDATE student_profiles
             SET selected_subjects = CAST(:subs AS text[]),
                 target_scores = CAST(:scores AS jsonb),
                 target_exam_date = CAST(:exam_date AS date),
                 ai_personalization = true
             WHERE account_id = :acc"
        );
        $profStmt->execute([
            ':acc' => $accountId,
            ':subs' => DatabaseConnection::toPgTextArray($selectedSubjects),
            ':scores' => json_encode($targetScores, JSON_UNESCAPED_UNICODE),
            ':exam_date' => $targetExamDate,
        ]);

        $sessionToken = Hash::generateRandomToken(32);
        $tokenHash = Hash::sha256($sessionToken);
        $sessionRepo->create($accountId, $tokenHash);

        return [
            'accountId' => $accountId,
            'email' => $email,
            'sessionToken' => $sessionToken,
            'cookies' => [
                (string) config('scholyx.session_cookie') => $sessionToken,
            ],
        ];
    }

    protected function cleanupTestAccount(string $accountId): void
    {
        $pdo = DatabaseConnection::getInstance();
        $pdo->prepare('DELETE FROM audit_logs WHERE actor_id = :id')->execute([':id' => $accountId]);
        $pdo->prepare('DELETE FROM giao_dich WHERE ma_tai_khoan = :id')->execute([':id' => $accountId]);
        $pdo->prepare('DELETE FROM dang_ky_pre WHERE ma_tai_khoan = :id')->execute([':id' => $accountId]);
        $pdo->prepare('DELETE FROM deletion_requests WHERE account_id = :id')->execute([':id' => $accountId]);
        $pdo->prepare('UPDATE bai_luyen_tap SET created_by = NULL WHERE created_by = :id')->execute([':id' => $accountId]);
        $stmt = $pdo->prepare('DELETE FROM accounts WHERE id = :id');
        $stmt->execute([':id' => $accountId]);
    }
}
