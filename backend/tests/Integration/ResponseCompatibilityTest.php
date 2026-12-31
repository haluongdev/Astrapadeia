<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use App\Http\Support\ScholyxJsonResponse;
use App\Services\Storage\StorageService;
use Illuminate\Support\Facades\Storage;
use Scholyx\Modules\Auth\Repositories\SessionRepository;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class ResponseCompatibilityTest extends TestCaseHelper
{
    public function testJsonTypesStatusesAndHeaders(): void
    {
        $student = $this->createAuthenticatedUser();
        try {
            $subjects = $this->request('GET', '/api/courses/subjects');
            self::assertSame(200, $subjects['status']);
            $headers = array_change_key_case($subjects['headers']);
            self::assertSame('application/json; charset=utf-8', $headers['content-type']);
            $body = json_decode($subjects['rawBody'], false, 512, JSON_THROW_ON_ERROR);
            self::assertIsObject($body);
            self::assertIsArray($body->items);
            self::assertIsString($body->items[0]->ma_mon);
            self::assertIsInt($body->items[0]->thu_tu);
            self::assertIsBool($body->items[0]->la_mon_bat_buoc);

            $lesson = $this->request('GET', '/api/lessons/continue', [], null, [], $student['cookies']);
            self::assertSame(200, $lesson['status']);
            self::assertSame('{"lesson":null}', $lesson['rawBody']);
            $activity = $this->request('POST', '/api/progress/activity', [], ['type' => 'luyen_tap', 'durationSeconds' => 1], [], $student['cookies']);
            self::assertSame(201, $activity['status']);
            self::assertSame('{"ok":true}', $activity['rawBody']);
            $error = $this->request('POST', '/api/progress/activity', [], ['type' => ''], [], $student['cookies']);
            self::assertSame(400, $error['status']);
            self::assertSame(['error' => 'Loại hoạt động học tập không hợp lệ', 'code' => 'BAD_REQUEST'], $error['body']);
        } finally {
            $this->cleanupTestAccount($student['accountId']);
        }
    }

    public function testExactJsonEncoding(): void
    {
        foreach ([
            ['[]', []], ['{}', new \stdClass()], ['null', null], ['{}', 0],
            ['{"lồng":["Tiếng Việt /",1.0,true,false,null,0]}', ['lồng' => ['Tiếng Việt /', 1.0, true, false, null, 0]]],
        ] as [$wire, $payload]) {
            $response = ScholyxJsonResponse::make($payload, 201);
            self::assertSame($wire, $response->getContent());
            self::assertSame(201, $response->getStatusCode());
            self::assertSame('application/json; charset=utf-8', $response->headers->get('Content-Type'));
        }
    }

    public function testConflictAndInternalErrorKeepTheirExistingJsonContract(): void
    {
        $student = $this->createAuthenticatedUser();
        try {
            $conflict = $this->httpResponse('POST', '/api/auth/register', body: [
                'email' => $student['email'], 'fullName' => 'Kiểm thử trùng email', 'grade' => 12,
                'password' => 'StrongPass!2026', 'agreeTerms' => true, 'agreePrivacy' => true,
                'termsVersion' => '2026-01', 'privacyVersion' => '2026-01',
            ]);
            self::assertSame(409, $conflict->getStatusCode());
            self::assertSame('application/json', $conflict->headers->get('Content-Type'));
            self::assertSame(['error' => 'Email đã được sử dụng trong hệ thống', 'code' => 'CONFLICT'], json_decode($conflict->getContent(), true));
            self::assertSame([], $conflict->headers->all('set-cookie'));

            // Exercise the real renderer with a controlled failure, without modifying a live API route.
            $request = \Illuminate\Http\Request::create('/api/health', server: ['HTTP_X_REQUEST_ID' => 'g2-error-contract']);
            $handler = self::ensureBooted()->make(\Illuminate\Contracts\Debug\ExceptionHandler::class);
            $error = $handler->render($request, new \RuntimeException('fixture error detail'));
            self::assertSame(500, $error->getStatusCode());
            self::assertSame('application/json', $error->headers->get('Content-Type'));
            self::assertSame('g2-error-contract', $error->headers->get('X-Request-Id'));
            self::assertSame(['error' => 'Lỗi máy chủ nội bộ, vui lòng thử lại sau', 'code' => 'INTERNAL_SERVER_ERROR'], json_decode($error->getContent(), true));
        } finally {
            $this->cleanupTestAccount($student['accountId']);
        }
    }

    public function testSessionSetCookieContractInBothEnvironments(): void
    {
        $student = $this->createAuthenticatedUser();
        $env = config('scholyx.legacy.APP_ENV');
        try {
            foreach (['development', 'production'] as $mode) {
                config(['scholyx.legacy.APP_ENV' => $mode]);
                $start = time();
                $login = $this->httpResponse('POST', '/api/auth/login', body: [
                    'identifier' => $student['email'], 'password' => 'StrongPass!2026',
                ]);
                self::assertSame(200, $login->getStatusCode());
                $set = $login->headers->all('set-cookie');
                self::assertCount(1, $set);
                self::assertSame(1, preg_match('/^sx_session=([^;]+); expires=([^;]+); Max-Age=(\d+); path=\/(; secure)?; httponly; samesite=lax$/', $set[0], $matches));
                $ttl = SessionRepository::SESSION_TTL_HOURS * 3600;
                self::assertSame($mode === 'production' ? '; secure' : '', $matches[4] ?? '');
                self::assertGreaterThanOrEqual($start + $ttl, strtotime($matches[2]));
                self::assertLessThanOrEqual(time() + $ttl, strtotime($matches[2]));
                self::assertEqualsWithDelta($ttl, (int)$matches[3], time() - $start + 1);
                $token = rawurldecode($matches[1]);
                $session = (new SessionRepository(DatabaseConnection::getInstance()))->resolveActive(hash('sha256', $token));
                self::assertSame($student['accountId'], $session['id'] ?? null);
                $cookies = ['sx_session' => $token];
                $me = $this->httpResponse('GET', '/api/auth/me', cookies: $cookies);
                self::assertSame(200, $me->getStatusCode());
                self::assertSame([], $me->headers->all('set-cookie'));
                $start = time();
                $logout = $this->httpResponse('POST', '/api/auth/logout', cookies: $cookies);
                self::assertSame(200, $logout->getStatusCode());
                $clear = $logout->headers->all('set-cookie');
                self::assertCount(1, $clear);
                self::assertSame(1, preg_match('/^sx_session=deleted; expires=([^;]+); Max-Age=0; path=\/; httponly; samesite=lax$/', $clear[0], $expired));
                // Symfony serializes an empty value using a deletion timestamp (not the in-object expiry).
                self::assertLessThan($start, strtotime($expired[1]));
                $after = $this->httpResponse('GET', '/api/auth/me', cookies: $cookies);
                self::assertSame(401, $after->getStatusCode());
                self::assertSame([], $after->headers->all('set-cookie'));
            }
        } finally {
            config(['scholyx.legacy.APP_ENV' => $env]);
            $this->cleanupTestAccount($student['accountId']);
        }
    }

    public function testCsvEmptyUtf8ExactBytesAndAccess(): void
    {
        $admin = $this->createAuthenticatedUser(['qtv']);
        $student = $this->createAuthenticatedUser();
        try {
            $pdo = DatabaseConnection::getInstance();
            $action = 'Kiểm thử, "tiếng Việt" ' . bin2hex(random_bytes(6));
            $stmt = $pdo->prepare('INSERT INTO audit_logs(actor_id, action, details, created_at) VALUES (?, ?, \'{}\', \'2026-01-02 03:04:05+00\') RETURNING id');
            $stmt->execute([$admin['accountId'], $action]);
            $id = $stmt->fetchColumn();
            $stmt->closeCursor();
            $uri = '/api/admin/sys/audit.csv';
            $header = "\xEF\xBB\xBFid,actor_email,action,target_id,details,created_at,actor_name";
            $empty = $this->httpResponse('GET', $uri, ['action' => bin2hex(random_bytes(16))], cookies: $admin['cookies']);
            self::assertSame(200, $empty->getStatusCode());
            self::assertSame($header, $empty->getContent());
            $csv = $this->httpResponse('GET', $uri, ['action' => $action], cookies: $admin['cookies']);
            self::assertSame(200, $csv->getStatusCode());
            self::assertSame('text/csv; charset=utf-8', $csv->headers->get('Content-Type'));
            self::assertSame('attachment; filename="scholyx-audit-logs.csv"', $csv->headers->get('Content-Disposition'));
            self::assertSame($header . "\n" . $id . ',' . $admin['email'] . ',"' . str_replace('"', '""', $action) . '",,{},2026-01-02T03:04:05.000Z,Học sinh Kiểm thử SCHOLYX', $csv->getContent());
            self::assertSame(403, $this->httpResponse('GET', $uri, cookies: $student['cookies'])->getStatusCode());
            self::assertSame(401, $this->httpResponse('GET', '/api/profile/export')->getStatusCode());
        } finally {
            $this->cleanupTestAccount($admin['accountId']);
            $this->cleanupTestAccount($student['accountId']);
        }
    }

    public function testStorageEmptyAndLargeBinaryDownload(): void
    {
        $owner = $this->createAuthenticatedUser();
        $other = $this->createAuthenticatedUser();
        $disk = Storage::fake('g2-contract');
        $default = config('filesystems.default');
        config(['filesystems.default' => 'g2-contract']);
        $path = 'private/' . $owner['accountId'] . '/sample.pdf';
        try {
            parse_str((string)parse_url((new StorageService())->createSignedUrl($path, $owner['accountId']), PHP_URL_QUERY), $query);
            $uri = '/api/storage/download';
            foreach (['', str_repeat("\x00\xff\r\n", 2_621_440)] as $contents) {
                self::assertTrue($disk->put($path, $contents));
                $file = $this->httpResponse('GET', $uri, $query, cookies: $owner['cookies']);
                self::assertSame(200, $file->getStatusCode());
                self::assertSame('application/octet-stream', $file->headers->get('Content-Type'));
                self::assertSame('no-store, private', $file->headers->get('Cache-Control'));
                self::assertSame('nosniff', $file->headers->get('X-Content-Type-Options'));
                self::assertSame('attachment; filename="sample.pdf"', $file->headers->get('Content-Disposition'));
                self::assertSame([], $file->headers->all('set-cookie'));
                self::assertTrue($contents === $file->getContent(), 'Download bytes must match the stored bytes.');
            }
            $denied = $this->request('GET', $uri, $query, cookies: $other['cookies']);
            self::assertSame(403, $denied['status']);
            self::assertSame('FORBIDDEN', $denied['body']['code']);
            $disk->delete($path);
            $missing = $this->request('GET', $uri, $query, cookies: $owner['cookies']);
            self::assertSame(404, $missing['status']);
            self::assertSame('FILE_NOT_FOUND', $missing['body']['code']);
        } finally {
            $disk->delete($path);
            config(['filesystems.default' => $default]);
            $this->cleanupTestAccount($owner['accountId']);
            $this->cleanupTestAccount($other['accountId']);
        }
    }

    public function testSseFramesAndPreStreamErrors(): void
    {
        $student = $this->createAuthenticatedUser();
        $key = config('scholyx.legacy.GEMINI_API_KEY');
        config(['scholyx.legacy.GEMINI_API_KEY' => '']);
        try {
            $uri = '/api/ai/chat/stream';
            $headers = ['X-Request-Id' => 'g2-sse-contract'];
            $body = ['message' => 'Giải thích bitcoin']; // existing deterministic scope guard; no external provider
            $unauth = $this->httpResponse('POST', $uri, body: $body, headers: $headers);
            self::assertSame(401, $unauth->getStatusCode());
            self::assertNotInstanceOf(StreamedResponse::class, $unauth);
            $invalid = $this->httpResponse('POST', $uri, body: ['message' => ''], headers: $headers, cookies: $student['cookies']);
            self::assertSame(400, $invalid->getStatusCode());
            self::assertNotInstanceOf(StreamedResponse::class, $invalid);
            self::assertSame(['error' => 'Nội dung câu hỏi không hợp lệ (tối đa 2000 ký tự)', 'code' => 'BAD_REQUEST'], json_decode($invalid->getContent(), true));
            self::assertSame('g2-sse-contract', $invalid->headers->get('X-Request-Id'));
            $sse = $this->httpResponse('POST', $uri, body: $body, headers: $headers, cookies: $student['cookies']);
            self::assertInstanceOf(StreamedResponse::class, $sse);
            self::assertSame(200, $sse->getStatusCode());
            self::assertFalse($sse->getContent());
            foreach ([
                'Content-Type' => 'text/event-stream; charset=utf-8', 'Cache-Control' => 'must-revalidate, no-cache, no-store, private',
                'Connection' => 'keep-alive', 'X-Accel-Buffering' => 'no', 'X-Request-Id' => 'g2-sse-contract',
                'X-Content-Type-Options' => 'nosniff', 'X-Frame-Options' => 'SAMEORIGIN', 'Access-Control-Allow-Origin' => 'http://localhost:5173',
            ] as $name => $value) {
                self::assertSame($value, $sse->headers->get($name), $name);
            }
            $writes = [];
            ob_start(static function (string $chunk) use (&$writes): string {
                if ($chunk !== '') {
                    $writes[] = $chunk;
                }
                return '';
            });
            try {
                $sse->sendContent();
            } finally {
                ob_end_flush();
            }
            $rawStream = implode('', $writes);
            $frames = array_values(array_filter(
                explode("\n\n", str_replace("\r\n", "\n", trim($rawStream))),
                static fn(string $chunk): bool => trim($chunk) !== ''
            ));
            self::assertGreaterThanOrEqual(3, count($frames));
            $tokens = '';
            $seenEvents = [];
            foreach ($frames as $frame) {
                self::assertSame(1, preg_match('/\Aevent: ([a-z_]+)\ndata: (.+)\z/s', trim($frame), $match));
                $eventName = $match[1];
                $event = json_decode($match[2], true, 512, JSON_THROW_ON_ERROR);
                $seenEvents[] = $eventName;
                if ($eventName === 'delta' || $eventName === 'token') {
                    self::assertSame(['text'], array_keys($event));
                    self::assertIsString($event['text']);
                    $tokens .= $event['text'];
                } elseif ($eventName === 'done') {
                    self::assertSame($tokens, $event['reply']);
                    self::assertSame('scope_guardrail', $event['mode']);
                    self::assertFalse($event['providerConfigured']);
                    self::assertStringContainsString('hỗ trợ học tập', $tokens);
                }
            }
            self::assertSame('citations', $seenEvents[0]);
            self::assertSame('done', $seenEvents[array_key_last($seenEvents)]);
        } finally {
            config(['scholyx.legacy.GEMINI_API_KEY' => $key]);
            $this->cleanupTestAccount($student['accountId']);
        }
    }

    public function testPrivateJsonAndExports(): void
    {
        $student = $this->createAuthenticatedUser();
        $admin = null;
        try {
            $admin = $this->createAuthenticatedUser(['qtv']);
            $profile = $this->request('GET', '/api/profile', [], null, [], $student['cookies']);
            self::assertSame(200, $profile['status']);
            $headers = array_change_key_case($profile['headers']);
            self::assertSame('must-revalidate, no-cache, no-store, private', $headers['cache-control']);
            self::assertSame('no-cache', $headers['pragma']);
            $export = $this->request('GET', '/api/profile/export', [], null, [], $student['cookies']);
            self::assertSame(200, $export['status']);
            $headers = array_change_key_case($export['headers']);
            self::assertSame('attachment; filename="scholyx-personal-data.json"', $headers['content-disposition']);
            self::assertSame('application/json; charset=utf-8', $headers['content-type']);
            self::assertStringContainsString($student['email'], $export['rawBody']);
            $csv = $this->request('GET', '/api/admin/sys/audit.csv', [], null, [], $admin['cookies']);
            self::assertSame(200, $csv['status']);
            $headers = array_change_key_case($csv['headers']);
            self::assertSame('text/csv; charset=utf-8', $headers['content-type']);
            self::assertSame('attachment; filename="scholyx-audit-logs.csv"', $headers['content-disposition']);
            self::assertStringStartsWith("\xEF\xBB\xBFid,actor_email,action,target_id,details,created_at", $csv['rawBody']);
        } finally {
            $this->cleanupTestAccount($student['accountId']);
            if ($admin !== null) {
                $this->cleanupTestAccount($admin['accountId']);
            }
        }
    }
}
