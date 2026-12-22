<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        $db = DB::connection('pgsql');

        // 1. Bảng `rag_semantic_cache` dùng chung giữa nhiều worker (Dual-Mode pgvector + JSONB)
        $db->unprepared(<<<'SQL'
CREATE TABLE IF NOT EXISTS rag_semantic_cache (
    id                    bigserial PRIMARY KEY,
    query_hash            text NOT NULL,
    normalized_query      text NOT NULL,
    numeric_fingerprint   text NOT NULL DEFAULT '',
    ma_mon                text NOT NULL DEFAULT '',
    ma_chu_de             text NOT NULL DEFAULT '',
    khoi_lop              integer NOT NULL DEFAULT 0,
    access_tier           text NOT NULL DEFAULT 'free'
                          CHECK (access_tier IN ('public', 'free', 'vip')),
    is_exam_mode          boolean NOT NULL DEFAULT false,
    allow_external        boolean NOT NULL DEFAULT true,
    top_k                 integer NOT NULL DEFAULT 3 CHECK (top_k >= 1 AND top_k <= 20),
    embedding_model       text NOT NULL,
    embedding_dim         integer NOT NULL DEFAULT 768 CHECK (embedding_dim >= 0),
    query_embedding       jsonb NULL,
    answer                text NOT NULL,
    citations_json        jsonb NOT NULL DEFAULT '[]'::jsonb,
    external_sources_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    source_tier           text NOT NULL DEFAULT 'internal_rag'
                          CHECK (source_tier IN ('internal_rag', 'official_edu', 'external_general')),
    accuracy_warning      text NULL,
    confidence_score      double precision NOT NULL DEFAULT 0.0,
    grounded              boolean NOT NULL DEFAULT true,
    is_idk                boolean NOT NULL DEFAULT false,
    model_used            text NULL,
    provenance_json       jsonb NOT NULL DEFAULT '[]'::jsonb,
    kb_snapshot_at        timestamptz NOT NULL DEFAULT now(),
    hit_count             integer NOT NULL DEFAULT 0 CHECK (hit_count >= 0),
    last_hit_at           timestamptz NULL,
    expires_at            timestamptz NOT NULL,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS rag_semantic_cache_query_hash_uidx
    ON rag_semantic_cache (query_hash);

CREATE INDEX IF NOT EXISTS rag_semantic_cache_partition_idx
    ON rag_semantic_cache (
        embedding_model,
        access_tier,
        is_exam_mode,
        allow_external,
        ma_mon,
        ma_chu_de,
        khoi_lop,
        expires_at DESC
    );

CREATE INDEX IF NOT EXISTS rag_semantic_cache_expires_idx
    ON rag_semantic_cache (expires_at);

CREATE INDEX IF NOT EXISTS rag_semantic_cache_grounded_idx
    ON rag_semantic_cache (grounded, source_tier, expires_at DESC);
SQL);

        // Dual-Mode pgvector: tự thêm cột query_embedding_vec vector(768) + HNSW khi extension `vector` khả dụng
        $db->unprepared(<<<'SQL'
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
        CREATE EXTENSION IF NOT EXISTS vector;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'rag_semantic_cache'
              AND column_name = 'query_embedding_vec'
        ) THEN
            EXECUTE 'ALTER TABLE rag_semantic_cache ADD COLUMN query_embedding_vec vector(768)';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM pg_indexes
            WHERE schemaname = 'public'
              AND tablename = 'rag_semantic_cache'
              AND indexname = 'rag_semantic_cache_vec_hnsw_idx'
        ) THEN
            EXECUTE 'CREATE INDEX rag_semantic_cache_vec_hnsw_idx
                     ON rag_semantic_cache
                     USING hnsw (query_embedding_vec vector_cosine_ops)
                     WITH (m = 16, ef_construction = 64)';
        END IF;
    END IF;
END $$;
SQL);

        // 2. Bảng `rag_reindex_runs` theo dõi tiến độ Auto-Reindex cuốn chiếu & khóa concurrency nguyên tử
        $db->unprepared(<<<'SQL'
CREATE TABLE IF NOT EXISTS rag_reindex_runs (
    id                     bigserial PRIMARY KEY,
    run_uuid               uuid NOT NULL UNIQUE,
    mode                   text NOT NULL CHECK (mode IN ('mismatched_only', 'all')),
    status                 text NOT NULL DEFAULT 'queued'
                           CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled')),
    target_embedding_model text NOT NULL,
    target_embedding_dim   integer NULL CHECK (target_embedding_dim IS NULL OR target_embedding_dim >= 0),
    total_docs             integer NOT NULL DEFAULT 0 CHECK (total_docs >= 0),
    processed_docs         integer NOT NULL DEFAULT 0 CHECK (processed_docs >= 0),
    succeeded_docs         integer NOT NULL DEFAULT 0 CHECK (succeeded_docs >= 0),
    failed_docs            integer NOT NULL DEFAULT 0 CHECK (failed_docs >= 0),
    skipped_docs           integer NOT NULL DEFAULT 0 CHECK (skipped_docs >= 0),
    doc_ids_json           jsonb NOT NULL DEFAULT '[]'::jsonb,
    errors_json            jsonb NOT NULL DEFAULT '[]'::jsonb,
    cache_cleared          boolean NOT NULL DEFAULT false,
    triggered_by           uuid NULL REFERENCES accounts(id) ON DELETE SET NULL,
    started_at             timestamptz NULL,
    finished_at            timestamptz NULL,
    heartbeat_at           timestamptz NULL,
    created_at             timestamptz NOT NULL DEFAULT now(),
    updated_at             timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS rag_reindex_runs_active_singleton_uidx
    ON rag_reindex_runs ((1))
    WHERE status IN ('queued', 'running');

CREATE INDEX IF NOT EXISTS rag_reindex_runs_created_idx
    ON rag_reindex_runs (created_at DESC);
SQL);
    }

    public function down(): void
    {
        $db = DB::connection('pgsql');

        $db->unprepared(<<<'SQL'
DROP INDEX IF EXISTS rag_reindex_runs_created_idx;
DROP INDEX IF EXISTS rag_reindex_runs_active_singleton_uidx;
DROP TABLE IF EXISTS rag_reindex_runs;

DROP INDEX IF EXISTS rag_semantic_cache_vec_hnsw_idx;
DROP INDEX IF EXISTS rag_semantic_cache_grounded_idx;
DROP INDEX IF EXISTS rag_semantic_cache_expires_idx;
DROP INDEX IF EXISTS rag_semantic_cache_partition_idx;
DROP INDEX IF EXISTS rag_semantic_cache_query_hash_uidx;
DROP TABLE IF EXISTS rag_semantic_cache;
SQL);
    }
};
