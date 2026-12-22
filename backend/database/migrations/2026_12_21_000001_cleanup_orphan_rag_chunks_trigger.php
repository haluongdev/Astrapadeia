<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    protected $connection = 'pgsql';

    public function up(): void
    {
        DB::connection('pgsql')->unprepared(<<<'SQL'
CREATE OR REPLACE FUNCTION qtnd_rag_cleanup_stale_chunks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.trang_thai IN ('revoked', 'archived') AND NEW.trang_thai IS DISTINCT FROM OLD.trang_thai THEN
        DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = NEW.ma_tai_lieu;
    ELSIF NEW.rag_version > OLD.rag_version THEN
        DELETE FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu = NEW.ma_tai_lieu AND rag_version < NEW.rag_version;
    END IF;
    RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS qtnd_rag_cleanup_stale_chunks ON tai_lieu_tri_thuc;
CREATE TRIGGER qtnd_rag_cleanup_stale_chunks
    AFTER UPDATE ON tai_lieu_tri_thuc
    FOR EACH ROW
    EXECUTE FUNCTION qtnd_rag_cleanup_stale_chunks();

-- Dọn một lần các chunk mồ côi hiện có (lệch rag_version hoặc thuộc tài liệu đã thu hồi/lưu trữ)
DELETE FROM tai_lieu_tri_thuc_doan d
USING tai_lieu_tri_thuc t
WHERE d.ma_tai_lieu = t.ma_tai_lieu
  AND (
      t.trang_thai IN ('revoked', 'archived')
      OR d.rag_version < t.rag_version
  );
SQL);
    }

    public function down(): void
    {
        DB::connection('pgsql')->unprepared(<<<'SQL'
DROP TRIGGER IF EXISTS qtnd_rag_cleanup_stale_chunks ON tai_lieu_tri_thuc;
DROP FUNCTION IF EXISTS qtnd_rag_cleanup_stale_chunks();
SQL);
    }
};
