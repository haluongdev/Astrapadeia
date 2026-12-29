<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * QTV-QTND Phase 2:
 * 1. Seed dynamic quota settings (`free_practice_daily_limit`, `free_mistake_book_limit`,
 *    `free_ai_daily_limit`, `vip_ai_daily_limit`) into `system_settings` idempotently.
 * 2. Flip untouched legacy seed row `vip_sales_enabled` (`updated_by IS NULL`) from `false` -> `true`
 *    so enforcing `vip_sales_enabled` in `StudentBillingService` preserves live sales and existing VIP tests.
 * 3. Add `updated_by` column on `de_thi` so active QTND takeover of paused scheduled exams updates
 *    the responsible scheduler/editor cleanly.
 */
return new class extends Migration {
    public function up(): void
    {
        DB::connection('pgsql')->unprepared(<<<'SQL'
INSERT INTO system_settings(key, value) VALUES
  ('free_practice_daily_limit', '30'::jsonb),
  ('free_mistake_book_limit', '50'::jsonb),
  ('free_ai_daily_limit', '10'::jsonb),
  ('vip_ai_daily_limit', '50'::jsonb)
ON CONFLICT (key) DO NOTHING;

UPDATE system_settings
SET value = 'true'::jsonb,
    updated_at = NOW()
WHERE key = 'vip_sales_enabled'
  AND updated_by IS NULL
  AND value = 'false'::jsonb;

ALTER TABLE de_thi
  ADD COLUMN IF NOT EXISTS updated_by uuid NULL REFERENCES accounts(id) ON DELETE SET NULL;
SQL);
    }

    public function down(): void
    {
        DB::connection('pgsql')->unprepared(<<<'SQL'
ALTER TABLE de_thi
  DROP COLUMN IF EXISTS updated_by;

DELETE FROM system_settings
WHERE key IN (
  'free_practice_daily_limit',
  'free_mistake_book_limit',
  'free_ai_daily_limit',
  'vip_ai_daily_limit'
);
SQL);
    }
};
