<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Scholyx\Shared\Config\Env;
use Scholyx\Shared\Database\DatabaseConnection;

Route::get('/', static function () {
    $db = DatabaseConnection::checkHealth();
    return response()->json([
        'application' => 'Scholyx Backend — Laravel 13',
        'framework' => 'Laravel ' . app()->version(),
        'phpVersion' => PHP_VERSION,
        'env' => Env::appEnv(),
        'databaseConnected' => (bool)($db['connected'] ?? false),
        'healthEndpoint' => '/api/health',
    ]);
});
