<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Scholyx\Shared\Database\CmsSchema;

return new class extends Migration {
    public function up(): void
    {
        CmsSchema::assets();
    }

    public function down(): void
    {
        CmsSchema::rollbackAssetsInIsolatedTestDb();
    }
};
