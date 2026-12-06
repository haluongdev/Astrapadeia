-- ============================================================================
-- 018_grants — Cấp quyền cho application role (scholyx_user)
-- ============================================================================
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scholyx_user') THEN
    RAISE EXCEPTION 'Database role scholyx_user not found; stop to avoid unsafe grants';
  END IF;
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO scholyx_user', current_database());
END $$;

GRANT USAGE ON SCHEMA public TO scholyx_user;

-- Đọc/ghi cho các bảng nghiệp vụ đã chuẩn hóa.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  khoa_on_luyen, mon_hoc, chu_de, dang_ky_khoa_hoc,
  bai_giang, tien_do_bai_giang,
  ngan_hang_cau_hoi, cau_hoi,
  khuon_mau_de, tieu_chi_ma_tran, de_thi,
  cau_hoi_trong_de, bai_luyen_tap, bai_luyen_tap_cau_hoi,
  bai_lam, cau_tra_loi, so_cau_sai, lich_su_cham_lai,
  ho_so_hoc_tap, muc_tieu_mon_hoc,
  lo_trinh_hoc_tap, chang_hoc_tap, nhiem_vu_hoc_tap, tien_do_chu_de,
  phien_hoi_thoai, tin_nhan_ai, han_muc_ai_ngay,
  tai_lieu_tri_thuc, tai_lieu_tri_thuc_doan,
  hoat_dong_hoc_tap, thong_bao, phan_hoi,
  goi_pre, quyen_loi_cap, dang_ky_pre, giao_dich, payment_webhook_events
TO scholyx_user;

-- Bảng hệ thống đã grant từ trước; nhắc lại để idempotent.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  accounts, roles, account_roles, permissions, role_permissions,
  one_time_codes, sessions, student_profiles, deletion_requests,
  admin_account_links, system_settings,
  cms_documents
TO scholyx_user;

-- audit_logs: chỉ ghi/đọc, không xoá (NFR-AUD-01).
GRANT SELECT, INSERT ON TABLE audit_logs TO scholyx_user;

-- Các bảng dùng bigserial cần quyền trên sequence tương ứng.
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO scholyx_user;

-- View chỉ đọc.
GRANT SELECT ON TABLE
  tai_khoan, vai_tro, de_thi_day_du, vip_hien_hanh, tien_do_hoc_tap_tong_hop
TO scholyx_user;

-- Bảng thêm sau này cũng tự động có quyền.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO scholyx_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO scholyx_user;

COMMIT;
