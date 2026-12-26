<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        $db = DB::connection('pgsql');

        $db->unprepared(<<<'SQL'
-- 1. Mở rộng máy trạng thái + hẹn giờ xuất bản + SEO Metadata cho bảng `bai_giang`
ALTER TABLE bai_giang
    ADD COLUMN IF NOT EXISTS scheduled_publish_at timestamptz NULL,
    ADD COLUMN IF NOT EXISTS slug text NULL,
    ADD COLUMN IF NOT EXISTS meta_title text NULL,
    ADD COLUMN IF NOT EXISTS meta_description text NULL,
    ADD COLUMN IF NOT EXISTS og_image text NULL;

DO $$
DECLARE
    con_name text;
BEGIN
    FOR con_name IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        WHERE t.relname = 'bai_giang'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%trang_thai%'
    LOOP
        EXECUTE format('ALTER TABLE bai_giang DROP CONSTRAINT %I', con_name);
    END LOOP;
END
$$;

ALTER TABLE bai_giang
    ADD CONSTRAINT bai_giang_trang_thai_check
    CHECK (trang_thai IN ('draft', 'in_review', 'scheduled', 'published', 'archived'));

CREATE UNIQUE INDEX IF NOT EXISTS bai_giang_slug_uidx
    ON bai_giang (lower(slug))
    WHERE slug IS NOT NULL AND slug <> '';

CREATE INDEX IF NOT EXISTS bai_giang_scheduled_idx
    ON bai_giang (scheduled_publish_at)
    WHERE trang_thai = 'scheduled';

CREATE INDEX IF NOT EXISTS bai_giang_og_image_idx
    ON bai_giang (og_image)
    WHERE og_image IS NOT NULL;

-- 2. Mở rộng máy trạng thái + hẹn giờ xuất bản cho bảng `cms_lesson_revisions`
ALTER TABLE cms_lesson_revisions
    ADD COLUMN IF NOT EXISTS scheduled_publish_at timestamptz NULL;

DO $$
DECLARE
    con_name text;
BEGIN
    FOR con_name IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        WHERE t.relname = 'cms_lesson_revisions'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%state%'
          AND pg_get_constraintdef(c.oid) NOT ILIKE '%published_version%'
    LOOP
        EXECUTE format('ALTER TABLE cms_lesson_revisions DROP CONSTRAINT %I', con_name);
    END LOOP;
END
$$;

ALTER TABLE cms_lesson_revisions
    ADD CONSTRAINT cms_lesson_revisions_state_check
    CHECK (state IN ('draft', 'in_review', 'scheduled', 'published', 'archived'));

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'cms_lesson_revisions_scheduled_at_check'
    ) THEN
        ALTER TABLE cms_lesson_revisions
            ADD CONSTRAINT cms_lesson_revisions_scheduled_at_check
            CHECK ((state = 'scheduled') = (scheduled_publish_at IS NOT NULL));
    END IF;
END
$$;

DROP INDEX IF EXISTS cms_lesson_open_draft;
CREATE UNIQUE INDEX IF NOT EXISTS cms_lesson_open_draft
    ON cms_lesson_revisions (lesson_id)
    WHERE state IN ('draft', 'in_review', 'scheduled');

CREATE INDEX IF NOT EXISTS cms_lesson_revisions_scheduled_idx
    ON cms_lesson_revisions (scheduled_publish_at)
    WHERE state = 'scheduled';

-- 3. Mở rộng máy trạng thái + hẹn giờ xuất bản + SEO Metadata cho bảng `de_thi`
ALTER TABLE de_thi
    ADD COLUMN IF NOT EXISTS scheduled_publish_at timestamptz NULL,
    ADD COLUMN IF NOT EXISTS slug text NULL,
    ADD COLUMN IF NOT EXISTS meta_title text NULL,
    ADD COLUMN IF NOT EXISTS meta_description text NULL,
    ADD COLUMN IF NOT EXISTS og_image text NULL;

DO $$
DECLARE
    con_name text;
BEGIN
    FOR con_name IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        WHERE t.relname = 'de_thi'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%trang_thai%'
    LOOP
        EXECUTE format('ALTER TABLE de_thi DROP CONSTRAINT %I', con_name);
    END LOOP;
END
$$;

ALTER TABLE de_thi
    ADD CONSTRAINT de_thi_trang_thai_check
    CHECK (trang_thai IN ('draft', 'in_review', 'scheduled', 'published', 'archived'));

CREATE UNIQUE INDEX IF NOT EXISTS de_thi_slug_uidx
    ON de_thi (lower(slug))
    WHERE slug IS NOT NULL AND slug <> '';

CREATE INDEX IF NOT EXISTS de_thi_scheduled_idx
    ON de_thi (scheduled_publish_at)
    WHERE trang_thai = 'scheduled';

CREATE INDEX IF NOT EXISTS de_thi_og_image_idx
    ON de_thi (og_image)
    WHERE og_image IS NOT NULL;

-- 4. Index hỗ trợ truy vấn nhật ký kiểm toán CMS nhanh cho QTND
CREATE INDEX IF NOT EXISTS audit_logs_created_action_idx
    ON audit_logs (created_at DESC, action);
SQL);
    }

    public function down(): void
    {
        $db = DB::connection('pgsql');

        $db->unprepared(<<<'SQL'
DROP INDEX IF EXISTS audit_logs_created_action_idx;
DROP INDEX IF EXISTS de_thi_og_image_idx;
DROP INDEX IF EXISTS de_thi_scheduled_idx;
DROP INDEX IF EXISTS de_thi_slug_uidx;
DROP INDEX IF EXISTS cms_lesson_revisions_scheduled_idx;
DROP INDEX IF EXISTS cms_lesson_open_draft;
CREATE UNIQUE INDEX IF NOT EXISTS cms_lesson_open_draft
    ON cms_lesson_revisions (lesson_id)
    WHERE state = 'draft';
ALTER TABLE cms_lesson_revisions DROP CONSTRAINT IF EXISTS cms_lesson_revisions_scheduled_at_check;
ALTER TABLE cms_lesson_revisions DROP COLUMN IF EXISTS scheduled_publish_at;

DROP INDEX IF EXISTS bai_giang_og_image_idx;
DROP INDEX IF EXISTS bai_giang_scheduled_idx;
DROP INDEX IF EXISTS bai_giang_slug_uidx;

ALTER TABLE de_thi
    DROP COLUMN IF EXISTS og_image,
    DROP COLUMN IF EXISTS meta_description,
    DROP COLUMN IF EXISTS meta_title,
    DROP COLUMN IF EXISTS slug,
    DROP COLUMN IF EXISTS scheduled_publish_at;

ALTER TABLE bai_giang
    DROP COLUMN IF EXISTS og_image,
    DROP COLUMN IF EXISTS meta_description,
    DROP COLUMN IF EXISTS meta_title,
    DROP COLUMN IF EXISTS slug,
    DROP COLUMN IF EXISTS scheduled_publish_at;
SQL);
    }
};
