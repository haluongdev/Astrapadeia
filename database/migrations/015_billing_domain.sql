-- ============================================================================
-- 015_billing_domain — Phân hệ 7: Gói thành viên & Quản lý Giao dịch Thống nhất
--   goi_pre · quyen_loi_cap · dang_ky_pre · giao_dich · payment_webhook_events
--
-- Hợp nhất hoàn toàn:
--   - `vip_plans` + `goi_pre` -> bảng duy nhất `goi_pre`
--   - `vip_transactions` + `pre_demo_transactions` + `thanh_toan` -> bảng duy nhất `giao_dich`
-- ============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- 1. goi_pre — Bảng danh mục gói PRE/VIP thống nhất (hợp nhất từ vip_plans và goi_pre)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS goi_pre (
  ma_goi        text PRIMARY KEY,
  id            uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  ten_goi       text NOT NULL,
  loai_goi      text NOT NULL DEFAULT 'vip'
    CHECK (loai_goi IN ('free', 'vip', 'premium', 'trial')),
  so_ngay       integer NOT NULL CHECK (so_ngay BETWEEN 1 AND 3650),
  gia_vnd       bigint NOT NULL CHECK (gia_vnd >= 0),
  mo_ta         text NOT NULL DEFAULT '',
  quyen_loi     jsonb NOT NULL DEFAULT '{}'::jsonb,
  gioi_han      jsonb NOT NULL DEFAULT '{}'::jsonb,
  thu_tu        integer NOT NULL DEFAULT 0,
  dang_ban      boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS goi_pre_id_uidx ON goi_pre (id);

-- ---------------------------------------------------------------------------
-- 2. quyen_loi_cap — Hạn mức / quyền lợi theo cấp (Khách / Miễn phí / VIP)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS quyen_loi_cap (
  cap           text NOT NULL CHECK (cap IN ('khach', 'mien_phi', 'vip')),
  khoa_quyen    text NOT NULL,
  gia_tri       jsonb NOT NULL,
  mo_ta         text NOT NULL DEFAULT '',
  updated_by    uuid REFERENCES accounts(id),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cap, khoa_quyen)
);

-- ---------------------------------------------------------------------------
-- 3. dang_ky_pre — Kỳ hạn VIP/PRE đã kích hoạt (nguồn sự thật về thời hạn gói)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS dang_ky_pre (
  ma_dang_ky    text PRIMARY KEY,
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ma_goi        text NOT NULL REFERENCES goi_pre(ma_goi) ON DELETE RESTRICT,
  ngay_het_han  timestamptz NOT NULL,
  ngay_bat_dau  timestamptz NOT NULL DEFAULT now(),
  trang_thai    text NOT NULL DEFAULT 'active'
    CHECK (trang_thai IN ('active', 'expired', 'revoked', 'refunded')),
  nguon_kich_hoat text NOT NULL DEFAULT 'thanh_toan'
    CHECK (nguon_kich_hoat IN ('thanh_toan', 'cap_tay', 'dung_thu', 'khuyen_mai')),
  ma_thanh_toan text,
  ma_cap_tay    uuid,
  huy_luc       timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dang_ky_pre_window CHECK (ngay_het_han > ngay_bat_dau)
);
CREATE INDEX IF NOT EXISTS dang_ky_pre_account_idx ON dang_ky_pre (ma_tai_khoan, ngay_het_han DESC);
CREATE INDEX IF NOT EXISTS dang_ky_pre_active_idx
  ON dang_ky_pre (ma_tai_khoan, ngay_het_han) WHERE trang_thai = 'active';

-- ---------------------------------------------------------------------------
-- 4. giao_dich — Bảng quản lý giao dịch thống nhất (đăng ký, mua gói, gia hạn, demo, thanh toán thật)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS giao_dich (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ma_giao_dich        text NOT NULL UNIQUE,
  ma_tai_khoan        uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  goi_id              uuid REFERENCES goi_pre(id) ON DELETE SET NULL,
  ma_goi              text REFERENCES goi_pre(ma_goi) ON DELETE SET NULL,
  ten_goi             text,
  ma_dang_ky          text REFERENCES dang_ky_pre(ma_dang_ky) ON DELETE SET NULL,
  loai_giao_dich      text NOT NULL DEFAULT 'mua_goi'
    CHECK (loai_giao_dich IN ('dang_ky_goi', 'mua_goi', 'gia_han', 'nang_cap', 'demo')),
  la_demo             boolean NOT NULL DEFAULT false,
  phuong_thuc         text,
  nha_cung_cap        text NOT NULL DEFAULT 'scholyx',
  ma_tham_chieu_cong  text,
  ma_tham_chieu_client text,
  so_tien_goc_vnd     bigint CHECK (so_tien_goc_vnd IS NULL OR so_tien_goc_vnd >= 0),
  so_tien_giam_vnd    bigint NOT NULL DEFAULT 0 CHECK (so_tien_giam_vnd >= 0),
  so_tien_vnd         bigint NOT NULL CHECK (so_tien_vnd >= 0),
  ma_giam_gia         text,
  trang_thai          text NOT NULL DEFAULT 'pending'
    CHECK (trang_thai IN (
      'pending', 'processing', 'paid', 'simulated', 'failed', 'cancelled', 'expired', 'refunded',
      'khoi_tao', 'cho_thanh_toan', 'thanh_cong', 'that_bai', 'da_huy', 'het_han', 'da_hoan_tien'
    )),
  da_kich_hoat        boolean NOT NULL DEFAULT false,
  du_lieu_doi_soat    jsonb NOT NULL DEFAULT '{}'::jsonb,
  ghi_chu             text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  paid_at             timestamptz,
  completed_at        timestamptz,
  expired_at          timestamptz,
  refunded_at         timestamptz,
  UNIQUE (nha_cung_cap, ma_tham_chieu_cong)
);

CREATE UNIQUE INDEX IF NOT EXISTS giao_dich_account_client_ref_uidx
  ON giao_dich (ma_tai_khoan, ma_tham_chieu_client)
  WHERE ma_tham_chieu_client IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS giao_dich_kich_hoat_uidx
  ON giao_dich (id)
  WHERE da_kich_hoat = true;

CREATE INDEX IF NOT EXISTS giao_dich_account_created_idx
  ON giao_dich (ma_tai_khoan, created_at DESC);

CREATE INDEX IF NOT EXISTS giao_dich_status_created_idx
  ON giao_dich (trang_thai, la_demo, created_at DESC);

-- ---------------------------------------------------------------------------
-- 5. payment_webhook_events — Chống phát lại (Idempotency) sự kiện Webhook cổng thanh toán
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id              bigserial PRIMARY KEY,
  provider        varchar(40) NOT NULL,
  event_id        varchar(160) NOT NULL,
  transaction_ref varchar(160),
  amount_vnd      bigint NOT NULL DEFAULT 0,
  signature_hash  varchar(128) NOT NULL,
  payload         jsonb NOT NULL DEFAULT '{}'::jsonb,
  status          varchar(40) NOT NULL DEFAULT 'processed',
  processed_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_payment_webhook_provider_event UNIQUE (provider, event_id)
);

COMMIT;
