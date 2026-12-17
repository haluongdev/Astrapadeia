<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Scholyx\Shared\Database\CmsSchema;

return new class extends Migration {
    public function up(): void
    {
        CmsSchema::versions();
    }

    public function down(): void
    {
        CmsSchema::rollbackVersionsInIsolatedTestDb();
    }
};
