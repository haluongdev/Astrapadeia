<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Artisan;
use Scholyx\Shared\Database\DatabaseConnection;

Artisan::command('scholyx:health', function (): void {
    $db = DatabaseConnection::checkHealth();
    $this->info('Scholyx Laravel 13 Backend Health:');
    $this->line(' - PHP Version: ' . PHP_VERSION);
    $this->line(' - Laravel Version: ' . app()->version());
    $this->line(' - PostgreSQL Connected: ' . (($db['connected'] ?? false) ? 'YES' : 'NO'));
    $this->line(' - Latency: ' . ($db['latencyMs'] ?? 0) . 'ms');
})->purpose('Check Scholyx Laravel 13 & PostgreSQL health');
