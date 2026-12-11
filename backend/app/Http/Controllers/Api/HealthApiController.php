<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Scholyx\Shared\Config\Env;
use Scholyx\Shared\Database\DatabaseConnection;

final class HealthApiController
{
    private static int $startedAt = 0;

    public function check(Request $request): JsonResponse
    {
        if (self::$startedAt === 0) {
            self::$startedAt = defined('LARAVEL_START') ? (int)floor((float)LARAVEL_START) : time();
        }

        $envCheck = Env::validateEnvironment();
        $database = DatabaseConnection::checkHealth();
        $connected = (bool)($database['connected'] ?? false);
        $healthy = $connected && $envCheck['valid'];

        return response()->json([
            'status' => $healthy ? 'healthy' : 'degraded',
            'uptimeSeconds' => max(0, time() - self::$startedAt),
            'timestamp' => gmdate('Y-m-d\TH:i:s.v\Z'),
            'env' => Env::appEnv(),
            'phpVersion' => $envCheck['phpVersion'],
            'framework' => 'Laravel ' . app()->version(),
            'environmentValid' => $envCheck['valid'],
            'missingExtensions' => $envCheck['missingExtensions'],
            'configErrors' => $envCheck['configErrors'],
            'database' => $database,
        ], $healthy ? 200 : 503, ['Content-Type' => 'application/json; charset=utf-8'],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    }
}
