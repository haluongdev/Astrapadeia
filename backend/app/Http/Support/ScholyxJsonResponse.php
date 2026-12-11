<?php

declare(strict_types=1);

namespace App\Http\Support;

use Illuminate\Http\JsonResponse;

/** Creates a native Laravel JSON response with the established Scholyx wire encoding. */
final class ScholyxJsonResponse
{
    public static function make(mixed $data, int $status = 200, array $headers = []): JsonResponse
    {
        // Keep the legacy fallback and encoding, including unescaped Unicode and 0.0 values.
        $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION) ?: '{}';

        return JsonResponse::fromJsonString($json, $status, $headers + ['Content-Type' => 'application/json; charset=utf-8']);
    }

    public static function noStore(mixed $data, int $status = 200): JsonResponse
    {
        return self::make($data, $status, [
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
            'Pragma' => 'no-cache',
        ]);
    }
}
