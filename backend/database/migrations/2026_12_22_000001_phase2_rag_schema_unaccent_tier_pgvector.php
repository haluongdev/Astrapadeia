<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        $db = DB::connection('pgsql');

        // 1. Bật extension unaccent & tạo wrapper IMMUTABLE phục vụ GIN index trên ts_vector
        $db->unprepared(<<<'SQL'
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE OR REPLACE FUNCTION public.scholyx_unaccent(text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
STRICT
AS $$
    SELECT public.unaccent('public.unaccent', $1);
$$;
SQL);

        // 2. Bổ sung muc_truy_cap trên tai_lieu_tri_thuc & cập nhật trigger invalidate để giữ updated_at luôn mới khi đổi tier
        $db->unprepared(<<<'SQL'
ALTER TABLE tai_lieu_tri_thuc
    ADD COLUMN IF NOT EXISTS muc_truy_cap text NOT NULL DEFAULT 'free';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.tai_lieu_tri_thuc'::regclass
          AND conname = 'tai_lieu_tri_thuc_muc_truy_cap_check'
    ) THEN
        ALTER TABLE tai_lieu_tri_thuc
            ADD CONSTRAINT tai_lieu_tri_thuc_muc_truy_cap_check
            CHECK (muc_truy_cap IN ('public', 'free', 'vip'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_duyet_tier_idx
    ON tai_lieu_tri_thuc (da_duyet, trang_thai, muc_truy_cap);

CREATE OR REPLACE FUNCTION qtnd_rag_invalidate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF ROW(OLD.noi_dung, OLD.duong_dan_tep, OLD.loai_tep, OLD.ma_mon, OLD.ma_chu_de, OLD.khoi_lop, OLD.ten_tai_lieu, OLD.nguon, OLD.giay_phep)
       IS DISTINCT FROM ROW(NEW.noi_dung, NEW.duong_dan_tep, NEW.loai_tep, NEW.ma_mon, NEW.ma_chu_de, NEW.khoi_lop, NEW.ten_tai_lieu, NEW.nguon, NEW.giay_phep)
       OR (NEW.trang_thai IN ('revoked', 'archived') AND NEW.trang_thai IS DISTINCT FROM OLD.trang_thai) THEN
        NEW.rag_version := OLD.rag_version + 1;
        NEW.rag_job_id := NULL;
        NEW.rag_job_state := 'stale';
        NEW.rag_job_at := now();
        NEW.rag_checksum := NULL;
        NEW.so_doan := 0;
        NEW.updated_at := GREATEST(now(), COALESCE(OLD.updated_at, now()) + interval '1 microsecond');
    ELSIF NEW.muc_truy_cap IS DISTINCT FROM OLD.muc_truy_cap THEN
        -- Đổi phân quyền gói không cần tạo lại embedding, nhưng PHẢI đẩy updated_at để làm mới ngay chữ ký cache Python
        NEW.updated_at := GREATEST(now(), COALESCE(OLD.updated_at, now()) + interval '1 microsecond');
    END IF;
    RETURN NEW;
END $$;
SQL);

        // 3. Bổ sung metadata phân cấp trên tai_lieu_tri_thuc_doan & backfill ts_vector không dấu
        $db->unprepared(<<<'SQL'
ALTER TABLE tai_lieu_tri_thuc_doan
    ADD COLUMN IF NOT EXISTS page_start integer NULL,
    ADD COLUMN IF NOT EXISTS page_end integer NULL,
    ADD COLUMN IF NOT EXISTS section_heading text NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.tai_lieu_tri_thuc_doan'::regclass
          AND conname = 'tai_lieu_tri_thuc_doan_page_range_check'
    ) THEN
        ALTER TABLE tai_lieu_tri_thuc_doan
            ADD CONSTRAINT tai_lieu_tri_thuc_doan_page_range_check
            CHECK (
                (page_start IS NULL OR page_start >= 1)
                AND (page_end IS NULL OR page_end >= 1)
            );
    END IF;
END $$;

UPDATE tai_lieu_tri_thuc_doan
SET ts_vector = to_tsvector(
    'simple',
    public.scholyx_unaccent(
        CASE
            WHEN section_heading IS NOT NULL AND btrim(section_heading) <> ''
            THEN section_heading || ' ' || noi_dung_doan
            ELSE noi_dung_doan
        END
    )
);

CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_doan_ts_idx
    ON tai_lieu_tri_thuc_doan USING gin (ts_vector);
SQL);

        // 4. Dual-Mode pgvector: tự kích hoạt vector(768) + HNSW nếu instance PostgreSQL có sẵn extension `vector`
        $db->unprepared(<<<'SQL'
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
        CREATE EXTENSION IF NOT EXISTS vector;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'tai_lieu_tri_thuc_doan'
              AND column_name = 'embedding_vec'
        ) THEN
            EXECUTE 'ALTER TABLE tai_lieu_tri_thuc_doan ADD COLUMN embedding_vec vector(768)';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM pg_indexes
            WHERE schemaname = 'public'
              AND tablename = 'tai_lieu_tri_thuc_doan'
              AND indexname = 'tai_lieu_tri_thuc_doan_embedding_hnsw_idx'
        ) THEN
            EXECUTE 'CREATE INDEX tai_lieu_tri_thuc_doan_embedding_hnsw_idx
                     ON tai_lieu_tri_thuc_doan
                     USING hnsw (embedding_vec vector_cosine_ops)
                     WITH (m = 16, ef_construction = 64)';
        END IF;

        EXECUTE $bf$
            UPDATE tai_lieu_tri_thuc_doan
            SET embedding_vec = (embedding::text)::vector(768)
            WHERE embedding_vec IS NULL
              AND embedding IS NOT NULL
              AND jsonb_typeof(embedding) = 'array'
              AND jsonb_array_length(embedding) = 768
        $bf$;
    END IF;
END $$;
SQL);
    }

    public function down(): void
    {
        $db = DB::connection('pgsql');

        $db->unprepared(<<<'SQL'
DROP INDEX IF EXISTS tai_lieu_tri_thuc_doan_embedding_hnsw_idx;
ALTER TABLE tai_lieu_tri_thuc_doan
    DROP COLUMN IF EXISTS embedding_vec,
    DROP CONSTRAINT IF EXISTS tai_lieu_tri_thuc_doan_page_range_check,
    DROP COLUMN IF EXISTS page_start,
    DROP COLUMN IF EXISTS page_end,
    DROP COLUMN IF EXISTS section_heading;

DROP INDEX IF EXISTS tai_lieu_tri_thuc_duyet_tier_idx;
ALTER TABLE tai_lieu_tri_thuc
    DROP CONSTRAINT IF EXISTS tai_lieu_tri_thuc_muc_truy_cap_check,
    DROP COLUMN IF EXISTS muc_truy_cap;

CREATE OR REPLACE FUNCTION qtnd_rag_invalidate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF ROW(OLD.noi_dung, OLD.duong_dan_tep, OLD.loai_tep, OLD.ma_mon, OLD.ma_chu_de, OLD.khoi_lop, OLD.ten_tai_lieu, OLD.nguon, OLD.giay_phep)
       IS DISTINCT FROM ROW(NEW.noi_dung, NEW.duong_dan_tep, NEW.loai_tep, NEW.ma_mon, NEW.ma_chu_de, NEW.khoi_lop, NEW.ten_tai_lieu, NEW.nguon, NEW.giay_phep)
       OR (NEW.trang_thai IN ('revoked', 'archived') AND NEW.trang_thai IS DISTINCT FROM OLD.trang_thai) THEN
        NEW.rag_version := OLD.rag_version + 1;
        NEW.rag_job_id := NULL;
        NEW.rag_job_state := 'stale';
        NEW.rag_job_at := now();
        NEW.rag_checksum := NULL;
        NEW.so_doan := 0;
    END IF;
    RETURN NEW;
END $$;
SQL);
    }
};
