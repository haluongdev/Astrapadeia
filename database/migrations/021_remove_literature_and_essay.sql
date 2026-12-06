-- ============================================================================
-- 021_remove_literature_and_essay.sql
-- Loại môn Ngữ văn và dạng câu tự luận khỏi database Scholyx.
-- Idempotent; chỉ xóa dữ liệu trực tiếp thuộc NGU_VAN hoặc dinh_dang_cau='tu_luan'.
-- ============================================================================
BEGIN;

-- Gỡ câu hỏi tự luận khỏi bài làm trước để tránh dữ liệu treo.
DELETE FROM cau_tra_loi ctl
USING cau_hoi q
WHERE ctl.ma_cau_hoi = q.ma_cau_hoi
  AND q.dinh_dang_cau = 'tu_luan';

DELETE FROM so_cau_sai sc
USING cau_hoi q
WHERE sc.ma_cau_hoi = q.ma_cau_hoi
  AND q.dinh_dang_cau = 'tu_luan';

DELETE FROM cau_hoi_trong_de ctd
USING cau_hoi q
WHERE ctd.ma_cau_hoi = q.ma_cau_hoi
  AND q.dinh_dang_cau = 'tu_luan';

DELETE FROM cau_hoi q
WHERE q.dinh_dang_cau = 'tu_luan';

-- Gỡ đề thi/bài luyện tập/câu hỏi/câu sai thuộc Ngữ văn.
DELETE FROM cau_hoi_trong_de ctd
USING de_thi d
WHERE ctd.ma_de = d.ma_de
  AND d.ma_mon = 'NGU_VAN';

DELETE FROM cau_tra_loi ctl
USING bai_lam bl
WHERE ctl.ma_bai_lam = bl.ma_bai_lam
  AND bl.ma_de IN (SELECT ma_de FROM de_thi WHERE ma_mon = 'NGU_VAN');

DELETE FROM bai_lam
WHERE ma_de IN (SELECT ma_de FROM de_thi WHERE ma_mon = 'NGU_VAN');

DELETE FROM de_thi
WHERE ma_mon = 'NGU_VAN';

DELETE FROM bai_luyen_tap
WHERE ma_mon = 'NGU_VAN';

DELETE FROM cau_hoi q
USING chu_de c
WHERE q.ma_chu_de = c.ma_chu_de
  AND c.ma_mon = 'NGU_VAN';

DELETE FROM chu_de
WHERE ma_mon = 'NGU_VAN';

DELETE FROM mon_hoc
WHERE ma_mon = 'NGU_VAN';

-- Loại NGU_VAN khỏi mục tiêu môn/điểm mục tiêu đã lưu.
UPDATE student_profiles
SET selected_subjects = array_remove(selected_subjects, 'NGU_VAN'),
    target_scores = target_scores - 'NGU_VAN';

-- Siết lại schema chỉ cho phép 3 dạng câu trắc nghiệm/điền số.
ALTER TABLE cau_hoi DROP CONSTRAINT IF EXISTS cau_hoi_dinh_dang_cau_check;
ALTER TABLE cau_hoi ADD CONSTRAINT cau_hoi_dinh_dang_cau_check
  CHECK (dinh_dang_cau IN ('nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan'));

ALTER TABLE tieu_chi_ma_tran DROP CONSTRAINT IF EXISTS tieu_chi_ma_tran_dinh_dang_cau_check;
ALTER TABLE tieu_chi_ma_tran ADD CONSTRAINT tieu_chi_ma_tran_dinh_dang_cau_check
  CHECK (dinh_dang_cau IN ('nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan'));

ALTER TABLE tieu_chi_ma_tran DROP CONSTRAINT IF EXISTS tieu_chi_ma_tran_phan_thi_check;
ALTER TABLE tieu_chi_ma_tran ADD CONSTRAINT tieu_chi_ma_tran_phan_thi_check
  CHECK (phan_thi IN ('phan_I', 'phan_II', 'phan_III'));

ALTER TABLE cau_hoi_trong_de DROP CONSTRAINT IF EXISTS cau_hoi_trong_de_phan_thi_check;
ALTER TABLE cau_hoi_trong_de ADD CONSTRAINT cau_hoi_trong_de_phan_thi_check
  CHECK (phan_thi IN ('phan_I', 'phan_II', 'phan_III'));

ALTER TABLE bai_luyen_tap DROP CONSTRAINT IF EXISTS bai_luyen_tap_dinh_dang_cau_check;
ALTER TABLE bai_luyen_tap ADD CONSTRAINT bai_luyen_tap_dinh_dang_cau_check
  CHECK (dinh_dang_cau IN ('nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan', 'hon_hop'));

COMMIT;
