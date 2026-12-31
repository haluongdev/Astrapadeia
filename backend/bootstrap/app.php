<?php

declare(strict_types=1);

use App\Http\Middleware\NormalizeSubdirectoryPathMiddleware;
use App\Auth\ScholyxGuard;
use App\Http\Middleware\ScholyxPermissionMiddleware;
use App\Http\Middleware\ScholyxRoleMiddleware;
use App\Http\Middleware\ScholyxSecurityAndCorsMiddleware;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Scholyx\Shared\Database\DatabaseConnection;
use Scholyx\Shared\Exceptions\AppError;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__ . '/../routes/web.php',
        api: __DIR__ . '/../routes/api.php',
        commands: __DIR__ . '/../routes/console.php',
        channels: __DIR__ . '/../routes/channels.php',
        apiPrefix: 'api',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Never encrypt Scholyx's raw opaque session token cookie `sx_session`
        $middleware->encryptCookies(except: [
            'sx_session',
        ]);

        // Normalize XAMPP/Laragon Apache subdirectory paths and apply CORS/CSRF/Security headers globally
        $middleware->prepend(NormalizeSubdirectoryPathMiddleware::class);
        $middleware->append(ScholyxSecurityAndCorsMiddleware::class);

        $middleware->redirectGuestsTo(static fn (Request $request) => $request->is('api', 'api/*') ? null : route('login'));

        $middleware->alias([
            'scholyx.permission' => ScholyxPermissionMiddleware::class,
            'scholyx.role' => ScholyxRoleMiddleware::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            static fn (Request $request): bool => true
        );

        $exceptions->render(static function (Throwable $e, Request $request) {
            // Correlation uses request attributes and headers only; never reparse the body.
            $requestId = $request->attributes->get(ScholyxRequestInput::REQUEST_ID) ?? $request->headers->get('X-Request-Id') ?? bin2hex(random_bytes(8));

            if ($e instanceof NotFoundHttpException || $e instanceof MethodNotAllowedHttpException) {
                $response = response()->json([
                    'error' => sprintf('Đường dẫn không tồn tại: %s %s', $request->getMethod(), $request->getRequestUri()),
                    'code' => 'NOT_FOUND',
                ], 404);
            } elseif ($e instanceof \Illuminate\Http\Exceptions\PostTooLargeException && $request->is('api/cms/assets', 'api/cms/assets/*', 'api/cms/qtnd/questions/upload-image', 'api/ai/rag/documents/*/file')) {
                $response = response()->json([
                    'error' => 'File vượt giới hạn tải lên của máy chủ',
                    'code' => 'UPLOAD_TOO_LARGE',
                ], 413);
            } elseif ($e instanceof TooManyRequestsHttpException) {
                $headers = $e->getHeaders();
                $retryAfter = isset($headers['Retry-After']) ? max(1, (int) $headers['Retry-After']) : 60;
                $response = response()->json([
                    'error' => 'Bạn thao tác quá nhanh. Vui lòng thử lại sau giây lát.',
                    'code' => 'TOO_MANY_REQUESTS',
                    'retryAfter' => $retryAfter,
                ], 429, $headers);
            } elseif ($e instanceof AuthenticationException && in_array('scholyx', $e->guards(), true)) {
                $response = response()->json([
                    'error' => $request->attributes->get(ScholyxGuard::TOKEN_PRESENT)
                        ? 'Phiên đăng nhập đã hết hạn' : 'Vui lòng đăng nhập để tiếp tục',
                    'code' => 'UNAUTHORIZED',
                ], 401);
            } elseif ($e instanceof AppError) {
                $payload = ['error' => $e->getMessage(), 'code' => $e->errorCode ?: 'APP_ERROR'];
                if ($e->details !== null) {
                    $payload['details'] = $e->details;
                }
                $response = response()->json($payload, $e->statusCode);
            } elseif (DatabaseConnection::isUniqueViolation($e)) {
                $response = response()->json([
                    'error' => 'Dữ liệu đã tồn tại trong hệ thống (email hoặc số điện thoại trùng lặp)',
                    'code' => 'CONFLICT',
                ], 409);
            } else {
                $response = response()->json([
                    'error' => 'Lỗi máy chủ nội bộ, vui lòng thử lại sau',
                    'code' => 'INTERNAL_SERVER_ERROR',
                ], 500);
            }

            return ScholyxSecurityAndCorsMiddleware::applyHeadersToSymfonyResponse($request, $response, $requestId);
        });
    })->create();
