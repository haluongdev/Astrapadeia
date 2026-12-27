<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $conn = DB::connection('pgsql');

        $conn->statement(
            'ALTER TABLE so_cau_sai
             ADD COLUMN IF NOT EXISTS streak_khac_phuc integer NOT NULL DEFAULT 0'
        );
        $conn->statement(
            "DO $$
             BEGIN
               IF NOT EXISTS (
                 SELECT 1 FROM pg_constraint
                 WHERE conname = 'so_cau_sai_streak_khac_phuc_check'
               ) THEN
                 ALTER TABLE so_cau_sai
                 ADD CONSTRAINT so_cau_sai_streak_khac_phuc_check CHECK (streak_khac_phuc >= 0);
               END IF;
             END $$"
        );
        $conn->statement(
            'ALTER TABLE so_cau_sai
             ADD COLUMN IF NOT EXISTS lan_on_tiep_theo timestamptz NULL'
        );

        // Backfill an toàn cho dữ liệu sổ câu sai hiện có
        $conn->statement(
            'UPDATE so_cau_sai
             SET streak_khac_phuc = 2,
                 lan_on_tiep_theo = NULL
             WHERE da_khac_phuc = true AND streak_khac_phuc < 2'
        );
        $conn->statement(
            'UPDATE so_cau_sai
             SET lan_on_tiep_theo = lan_sai_cuoi
             WHERE da_khac_phuc = false AND lan_on_tiep_theo IS NULL'
        );

        $conn->statement(
            'CREATE INDEX IF NOT EXISTS so_cau_sai_due_idx
             ON so_cau_sai (ma_tai_khoan, da_khac_phuc, lan_on_tiep_theo ASC)'
        );
    }

    public function down(): void
    {
        $conn = DB::connection('pgsql');
        $conn->statement('DROP INDEX IF EXISTS so_cau_sai_due_idx');
        $conn->statement('ALTER TABLE so_cau_sai DROP CONSTRAINT IF EXISTS so_cau_sai_streak_khac_phuc_check');
        $conn->statement('ALTER TABLE so_cau_sai DROP COLUMN IF EXISTS lan_on_tiep_theo');
        $conn->statement('ALTER TABLE so_cau_sai DROP COLUMN IF EXISTS streak_khac_phuc');
    }
};
