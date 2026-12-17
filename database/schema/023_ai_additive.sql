-- ============================================================================
-- 023_ai_service_integration.sql — Tích hợp AI Service (RAG + Sinh câu hỏi 3 dạng thức + Seed tri thức THPT)
-- Non-destructive migration (idempotent)
-- ============================================================================

ALTER TABLE tai_lieu_tri_thuc_doan
  ADD COLUMN IF NOT EXISTS embedding_model text,
  ADD COLUMN IF NOT EXISTS ts_vector tsvector;

ALTER TABLE cau_hoi
  ADD COLUMN IF NOT EXISTS nguon_tai_lieu text REFERENCES tai_lieu_tri_thuc(ma_tai_lieu) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS nguon_chunk text,
  ADD COLUMN IF NOT EXISTS sinh_boi_ai boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS cau_hoi_ai_draft_idx
  ON cau_hoi (da_duyet, trang_thai, sinh_boi_ai)
  WHERE da_duyet = false;

