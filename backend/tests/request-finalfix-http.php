<?php

declare(strict_types=1);

// Loopback-only standalone smoke test. Run against an explicitly isolated PostgreSQL fixture DB.
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Tests\TestCaseHelper;

function verify(bool $ok, string $label): void
{
    if (!$ok) {
        throw new RuntimeException($label);
    }
}

$fields = ['filename' => 'finalfix.txt', 'content' => 'Scholyx multipart – tiếng Việt', 'visibility' => 'public'];

if (PHP_SAPI === 'cli-server') {
    verify(in_array($_SERVER['REMOTE_ADDR'], ['127.0.0.1', '::1'], true), 'Use a loopback-only server.');
    require __DIR__ . '/bootstrap.php';
    $app = TestCaseHelper::ensureBooted();
    $request = Request::capture();
    $kernel = $app->make(Kernel::class);
    $response = $kernel->handle($request);
    if ($request->header('X-Request-Id') === 'g3fix-size') {
        verify($request->header('Content-Length') === (string) strlen($request->getContent()), 'HTTP body and Content-Length differ.');
    }
    if ($request->header('X-Request-Id') === 'g3fix-multipart-fields') {
        verify($_POST === $fields, 'PHP SAPI did not parse the expected text fields.');
        verify(isset($_FILES['extra']) && $request->hasFile('extra'), 'PHP/Laravel did not receive the file part.');
        verify(ScholyxRequestInput::body($request) === $fields, 'Captured body did not match the parsed text fields.');
    }
    $response->send();
    $kernel->terminate($request, $response);
    exit;
}

verify(PHP_SAPI === 'cli' && extension_loaded('curl'), 'Run the client with PHP CLI and ext-curl.');
verify(getenv('SCHOLYX_FINALFIX_ISOLATED') === 'yes' && preg_match('/^scholyx_(?:test|option1)_\w+$/D', (string) getenv('DB_DATABASE')) === 1,
    'Explicitly select an isolated scholyx_test_* or scholyx_option1_* database.');
verify(!getenv('DATABASE_URL') && !getenv('DB_URL') && is_string(getenv('DATABASE_URL')) && is_string(getenv('DB_URL')),
    'Set DATABASE_URL and DB_URL to empty strings.');
require __DIR__ . '/bootstrap.php';
verify(DatabaseConnection::getInstance()->query('SELECT current_database()')->fetchColumn() === getenv('DB_DATABASE'), 'Unexpected database.');
verify(config('filesystems.default') === 'local', 'Run with FILESYSTEM_DISK=local.');

$fixture = new class('test') extends TestCaseHelper {
    public function create(): array { return $this->createAuthenticatedUser(); }
    public function clean(string $id): void { $this->cleanupTestAccount($id); }
};

function exchange(string $method, string $path, string $id, ?string $token = null, string|array|null $body = null): array
{
    $curl = curl_init('http://127.0.0.1:3000' . $path);
    $headers = ['Origin: http://localhost:5173', 'Accept: application/json', 'X-Request-Id: ' . $id];
    if (is_string($body)) {
        $headers[] = 'Content-Type: application/json';
    }
    $responseHeaders = [];
    curl_setopt_array($curl, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $headers,
        CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_PROXY => '',
        CURLOPT_HEADERFUNCTION => static function ($handle, string $line) use (&$responseHeaders): int {
            if (str_contains($line, ':')) {
                [$name, $value] = explode(':', $line, 2);
                $responseHeaders[strtolower($name)][] = trim($value);
            }
            return strlen($line);
        },
    ]);
    if ($token !== null) { curl_setopt($curl, CURLOPT_COOKIE, 'sx_session=' . $token); }
    if ($body !== null) { curl_setopt($curl, CURLOPT_POSTFIELDS, $body); }
    $payload = curl_exec($curl);
    verify(is_string($payload), 'HTTP error: ' . curl_error($curl));
    return [curl_getinfo($curl, CURLINFO_RESPONSE_CODE), $responseHeaders, $payload];
}

function checkHeaders(array $headers, string $id): void
{
    foreach (['x-request-id' => $id, 'x-content-type-options' => 'nosniff', 'x-frame-options' => 'SAMEORIGIN',
        'referrer-policy' => 'no-referrer', 'access-control-allow-origin' => 'http://localhost:5173'] as $key => $value) {
        verify(($headers[$key] ?? []) === [$value], 'Unexpected header: ' . $key);
    }
}

$user = $fixture->create();
try {
    $token = $user['sessionToken'];
    $upload = '/api/storage/upload';
    // An in-memory file part: PHP receives it, but Storage must ignore it.
    $extra = new CURLStringFile('ignored binary part', 'ignored.txt');
    $baselineHeaders = null;
    foreach ([json_encode(array_replace($fields, ['filename' => 'json-finalfix.txt']), JSON_THROW_ON_ERROR), $fields + ['extra' => $extra]] as $body) {
        $id = is_array($body) ? 'g3fix-multipart-fields' : 'g3fix-json';
        [$status, $headers, $payload] = exchange('POST', $upload, $id, $token, $body);
        verify($status === 201, 'Upload must return 201. Got ' . $status);
        checkHeaders($headers, $id);
        verify($headers['content-type'] === ['application/json; charset=utf-8'], 'Unexpected upload content type.');
        unset($headers['date'], $headers['x-request-id']);
        if ($baselineHeaders === null) { $baselineHeaders = $headers; }
        else { verify($baselineHeaders == $headers, 'Multipart changed the success headers.'); }
        $response = json_decode($payload, true, 512, JSON_THROW_ON_ERROR);
        verify(array_keys($response) === ['ok', 'file'] && $response['ok'] === true, 'Unexpected outer body.');
        $file = $response['file'];
        verify(array_keys($file) === ['path', 'disk', 'sizeBytes', 'visibility', 'signedUrl'], 'Unexpected file keys.');
        $filename = is_array($body) ? $fields['filename'] : 'json-finalfix.txt';
        verify(str_starts_with($file['path'], 'public/' . $user['accountId'] . '/') && str_ends_with($file['path'], '_' . $filename), 'Wrong filename or visibility path.');
        verify($file['visibility'] === 'public' && $file['disk'] === 'local' && $file['sizeBytes'] === strlen($fields['content']), 'Wrong upload metadata.');
        $download = parse_url($file['signedUrl'], PHP_URL_PATH) . '?' . parse_url($file['signedUrl'], PHP_URL_QUERY);
        [$downloadStatus, , $contents] = exchange('GET', $download, 'g3fix-download', $token);
        verify($downloadStatus === 200 && $contents === $fields['content'], 'Signed download does not match the submitted text bytes.');
        if (is_array($body)) {
            $file['path'] = 'public/[fixture]/[timestamp]_finalfix.txt';
            $file['signedUrl'] = '[redacted]';
            echo 'Multipart HTTP 201, fields matched exactly; response: ' . json_encode(['ok' => true, 'file' => $file], JSON_THROW_ON_ERROR) . PHP_EOL;
        }
    }
    [$status, , $payload] = exchange('POST', $upload, 'g3fix-file-only', $token, ['content' => $extra]);
    verify($status === 400 && json_decode($payload, true, 512, JSON_THROW_ON_ERROR) === [
        'error' => 'Nội dung tệp tải lên không được để trống', 'code' => 'BAD_REQUEST',
    ], 'A file part must not substitute for a text field.');
    echo "Multipart file-only HTTP 400 BAD_REQUEST\n";

    foreach ([249_999, 250_000, 250_001] as $size) {
        foreach (['whitespace' => str_repeat(' ', $size), 'JSON' => '{"data":"' . str_repeat('x', $size - 11) . '"}'] as $kind => $body) {
            verify(strlen($body) === $size, 'Fixture length mismatch.');
            [$status, $headers, $payload] = exchange('GET', '/api/health', 'g3fix-size', body: $body);
            checkHeaders($headers, 'g3fix-size');
            verify($status === ($size > 250_000 ? 400 : 200), "$kind $size bytes: unexpected HTTP $status");
            if ($size > 250_000) {
                verify($headers['content-type'] === ['application/json'] && json_decode($payload, true, 512, JSON_THROW_ON_ERROR) === [
                    'error' => 'Dữ liệu yêu cầu vượt quá giới hạn cho phép', 'code' => 'BAD_REQUEST',
                ], 'Unexpected limit error body.');
            }
            echo "$kind $size bytes: HTTP $status\n";
        }
    }
} finally {
    Storage::disk('local')->deleteDirectory('public/' . $user['accountId']);
    $fixture->clean($user['accountId']);
}
