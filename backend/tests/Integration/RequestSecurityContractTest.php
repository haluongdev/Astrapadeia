<?php

declare(strict_types=1);

namespace Scholyx\Tests\Integration;

use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Scholyx\Tests\TestCaseHelper;
use Symfony\Component\HttpFoundation\Response;

final class RequestSecurityContractTest extends TestCaseHelper
{
    private function send(string $method, string $uri, array $headers = [], array $cookies = [], ?string $body = null): Response
    {
        $server = ['HTTP_ACCEPT' => 'application/json', 'CONTENT_TYPE' => 'application/json'];
        foreach ($headers as $name => $value) {
            $server['HTTP_' . strtoupper(str_replace('-', '_', $name))] = $value;
        }
        $request = Request::create($uri, $method, [], $cookies, [], $server, $body);
        $kernel = self::ensureBooted()->make(Kernel::class);
        $response = $kernel->handle($request);
        $kernel->terminate($request, $response);
        return $response;
    }

    public function testOriginPolicyForReadAndWriteMethods(): void
    {
        $uri = '/api/g1-contract-missing';
        foreach (['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as $method) {
            foreach ([[], ['Origin' => 'http://localhost:5173', 'Sec-Fetch-Site' => 'same-site']] as $headers) {
                $response = $this->send($method, $uri, $headers);
                self::assertSame(404, $response->getStatusCode());
                self::assertSame('NOT_FOUND', json_decode($response->getContent(), true)['code']);
            }
            $response = $this->send($method, $uri, ['Origin' => 'https://unlisted.example']);
            self::assertSame($method === 'GET' ? 404 : 403, $response->getStatusCode());
            if ($method !== 'GET') {
                self::assertSame('CSRF_ORIGIN_FORBIDDEN', json_decode($response->getContent(), true)['code']);
            }
        }
    }

    public function testRejectionsPreserveBodyAndSecurityHeaders(): void
    {
        $cases = [
            [['Origin' => 'null'], 'CSRF_ORIGIN_INVALID', 'Nguồn yêu cầu không hợp lệ'],
            [['Origin' => 'http://localhost:5173', 'Sec-Fetch-Site' => 'cross-site'], 'CSRF_CROSS_SITE_FORBIDDEN', 'Cross-site request forbidden'],
            [['Sec-Fetch-Site' => 'same-site'], 'CSRF_CROSS_SITE_FORBIDDEN', 'Yêu cầu liên trang không được phép'],
        ];
        foreach ($cases as [$headers, $code, $message]) {
            $response = $this->send('POST', '/api/auth/logout', $headers + ['X-Request-Id' => 'g1-correlation-id']);
            self::assertSame(403, $response->getStatusCode());
            self::assertSame(['error' => $message, 'code' => $code], json_decode($response->getContent(), true));
            self::assertSame('g1-correlation-id', $response->headers->get('X-Request-Id'));
            self::assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
            self::assertSame('SAMEORIGIN', $response->headers->get('X-Frame-Options'));
            self::assertSame('no-referrer', $response->headers->get('Referrer-Policy'));
            self::assertSame('true', $response->headers->get('Access-Control-Allow-Credentials'));
        }
    }

    public function testOptionsAndCookieRequestsKeepTheirContract(): void
    {
        $response = $this->send('OPTIONS', '/api/auth/me', ['Origin' => 'http://localhost:5173', 'X-Request-Id' => 'g1-options']);
        self::assertSame(204, $response->getStatusCode());
        self::assertSame('', $response->getContent());
        self::assertSame('g1-options', $response->headers->get('X-Request-Id'));
        self::assertSame('http://localhost:5173', $response->headers->get('Access-Control-Allow-Origin'));
        self::assertSame('Content-Type, Authorization, X-Requested-With, X-Request-Id', $response->headers->get('Access-Control-Allow-Headers'));
        self::assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));

        $student = $this->createAuthenticatedUser();
        try {
            $response = $this->send('GET', '/api/auth/me', [], $student['cookies']);
            self::assertSame(200, $response->getStatusCode());
            self::assertSame($student['accountId'], json_decode($response->getContent(), true)['user']['id']);
            self::assertMatchesRegularExpression('/^[0-9a-f]{16}$/', $response->headers->get('X-Request-Id'));
            self::assertSame('Origin', $response->headers->get('Vary'));
        } finally {
            $this->cleanupTestAccount($student['accountId']);
        }
    }

    public function testBrowserPreflightKeepsLaravelCorsResponse(): void
    {
        $response = $this->send('OPTIONS', '/api/auth/me', [
            'Origin' => 'http://localhost:5173', 'Access-Control-Request-Method' => 'GET',
            'Access-Control-Request-Headers' => 'X-Request-Id',
        ]);
        self::assertSame(204, $response->getStatusCode());
        self::assertSame('http://localhost:5173', $response->headers->get('Access-Control-Allow-Origin'));
        self::assertStringContainsString('x-request-id', strtolower($response->headers->get('Access-Control-Allow-Headers')));
        self::assertContains('Access-Control-Request-Method', $response->getVary());

        $denied = $this->send('OPTIONS', '/api/auth/me', [
            'Origin' => 'https://unlisted.example', 'Access-Control-Request-Method' => 'GET',
        ]);
        self::assertSame(204, $denied->getStatusCode());
        self::assertNull($denied->headers->get('Access-Control-Allow-Origin'));
    }

    public function testMalformedJsonRendersOriginalErrorWithoutReparsing(): void
    {
        $response = $this->send('POST', '/api/auth/login', [
            'Origin' => 'http://localhost:5173', 'X-Request-Id' => 'g1-invalid-json',
        ], [], '{"identifier":');
        $this->assertRejectedBody($response, 'Định dạng dữ liệu JSON không hợp lệ');
        self::assertSame('g1-invalid-json', $response->headers->get('X-Request-Id'));
    }

    public function testOversizeBodyPreservesErrorAndGeneratesRequestId(): void
    {
        $body = '"' . str_repeat('x', 249999) . '"';
        self::assertSame(250001, strlen($body));
        $response = $this->send('POST', '/api/auth/login', ['Origin' => 'http://localhost:5173'], [], $body);
        $this->assertRejectedBody($response, 'Dữ liệu yêu cầu vượt quá giới hạn cho phép');
        self::assertMatchesRegularExpression('/^[a-f0-9]{16}$/', $response->headers->get('X-Request-Id'));
    }

    private function assertRejectedBody(Response $response, string $message): void
    {
        self::assertSame(400, $response->getStatusCode());
        self::assertSame(['error' => $message, 'code' => 'BAD_REQUEST'], json_decode($response->getContent(), true));
        self::assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
        self::assertSame('SAMEORIGIN', $response->headers->get('X-Frame-Options'));
        self::assertSame('no-referrer', $response->headers->get('Referrer-Policy'));
        self::assertSame('http://localhost:5173', $response->headers->get('Access-Control-Allow-Origin'));
    }

    public function testPaymentWebhookDoesNotUseBrowserCsrfPolicy(): void
    {
        $response = $this->send('POST', '/scholyx/backend/public/api/payments/webhooks/unconfigured-provider', [
            'Origin' => 'https://unlisted.example', 'Sec-Fetch-Site' => 'cross-site',
        ]);
        self::assertSame(400, $response->getStatusCode());
        self::assertSame('INVALID_PROVIDER', json_decode($response->getContent(), true)['code']);
    }
}
