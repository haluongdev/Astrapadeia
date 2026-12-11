<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Http\Support\ScholyxRequestInput;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Scholyx\Shared\Exceptions\ForbiddenException;
use Symfony\Component\HttpFoundation\Response;

/** Applies Scholyx's HTTP security policy in the Laravel middleware pipeline. */
final class ScholyxSecurityAndCorsMiddleware
{
    private const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

    public function handle(Request $request, Closure $next): Response
    {
        // Validate the body at the same pipeline position as G1.
        ScholyxRequestInput::captureBody($request);
        $requestId = $request->header('X-Request-Id') ?? bin2hex(random_bytes(8));
        $request->attributes->set(ScholyxRequestInput::REQUEST_ID, $requestId);
        if ($request->isMethod('OPTIONS')) {
            return self::applyHeadersToSymfonyResponse(
                $request,
                response('', 204, ['Content-Type' => 'application/json; charset=utf-8']),
                $requestId,
                options: true,
            );
        }

        // Webhooks are authenticated by their own signature policy, not browser CSRF.
        if (!str_starts_with((string) parse_url($request->getRequestUri(), PHP_URL_PATH), '/api/payments/webhooks/')) {
            self::validateCsrf($request);
        }

        $request->user('scholyx');
        $defaultGuard = Auth::getDefaultDriver();
        try {
            return self::applyHeadersToSymfonyResponse($request, $next($request), $requestId);
        } finally {
            // Laravel Authenticate selects a default for downstream code, not for the next request.
            if (Auth::getDefaultDriver() !== $defaultGuard) {
                Auth::setDefaultDriver($defaultGuard);
            }
        }
    }

    private static function validateCsrf(Request $request): void
    {
        if (in_array($request->getMethod(), self::SAFE_METHODS, true)) {
            return;
        }

        $origin = $request->headers->get('Origin');
        $fetchSite = $request->headers->get('Sec-Fetch-Site');

        if ($fetchSite === 'cross-site') {
            throw new ForbiddenException('Cross-site request forbidden', 'CSRF_CROSS_SITE_FORBIDDEN');
        }

        if ($origin !== null && $origin !== '') {
            $normalizedOrigin = self::normalizeOrigin($origin);
            if ($normalizedOrigin === null) {
                throw new ForbiddenException('Nguồn yêu cầu không hợp lệ', 'CSRF_ORIGIN_INVALID');
            }
            $allowedOrigins = self::allowedOrigins();
            $primaryOrigin = self::normalizeOrigin((string) config('scholyx.frontend_origin'));
            if ($primaryOrigin !== null) {
                $allowedOrigins[] = $primaryOrigin;
            }
            if (!in_array($normalizedOrigin, $allowedOrigins, true)) {
                throw new ForbiddenException('Yêu cầu bị từ chối do nguồn không được phép', 'CSRF_ORIGIN_FORBIDDEN');
            }
            return;
        }

        if ($fetchSite === 'same-site') {
            throw new ForbiddenException('Yêu cầu liên trang không được phép', 'CSRF_CROSS_SITE_FORBIDDEN');
        }
    }

    private static function normalizeOrigin(string $url): ?string
    {
        $parsed = parse_url(trim($url));
        if (!is_array($parsed) || empty($parsed['scheme']) || empty($parsed['host'])) {
            return null;
        }

        $port = isset($parsed['port']) ? ':' . $parsed['port'] : '';
        return strtolower($parsed['scheme']) . '://' . strtolower($parsed['host']) . $port;
    }

    private static function allowedOrigins(): array
    {
        return array_values(array_filter(array_map(self::normalizeOrigin(...), config('cors.allowed_origins', []))));
    }

    public static function applyHeadersToSymfonyResponse(
        Request $request,
        Response $response,
        string $requestId,
        bool $options = false,
    ): Response {
        $primaryOrigin = self::normalizeOrigin((string) config('scholyx.frontend_origin')) ?? 'http://localhost:3000';
        $origin = self::normalizeOrigin($request->headers->get('Origin', ''));
        $corsOrigin = $origin !== null && in_array($origin, self::allowedOrigins(), true) ? $origin : $primaryOrigin;

        // Laravel HandleCors still serves browser preflights before this middleware.
        // Preserve the existing response contract for requests that reach Scholyx.
        $allowHeaders = $options
            ? implode(', ', config('cors.allowed_headers'))
            : 'Content-Type, Authorization, X-Requested-With, X-Request-Id, X-Webhook-Signature';
        $response->headers->set('Access-Control-Allow-Origin', $corsOrigin);
        $response->headers->set('Access-Control-Allow-Credentials', 'true');
        $response->headers->set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        $response->headers->set('Access-Control-Allow-Headers', $allowHeaders);
        $response->headers->set('Vary', 'Origin');
        $response->headers->set('X-Request-Id', $requestId);
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'SAMEORIGIN');
        $response->headers->set('Referrer-Policy', 'no-referrer');

        return $response;
    }
}
