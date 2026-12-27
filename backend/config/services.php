<?php

declare(strict_types=1);

return [
    'gemini' => [
        'api_key' => env('GEMINI_API_KEY', ''),
        'model' => env('GEMINI_MODEL', 'gemini-2.0-flash'),
        'embedding_model' => env('GEMINI_EMBEDDING_MODEL', 'text-embedding-004'),
        'timeout' => (int) env('AI_TIMEOUT_SECONDS', 15),
    ],

    'openai' => [
        'api_key' => env('OPENAI_API_KEY', ''),
        'model' => env('OPENAI_MODEL', 'gpt-4o-mini'),
        'embedding_model' => env('OPENAI_EMBEDDING_MODEL', 'text-embedding-3-small'),
        'timeout' => (int) env('AI_TIMEOUT_SECONDS', 15),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY', ''),
        'from' => env('SCHOLYX_MAIL_FROM', ''),
    ],

    'payment' => [
        'webhook_secret' => env('PAYMENT_WEBHOOK_SECRET', ''),
        'mode' => env('PAYMENT_MODE', 'simulation'), // simulation | production
        'simulation_enabled' => filter_var(env('PAYMENT_SIMULATION_ENABLED', true), FILTER_VALIDATE_BOOL),
        'payos' => [
            'client_id' => env('PAYOS_CLIENT_ID', ''),
            'api_key' => env('PAYOS_API_KEY', ''),
            'checksum_key' => env('PAYOS_CHECKSUM_KEY', ''),
        ],
        'vnpay' => [
            'tmn_code' => env('VNPAY_TMN_CODE', ''),
            'hash_secret' => env('VNPAY_HASH_SECRET', ''),
            'url' => env('VNPAY_URL', 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'),
        ],
        'momo' => [
            'partner_code' => env('MOMO_PARTNER_CODE', ''),
            'access_key' => env('MOMO_ACCESS_KEY', ''),
            'secret_key' => env('MOMO_SECRET_KEY', ''),
        ],
    ],
];
