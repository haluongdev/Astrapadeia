<?php

declare(strict_types=1);

// Compatibility keys are loaded by Laravel and remain available with config:cache.
return [
    'frontend_origin' => env('FRONTEND_ORIGIN') ?? env('FRONTEND_URL') ?? 'http://localhost:3000',
    'session_cookie' => env('SESSION_COOKIE_NAME') ?? env('SESSION_NAME') ?? 'sx_session',
    'legacy' => [
        'APP_ENV' => env('APP_ENV'),
        'NODE_ENV' => env('NODE_ENV'),
        'DEMO_MODE' => env('DEMO_MODE'),
        'OTP_SECRET' => env('OTP_SECRET'),
        'SESSION_SECRET' => env('SESSION_SECRET'),
        'DATABASE_URL' => env('DATABASE_URL'),
        'DB_HOST' => env('DB_HOST'),
        'DB_DATABASE' => env('DB_DATABASE'),
        'DB_USERNAME' => env('DB_USERNAME'),
        'GEMINI_API_KEY' => env('GEMINI_API_KEY'),
        'GEMINI_MODEL' => env('GEMINI_MODEL'),
    ],
];
