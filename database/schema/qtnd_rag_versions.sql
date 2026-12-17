ALTER TABLE tai_lieu_tri_thuc
 ADD COLUMN IF NOT EXISTS rag_version bigint NOT NULL DEFAULT 1,
 ADD COLUMN IF NOT EXISTS rag_job_id uuid,
 ADD COLUMN IF NOT EXISTS rag_job_state text NOT NULL DEFAULT 'idle' CHECK (rag_job_state IN ('idle','running','ready','failed','stale')),
 ADD COLUMN IF NOT EXISTS rag_job_at timestamptz,
 ADD COLUMN IF NOT EXISTS rag_checksum text;
ALTER TABLE tai_lieu_tri_thuc_doan
 ADD COLUMN IF NOT EXISTS rag_version bigint NOT NULL DEFAULT 1;
CREATE OR REPLACE FUNCTION qtnd_rag_invalidate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(OLD.noi_dung,OLD.duong_dan_tep,OLD.loai_tep,OLD.ma_mon,OLD.ma_chu_de,OLD.khoi_lop,OLD.ten_tai_lieu,OLD.nguon,OLD.giay_phep)
    IS DISTINCT FROM ROW(NEW.noi_dung,NEW.duong_dan_tep,NEW.loai_tep,NEW.ma_mon,NEW.ma_chu_de,NEW.khoi_lop,NEW.ten_tai_lieu,NEW.nguon,NEW.giay_phep)
    OR (NEW.trang_thai IN ('revoked','archived') AND NEW.trang_thai IS DISTINCT FROM OLD.trang_thai) THEN
   NEW.rag_version := OLD.rag_version + 1;
   NEW.rag_job_id := NULL; NEW.rag_job_state := 'stale'; NEW.rag_job_at := now();
   NEW.rag_checksum := NULL; NEW.so_doan := 0;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS qtnd_rag_invalidate ON tai_lieu_tri_thuc;
CREATE TRIGGER qtnd_rag_invalidate BEFORE UPDATE ON tai_lieu_tri_thuc FOR EACH ROW EXECUTE FUNCTION qtnd_rag_invalidate();
