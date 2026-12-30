<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Student-QTV Cross-Sync Batch 1 (BUG-03):
 * Add nullable `review_note` column to `deletion_requests` so QTV review/rejection notes
 * are persisted cleanly without overwriting the student's submitted `reason`, and can be
 * displayed back to the student on `GET /api/profile` & `GET /api/profile/export`.
 */
return new class extends Migration {
    public function up(): void
    {
        DB::connection('pgsql')->unprepared(<<<'SQL'
ALTER TABLE deletion_requests
  ADD COLUMN IF NOT EXISTS review_note text NULL;
SQL);
    }

    public function down(): void
    {
        DB::connection('pgsql')->unprepared(<<<'SQL'
ALTER TABLE deletion_requests
  DROP COLUMN IF EXISTS review_note;
SQL);
    }
};
