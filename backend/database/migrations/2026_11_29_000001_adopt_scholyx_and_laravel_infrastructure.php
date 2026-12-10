<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;

// Keep this migration identifier for existing Laravel migration history.
// File cache and sync queue require no tables. Scholyx SQL owns its business schema.
return new class extends Migration
{
    public function up(): void
    {
        // Intentionally no schema changes.
    }

    public function down(): void
    {
        // Do not drop pre-existing tables or tables created by an older revision.
    }
};
