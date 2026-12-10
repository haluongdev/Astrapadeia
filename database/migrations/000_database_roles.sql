-- ============================================================================
-- 000_database_roles.sql — Khởi tạo role ứng dụng `scholyx_user` (Idempotent)
-- Giải quyết Nhóm 2 (P1): Đảm bảo role `scholyx_user` luôn tồn tại trước khi
-- các migration 001..018 thực thi và cấp quyền (GRANT).
--
-- MÔ HÌNH TÀI KHOẢN DATABASE:
--   1. Migration owner (postgres / db owner): Tạo bảng, thay đổi schema, chạy migration
--   2. scholyx_user (Runtime application role): Tài khoản Backend sử dụng trong
--      DATABASE_URL. Chỉ có quyền CONNECT, USAGE schema public và DML (SELECT,
--      INSERT, UPDATE, DELETE) trên các bảng nghiệp vụ + USAGE, SELECT sequences.
--      KHÔNG có quyền SUPERUSER, CREATEDB, CREATEROLE hay DDL.
--
-- Lưu ý bảo mật: Mật khẩu của `scholyx_user` được thiết lập qua quản trị viên
-- hoặc biến môi trường (`ALTER ROLE scholyx_user WITH PASSWORD '...';`),
-- tuyệt đối không ghi cứng mật khẩu thật trong file SQL.
-- ============================================================================
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname = 'scholyx_user'
  ) THEN
    CREATE ROLE scholyx_user WITH
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION;
  END IF;
END $$;

-- Cấp quyền kết nối vào database hiện tại và sử dụng schema public
DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO scholyx_user', current_database());
END $$;

GRANT USAGE ON SCHEMA public TO scholyx_user;

-- Thiết lập quyền mặc định cho các bảng và sequence được tạo sau bước này
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO scholyx_user;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO scholyx_user;

COMMIT;
