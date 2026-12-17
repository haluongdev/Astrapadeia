ALTER TABLE bai_giang ADD COLUMN IF NOT EXISTS cms_published_key_points jsonb
    CHECK (cms_published_key_points IS NULL OR jsonb_typeof(cms_published_key_points) = 'array');
CREATE TABLE IF NOT EXISTS cms_lesson_revisions (
    id uuid PRIMARY KEY,
    lesson_id text NOT NULL REFERENCES bai_giang(ma_bai_giang) ON DELETE RESTRICT,
    state text NOT NULL CHECK (state IN ('draft','published','archived')),
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    base_version integer NOT NULL CHECK (base_version > 0),
    published_version integer CHECK (published_version > 0),
    snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
    created_by uuid REFERENCES accounts(id) ON DELETE SET NULL,
    updated_by uuid REFERENCES accounts(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz,
    CHECK ((state = 'published') = (published_version IS NOT NULL AND published_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS cms_lesson_open_draft ON cms_lesson_revisions (lesson_id) WHERE state = 'draft';
CREATE UNIQUE INDEX IF NOT EXISTS cms_lesson_published_revision ON cms_lesson_revisions (lesson_id, published_version) WHERE state = 'published';
CREATE INDEX IF NOT EXISTS cms_lesson_revision_history ON cms_lesson_revisions (lesson_id, updated_at DESC, id);
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scholyx_user') THEN
        GRANT SELECT, INSERT, UPDATE ON cms_lesson_revisions TO scholyx_user;
    END IF;
END $$;
