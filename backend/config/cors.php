<?php

declare(strict_types=1);

$primary = rtrim((string) env('FRONTEND_ORIGIN', env('FRONTEND_URL', 'http://localhost:3000')), '/');
$raw = (string) env('CORS_ALLOWED_ORIGINS', 'http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://localhost,http://scholyx.local');
$origins = array_filter(array_map(static fn (string $v): string => rtrim(trim($v), '/'), explode(',', $raw)));
$origins = array_values(array_unique([...$origins, $primary]));

return [
    'allowed_origins' => $origins,
    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    'allowed_headers' => ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Request-Id'],
    'supports_credentials' => true,
];
