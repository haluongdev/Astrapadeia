<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use App\Http\Support\ScholyxRequestInput;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;
use Symfony\Component\HttpFoundation\Response;

final class RequestCompatibilityTest extends TestCaseHelper
{
    private function dispatch(Request $request): Response
    {
        $kernel = self::ensureBooted()->make(Kernel::class);
        $response = $kernel->handle($request);
        $kernel->terminate($request, $response);
        return $response;
    }

    public function testJsonInputRemainsSeparateFromQueryAndRetainsTypes(): void
    {
        $payload = ['empty' => '', 'space' => '  tiếng Việt  ', 'null' => null, 'int' => 1,
            'float' => 1.0, 'bool' => false, 'list' => [1, null], 'object' => ['key' => 'value']];
        $raw = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR);
        foreach (['application/json', 'text/plain', 'application/vnd.scholyx+json'] as $mime) {
            $request = Request::create('/api/health?empty=query&keep=%20x%20', 'GET', [], [], [], ['CONTENT_TYPE' => $mime], $raw);
            self::assertSame(200, $this->dispatch($request)->getStatusCode());
            self::assertSame($payload, ScholyxRequestInput::body($request));
            self::assertSame('query', $request->query('empty'));
            self::assertSame('x', $request->query('keep')); // Laravel already trimmed queries at G2.
            self::assertSame('default', $request->query('missing', 'default'));
            self::assertArrayHasKey('null', ScholyxRequestInput::body($request));
            self::assertArrayNotHasKey('keep', ScholyxRequestInput::body($request));
        }
        foreach (['', '{}', '[]', 'null', 'true', '1.0', '"scalar"'] as $raw) {
            $request = Request::create('/api/health', 'GET', [], [], [], ['CONTENT_TYPE' => 'application/json'], $raw);
            self::assertSame(200, $this->dispatch($request)->getStatusCode());
            self::assertSame([], ScholyxRequestInput::body($request));
        }
        $request = Request::create('/api/health', 'GET', [], [], [], ['CONTENT_TYPE' => 'text/plain'], 'non JSON');
        self::assertSame(200, $this->dispatch($request)->getStatusCode());
        self::assertSame([], ScholyxRequestInput::body($request));
    }

    public function testRawFormAndExactSizeLimit(): void
    {
        $request = Request::create('/api/auth/login?identifier=query', 'POST', [], [], [], [
            'CONTENT_TYPE' => 'application/x-www-form-urlencoded', 'HTTP_X_REQUEST_ID' => 'g3-form',
        ], 'mixed%5Bx%5D=%20abc%20&empty=');
        $response = $this->dispatch($request);
        self::assertSame(400, $response->getStatusCode());
        self::assertSame('g3-form', $response->headers->get('X-Request-Id'));
        self::assertSame(['mixed' => ['x' => ' abc '], 'empty' => ''], ScholyxRequestInput::body($request));
        self::assertSame('query', $request->query('identifier'));
        foreach ([249_999, 250_000, 250_001] as $size) {
            $request = Request::create('/api/health', 'GET', [], [], [], ['CONTENT_TYPE' => 'application/json'], '"' . str_repeat('x', $size - 2) . '"');
            $response = $this->dispatch($request);
            self::assertSame($size <= 250_000 ? 200 : 400, $response->getStatusCode());
            if ($size > 250_000) {
                self::assertSame(['error' => 'Dữ liệu yêu cầu vượt quá giới hạn cho phép', 'code' => 'BAD_REQUEST'], json_decode($response->getContent(), true));
            }
        }
    }

    public function testBodySizeLimitAppliesBeforeWhitespaceAndMultipartHandling(): void
    {
        $cases = [];
        foreach ([249_999, 250_000, 250_001] as $size) {
            $cases[] = ['application/json', str_repeat(' ', $size), $size];
            $cases[] = ['application/json', '{"data":"' . str_repeat('x', $size - 11) . '"}', $size];
        }
        $cases[] = ['multipart/form-data; boundary=g3', str_pad("--g3--\r\n", 250_001), 250_001];
        foreach ($cases as [$type, $raw, $size]) {
            self::assertSame($size, strlen($raw));
            $request = Request::create('/api/health', 'GET', [], [], [], [
                'CONTENT_TYPE' => $type,
                'CONTENT_LENGTH' => (string) $size,
                'HTTP_X_REQUEST_ID' => 'g3-final-size',
                'HTTP_ORIGIN' => 'http://localhost:5173',
            ], $raw);
            $response = $this->dispatch($request);
            self::assertSame($size <= 250_000 ? 200 : 400, $response->getStatusCode(), "$type: $size bytes");
            if ($size > 250_000) {
                self::assertSame('application/json', $response->headers->get('Content-Type'));
                self::assertSame(['error' => 'Dữ liệu yêu cầu vượt quá giới hạn cho phép', 'code' => 'BAD_REQUEST'], json_decode($response->getContent(), true, 512, JSON_THROW_ON_ERROR));
                foreach (['X-Request-Id' => 'g3-final-size', 'X-Content-Type-Options' => 'nosniff',
                    'X-Frame-Options' => 'SAMEORIGIN', 'Referrer-Policy' => 'no-referrer',
                    'Access-Control-Allow-Origin' => 'http://localhost:5173'] as $name => $value) {
                    self::assertSame($value, $response->headers->get($name), $name);
                }
            }
        }
    }

    public function testMultipartWithRawContentUsesOnlyTheParsedTextBag(): void
    {
        $fields = ['filename' => 'fixture.txt', 'content' => 'Nội dung thử multipart', 'visibility' => 'public'];
        $raw = '';
        foreach ($fields as $name => $value) {
            $raw .= "--g3\r\nContent-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n";
        }
        $raw .= "--g3--\r\n";
        $request = Request::create('/api/storage/upload?queryOnly=1', 'POST', $fields, [], [
            'extra' => UploadedFile::fake()->create('fixture.bin'),
        ], ['CONTENT_TYPE' => 'Multipart/Form-Data; boundary=g3', 'CONTENT_LENGTH' => (string) strlen($raw)], $raw);
        // No session is needed: captureBody runs before the existing auth middleware.
        self::assertSame(401, $this->dispatch($request)->getStatusCode());
        self::assertSame($raw, $request->getContent());
        self::assertSame($fields, ScholyxRequestInput::body($request));
    }

    public function testSessionCookieHeaderBagExpiryAndRevocation(): void
    {
        $user = $this->createAuthenticatedUser();
        try {
            $uri = '/api/auth/me';
            $hash = hash('sha256', $user['sessionToken']);
            $pdo = DatabaseConnection::getInstance();
            $stmt = $pdo->prepare('SELECT account_id FROM sessions WHERE token_hash = ?');
            $stmt->execute([$hash]);
            self::assertSame($user['accountId'], $stmt->fetchColumn());
            $me = $this->httpResponse('GET', $uri, headers: ['cOoKiE' => 'other=x; sx_session=' . $user['sessionToken']]);
            self::assertSame(200, $me->getStatusCode());
            self::assertSame($user['accountId'], json_decode($me->getContent(), true)['user']['id']);
            $bad = $this->request('GET', $uri, cookies: ['sx_session' => 'wrong']);
            self::assertSame(401, $bad['status']);
            self::assertSame(['error' => 'Phiên đăng nhập đã hết hạn', 'code' => 'UNAUTHORIZED'], $bad['body']);
            $absent = $this->request('GET', $uri);
            self::assertSame(401, $absent['status']);
            self::assertSame(['error' => 'Vui lòng đăng nhập để tiếp tục', 'code' => 'UNAUTHORIZED'], $absent['body']);
            $updated = $pdo->prepare("UPDATE sessions SET expires_at=NOW()-INTERVAL '1 minute' WHERE token_hash=?");
            $updated->execute([$hash]);
            self::assertSame($bad['body'], $this->request('GET', $uri, cookies: $user['cookies'])['body']);
            $updated = $pdo->prepare("UPDATE sessions SET expires_at=NOW()+INTERVAL '1 hour', revoked_at=NOW() WHERE token_hash=?");
            $updated->execute([$hash]);
            self::assertSame($bad['body'], $this->request('GET', $uri, cookies: $user['cookies'])['body']);
        } finally {
            $this->cleanupTestAccount($user['accountId']);
        }
    }

    public function testRouteDecodingKeepsExistingRuleAndNoModelBinding(): void
    {
        $request = Request::create('/api/lessons/x');
        $route = new \Illuminate\Routing\Route(['GET'], '/api/lessons/{lessonId}', static fn () => null);
        $route->bind($request);
        $route->setParameter('lessonId', 'a%252Bb');
        $request->setRouteResolver(static fn () => $route);
        self::assertSame('a+b', ScholyxRequestInput::route($request, 'lessonId'));
        self::assertSame('fallback', ScholyxRequestInput::route($request, 'missing', 'fallback'));
        $user = $this->createAuthenticatedUser();
        try {
            $invalid = $this->request('GET', '/api/attempts/invalid', cookies: $user['cookies']);
            self::assertSame(404, $invalid['status']);
            self::assertSame(['error' => 'Không tìm thấy bài làm', 'code' => 'NOT_FOUND'], $invalid['body']);
            $missing = $this->request('GET', '/api/attempts/12345678-1234-4321-8123-123456789abc', cookies: $user['cookies']);
            self::assertSame(404, $missing['status']);
            self::assertSame(401, $this->request('GET', '/api/attempts/invalid')['status']);
        } finally {
            $this->cleanupTestAccount($user['accountId']);
        }
    }

    public function testStoragePreservesTextFieldsAndDoesNotAcceptUploadedFiles(): void
    {
        $user = $this->createAuthenticatedUser();
        $previous = config('filesystems.default');
        Storage::fake('g3-request');
        config(['filesystems.default' => 'g3-request']);
        try {
            $uri = '/api/storage/upload';
            $content = '  Nội dung tiếng Việt  ';
            $headers = ['CONTENT_TYPE' => 'multipart/form-data; boundary=g3'];
            $files = ['file' => [UploadedFile::fake()->create('one.txt', 0, 'text/plain'), UploadedFile::fake()->create('two.png', 1, 'image/png')]];
            $request = Request::create($uri, 'POST', ['filename' => 'example.txt', 'content' => $content], $user['cookies'], $files, $headers);
            $stored = $this->dispatch($request);
            self::assertSame(201, $stored->getStatusCode());
            $file = json_decode($stored->getContent(), true)['file'];
            // PHP/Laravel multipart fields were already trimmed at G2; the files bag was not used.
            self::assertSame('Nội dung tiếng Việt', Storage::disk('g3-request')->get($file['path']));
            $raw = $this->request('POST', $uri, body: ['filename' => 'json.txt', 'content' => $content], cookies: $user['cookies']);
            self::assertSame(201, $raw['status']);
            self::assertSame($content, Storage::disk('g3-request')->get($raw['body']['file']['path']));
            foreach ([[], ['file' => UploadedFile::fake()->create('wrong.txt', 1, 'application/octet-stream')], $files] as $uploads) {
                $missing = $this->dispatch(Request::create($uri . '?content=query', 'POST', [], $user['cookies'], $uploads, $headers));
                self::assertSame(400, $missing->getStatusCode());
                self::assertSame('Nội dung tệp tải lên không được để trống', json_decode($missing->getContent(), true)['error']);
            }
            $malformed = $this->dispatch(Request::create($uri, 'POST', [], $user['cookies'], [], $headers, '--wrong-boundary'));
            self::assertSame(400, $malformed->getStatusCode());
            self::assertSame('Nội dung tệp tải lên không được để trống', json_decode($malformed->getContent(), true)['error']);
            $tooLarge = $this->dispatch(Request::create($uri, 'POST', [
                'filename' => 'large.txt', 'content' => str_repeat('x', 10 * 1024 * 1024 + 1),
            ], $user['cookies'], [], $headers));
            self::assertSame(400, $tooLarge->getStatusCode());
            self::assertSame('FILE_TOO_LARGE', json_decode($tooLarge->getContent(), true)['code']);
            $invalid = $this->request('POST', $uri, body: ['filename' => 'sample.exe', 'content' => $content], cookies: $user['cookies']);
            self::assertSame(400, $invalid['status']);
            self::assertSame('INVALID_FILE_TYPE', $invalid['body']['code']);
            self::assertSame(401, $this->request('POST', $uri, body: ['filename' => 'a.txt', 'content' => 'a'])['status']);
            $oversize = $this->request('POST', $uri, body: ['filename' => 'a.txt', 'content' => str_repeat('x', 250_000)], cookies: $user['cookies']);
            self::assertSame(400, $oversize['status']);
            self::assertSame('Dữ liệu yêu cầu vượt quá giới hạn cho phép', $oversize['body']['error']);
        } finally {
            config(['filesystems.default' => $previous]);
            $this->cleanupTestAccount($user['accountId']);
        }
    }
}
