<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        DB::connection('pgsql')->unprepared(<<<'SQL'
ALTER TABLE tai_lieu_tri_thuc
    ADD COLUMN IF NOT EXISTS nguon_loai text NOT NULL DEFAULT 'manual',
    ADD COLUMN IF NOT EXISTS ma_bai_giang_nguon text NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.tai_lieu_tri_thuc'::regclass
          AND conname = 'tai_lieu_tri_thuc_nguon_loai_check'
    ) THEN
        ALTER TABLE tai_lieu_tri_thuc
            ADD CONSTRAINT tai_lieu_tri_thuc_nguon_loai_check
            CHECK (nguon_loai IN ('manual', 'lesson_sync'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.tai_lieu_tri_thuc'::regclass
          AND conname = 'tai_lieu_tri_thuc_ma_bai_giang_nguon_fkey'
    ) THEN
        ALTER TABLE tai_lieu_tri_thuc
            ADD CONSTRAINT tai_lieu_tri_thuc_ma_bai_giang_nguon_fkey
            FOREIGN KEY (ma_bai_giang_nguon)
            REFERENCES bai_giang (ma_bai_giang)
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS tai_lieu_tri_thuc_lesson_src_uidx
    ON tai_lieu_tri_thuc (ma_bai_giang_nguon)
    WHERE ma_bai_giang_nguon IS NOT NULL;

CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_nguon_loai_idx
    ON tai_lieu_tri_thuc (nguon_loai);
SQL);
    }

    public function down(): void
    {
        DB::connection('pgsql')->unprepared(<<<'SQL'
DROP INDEX IF EXISTS tai_lieu_tri_thuc_nguon_loai_idx;
DROP INDEX IF EXISTS tai_lieu_tri_thuc_lesson_src_uidx;

ALTER TABLE tai_lieu_tri_thuc
    DROP CONSTRAINT IF EXISTS tai_lieu_tri_thuc_ma_bai_giang_nguon_fkey,
    DROP CONSTRAINT IF EXISTS tai_lieu_tri_thuc_nguon_loai_check,
    DROP COLUMN IF EXISTS ma_bai_giang_nguon,
    DROP COLUMN IF EXISTS nguon_loai;
SQL);
    }
};
