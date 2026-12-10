<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Http\Support\ScholyxRequestInput;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Normalizes Apache XAMPP/Laragon subdirectory URI paths (e.g. `/scholyx/backend/public/api/health` -> `/api/health`)
 * before Laravel's Router matches routes.
 */
final class NormalizeSubdirectoryPathMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $rawUri = $request->server->get('REQUEST_URI', $request->getRequestUri());
        $parsedPath = parse_url((string)$rawUri, PHP_URL_PATH);
        $rawPath = is_string($parsedPath) && $parsedPath !== '' ? $parsedPath : '/';
        $normalizedPath = preg_match('#^(?:/.+?)?(/api(?:/.*)?)$#', $rawPath, $matches) ? $matches[1] : $rawPath;

        if ($normalizedPath !== $rawPath) {
            $queryString = parse_url((string)$rawUri, PHP_URL_QUERY);
            $newUri = $normalizedPath . ($queryString ? '?' . $queryString : '');
            $request->server->set('REQUEST_URI', $newUri);
            $request->initialize(
                $request->query->all(),
                $request->request->all(),
                $request->attributes->all(),
                $request->cookies->all(),
                $request->files->all(),
                $request->server->all(),
                $request->getContent()
            );
        }

        ScholyxRequestInput::preserveJson($request);

        return $next($request);
    }
}
