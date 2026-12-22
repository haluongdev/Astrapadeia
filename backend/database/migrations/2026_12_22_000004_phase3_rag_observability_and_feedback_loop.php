<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        $db = DB::connection('pgsql');

        // 1. Tạo bảng `rag_query_logs` phục vụ Observability, Token Accounting & truy vết Feedback Loop
        $db->unprepared(<<<'SQL'
CREATE TABLE IF NOT EXISTS rag_query_logs (
    id                bigserial PRIMARY KEY,
    ma_phien          text NULL REFERENCES phien_hoi_thoai(ma_phien) ON DELETE SET NULL,
    ma_tin_nhan_user  bigint NULL REFERENCES tin_nhan_ai(ma_tin_nhan) ON DELETE SET NULL,
    ma_tin_nhan_ai    bigint NULL REFERENCES tin_nhan_ai(ma_tin_nhan) ON DELETE SET NULL,
    ma_tai_khoan      uuid NULL REFERENCES accounts(id) ON DELETE SET NULL,
    query             text NOT NULL,
    rewritten_query   text NULL,
    ma_mon            text NULL,
    ma_chu_de         text NULL,
    access_tier       text NOT NULL DEFAULT 'free'
                      CHECK (access_tier IN ('public', 'free', 'vip')),
    is_exam_mode      boolean NOT NULL DEFAULT false,
    top_scores        jsonb NOT NULL DEFAULT '[]'::jsonb,
    retrieved_doc_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
    source_tier       text NOT NULL DEFAULT 'internal_rag'
                      CHECK (source_tier IN ('internal_rag', 'official_edu', 'external_general')),
    grounded          boolean NOT NULL DEFAULT false,
    is_idk            boolean NOT NULL DEFAULT false,
    cache_hit         boolean NOT NULL DEFAULT false,
    mode              text NOT NULL DEFAULT 'live_python_rag',
    model_used        text NULL,
    prompt_tokens     integer NULL CHECK (prompt_tokens IS NULL OR prompt_tokens >= 0),
    completion_tokens integer NULL CHECK (completion_tokens IS NULL OR completion_tokens >= 0),
    total_tokens      integer NULL CHECK (total_tokens IS NULL OR total_tokens >= 0),
    latency_ms        integer NULL CHECK (latency_ms IS NULL OR latency_ms >= 0),
    latency_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rag_query_logs_created_at_idx
    ON rag_query_logs (created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS rag_query_logs_ai_msg_uidx
    ON rag_query_logs (ma_tin_nhan_ai)
    WHERE ma_tin_nhan_ai IS NOT NULL;

CREATE INDEX IF NOT EXISTS rag_query_logs_tier_grounded_idx
    ON rag_query_logs (source_tier, grounded, created_at DESC);

CREATE INDEX IF NOT EXISTS rag_query_logs_mon_created_idx
    ON rag_query_logs (ma_mon, created_at DESC);
SQL);

        // 2. Bổ sung cột quản lý xử lý (triage) trên `tin_nhan_ai` cho Feedback Loop QTND/QTV
        $db->unprepared(<<<'SQL'
ALTER TABLE tin_nhan_ai
    ADD COLUMN IF NOT EXISTS xu_ly_trang_thai text NULL,
    ADD COLUMN IF NOT EXISTS ghi_chu_xu_ly text NULL,
    ADD COLUMN IF NOT EXISTS xu_ly_boi uuid NULL,
    ADD COLUMN IF NOT EXISTS xu_ly_luc timestamptz NULL,
    ADD COLUMN IF NOT EXISTS ma_tai_lieu_bo_sung text NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.tin_nhan_ai'::regclass
          AND conname = 'tin_nhan_ai_xu_ly_trang_thai_check'
    ) THEN
        ALTER TABLE tin_nhan_ai
            ADD CONSTRAINT tin_nhan_ai_xu_ly_trang_thai_check
            CHECK (xu_ly_trang_thai IS NULL OR xu_ly_trang_thai IN ('open', 'resolved'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.tin_nhan_ai'::regclass
          AND conname = 'tin_nhan_ai_xu_ly_boi_fkey'
    ) THEN
        ALTER TABLE tin_nhan_ai
            ADD CONSTRAINT tin_nhan_ai_xu_ly_boi_fkey
            FOREIGN KEY (xu_ly_boi)
            REFERENCES accounts(id)
            ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.tin_nhan_ai'::regclass
          AND conname = 'tin_nhan_ai_ma_tai_lieu_bo_sung_fkey'
    ) THEN
        ALTER TABLE tin_nhan_ai
            ADD CONSTRAINT tin_nhan_ai_ma_tai_lieu_bo_sung_fkey
            FOREIGN KEY (ma_tai_lieu_bo_sung)
            REFERENCES tai_lieu_tri_thuc(ma_tai_lieu)
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS tin_nhan_ai_feedback_triage_idx
    ON tin_nhan_ai (xu_ly_trang_thai, tao_luc DESC)
    WHERE huu_ich = false OR bao_cao_sai IS NOT NULL;
SQL);
    }

    public function down(): void
    {
        $db = DB::connection('pgsql');

        $db->unprepared(<<<'SQL'
DROP INDEX IF EXISTS tin_nhan_ai_feedback_triage_idx;

ALTER TABLE tin_nhan_ai
    DROP CONSTRAINT IF EXISTS tin_nhan_ai_ma_tai_lieu_bo_sung_fkey,
    DROP CONSTRAINT IF EXISTS tin_nhan_ai_xu_ly_boi_fkey,
    DROP CONSTRAINT IF EXISTS tin_nhan_ai_xu_ly_trang_thai_check,
    DROP COLUMN IF EXISTS ma_tai_lieu_bo_sung,
    DROP COLUMN IF EXISTS xu_ly_luc,
    DROP COLUMN IF EXISTS xu_ly_boi,
    DROP COLUMN IF EXISTS ghi_chu_xu_ly,
    DROP COLUMN IF EXISTS xu_ly_trang_thai;

DROP TABLE IF EXISTS rag_query_logs;
SQL);
    }
};
