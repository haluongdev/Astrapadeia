<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Scholyx\Shared\Database\CmsSchema;

// Reconcile & verify CMS schema idempotently across installations.
return new class extends Migration {
    public function up(): void
    {
        CmsSchema::assets();
        CmsSchema::versions();
    }

    public function down(): void
    {
        // Reconciliation migration is a no-op on isolated test rollback; preceding migrations own table drops.
        $dbName = (string) Illuminate\Support\Facades\DB::connection()->getDatabaseName();
        if (!str_ends_with($dbName, '_test')) {
            throw new RuntimeException('CMS schema reconciliation is forward-only on non-test databases.');
        }
    }
};
