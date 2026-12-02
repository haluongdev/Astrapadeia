<?php

declare(strict_types=1);

use App\Http\Middleware\NormalizeSubdirectoryPathMiddleware;
use App\Http\Middleware\ScholyxAuthMiddleware;
use App\Http\Middleware\ScholyxPermissionMiddleware;
use App\Http\Middleware\ScholyxRoleMiddleware;
use App\Http\Middleware\ScholyxSecurityAndCorsMiddleware;
use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Scholyx\Shared\Http\ErrorHandler;
use Scholyx\Shared\Http\Response as ScholyxResponse;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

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

        $middleware->alias([
            'scholyx.auth' => ScholyxAuthMiddleware::class,
            'scholyx.permission' => ScholyxPermissionMiddleware::class,
            'scholyx.role' => ScholyxRoleMiddleware::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            static fn (Request $request): bool => true
        );

        $exceptions->render(static function (Throwable $e, Request $request) {
            $domainReq = ScholyxHttpBridge::toDomainRequest($request);

            if ($e instanceof NotFoundHttpException || $e instanceof MethodNotAllowedHttpException) {
                $domainRes = ScholyxResponse::json([
                    'error' => sprintf('Đường dẫn không tồn tại: %s %s', $domainReq->method, $domainReq->originalUrl),
                    'code' => 'NOT_FOUND',
                ], 404);
                $illuminateRes = ScholyxHttpBridge::toIlluminateResponse($domainRes);
                return ScholyxSecurityAndCorsMiddleware::applyHeadersToSymfonyResponse($domainReq, $illuminateRes);
            }

            $domainRes = ErrorHandler::handle($e);
            $illuminateRes = ScholyxHttpBridge::toIlluminateResponse($domainRes);
            return ScholyxSecurityAndCorsMiddleware::applyHeadersToSymfonyResponse($domainReq, $illuminateRes);
        });
    })->create();
