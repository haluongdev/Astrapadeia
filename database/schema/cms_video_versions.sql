-- Shared by canonical psql bootstrap and Laravel migration; use public search_path.
-- Supabase-compatible: conditional GRANT to scholyx_user only if that role exists.
CREATE TABLE IF NOT EXISTS cms_video_versions (
    id uuid PRIMARY KEY,
    asset_id uuid NOT NULL REFERENCES cms_assets(id) ON DELETE CASCADE,
    duong_dan text NOT NULL UNIQUE,
    storage_disk text NOT NULL DEFAULT 'cms_private' CHECK (storage_disk IN ('cms_private','r2','s3')),
    ten_file_goc text NOT NULL,
    dinh_dang text NOT NULL CHECK (dinh_dang IN ('mp4','webm')),
    mime_type text NOT NULL CHECK (mime_type IN ('video/mp4','video/webm')),
    expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS cms_video_versions_asset_idx ON cms_video_versions(asset_id);
CREATE INDEX IF NOT EXISTS cms_video_versions_expiry_idx ON cms_video_versions(expires_at);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scholyx_user') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON cms_video_versions TO scholyx_user;
    END IF;
END $$;
