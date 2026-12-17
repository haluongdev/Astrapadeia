<?php

declare(strict_types=1);

// Compatibility keys are loaded by Laravel and remain available with config:cache.
return [
    'cms_storage_disk' => env('CMS_STORAGE_DISK', 'cms_private'),
    'cms_legacy_attachment_hosts' => env('CMS_LEGACY_ATTACHMENT_HOSTS', ''),
    'cms_ffprobe_binary' => env('CMS_FFPROBE_BINARY', '/usr/bin/ffprobe'),
    'cms_signed_url_ttl_seconds' => max(60, (int) env('CMS_SIGNED_URL_TTL_SECONDS', 600)),
    'cms_presigned_upload_ttl_seconds' => max(60, (int) env('CMS_PRESIGNED_UPLOAD_TTL_SECONDS', 900)),
    'cms_direct_upload_threshold_bytes' => max(1_048_576, (int) env('CMS_DIRECT_UPLOAD_THRESHOLD_BYTES', 18 * 1024 * 1024)),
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
        'AI_SERVICE_URL' => env('AI_SERVICE_URL'),
        'AI_INTERNAL_KEY' => env('AI_INTERNAL_KEY'),
    ],
];
