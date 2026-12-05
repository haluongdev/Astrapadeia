<?php

declare(strict_types=1);

use Scholyx\Shared\Config\Env;

return [
    'allowed_origins' => Env::corsAllowedOrigins(),
    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    'allowed_headers' => ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Request-Id'],
    'supports_credentials' => true,
];
