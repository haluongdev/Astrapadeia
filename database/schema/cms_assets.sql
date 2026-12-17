-- Shared by canonical psql bootstrap and Laravel migration; use public search_path.
-- Supabase-compatible: conditional GRANT to scholyx_user only if that role exists.
ALTER TABLE bai_giang
    ADD COLUMN IF NOT EXISTS mo_ta text,
    ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES accounts(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS cms_assets (
    id uuid PRIMARY KEY,
    ten_tai_nguyen text NOT NULL CHECK (length(ten_tai_nguyen) BETWEEN 1 AND 200),
    mo_ta text,
    loai_tai_nguyen text NOT NULL CHECK (loai_tai_nguyen IN ('document','image','video')),
    nguon_tai_nguyen text NOT NULL CHECK (nguon_tai_nguyen IN ('upload','youtube')),
    ten_file_goc text,
    ten_file_luu_tru text,
    duong_dan text UNIQUE,
    storage_disk text NOT NULL DEFAULT 'cms_private' CHECK (storage_disk IN ('cms_private','r2','s3')),
    checksum_sha256 text CHECK (checksum_sha256 IS NULL OR checksum_sha256 ~ '^[0-9a-f]{64}$'),
    trang_thai text NOT NULL DEFAULT 'active' CHECK (trang_thai IN ('active','archived')),
    url_nguon text,
    video_id text,
    dinh_dang text NOT NULL,
    mime_type text,
    dung_luong bigint,
    nguoi_tai_len uuid REFERENCES accounts(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((nguon_tai_nguyen = 'upload' AND ten_file_goc IS NOT NULL AND ten_file_luu_tru IS NOT NULL
        AND duong_dan IS NOT NULL AND mime_type IS NOT NULL AND dung_luong IS NOT NULL AND dung_luong > 0
        AND url_nguon IS NULL AND video_id IS NULL)
     OR (nguon_tai_nguyen = 'youtube' AND loai_tai_nguyen = 'video' AND dinh_dang = 'youtube'
        AND video_id IS NOT NULL AND video_id ~ '^[A-Za-z0-9_-]{11}$' AND url_nguon IS NOT NULL
        AND ten_file_goc IS NULL AND ten_file_luu_tru IS NULL AND duong_dan IS NULL AND mime_type IS NULL AND dung_luong IS NULL))
);

CREATE INDEX IF NOT EXISTS cms_assets_filters_idx ON cms_assets (loai_tai_nguyen, dinh_dang, created_at DESC);
CREATE INDEX IF NOT EXISTS cms_assets_uploader_idx ON cms_assets (nguoi_tai_len, created_at DESC);
CREATE INDEX IF NOT EXISTS cms_assets_status_idx ON cms_assets (trang_thai, created_at DESC);

CREATE TABLE IF NOT EXISTS bai_giang_tai_nguyen (
    bai_giang_id text NOT NULL REFERENCES bai_giang(ma_bai_giang) ON DELETE CASCADE,
    tai_nguyen_id uuid NOT NULL REFERENCES cms_assets(id) ON DELETE RESTRICT,
    vai_tro text NOT NULL CHECK (vai_tro IN ('attachment','document','image','video','cover')),
    thu_tu integer NOT NULL DEFAULT 0 CHECK (thu_tu >= 0),
    ghi_chu text,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (bai_giang_id, tai_nguyen_id)
);
CREATE INDEX IF NOT EXISTS bai_giang_tai_nguyen_asset_idx ON bai_giang_tai_nguyen(tai_nguyen_id);

CREATE TABLE IF NOT EXISTS chu_de_tai_nguyen (
    chu_de_id text NOT NULL REFERENCES chu_de(ma_chu_de) ON DELETE CASCADE,
    tai_nguyen_id uuid NOT NULL REFERENCES cms_assets(id) ON DELETE RESTRICT,
    vai_tro text NOT NULL CHECK (vai_tro IN ('attachment','document','image','video','cover')),
    thu_tu integer NOT NULL DEFAULT 0 CHECK (thu_tu >= 0),
    ghi_chu text,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (chu_de_id, tai_nguyen_id)
);
CREATE INDEX IF NOT EXISTS chu_de_tai_nguyen_asset_idx ON chu_de_tai_nguyen(tai_nguyen_id);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scholyx_user') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON cms_assets, bai_giang_tai_nguyen, chu_de_tai_nguyen TO scholyx_user;
    END IF;
END $$;
