-- ============================================================================
-- SCHOLYX — CƠ SỞ DỮ LIỆU 7 MÔN THPT (ĐÃ TÁI CẤU TRÚC & HỢP NHẤT BẢNG)
-- Chạy một lần: psql -d scholyx -v ON_ERROR_STOP=1 -f database/scholyx_database.sql
-- ============================================================================
\set ON_ERROR_STOP on

-- ===== SOURCE: database/migrations/000_database_roles.sql =====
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

-- ===== SOURCE: database/migrations/001_auth.sql =====
-- ============================================================================
-- 001_auth — Xác thực, tài khoản, RBAC, phiên
-- Phân hệ 1 trong "Cơ sở dữ liệu.pdf" (bảng vai_tro, tai_khoan).
--
-- GHI CHÚ THIẾT KẾ (khác tài liệu, có lý do):
--  * Bảng `accounts` là hiện thực của `tai_khoan`; `roles`/`permissions` là hiện
--    thực chuẩn hoá của `vai_tro.quyen_mac_dinh` (mảng json -> bảng n-n).
--    View tương thích `tai_khoan` / `vai_tro` được tạo trong 019_views.sql để
--    mọi truy vấn theo tài liệu vẫn chạy được.
--  * Khoá chính dùng uuid thay cho varchar(50) để tránh trùng lặp định danh và
--    chống lộ thứ tự bản ghi; các bảng nghiệp vụ mới vẫn giữ tên cột `ma_*`.
--  * ĐÃ BỎ `failed_logins`, `locked_until`: chức năng "khoá sau 5 lần nhập sai"
--    bị loại bỏ theo yêu cầu. Trạng thái `locked` vẫn tồn tại nhưng chỉ do QTV
--    chủ động khoá (BR-ACC-03), kèm lý do ở `lock_reason`.
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text UNIQUE,
  phone text UNIQUE,
  grade smallint CHECK (grade IN (10, 11, 12)),
  password_hash text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'locked', 'disabled', 'anonymized')),
  -- Lý do khoá do QTV nhập; NULL khi tài khoản không bị khoá.
  lock_reason text,
  consent_terms_version text NOT NULL,
  consent_privacy_version text NOT NULL,
  consent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz,
  anonymized_at timestamptz,
  CHECK (email IS NOT NULL OR phone IS NOT NULL),
  CHECK (status <> 'locked' OR lock_reason IS NOT NULL)
);

-- BR-ACC-01: email không phân biệt hoa/thường.
CREATE UNIQUE INDEX IF NOT EXISTS accounts_email_lower_uidx ON accounts (LOWER(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS roles (
  id text PRIMARY KEY,
  is_system boolean NOT NULL DEFAULT false,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO roles(id, is_system, description) VALUES
  ('student', true, 'Học sinh'),
  ('qtnd',    true, 'Quản trị nội dung'),
  ('qtv',     true, 'Quản trị viên hệ thống')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS account_roles (
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  role_id text NOT NULL REFERENCES roles(id),
  assigned_by uuid REFERENCES accounts(id),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, role_id)
);
CREATE INDEX IF NOT EXISTS account_roles_role_idx ON account_roles(role_id);

CREATE TABLE IF NOT EXISTS permissions (
  id text PRIMARY KEY,
  description text NOT NULL DEFAULT '',
  module text NOT NULL DEFAULT 'OTHER',
  action text NOT NULL DEFAULT 'access'
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id text NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id text NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

-- BR-ACC-04: OTP 10 phút, dùng một lần, sai quá 5 lần thì vô hiệu.
CREATE TABLE IF NOT EXISTS one_time_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('activate', 'reset')),
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS one_time_codes_lookup ON one_time_codes (account_id, purpose, created_at DESC);
CREATE INDEX IF NOT EXISTS one_time_codes_token_idx ON one_time_codes (token_hash);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  token_hash text UNIQUE NOT NULL,
  user_agent text,
  ip_address inet,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_account_idx ON sessions (account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS student_profiles (
  account_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  school text,
  province text,
  avatar_url text,
  class_name text,
  selected_subjects text[] NOT NULL DEFAULT '{}',
  target_scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  target_exam_date date,
  ai_personalization boolean NOT NULL DEFAULT false
);

-- Idempotent upgrade for databases created before class_name was added.
ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS class_name text;

-- BR-ACC-03 / BR-DATA-02: quy trình xoá & ẩn danh.
CREATE TABLE IF NOT EXISTS deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_review', 'done', 'rejected')),
  reason text,
  handled_by uuid REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id bigserial PRIMARY KEY,
  actor_id uuid REFERENCES accounts(id),
  action text NOT NULL,
  target_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_created_idx ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_actor_idx ON audit_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_action_idx ON audit_logs (action);

-- Cập nhật updated_at tự động cho accounts.
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS accounts_touch_updated_at ON accounts;
CREATE TRIGGER accounts_touch_updated_at BEFORE UPDATE ON accounts
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ============================================================================
-- NÂNG CẤP BẢNG CŨ (idempotent, cho DB đã tồn tại)
-- ============================================================================
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS lock_reason text;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS anonymized_at timestamptz;
ALTER TABLE roles ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
ALTER TABLE roles ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE account_roles ADD COLUMN IF NOT EXISTS assigned_by uuid;
ALTER TABLE account_roles ADD COLUMN IF NOT EXISTS assigned_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE permissions ADD COLUMN IF NOT EXISTS module text NOT NULL DEFAULT 'OTHER';
ALTER TABLE permissions ADD COLUMN IF NOT EXISTS action text NOT NULL DEFAULT 'access';
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS user_agent text;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS ip_address inet;
ALTER TABLE deletion_requests ADD COLUMN IF NOT EXISTS reason text;
ALTER TABLE deletion_requests ADD COLUMN IF NOT EXISTS handled_by uuid;

-- Gỡ bỏ hoàn toàn cơ chế đếm/khoá sau N lần nhập sai (yêu cầu thay đổi).
ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_status_check;
UPDATE accounts SET status = 'active', lock_reason = 'constrained_legacy' WHERE status = 'locked' AND lock_reason IS NULL;
UPDATE accounts SET lock_reason = NULL WHERE status <> 'locked';
ALTER TABLE accounts ADD CONSTRAINT accounts_status_check
  CHECK (status IN ('pending', 'active', 'locked', 'disabled', 'anonymized'));
ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_locked_reason_check;
ALTER TABLE accounts ADD CONSTRAINT accounts_locked_reason_check
  CHECK (status <> 'locked' OR lock_reason IS NOT NULL);
ALTER TABLE accounts DROP COLUMN IF EXISTS failed_logins;
ALTER TABLE accounts DROP COLUMN IF EXISTS locked_until;

-- ===== SOURCE: database/migrations/006_admin_invites.sql =====
CREATE TABLE IF NOT EXISTS admin_account_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('invite','reset')),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_by uuid NOT NULL REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_account_links_lookup ON admin_account_links(account_id, purpose, created_at DESC);

-- ===== SOURCE: database/migrations/007_rbac_appendix_a.sql =====
-- Scholyx RBAC: Appendix A baseline, 27 permissions
BEGIN;
ALTER TABLE roles ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
ALTER TABLE permissions ADD COLUMN IF NOT EXISTS module text NOT NULL DEFAULT 'OTHER';
ALTER TABLE permissions ADD COLUMN IF NOT EXISTS action text NOT NULL DEFAULT 'access';
-- Existing system roles are retained; permissions are seeded idempotently.
INSERT INTO permissions(id,description,module,action) VALUES ('public.view','Xem nội dung công khai','PUBLIC','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('public.try','Làm thử câu hỏi công khai','PUBLIC','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('content.published.view','Xem nội dung đã xuất bản','CONTENT','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('auth.access','Đăng ký, đăng nhập, khôi phục mật khẩu','AUTH','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('profile.self','Hồ sơ cá nhân, đổi mật khẩu, yêu cầu xóa','PROFILE','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('study.practice','Luyện tập, thi thử, xem kết quả cá nhân','STUDY','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('study.review','Ôn tập tổng hợp','STUDY','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('study.progress','Tiến độ và lộ trình cá nhân hóa','STUDY','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('ai.self','Trợ lý AI, lịch sử hội thoại cá nhân','AI','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('feedback.send','Nhận thông báo, gửi phản hồi','FEEDBACK','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('feedback.manage','Xử lý phản hồi/báo lỗi nội dung','FEEDBACK','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('cms.lessons','Quản lý môn, chủ đề, bài học','CMS','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('cms.questions','Quản lý câu hỏi, cấu trúc đề, đề thi','CMS','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('cms.grading','Chấm tự luận, chấm lại điểm','CMS','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('cms.rag','Quản lý tài liệu RAG','CMS','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('cms.rules','Cấu hình quy chế đề thi','CMS','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('cms.reports','Báo cáo chất lượng nội dung','CMS','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('admin.accounts','Quản lý tài khoản','ADMIN','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('rbac.manage','Quản lý vai trò và quyền','RBAC','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('system.stats','Xem thống kê hệ thống','SYSTEM','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('system.config','Cấu hình tham số hệ thống','SYSTEM','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('system.audit','Xem audit log','SYSTEM','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('system.deletions','Xử lý yêu cầu xóa dữ liệu cá nhân','SYSTEM','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('vip.self','Xem/mua/gia hạn VIP, giao dịch cá nhân','VIP','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('vip.plans','Quản lý gói, quyền lợi, mã giảm giá','VIP','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('vip.transactions','Đối soát, hoàn tiền, cấp/thu hồi VIP','VIP','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO permissions(id,description,module,action) VALUES ('vip.revenue','Báo cáo doanh thu','VIP','access') ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description,module=EXCLUDED.module,action=EXCLUDED.action;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('student','public.view') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('student','public.try') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('student','content.published.view') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('student','auth.access') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('student','profile.self') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('student','study.practice') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('student','study.review') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('student','study.progress') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('student','ai.self') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('student','feedback.send') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('student','vip.self') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtnd','public.view') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtnd','content.published.view') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtnd','auth.access') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtnd','profile.self') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtnd','feedback.send') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtnd','feedback.manage') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtnd','cms.lessons') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtnd','cms.questions') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtnd','cms.grading') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtnd','cms.rag') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtnd','cms.rules') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtnd','cms.reports') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtv','public.view') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtv','auth.access') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtv','profile.self') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtv','admin.accounts') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtv','rbac.manage') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtv','system.stats') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtv','system.config') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtv','system.audit') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtv','system.deletions') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtv','vip.plans') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtv','vip.transactions') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) VALUES ('qtv','vip.revenue') ON CONFLICT DO NOTHING;
COMMIT;

-- ===== SOURCE: database/migrations/008_sys_vip_foundation.sql =====
-- ============================================================================
-- 008_sys_vip_foundation — Cấu hình hệ thống & Khởi tạo bảng Gói PRE/VIP & Giao dịch thống nhất
-- ============================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES accounts(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO system_settings(key,value) VALUES
  ('registration_enabled','true'::jsonb),
  ('minimum_password_length','8'::jsonb),
  ('ai_enabled','true'::jsonb),
  ('vip_sales_enabled','false'::jsonb),
  ('session_idle_minutes','30'::jsonb)
ON CONFLICT DO NOTHING;

DELETE FROM system_settings WHERE key = 'failed_login_threshold';

COMMIT;

-- ===== SOURCE: database/migrations/009_pre_management.sql =====
-- ============================================================================
-- 009_pre_management — Đã loại bỏ các bảng không còn sử dụng:
--   - vip_promo_codes
--   - vip_manual_grants (index phụ thuộc)
-- Giữ lại file migration rỗng (no-op) để duy trì thứ tự đánh số 000..018.
-- ============================================================================
BEGIN;
COMMIT;

-- ===== SOURCE: database/migrations/010_pre_demo_payment.sql =====
-- ============================================================================
-- 010_pre_demo_payment — Đã hợp nhất vào bảng `giao_dich` thống nhất (015_billing_domain.sql).
-- Giữ lại file migration no-op để duy trì thứ tự đánh số.
-- ============================================================================
BEGIN;
COMMIT;

-- ===== SOURCE: database/migrations/011_pre_demo_bridge.sql =====
-- ============================================================================
-- 011_pre_demo_bridge — Đã hợp nhất vào bảng `giao_dich` thống nhất (015_billing_domain.sql).
-- Giữ lại file migration no-op để duy trì thứ tự đánh số.
-- ============================================================================
BEGIN;
COMMIT;

-- ===== SOURCE: database/migrations/012_cms_content.sql =====
-- QTND CMS records. Apply as database owner/postgres in scholyx.
BEGIN;
CREATE TABLE IF NOT EXISTS public.cms_documents (
  kind text NOT NULL CHECK (kind IN ('lessons','questions','exams','rag')),
  content_id text NOT NULL CHECK (length(content_id) BETWEEN 1 AND 120),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object'),
  updated_by uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(kind,content_id)
);
CREATE INDEX IF NOT EXISTS cms_documents_updated_idx ON public.cms_documents(updated_at DESC);
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='scholyx_user') THEN
   GRANT USAGE ON SCHEMA public TO scholyx_user;
   GRANT SELECT,INSERT,UPDATE,DELETE ON public.cms_documents TO scholyx_user;
 ELSE
   RAISE EXCEPTION 'Database role scholyx_user not found; stop to avoid unsafe grants';
 END IF;
END $$;
COMMIT;

-- ===== SOURCE: database/migrations/013_content_domain.sql =====
-- ============================================================================
-- 013_content_domain — Phân hệ 2, 3, 4, 5 của "Cơ sở dữ liệu.pdf"
--   khoa_on_luyen · mon_hoc · chu_de · dang_ky_khoa_hoc
--   bai_giang · tien_do_bai_giang
--   ngan_hang_cau_hoi · cau_hoi
--   de_thi · cau_hoi_trong_de · bai_luyen_tap · bai_lam · cau_tra_loi
--
-- Mọi bảng/ cột dùng đúng tên trong từ điển dữ liệu. Các cột THÊM MỚI (so với
-- tài liệu) được đánh dấu "-- +" kèm mã yêu cầu SRS đã tham chiếu.
-- ============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- Phân hệ 2 — Khung môn học và Khóa ôn luyện
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS khoa_on_luyen (
  ma_khoa       text PRIMARY KEY,
  ten_khoa      text NOT NULL,
  -- + Class diagram (KhoaOnLuyen.khoiLop / trangThai) — FR-CMS-01
  khoi_lop      smallint CHECK (khoi_lop IN (10, 11, 12)),
  trang_thai    text NOT NULL DEFAULT 'draft' CHECK (trang_thai IN ('draft', 'published', 'archived')),
  mo_ta         text,
  thu_tu        integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mon_hoc (
  ma_mon        text PRIMARY KEY,
  ma_khoa       text REFERENCES khoa_on_luyen(ma_khoa) ON DELETE SET NULL,
  ten_mon       text NOT NULL,
  thu_tu        integer NOT NULL DEFAULT 0,
  -- + BR-UNI-02 / BR-SCORE-03: trọng số & thang điểm mặc định theo môn
  he_so_diem    numeric(4,2) NOT NULL DEFAULT 1.00 CHECK (he_so_diem > 0),
  la_mon_bat_buoc boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mon_hoc_khoa_idx ON mon_hoc (ma_khoa, thu_tu);

CREATE TABLE IF NOT EXISTS chu_de (
  ma_chu_de     text PRIMARY KEY,
  ma_mon        text NOT NULL REFERENCES mon_hoc(ma_mon) ON DELETE CASCADE,
  ten_chu_de    text NOT NULL,
  la_trong_tam  boolean NOT NULL DEFAULT false,
  -- + FR-CMS-01: thứ tự hiển thị, ẩn/hiện, chương cha
  ma_chu_de_cha text REFERENCES chu_de(ma_chu_de) ON DELETE SET NULL,
  khoi_lop      smallint CHECK (khoi_lop IN (10, 11, 12)),
  thu_tu        integer NOT NULL DEFAULT 0,
  trang_thai    text NOT NULL DEFAULT 'published' CHECK (trang_thai IN ('draft', 'published', 'archived')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chu_de_mon_idx ON chu_de (ma_mon, thu_tu);
CREATE INDEX IF NOT EXISTS chu_de_trong_tam_idx ON chu_de (ma_mon) WHERE la_trong_tam;

CREATE TABLE IF NOT EXISTS dang_ky_khoa_hoc (
  ma_dang_ky    text PRIMARY KEY,
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ma_khoa       text NOT NULL REFERENCES khoa_on_luyen(ma_khoa) ON DELETE CASCADE,
  ngay_dang_ky  timestamptz NOT NULL DEFAULT now(),
  trang_thai    text NOT NULL DEFAULT 'active' CHECK (trang_thai IN ('active', 'expired', 'cancelled')),
  -- + hạn dùng khóa; NULL = không giới hạn
  ngay_het_han  timestamptz,
  -- Một học sinh không đăng ký trùng cùng một khóa khi đang active.
  UNIQUE (ma_tai_khoan, ma_khoa, ngay_dang_ky)
);
CREATE INDEX IF NOT EXISTS dang_ky_khoa_hoc_account_idx ON dang_ky_khoa_hoc (ma_tai_khoan, trang_thai);
CREATE UNIQUE INDEX IF NOT EXISTS dang_ky_khoa_hoc_active_uidx
  ON dang_ky_khoa_hoc (ma_tai_khoan, ma_khoa) WHERE trang_thai = 'active';

-- ---------------------------------------------------------------------------
-- Phân hệ 3 — Bài giảng và Tiến độ
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bai_giang (
  ma_bai_giang  text PRIMARY KEY,
  ma_chu_de     text NOT NULL REFERENCES chu_de(ma_chu_de) ON DELETE CASCADE,
  tieu_de       text NOT NULL,
  noi_dung      text NOT NULL DEFAULT '',
  -- + Class diagram (BaiGiang.trangThai / mucTruyCap) — FR-CMS-02, FR-CMS-03, BR-CONT-01
  trang_thai    text NOT NULL DEFAULT 'draft' CHECK (trang_thai IN ('draft', 'published', 'archived')),
  muc_truy_cap  text NOT NULL DEFAULT 'free' CHECK (muc_truy_cap IN ('public', 'free', 'vip')),
  -- + FR-CONT-04: tài nguyên đính kèm (ảnh, video, tệp) dạng mảng json
  tep_dinh_kem  jsonb NOT NULL DEFAULT '[]'::jsonb,
  thoi_luong_phut integer CHECK (thoi_luong_phut IS NULL OR thoi_luong_phut >= 0),
  thu_tu        integer NOT NULL DEFAULT 0,
  phien_ban     integer NOT NULL DEFAULT 1,
  created_by    uuid REFERENCES accounts(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bai_giang_chu_de_idx ON bai_giang (ma_chu_de, thu_tu);
CREATE INDEX IF NOT EXISTS bai_giang_published_idx ON bai_giang (trang_thai, muc_truy_cap);
-- FR-CONT-05: tìm kiếm tiếng Việt không dấu / gần đúng
CREATE INDEX IF NOT EXISTS bai_giang_tieu_de_trgm ON bai_giang USING gin (tieu_de gin_trgm_ops);

CREATE TABLE IF NOT EXISTS tien_do_bai_giang (
  ma_tien_do    text PRIMARY KEY,
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ma_bai_giang  text NOT NULL REFERENCES bai_giang(ma_bai_giang) ON DELETE CASCADE,
  da_hoan_thanh boolean NOT NULL DEFAULT false,
  lan_hoc_cuoi  timestamptz NOT NULL DEFAULT now(),
  -- + FR-CONT-07 / FR-CONT-08: yêu thích, ghi chú, tiến độ đọc
  la_yeu_thich  boolean NOT NULL DEFAULT false,
  ghi_chu       text,
  tien_do_doc   smallint NOT NULL DEFAULT 0 CHECK (tien_do_doc BETWEEN 0 AND 100),
  so_lan_hoc    integer NOT NULL DEFAULT 0 CHECK (so_lan_hoc >= 0),
  UNIQUE (ma_tai_khoan, ma_bai_giang)
);
CREATE INDEX IF NOT EXISTS tien_do_bai_giang_account_idx ON tien_do_bai_giang (ma_tai_khoan, lan_hoc_cuoi DESC);

-- ---------------------------------------------------------------------------
-- Phân hệ 4 — Ngân hàng câu hỏi phân cấp
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ngan_hang_cau_hoi (
  ma_ngan_hang  text PRIMARY KEY,
  ten_ngan_hang text NOT NULL,
  -- + FR-CMS-04: ngân hàng gắn môn/chủ đề, mức truy cập, trạng thái
  ma_mon        text REFERENCES mon_hoc(ma_mon) ON DELETE SET NULL,
  ma_chu_de     text REFERENCES chu_de(ma_chu_de) ON DELETE SET NULL,
  muc_truy_cap  text NOT NULL DEFAULT 'free' CHECK (muc_truy_cap IN ('public', 'free', 'vip')),
  trang_thai    text NOT NULL DEFAULT 'active' CHECK (trang_thai IN ('active', 'archived')),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cau_hoi (
  ma_cau_hoi        text PRIMARY KEY,
  ma_ngan_hang      text REFERENCES ngan_hang_cau_hoi(ma_ngan_hang) ON DELETE SET NULL,
  ma_chu_de         text NOT NULL REFERENCES chu_de(ma_chu_de) ON DELETE RESTRICT,
  noi_dung          text NOT NULL,
  dinh_dang_cau     text NOT NULL CHECK (dinh_dang_cau IN ('nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan')),
  muc_do            text NOT NULL CHECK (muc_do IN ('biet', 'hieu', 'van_dung')),
  du_lieu_cau_hoi   jsonb NOT NULL DEFAULT '{}'::jsonb,
  dap_an_dung       jsonb NOT NULL DEFAULT '{}'::jsonb,
  loi_giai          text,
  da_duyet          boolean NOT NULL DEFAULT false,
  -- + Class diagram (CauHoi.phienBan / taoPhienBanMoi) — BR-CONT-04
  phien_ban         integer NOT NULL DEFAULT 1 CHECK (phien_ban >= 1),
  ma_cau_hoi_goc    text REFERENCES cau_hoi(ma_cau_hoi) ON DELETE SET NULL,
  -- + BR-CONT-03: sai số cho phép với đáp án số của câu trả lời ngắn
  sai_so_cho_phep   numeric(10,6) CHECK (sai_so_cho_phep IS NULL OR sai_so_cho_phep >= 0),
  -- + FR-CMS-14: hướng dẫn chấm cho câu tự luận
  huong_dan_cham    text,
  -- + FR-CMS-04: thẻ phân loại; FR-CMS-03: mức truy cập
  the               text[] NOT NULL DEFAULT '{}',
  muc_truy_cap      text NOT NULL DEFAULT 'free' CHECK (muc_truy_cap IN ('public', 'free', 'vip')),
  -- BR-CONT-01 / FR-CMS-06: Nháp → Đã xuất bản → Lưu trữ
  trang_thai        text NOT NULL DEFAULT 'draft' CHECK (trang_thai IN ('draft', 'published', 'archived')),
  created_by        uuid REFERENCES accounts(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  -- BR-CONT-02: câu đã duyệt phải có đáp án và chủ đề & lời giải/hướng dẫn chấm.
  CONSTRAINT cau_hoi_publish_needs_answer CHECK (
    trang_thai <> 'published'
    OR (dap_an_dung <> '{}'::jsonb AND loi_giai IS NOT NULL)
  ),
  -- BR-CONT-03: nhiều lựa chọn phải đúng 4 phương án.
  CONSTRAINT cau_hoi_mcq_four_options CHECK (
    dinh_dang_cau <> 'nhieu_lua_chon'
    OR jsonb_typeof(du_lieu_cau_hoi -> 'phuong_an') IS DISTINCT FROM 'array'
    OR jsonb_array_length(du_lieu_cau_hoi -> 'phuong_an') = 4
  )
);
CREATE INDEX IF NOT EXISTS cau_hoi_chu_de_idx ON cau_hoi (ma_chu_de, muc_do, dinh_dang_cau);
CREATE INDEX IF NOT EXISTS cau_hoi_published_idx ON cau_hoi (trang_thai, da_duyet) WHERE trang_thai = 'published';
CREATE INDEX IF NOT EXISTS cau_hoi_the_idx ON cau_hoi USING gin (the);
CREATE INDEX IF NOT EXISTS cau_hoi_goc_idx ON cau_hoi (ma_cau_hoi_goc);

-- ---------------------------------------------------------------------------
-- Phân hệ 5 — Đề thi, Đánh giá đầu vào và Bài làm
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS khuon_mau_de (
  ma_khuon      text PRIMARY KEY,
  ten_khuon     text NOT NULL,
  muc_dich      text NOT NULL DEFAULT '',
  -- + Class diagram KhuonMauDe: thuộc tính khung đề — FR-CMS-09/10
  ma_mon        text REFERENCES mon_hoc(ma_mon) ON DELETE SET NULL,
  loai_de       text CHECK (loai_de IN ('kiem_tra_dau_vao', 'luyen_de', 'thi_thu', 'chuyen_de')),
  thoi_luong_phut integer CHECK (thoi_luong_phut IS NULL OR thoi_luong_phut > 0),
  thang_diem    numeric(4,2) NOT NULL DEFAULT 10.00 CHECK (thang_diem > 0),
  nguong_dat    numeric(4,2) NOT NULL DEFAULT 5.00 CHECK (nguong_dat >= 0),
  khong_lap_cau boolean NOT NULL DEFAULT true,
  trang_thai    text NOT NULL DEFAULT 'active' CHECK (trang_thai IN ('active', 'archived')),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tieu_chi_ma_tran (
  id            bigserial PRIMARY KEY,
  ma_khuon      text NOT NULL REFERENCES khuon_mau_de(ma_khuon) ON DELETE CASCADE,
  dinh_dang_cau text NOT NULL CHECK (dinh_dang_cau IN ('nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan')),
  muc_do        text NOT NULL CHECK (muc_do IN ('biet', 'hieu', 'van_dung')),
  so_cau        integer NOT NULL CHECK (so_cau >= 0),
  -- + Class diagram TieuChiMaTran.diemMoiCau + maMon/maChuDe — FR-CMS-09/10
  diem_moi_cau  numeric(4,2) CHECK (diem_moi_cau IS NULL OR diem_moi_cau >= 0),
  ma_mon        text REFERENCES mon_hoc(ma_mon) ON DELETE SET NULL,
  ma_chu_de     text REFERENCES chu_de(ma_chu_de) ON DELETE SET NULL,
  phan_thi      text CHECK (phan_thi IN ('phan_I', 'phan_II', 'phan_III'))
);
-- Ghi chú: KHÔNG dùng UNIQUE(...) ở đây vì ma_chu_de là nullable — trong SQL,
-- NULL không bao giờ "bằng" NULL nên ON CONFLICT sẽ không bao giờ kích hoạt và
-- seed chạy lại sẽ nhân đôi dữ liệu. Dùng UNIQUE NULLS NOT DISTINCT (PG 15+).
DROP INDEX IF EXISTS tieu_chi_ma_tran_dedup_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS tieu_chi_ma_tran_dedup_uidx
  ON tieu_chi_ma_tran (ma_khuon, dinh_dang_cau, muc_do, phan_thi, ma_chu_de)
  NULLS NOT DISTINCT;
CREATE INDEX IF NOT EXISTS tieu_chi_ma_tran_khuon_idx ON tieu_chi_ma_tran (ma_khuon);

CREATE TABLE IF NOT EXISTS de_thi (
  ma_de             text PRIMARY KEY,
  ma_mon            text NOT NULL REFERENCES mon_hoc(ma_mon) ON DELETE RESTRICT,
  tieu_de           text NOT NULL,
  loai_de           text NOT NULL CHECK (loai_de IN ('kiem_tra_dau_vao', 'luyen_de', 'thi_thu', 'chuyen_de')),
  thoi_gian_phut    integer NOT NULL DEFAULT 50 CHECK (thoi_gian_phut > 0),
  trang_thai        text NOT NULL DEFAULT 'draft' CHECK (trang_thai IN ('draft', 'published', 'archived')),
  -- + Class diagram DeThi (thangDiem, nguongDat, phienBan) — BR-SCORE-01/02
  ten_de            text,
  thang_diem        numeric(4,2) NOT NULL DEFAULT 10.00 CHECK (thang_diem > 0),
  nguong_dat        numeric(4,2) NOT NULL DEFAULT 5.00 CHECK (nguong_dat >= 0),
  phien_ban         integer NOT NULL DEFAULT 1 CHECK (phien_ban >= 1),
  -- + FR-CMS-12: thuộc tính đề
  nam               smallint,
  so_lan_lam_toi_da integer CHECK (so_lan_lam_toi_da IS NULL OR so_lan_lam_toi_da > 0),
  mo_luc            timestamptz,
  dong_luc          timestamptz,
  xao_tron_cau      boolean NOT NULL DEFAULT false,
  xao_tron_phuong_an boolean NOT NULL DEFAULT false,
  hien_dap_an       text NOT NULL DEFAULT 'sau_khi_nop' CHECK (hien_dap_an IN ('sau_khi_nop', 'sau_khi_dong', 'khong_hien')),
  muc_truy_cap      text NOT NULL DEFAULT 'free' CHECK (muc_truy_cap IN ('public', 'free', 'vip')),
  ma_khuon          text REFERENCES khuon_mau_de(ma_khuon) ON DELETE SET NULL,
  ma_khoa           text REFERENCES khoa_on_luyen(ma_khoa) ON DELETE SET NULL,
  quy_tac_cham_diem jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by        uuid REFERENCES accounts(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT de_thi_window CHECK (mo_luc IS NULL OR dong_luc IS NULL OR dong_luc > mo_luc)
);
CREATE INDEX IF NOT EXISTS de_thi_mon_loai_idx ON de_thi (ma_mon, loai_de, trang_thai);
CREATE INDEX IF NOT EXISTS de_thi_dau_vao_idx ON de_thi (loai_de) WHERE loai_de = 'kiem_tra_dau_vao';

CREATE TABLE IF NOT EXISTS cau_hoi_trong_de (
  id             bigserial PRIMARY KEY,
  ma_de          text NOT NULL REFERENCES de_thi(ma_de) ON DELETE CASCADE,
  ma_cau_hoi     text NOT NULL REFERENCES cau_hoi(ma_cau_hoi) ON DELETE RESTRICT,
  phan_thi       text NOT NULL CHECK (phan_thi IN ('phan_I', 'phan_II', 'phan_III')),
  thu_tu         integer NOT NULL,
  diem_toi_da    numeric(4,2) NOT NULL CHECK (diem_toi_da >= 0),
  -- + Class diagram CauHoiTrongDe.phienBanCauHoi — BR-EXAM-02 (chốt đề tại thời điểm bắt đầu)
  phien_ban_cau_hoi integer NOT NULL DEFAULT 1,
  UNIQUE (ma_de, ma_cau_hoi),
  UNIQUE (ma_de, thu_tu)
);
CREATE INDEX IF NOT EXISTS cau_hoi_trong_de_de_idx ON cau_hoi_trong_de (ma_de, phan_thi, thu_tu);

CREATE TABLE IF NOT EXISTS bai_luyen_tap (
  ma_bai        text PRIMARY KEY,
  ma_chu_de     text NOT NULL REFERENCES chu_de(ma_chu_de) ON DELETE CASCADE,
  ten_bai       text NOT NULL,
  so_cau        integer NOT NULL DEFAULT 0 CHECK (so_cau >= 0),
  -- + Class diagram BaiLuyenTap.mucDo — FR-PRAC-01
  muc_do        text CHECK (muc_do IN ('biet', 'hieu', 'van_dung', 'hon_hop')),
  dinh_dang_cau text CHECK (dinh_dang_cau IN ('nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan', 'hon_hop')),
  ma_mon        text REFERENCES mon_hoc(ma_mon) ON DELETE SET NULL,
  che_do_hoc    boolean NOT NULL DEFAULT false,
  muc_truy_cap  text NOT NULL DEFAULT 'free' CHECK (muc_truy_cap IN ('public', 'free', 'vip')),
  trang_thai    text NOT NULL DEFAULT 'published' CHECK (trang_thai IN ('draft', 'published', 'archived')),
  created_by    uuid REFERENCES accounts(id),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bai_luyen_tap_chu_de_idx ON bai_luyen_tap (ma_chu_de, trang_thai);

-- + Bảng lưu bộ câu hỏi của bài luyện tập mẫu (`ma_bai`) hoặc bộ câu hỏi đã random cho từng lượt làm bài (`ma_bai_lam`).
CREATE TABLE IF NOT EXISTS bai_lam (
  ma_bai_lam         text PRIMARY KEY,
  ma_tai_khoan       uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ma_de              text REFERENCES de_thi(ma_de) ON DELETE SET NULL,
  ma_bai_luyen_tap   text REFERENCES bai_luyen_tap(ma_bai) ON DELETE SET NULL,
  thoi_gian_bat_dau  timestamptz NOT NULL DEFAULT now(),
  thoi_gian_nop      timestamptz,
  tong_diem          numeric(4,2),
  trang_thai         text NOT NULL DEFAULT 'dang_lam' CHECK (trang_thai IN ('dang_lam', 'da_nop', 'cho_cham', 'da_cham')),
  han_nop_luc        timestamptz,
  diem_theo_chu_de   jsonb NOT NULL DEFAULT '{}'::jsonb,
  diem_tam_tinh      numeric(4,2),
  so_cau_dung        integer NOT NULL DEFAULT 0 CHECK (so_cau_dung >= 0),
  so_cau_sai         integer NOT NULL DEFAULT 0 CHECK (so_cau_sai >= 0),
  so_cau_bo_trong    integer NOT NULL DEFAULT 0 CHECK (so_cau_bo_trong >= 0),
  thoi_gian_lam_giay integer CHECK (thoi_gian_lam_giay IS NULL OR thoi_gian_lam_giay >= 0),
  phien_ban_de       integer NOT NULL DEFAULT 1,
  la_lam_thu         boolean NOT NULL DEFAULT false,
  che_do             text NOT NULL DEFAULT 'luyen_tap' CHECK (che_do IN ('luyen_tap', 'thi_thu', 'kiem_tra_dau_vao', 'lam_thu')),
  tieu_chi_luyen_tap jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT bai_lam_mot_nguon CHECK (ma_de IS NOT NULL OR ma_bai_luyen_tap IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS bai_lam_open_exam_uidx
  ON bai_lam (ma_tai_khoan, ma_de) WHERE trang_thai = 'dang_lam' AND ma_de IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS bai_lam_open_practice_uidx
  ON bai_lam (ma_tai_khoan, ma_bai_luyen_tap) WHERE trang_thai = 'dang_lam' AND ma_bai_luyen_tap IS NOT NULL;
CREATE INDEX IF NOT EXISTS bai_lam_account_idx ON bai_lam (ma_tai_khoan, thoi_gian_bat_dau DESC);
CREATE INDEX IF NOT EXISTS bai_lam_de_idx ON bai_lam (ma_de, tong_diem DESC) WHERE trang_thai IN ('da_nop', 'da_cham');

CREATE TABLE IF NOT EXISTS bai_luyen_tap_cau_hoi (
  id                  bigserial PRIMARY KEY,
  ma_bai              text REFERENCES bai_luyen_tap(ma_bai) ON DELETE CASCADE,
  ma_bai_lam          text REFERENCES bai_lam(ma_bai_lam) ON DELETE CASCADE,
  ma_cau_hoi          text NOT NULL REFERENCES cau_hoi(ma_cau_hoi) ON DELETE CASCADE,
  thu_tu              integer NOT NULL DEFAULT 0,
  diem_toi_da         numeric(4,2) NOT NULL DEFAULT 0.25 CHECK (diem_toi_da >= 0),
  snapshot_cau_hoi    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_attempt_question_uidx
  ON bai_luyen_tap_cau_hoi (ma_bai_lam, ma_cau_hoi)
  WHERE ma_bai_lam IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_attempt_order_uidx
  ON bai_luyen_tap_cau_hoi (ma_bai_lam, thu_tu)
  WHERE ma_bai_lam IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_template_question_uidx
  ON bai_luyen_tap_cau_hoi (ma_bai, ma_cau_hoi)
  WHERE ma_bai IS NOT NULL AND ma_bai_lam IS NULL;
CREATE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_bai_lam_idx
  ON bai_luyen_tap_cau_hoi (ma_bai_lam, thu_tu);
CREATE INDEX IF NOT EXISTS cau_hoi_practice_filter_idx
  ON cau_hoi (ma_chu_de, muc_do, dinh_dang_cau, muc_truy_cap)
  WHERE trang_thai = 'published';

CREATE TABLE IF NOT EXISTS cau_tra_loi (
  ma_cau_tra_loi  bigserial PRIMARY KEY,
  ma_bai_lam      text NOT NULL REFERENCES bai_lam(ma_bai_lam) ON DELETE CASCADE,
  ma_cau_hoi      text NOT NULL REFERENCES cau_hoi(ma_cau_hoi) ON DELETE RESTRICT,
  dap_an_da_luu   jsonb NOT NULL DEFAULT '{}'::jsonb,
  diem_dat        numeric(4,2) NOT NULL DEFAULT 0 CHECK (diem_dat >= 0),
  -- + Class diagram CauTraLoi.thuTuHienThi — FR-EXAM-04 (xáo trộn)
  thu_tu_hien_thi integer,
  -- + BR-SCORE-04: chi tiết đúng/sai từng ý a,b,c,d của câu Đúng/Sai
  dung_sai_tung_y jsonb NOT NULL DEFAULT '{}'::jsonb,
  diem_toi_da     numeric(4,2) NOT NULL DEFAULT 0 CHECK (diem_toi_da >= 0),
  -- + FR-PRAC-04 / FR-PRAC-12: đánh dấu xem lại
  danh_dau_xem_lai boolean NOT NULL DEFAULT false,
  UNIQUE (ma_bai_lam, ma_cau_hoi)
);
CREATE INDEX IF NOT EXISTS cau_tra_loi_bai_lam_idx ON cau_tra_loi (ma_bai_lam);
CREATE INDEX IF NOT EXISTS cau_tra_loi_cau_hoi_idx ON cau_tra_loi (ma_cau_hoi);

-- + Sổ câu sai (FR-PRAC-09) — ngoài từ điển, suy ra từ cau_tra_loi nhưng cần
--   bảng riêng để đánh dấu "đã khắc phục" và giới hạn 50 câu với cấp Miễn phí.
CREATE TABLE IF NOT EXISTS so_cau_sai (
  id            bigserial PRIMARY KEY,
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ma_cau_hoi    text NOT NULL REFERENCES cau_hoi(ma_cau_hoi) ON DELETE CASCADE,
  ma_bai_lam    text REFERENCES bai_lam(ma_bai_lam) ON DELETE SET NULL,
  so_lan_sai    integer NOT NULL DEFAULT 1 CHECK (so_lan_sai > 0),
  da_khac_phuc  boolean NOT NULL DEFAULT false,
  lan_sai_cuoi  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ma_tai_khoan, ma_cau_hoi)
);
CREATE INDEX IF NOT EXISTS so_cau_sai_account_idx ON so_cau_sai (ma_tai_khoan, da_khac_phuc, lan_sai_cuoi DESC);

-- + BR-EXAM-09: nhật ký chấm lại (điểm cũ, điểm mới, lý do, người thực hiện).
CREATE TABLE IF NOT EXISTS lich_su_cham_lai (
  id            bigserial PRIMARY KEY,
  ma_bai_lam    text NOT NULL REFERENCES bai_lam(ma_bai_lam) ON DELETE CASCADE,
  diem_cu       numeric(4,2),
  diem_moi      numeric(4,2),
  ly_do         text NOT NULL,
  nguoi_thuc_hien uuid REFERENCES accounts(id),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lich_su_cham_lai_bai_idx ON lich_su_cham_lai (ma_bai_lam, created_at DESC);

COMMIT;

-- ===== SOURCE: database/migrations/014_adaptive_ai.sql =====
-- ============================================================================
-- 014_adaptive_ai — Phân hệ 6: Học tập cá nhân hóa, AI Adaptive, Trợ lý AI, RAG
--   ho_so_hoc_tap · muc_tieu_mon_hoc · lo_trinh_hoc_tap · chang_hoc_tap
--   nhiem_vu_hoc_tap · tien_do_chu_de · phien_hoi_thoai · tin_nhan_ai
--   tai_lieu_tri_thuc (+ tai_lieu_tri_thuc_doan cho RAG)
--
-- Cột "-- +" = bổ sung so với từ điển, kèm mã yêu cầu SRS.
-- ============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- Hồ sơ, mục tiêu, mức thành thạo
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ho_so_hoc_tap (
  ma_ho_so            text PRIMARY KEY,
  -- Từ điển ghi "FK ho_so_hoc_tap (Unique)" — hiểu là 1-1 với tai_khoan.
  ma_tai_khoan        uuid NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
  ma_bai_lam_dau_vao  text REFERENCES bai_lam(ma_bai_lam) ON DELETE SET NULL,
  lop_dang_hoc        smallint NOT NULL DEFAULT 12 CHECK (lop_dang_hoc IN (10, 11, 12)),
  ngay_thi_muc_tieu   date,
  so_phut_hoc_moi_ngay integer NOT NULL DEFAULT 60 CHECK (so_phut_hoc_moi_ngay > 0),
  -- + Class diagram HoSoHocTap.ngayNghi (Set<Date>) — FR-PERS-06
  ngay_nghi           date[] NOT NULL DEFAULT '{}',
  -- + FR-PRO-08: tắt dùng dữ liệu học tập để cá nhân hóa AI
  cho_phep_ca_nhan_hoa_ai boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS muc_tieu_mon_hoc (
  ma_muc_tieu        text PRIMARY KEY,
  ma_ho_so           text NOT NULL REFERENCES ho_so_hoc_tap(ma_ho_so) ON DELETE CASCADE,
  ma_mon             text NOT NULL REFERENCES mon_hoc(ma_mon) ON DELETE CASCADE,
  diem_muc_tieu      numeric(4,2) NOT NULL CHECK (diem_muc_tieu >= 0 AND diem_muc_tieu <= 10),
  du_thi_tot_nghiep  boolean NOT NULL DEFAULT false,
  muc_uu_tien        smallint NOT NULL DEFAULT 2 CHECK (muc_uu_tien BETWEEN 1 AND 3),
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ma_ho_so, ma_mon)
);

CREATE TABLE IF NOT EXISTS lo_trinh_hoc_tap (
  ma_lo_trinh        text PRIMARY KEY,
  ma_ho_so           text NOT NULL REFERENCES ho_so_hoc_tap(ma_ho_so) ON DELETE CASCADE,
  phien_ban          integer NOT NULL DEFAULT 1 CHECK (phien_ban >= 1),
  danh_gia_diem_yeu  jsonb NOT NULL DEFAULT '{}'::jsonb,
  dang_ap_dung       boolean NOT NULL DEFAULT true,
  -- + Class diagram LoTrinhHocTap (ngayBatDau, ngayKetThuc) — FR-PERS-04
  ngay_bat_dau       date NOT NULL DEFAULT CURRENT_DATE,
  ngay_ket_thuc      date,
  -- + BR-PERS-04: cảnh báo khi thời gian không đủ cho toàn bộ chủ đề ưu tiên
  canh_bao_thieu_thoi_gian boolean NOT NULL DEFAULT false,
  ghi_chu            text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lo_trinh_window CHECK (ngay_ket_thuc IS NULL OR ngay_ket_thuc >= ngay_bat_dau)
);
-- Chỉ một lộ trình đang áp dụng trên mỗi hồ sơ (từ điển: dang_ap_dung).
CREATE UNIQUE INDEX IF NOT EXISTS lo_trinh_dang_ap_dung_uidx
  ON lo_trinh_hoc_tap (ma_ho_so) WHERE dang_ap_dung;
CREATE UNIQUE INDEX IF NOT EXISTS lo_trinh_phien_ban_uidx ON lo_trinh_hoc_tap (ma_ho_so, phien_ban);

CREATE TABLE IF NOT EXISTS chang_hoc_tap (
  ma_chang           text PRIMARY KEY,
  ma_lo_trinh        text NOT NULL REFERENCES lo_trinh_hoc_tap(ma_lo_trinh) ON DELETE CASCADE,
  thu_tu             integer NOT NULL CHECK (thu_tu > 0),
  loai_chang         text NOT NULL
    CHECK (loai_chang IN ('lay_goc_nhan_biet', 'ren_thong_hieu', 'luyen_van_dung')),
  muc_tieu_can_dat   text NOT NULL DEFAULT '',
  trang_thai         text NOT NULL DEFAULT 'chua_hoc'
    CHECK (trang_thai IN ('chua_hoc', 'dang_hoc', 'hoan_thanh', 'tre_han')),
  -- + Class diagram ChangHocTap.nguongDat + ngày kế hoạch — FR-PERS-04
  nguong_dat         numeric(4,2) CHECK (nguong_dat IS NULL OR (nguong_dat >= 0 AND nguong_dat <= 1)),
  ngay_bat_dau       date,
  ngay_ket_thuc      date,
  UNIQUE (ma_lo_trinh, thu_tu)
);
CREATE INDEX IF NOT EXISTS chang_hoc_tap_lo_trinh_idx ON chang_hoc_tap (ma_lo_trinh, thu_tu);

CREATE TABLE IF NOT EXISTS nhiem_vu_hoc_tap (
  ma_nhiem_vu        text PRIMARY KEY,
  ma_chang           text NOT NULL REFERENCES chang_hoc_tap(ma_chang) ON DELETE CASCADE,
  ma_chu_de          text NOT NULL REFERENCES chu_de(ma_chu_de) ON DELETE CASCADE,
  tuan               integer NOT NULL CHECK (tuan > 0),
  ngay_hoc           date NOT NULL,
  ly_do_de_xuat      text,
  -- + Class diagram NhiemVuHocTap (thuTuTrongNgay, soPhutDuKien, trangThai) — FR-PERS-07
  thu_tu_trong_ngay  integer NOT NULL DEFAULT 1 CHECK (thu_tu_trong_ngay > 0),
  so_phut_du_kien    integer CHECK (so_phut_du_kien IS NULL OR so_phut_du_kien > 0),
  trang_thai         text NOT NULL DEFAULT 'chua_lam'
    CHECK (trang_thai IN ('chua_lam', 'hoan_thanh', 'tre_han', 'bo_qua')),
  -- + liên kết tới nội dung cụ thể được đề xuất (bài giảng / bài luyện tập / đề)
  ma_bai_giang       text REFERENCES bai_giang(ma_bai_giang) ON DELETE SET NULL,
  ma_bai_luyen_tap   text REFERENCES bai_luyen_tap(ma_bai) ON DELETE SET NULL,
  ma_de              text REFERENCES de_thi(ma_de) ON DELETE SET NULL,
  hoan_thanh_luc     timestamptz,
  UNIQUE (ma_chang, ngay_hoc, thu_tu_trong_ngay)
);
CREATE INDEX IF NOT EXISTS nhiem_vu_hoc_tap_ngay_idx ON nhiem_vu_hoc_tap (ngay_hoc, trang_thai);
CREATE INDEX IF NOT EXISTS nhiem_vu_hoc_tap_chang_idx ON nhiem_vu_hoc_tap (ma_chang, tuan);

CREATE TABLE IF NOT EXISTS tien_do_chu_de (
  id                 bigserial PRIMARY KEY,
  ma_ho_so           text NOT NULL REFERENCES ho_so_hoc_tap(ma_ho_so) ON DELETE CASCADE,
  ma_chu_de          text NOT NULL REFERENCES chu_de(ma_chu_de) ON DELETE CASCADE,
  ti_le_dung_biet    numeric(4,2) NOT NULL DEFAULT 0 CHECK (ti_le_dung_biet BETWEEN 0 AND 1),
  ti_le_dung_hieu    numeric(4,2) NOT NULL DEFAULT 0 CHECK (ti_le_dung_hieu BETWEEN 0 AND 1),
  ti_le_dung_van_dung numeric(4,2) NOT NULL DEFAULT 0 CHECK (ti_le_dung_van_dung BETWEEN 0 AND 1),
  muc_thanh_thao     numeric(4,2) NOT NULL DEFAULT 0 CHECK (muc_thanh_thao BETWEEN 0 AND 1),
  cap_do             text NOT NULL DEFAULT 'chua_du_du_lieu'
    CHECK (cap_do IN ('yeu', 'trung_binh', 'kha', 'tot', 'chua_du_du_lieu')),
  -- + Class diagram TienDoChuDe (soCauGanNhat, tyLeBaiDaHoc, capNhatLuc)
  --   — BR-PERS-01: chỉ kết luận khi có tối thiểu 10 câu trong 30 câu gần nhất
  so_cau_gan_nhat    integer NOT NULL DEFAULT 0 CHECK (so_cau_gan_nhat >= 0),
  ty_le_bai_da_hoc   numeric(4,2) NOT NULL DEFAULT 0 CHECK (ty_le_bai_da_hoc BETWEEN 0 AND 1),
  cap_nhat_luc       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ma_ho_so, ma_chu_de)
);
CREATE INDEX IF NOT EXISTS tien_do_chu_de_yeu_idx ON tien_do_chu_de (ma_ho_so, muc_thanh_thao) WHERE cap_do = 'yeu';

-- ---------------------------------------------------------------------------
-- Trợ lý AI (RAG) — Phân hệ 6 phần hội thoại
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS phien_hoi_thoai (
  ma_phien           text PRIMARY KEY,
  ma_tai_khoan       uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  tieu_de            text NOT NULL DEFAULT 'Hội thoại mới',
  tao_luc            timestamptz NOT NULL DEFAULT now(),
  -- + BR-AI-05: lưu 12 tháng kể từ tin nhắn cuối; xoá mềm khi học sinh xoá
  tin_nhan_cuoi_luc  timestamptz,
  xoa_luc            timestamptz,
  -- + FR-AI-07: hội thoại gắn ngữ cảnh một câu hỏi cụ thể
  ma_cau_hoi_ngu_canh text REFERENCES cau_hoi(ma_cau_hoi) ON DELETE SET NULL,
  so_tin_nhan        integer NOT NULL DEFAULT 0 CHECK (so_tin_nhan >= 0)
);
CREATE INDEX IF NOT EXISTS phien_hoi_thoai_account_idx ON phien_hoi_thoai (ma_tai_khoan, tao_luc DESC);

CREATE TABLE IF NOT EXISTS tin_nhan_ai (
  ma_tin_nhan        bigserial PRIMARY KEY,
  ma_phien           text NOT NULL REFERENCES phien_hoi_thoai(ma_phien) ON DELETE CASCADE,
  ben_gui            text NOT NULL CHECK (ben_gui IN ('hoc_sinh', 'ai')),
  noi_dung           text NOT NULL,
  nguon_trich_dan    jsonb NOT NULL DEFAULT '[]'::jsonb,
  tao_luc            timestamptz NOT NULL DEFAULT now(),
  -- + Class diagram TinNhanAI (huuIch, baoCaoSai) — FR-AI-09
  huu_ich            boolean,
  bao_cao_sai        text,
  bao_cao_luc        timestamptz,
  -- + FR-AI-06: cho phép huỷ yêu cầu đang chờ
  da_huy             boolean NOT NULL DEFAULT false,
  -- + chi phí/độ trễ để giám sát chất lượng AI
  do_tre_ms          integer CHECK (do_tre_ms IS NULL OR do_tre_ms >= 0),
  so_token           integer CHECK (so_token IS NULL OR so_token >= 0)
);
CREATE INDEX IF NOT EXISTS tin_nhan_ai_phien_idx ON tin_nhan_ai (ma_phien, ma_tin_nhan);
CREATE INDEX IF NOT EXISTS tin_nhan_ai_bao_cao_idx ON tin_nhan_ai (bao_cao_luc DESC) WHERE bao_cao_sai IS NOT NULL;

-- + BR-AI-04: hạn mức lượt hỏi theo ngày (Miễn phí 10 / VIP 50).
CREATE TABLE IF NOT EXISTS han_muc_ai_ngay (
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ngay          date NOT NULL,
  so_luot       integer NOT NULL DEFAULT 0 CHECK (so_luot >= 0),
  PRIMARY KEY (ma_tai_khoan, ngay)
);

CREATE TABLE IF NOT EXISTS tai_lieu_tri_thuc (
  ma_tai_lieu        text PRIMARY KEY,
  ten_tai_lieu       text NOT NULL,
  noi_dung           text NOT NULL DEFAULT '',
  -- + FR-CMS-16: siêu dữ liệu bắt buộc (môn, lớp, chủ đề, nguồn, giấy phép)
  ma_chu_de          text REFERENCES chu_de(ma_chu_de) ON DELETE SET NULL,
  ma_mon             text REFERENCES mon_hoc(ma_mon) ON DELETE SET NULL,
  khoi_lop           smallint CHECK (khoi_lop IN (10, 11, 12)),
  nguon              text,
  giay_phep          text,
  loai_tep           text NOT NULL DEFAULT 'txt' CHECK (loai_tep IN ('pdf', 'docx', 'txt', 'html', 'md')),
  duong_dan_tep      text,
  -- + FR-CMS-17: chỉ tài liệu Đã duyệt mới dùng cho AI; thu hồi phải ngừng ngay
  trang_thai         text NOT NULL DEFAULT 'draft'
    CHECK (trang_thai IN ('draft', 'processing', 'approved', 'revoked', 'archived')),
  da_duyet           boolean NOT NULL DEFAULT false,
  nguoi_duyet        uuid REFERENCES accounts(id),
  duyet_luc          timestamptz,
  thu_hoi_luc        timestamptz,
  -- + FR-CMS-18: trạng thái xử lý / lập chỉ mục lại
  so_doan            integer NOT NULL DEFAULT 0 CHECK (so_doan >= 0),
  lan_lap_chi_muc_cuoi timestamptz,
  created_by         uuid REFERENCES accounts(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_duyet_idx ON tai_lieu_tri_thuc (da_duyet, trang_thai);
CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_ten_trgm ON tai_lieu_tri_thuc USING gin (ten_tai_lieu gin_trgm_ops);

-- + Đoạn đã lập chỉ mục cho RAG. Vector embedding lưu dạng jsonb để chạy được
--   trên PostgreSQL không có pgvector; khi bật pgvector chỉ cần đổi kiểu cột
--   sang vector(1536) và thêm index ivfflat/hnsw.
CREATE TABLE IF NOT EXISTS tai_lieu_tri_thuc_doan (
  id             bigserial PRIMARY KEY,
  ma_tai_lieu    text NOT NULL REFERENCES tai_lieu_tri_thuc(ma_tai_lieu) ON DELETE CASCADE,
  thu_tu_doan    integer NOT NULL CHECK (thu_tu_doan >= 0),
  noi_dung_doan  text NOT NULL,
  so_ky_tu       integer NOT NULL DEFAULT 0 CHECK (so_ky_tu >= 0),
  embedding      jsonb,
  embedding_model text,
  -- + tìm kiếm từ khoá dự phòng khi không có vector store
  ts_vector      tsvector,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ma_tai_lieu, thu_tu_doan)
);
CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_doan_ts_idx ON tai_lieu_tri_thuc_doan USING gin (ts_vector);
CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_doan_lieu_idx ON tai_lieu_tri_thuc_doan (ma_tai_lieu);

-- ---------------------------------------------------------------------------
-- Nhật ký hoạt động học tập (FR-PROG-01) — "module duy nhất ghi nhận lịch sử"
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hoat_dong_hoc_tap (
  id            bigserial PRIMARY KEY,
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  loai_hoat_dong text NOT NULL
    CHECK (loai_hoat_dong IN ('xem_bai_giang', 'luyen_tap', 'thi_thu', 'hoi_ai', 'kiem_tra_dau_vao')),
  ma_bai_giang  text REFERENCES bai_giang(ma_bai_giang) ON DELETE SET NULL,
  ma_bai_lam    text REFERENCES bai_lam(ma_bai_lam) ON DELETE SET NULL,
  ma_phien      text REFERENCES phien_hoi_thoai(ma_phien) ON DELETE SET NULL,
  thoi_luong_giay integer CHECK (thoi_luong_giay IS NULL OR thoi_luong_giay >= 0),
  diem_dat      numeric(4,2),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hoat_dong_hoc_tap_account_idx ON hoat_dong_hoc_tap (ma_tai_khoan, created_at DESC);
CREATE INDEX IF NOT EXISTS hoat_dong_hoc_tap_loai_idx ON hoat_dong_hoc_tap (loai_hoat_dong, created_at DESC);

-- ---------------------------------------------------------------------------
-- Thông báo & phản hồi (FR-NOTI / FR-FB)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS thong_bao (
  ma_thong_bao  bigserial PRIMARY KEY,
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  loai          text NOT NULL
    CHECK (loai IN ('ket_qua_cham', 'nhac_nhiem_vu', 'de_thi_moi', 'moc_thoi_gian', 'he_thong')),
  tieu_de       text NOT NULL,
  noi_dung      text NOT NULL DEFAULT '',
  lien_ket      text,
  da_doc        boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS thong_bao_account_idx ON thong_bao (ma_tai_khoan, da_doc, created_at DESC);

CREATE TABLE IF NOT EXISTS phan_hoi (
  ma_phan_hoi   bigserial PRIMARY KEY,
  ma_tai_khoan  uuid REFERENCES accounts(id) ON DELETE SET NULL,
  loai          text NOT NULL CHECK (loai IN ('loi_bai_giang', 'loi_cau_hoi', 'loi_dap_an', 'gop_y', 'ho_tro')),
  doi_tuong     text,
  mo_ta         text NOT NULL,
  trang_thai    text NOT NULL DEFAULT 'moi' CHECK (trang_thai IN ('moi', 'dang_xu_ly', 'da_xu_ly', 'tu_choi')),
  phan_hoi_lai  text,
  xu_ly_boi     uuid REFERENCES accounts(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  xu_ly_luc     timestamptz
);
CREATE INDEX IF NOT EXISTS phan_hoi_trang_thai_idx ON phan_hoi (trang_thai, created_at DESC);

COMMIT;

-- ===== SOURCE: database/migrations/015_billing_domain.sql =====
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

-- ===== SOURCE: database/migrations/016_legacy_compat_views.sql =====
-- ============================================================================
-- 016_legacy_compat_views — Cầu nối tên bảng theo tài liệu
--
-- Tài liệu "Cơ sở dữ liệu.pdf" đặt tên bảng là `tai_khoan` / `vai_tro` với khoá
-- chính varchar. Mã nguồn dùng `accounts` / `roles` với uuid (cần thiết cho bảo
-- mật phiên và toàn vẹn tham chiếu). Các VIEW dưới đây ánh xạ đúng từ điển dữ
-- liệu sang mô hình đã chuẩn hoá, để mọi truy vấn/ báo cáo viết theo tài liệu
-- vẫn chạy được mà không cần sửa mã.
--
-- View là chỉ-đọc trên mô hình chuẩn hoá; muốn ghi thì dùng bảng gốc.
-- ============================================================================
BEGIN;

-- tai_khoan ⇄ accounts  (ma_vai_tro: vai trò cao nhất theo thứ tự qtv > qtnd > student)
CREATE OR REPLACE VIEW tai_khoan AS
SELECT
  a.id::text                                            AS ma_tai_khoan,
  COALESCE(
    (SELECT ar.role_id FROM account_roles ar
      WHERE ar.account_id = a.id AND ar.role_id IN ('qtv', 'qtnd', 'student')
      ORDER BY CASE ar.role_id WHEN 'qtv' THEN 1 WHEN 'qtnd' THEN 2 ELSE 3 END
      LIMIT 1),
    'student'
  )                                                     AS ma_vai_tro,
  a.full_name                                           AS ho_ten,
  COALESCE(a.email, a.phone)                            AS email_sdt,
  a.password_hash                                       AS mat_khau_bam,
  a.status                                              AS trang_thai,
  a.grade                                               AS khoi_lop,
  a.consent_at                                          AS dong_y_dieu_khoan_luc,
  a.created_at,
  a.last_login_at
FROM accounts a;

-- vai_tro ⇄ roles (+ quyen_mac_dinh tổng hợp từ role_permissions)
CREATE OR REPLACE VIEW vai_tro AS
SELECT
  r.id                                                  AS ma_vai_tro,
  r.description                                         AS ten_vai_tro,
  COALESCE(
    (SELECT json_agg(rp.permission_id ORDER BY rp.permission_id)
       FROM role_permissions rp WHERE rp.role_id = r.id),
    '[]'::json
  )                                                     AS quyen_mac_dinh,
  r.is_system
FROM roles r;

-- de_thi_day_du: đề + cấu trúc phần từ quy_tac_cham_diem + số câu thực tế (tiện cho CMS & báo cáo)
CREATE OR REPLACE VIEW de_thi_day_du AS
SELECT
  d.ma_de, d.tieu_de, d.ma_mon, d.loai_de, d.thoi_gian_phut, d.trang_thai,
  d.thang_diem, d.nguong_dat, d.phien_ban, d.muc_truy_cap,
  COALESCE(
    CASE
      WHEN jsonb_typeof(d.quy_tac_cham_diem -> 'phan_thi') = 'array'
           AND jsonb_array_length(d.quy_tac_cham_diem -> 'phan_thi') > 0
      THEN jsonb_array_length(d.quy_tac_cham_diem -> 'phan_thi')
      ELSE c.so_phan_thuc_te
    END,
    0
  )::int                                                AS so_phan,
  COALESCE(c.so_cau, 0)                                 AS so_cau_thuc_te,
  COALESCE(c.tong_diem_toi_da, 0)                       AS tong_diem_toi_da
FROM de_thi d
LEFT JOIN (
  SELECT
    ma_de,
    count(DISTINCT phan_thi)::int AS so_phan_thuc_te,
    count(*)::int AS so_cau,
    sum(diem_toi_da) AS tong_diem_toi_da
  FROM cau_hoi_trong_de GROUP BY ma_de
) c ON c.ma_de = d.ma_de;

-- vip_hien_hanh: quyền VIP còn hiệu lực tại thời điểm truy vấn (BR-VIP-04)
CREATE OR REPLACE VIEW vip_hien_hanh AS
SELECT DISTINCT ON (dk.ma_tai_khoan)
  dk.ma_tai_khoan, dk.ma_dang_ky, dk.ma_goi, dk.ngay_bat_dau, dk.ngay_het_han,
  (dk.ngay_het_han > now()) AS con_hieu_luc
FROM dang_ky_pre dk
WHERE dk.trang_thai = 'active'
ORDER BY dk.ma_tai_khoan, dk.ngay_het_han DESC;

-- tien_do_hoc_tap_tong_hop: tiến độ theo môn/chủ đề cho dashboard (FR-PROG-02/03)
CREATE OR REPLACE VIEW tien_do_hoc_tap_tong_hop AS
SELECT
  h.ma_tai_khoan,
  m.ma_mon,
  m.ten_mon,
  cd.ma_chu_de,
  cd.ten_chu_de,
  cd.la_trong_tam,
  td.muc_thanh_thao,
  td.cap_do,
  td.so_cau_gan_nhat,
  td.ty_le_bai_da_hoc
FROM ho_so_hoc_tap h
JOIN chu_de cd ON true
JOIN mon_hoc m ON m.ma_mon = cd.ma_mon
LEFT JOIN tien_do_chu_de td
  ON td.ma_ho_so = h.ma_ho_so AND td.ma_chu_de = cd.ma_chu_de;

COMMIT;

-- ===== SOURCE: database/seeds/017_seed_domain.sql =====
-- ============================================================================
-- 017_seed_domain — Dữ liệu nền theo đúng tài liệu thiết kế
--   6 môn học (TOAN, VAT_LI, HOA_HOC, SINH_HOC, LICH_SU, DIA_LI),
--   khóa ôn luyện THPTQG 2026, quyền lợi 3 cấp (Phụ lục C), gói PRE,
--   khung ma trận đề tham chiếu (Phần I/II/III),
--   bài giảng, ngân hàng câu hỏi, đề thi thử và bài luyện tập mẫu.
-- Idempotent: chạy lại nhiều lần không lỗi.
-- ============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- Khóa ôn luyện + 6 môn học
-- ---------------------------------------------------------------------------
INSERT INTO khoa_on_luyen (ma_khoa, ten_khoa, khoi_lop, trang_thai, mo_ta, thu_tu) VALUES
  ('THPTQG2026', 'Chiến dịch ôn thi THPTQG 2026', 12, 'published',
   'Lộ trình thích ứng AI cho kỳ thi tốt nghiệp THPT 2026.', 1)
ON CONFLICT (ma_khoa) DO NOTHING;

INSERT INTO mon_hoc (ma_mon, ma_khoa, ten_mon, thu_tu, he_so_diem, la_mon_bat_buoc) VALUES
  ('TOAN',     'THPTQG2026', 'Toán',     1, 1.00, true),
  ('VAT_LI',   'THPTQG2026', 'Vật lí',   2, 1.00, false),
  ('HOA_HOC',  'THPTQG2026', 'Hóa học',  3, 1.00, false),
  ('SINH_HOC', 'THPTQG2026', 'Sinh học', 4, 1.00, false),
  ('LICH_SU',  'THPTQG2026', 'Lịch sử',  5, 1.00, false),
  ('DIA_LI',   'THPTQG2026', 'Địa lí',   6, 1.00, false)
ON CONFLICT (ma_mon) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Chủ đề mẫu (trọng tâm theo cấu trúc đề 2026) — đủ để chạy luồng adaptive
-- ---------------------------------------------------------------------------
INSERT INTO chu_de (ma_chu_de, ma_mon, ten_chu_de, la_trong_tam, khoi_lop, thu_tu) VALUES
  ('TOAN_KSHS',  'TOAN',     'Khảo sát hàm số và ứng dụng',        true,  12, 1),
  ('TOAN_MULOG', 'TOAN',     'Mũ và lôgarit',                      true,  12, 2),
  ('TOAN_NT',    'TOAN',     'Nguyên hàm – Tích phân',             true,  12, 3),
  ('TOAN_HHKG',  'TOAN',     'Hình học không gian',                false, 12, 4),
  ('LI_DD',      'VAT_LI',   'Dao động điều hoà',                  true,  12, 1),
  ('LI_SD',      'VAT_LI',   'Sóng và sóng điện từ',               true,  12, 2),
  ('LI_DT',      'VAT_LI',   'Điện xoay chiều',                    true,  12, 3),
  ('HOA_HUUCO',  'HOA_HOC',  'Hoá hữu cơ và este – lipit',         true,  12, 1),
  ('HOA_VOCO',   'HOA_HOC',  'Hoá vô cơ và kim loại',              true,  12, 2),
  ('SINH_DT',    'SINH_HOC', 'Di truyền học',                      true,  12, 1),
  ('SINH_TB',    'SINH_HOC', 'Sinh học tế bào và vi sinh vật',     false, 12, 2),
  ('SU_VN',      'LICH_SU',  'Lịch sử Việt Nam hiện đại',          true,  12, 1),
  ('SU_TG',      'LICH_SU',  'Lịch sử thế giới hiện đại',          false, 12, 2),
  ('DI_TN',      'DIA_LI',   'Địa lí tự nhiên Việt Nam',           true,  12, 1),
  ('DI_KT',      'DIA_LI',   'Địa lí kinh tế – xã hội',            true,  12, 2)
ON CONFLICT (ma_chu_de) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Bài giảng mẫu (published) cho các môn
-- ---------------------------------------------------------------------------
INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, thoi_luong_phut, thu_tu) VALUES
  ('BG_TOAN_KSHS_01',  'TOAN_KSHS',  'Tính đơn điệu và cực trị của hàm số', 'Lý thuyết trọng tâm về đạo hàm, bảng biến thiên và điểm cực trị của hàm số bậc 3, hàm phân thức.', 'published', 'free', 35, 1),
  ('BG_TOAN_MULOG_01', 'TOAN_MULOG', 'Phương trình và bất phương trình mũ – lôgarit', 'Các quy tắc biến đổi lôgarit, phương pháp đưa về cùng cơ số và đặt ẩn phụ.', 'published', 'free', 40, 2),
  ('BG_TOAN_NT_01',    'TOAN_NT',    'Nguyên hàm, tích phân và ứng dụng hình học', 'Bảng nguyên hàm cơ bản, tích phân từng phần và công thức tính diện tích hình phẳng, thể tích khối tròn xoay.', 'published', 'vip',  45, 3),
  ('BG_LI_DD_01',      'LI_DD',      'Phương trình dao động điều hoà và năng lượng', 'Các đại lượng đặc trưng li độ, vận tốc, gia tốc và sự bảo toàn cơ năng trong dao động điều hoà.', 'published', 'free', 30, 1),
  ('BG_HOA_HUUCO_01',  'HOA_HUUCO',  'Este – Lipit: Cấu tạo, danh pháp và phản ứng thủy phân', 'Tổng hợp tính chất hóa học của este trong môi trường axit và kiềm (xà phòng hóa).', 'published', 'free', 35, 1)
ON CONFLICT (ma_bai_giang) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Ngân hàng câu hỏi & Câu hỏi mẫu (3 dạng thức chuẩn THPT 2026)
-- ---------------------------------------------------------------------------
INSERT INTO ngan_hang_cau_hoi (ma_ngan_hang, ten_ngan_hang, ma_mon, ma_chu_de, muc_truy_cap, trang_thai) VALUES
  ('NH_TOAN_2026', 'Ngân hàng câu hỏi Toán THPT 2026', 'TOAN', 'TOAN_KSHS', 'free', 'active'),
  ('NH_LI_2026',   'Ngân hàng câu hỏi Vật lí THPT 2026', 'VAT_LI', 'LI_DD', 'free', 'active'),
  ('NH_HOA_2026',  'Ngân hàng câu hỏi Hóa học THPT 2026', 'HOA_HOC', 'HOA_HUUCO', 'free', 'active'),
  ('NH_SINH_2026', 'Ngân hàng câu hỏi Sinh học THPT 2026', 'SINH_HOC', 'SINH_DT', 'free', 'active'),
  ('NH_SU_2026',   'Ngân hàng câu hỏi Lịch sử THPT 2026', 'LICH_SU', 'SU_VN', 'free', 'active'),
  ('NH_DIA_2026',  'Ngân hàng câu hỏi Địa lí THPT 2026', 'DIA_LI', 'DI_TN', 'free', 'active')
ON CONFLICT (ma_ngan_hang) DO NOTHING;

INSERT INTO cau_hoi (
  ma_cau_hoi, ma_ngan_hang, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
  du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, sai_so_cho_phep, huong_dan_cham, muc_truy_cap, trang_thai
) VALUES
  (
    'CH_TOAN_01', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Cho hàm số y = x^3 - 3x + 2. Hàm số nghịch biến trên khoảng nào dưới đây?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["(-∞; -1)", "(-1; 1)", "(1; +∞)", "(-1; +∞)"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Ta có y'' = 3x^2 - 3. Cho y'' < 0 <=> -1 < x < 1. Vậy hàm số nghịch biến trên khoảng (-1; 1).',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_02', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Cho hàm số y = x^3 - 3x^2 + 4. Xét tính đúng sai của các mệnh đề sau:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Đạo hàm của hàm số là y'' = 3x^2 - 6x"}, {"id": "b", "text": "Hàm số đạt cực đại tại x = 2"}, {"id": "c", "text": "Giá trị cực đại của hàm số bằng 4"}, {"id": "d", "text": "Đồ thị hàm số cắt trục tung tại điểm (0; 4)"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": false, "c": true, "d": true}}'::jsonb,
    'y'' = 3x^2 - 6x = 0 <=> x = 0 (cực đại, y = 4) hoặc x = 2 (cực tiểu, y = 0). Vậy a Đúng, b Sai, c Đúng, d Đúng.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_03', 'NH_TOAN_2026', 'TOAN_NT',
    'Tính tích phân I = ∫(từ 0 đến 2) của (2x + 1) dx.',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "6"}'::jsonb,
    'Nguyên hàm của (2x + 1) là x^2 + x. Thế cận từ 0 đến 2 ta được 2^2 + 2 - 0 = 6.',
    true, 0.01, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_04', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Giá trị cực tiểu của hàm số y = x^3 - 3x + 1 bằng bao nhiêu?',
    'nhieu_lua_chon', 'hieu',
    '{"phuong_an": ["-1", "3", "1", "-2"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    'Ta có y'' = 3x^2 - 3 = 0 <=> x = ±1. Bảng biến thiên cho thấy x = 1 là điểm cực tiểu. Giá trị cực tiểu y(1) = 1^3 - 3(1) + 1 = -1.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_05', 'NH_TOAN_2026', 'TOAN_MULOG',
    'Nghiệm của phương trình 2^(x - 1) = 8 là:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["x = 2", "x = 3", "x = 4", "x = 5"]}'::jsonb,
    '{"index": 2, "dap_an": "C"}'::jsonb,
    '2^(x - 1) = 8 = 2^3 <=> x - 1 = 3 <=> x = 4.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_06', 'NH_TOAN_2026', 'TOAN_MULOG',
    'Cho a > 0, a ≠ 1. Xét tính đúng sai của các mệnh đề sau về lôgarit:',
    'dung_sai', 'biet',
    '{"menh_de": [{"id": "a", "text": "log_a(1) = 0"}, {"id": "b", "text": "log_a(a) = 1"}, {"id": "c", "text": "log_a(a^3) = 1/3"}, {"id": "d", "text": "a^(log_a(5)) = 5"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'Theo tính chất lôgarit cơ bản: log_a(1) = 0 (Đúng), log_a(a) = 1 (Đúng), log_a(a^3) = 3 ≠ 1/3 (Sai), a^(log_a(5)) = 5 (Đúng).',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_07', 'NH_TOAN_2026', 'TOAN_MULOG',
    'Tìm tổng các nghiệm của phương trình log_2(x^2 - 3x + 4) = 1.',
    'tra_loi_ngan', 'hieu',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "3"}'::jsonb,
    'log_2(x^2 - 3x + 4) = 1 <=> x^2 - 3x + 4 = 2 <=> x^2 - 3x + 2 = 0 <=> x = 1 hoặc x = 2. Tổng hai nghiệm là 1 + 2 = 3.',
    true, 0.01, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_08', 'NH_TOAN_2026', 'TOAN_NT',
    'Họ tất cả các nguyên hàm của hàm số f(x) = 2x + cos(x) là:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["x^2 + sin(x) + C", "x^2 - sin(x) + C", "2 + sin(x) + C", "2 - sin(x) + C"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    'Nguyên hàm của 2x là x^2, nguyên hàm của cos(x) là sin(x). Vậy ∫(2x + cos x)dx = x^2 + sin(x) + C.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_09', 'NH_TOAN_2026', 'TOAN_HHKG',
    'Trong không gian Oxyz, cho mặt phẳng (P): 2x - y + 2z - 6 = 0. Khoảng cách từ điểm M(1; -2; 3) đến (P) bằng bao nhiêu? (Làm tròn đến 2 chữ số thập phân)',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "1.33"}'::jsonb,
    'd(M, (P)) = |2(1) - (-2) + 2(3) - 6| / √(2^2 + (-1)^2 + 2^2) = 4 / 3 ≈ 1.33.',
    true, 0.02, NULL, 'free', 'published'
  ),
  (
    'CH_LI_01', 'NH_LI_2026', 'LI_DD',
    'Một vật dao động điều hoà theo phương trình x = 4cos(2πt) (cm). Biên độ dao động của vật là:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["2 cm", "4 cm", "2π cm", "4π cm"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'So sánh với phương trình tổng quát x = Acos(ωt + φ), biên độ A = 4 cm.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_LI_02', 'NH_LI_2026', 'LI_DD',
    'Một chất điểm dao động điều hòa với phương trình x = 5cos(4πt) (cm). Xét tính đúng sai của các mệnh đề sau:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Biên độ dao động của chất điểm là 5 cm"}, {"id": "b", "text": "Tần số góc ω = 4π rad/s"}, {"id": "c", "text": "Chu kỳ dao động T = 2 s"}, {"id": "d", "text": "Tốc độ cực đại của chất điểm là 20π cm/s"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'A = 5 cm (a Đúng); ω = 4π rad/s (b Đúng); T = 2π/ω = 0.5 s ≠ 2 s (c Sai); v_max = ωA = 20π cm/s (d Đúng).',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_LI_03', 'NH_LI_2026', 'LI_SD',
    'Một sóng cơ truyền với tần số f = 20 Hz và bước sóng λ = 1,5 m. Tốc độ truyền sóng bằng bao nhiêu m/s?',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": "m/s"}'::jsonb,
    '{"gia_tri": "30"}'::jsonb,
    'Áp dụng công thức v = λ.f = 1,5 × 20 = 30 (m/s).',
    true, 0.01, NULL, 'free', 'published'
  ),
  (
    'CH_LI_04', 'NH_LI_2026', 'LI_DT',
    'Dòng điện xoay chiều i = 2√2 cos(100πt) (A) có cường độ dòng điện hiệu dụng bằng:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["2 A", "2√2 A", "√2 A", "100π A"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    'Cường độ dòng điện hiệu dụng I = I_0 / √2 = 2√2 / √2 = 2 A.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_HOA_01', 'NH_HOA_2026', 'HOA_HUUCO',
    'Chất nào sau đây thuộc loại este?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["CH3COOH", "CH3COOC2H5", "C2H5OH", "CH3CHO"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'CH3COOC2H5 (etyl axetat) có nhóm chức -COO- của este.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_HOA_02', 'NH_HOA_2026', 'HOA_HUUCO',
    'Cho phản ứng xà phòng hóa etyl axetat (CH3COOC2H5) trong dung dịch NaOH đun nóng. Xét các mệnh đề:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Phản ứng này là phản ứng một chiều"}, {"id": "b", "text": "Sản phẩm thu được gồm CH3COONa và C2H5OH"}, {"id": "c", "text": "Phản ứng cần xúc tác H2SO4 đặc"}, {"id": "d", "text": "Số nguyên tử cacbon trong etyl axetat là 4"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'Thủy phân este trong môi trường kiềm là phản ứng 1 chiều (a Đúng), tạo muối CH3COONa và ancol C2H5OH (b Đúng), không dùng H2SO4 đặc (c Sai), công thức phân tử C4H8O2 có 4 C (d Đúng).',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_HOA_03', 'NH_HOA_2026', 'HOA_VOCO',
    'Cho 5,6 gam sắt (Fe, M = 56) tác dụng hoàn toàn với dung dịch HCl dư. Số mol khí H2 thoát ra (ở đktc) là bao nhiêu mol?',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": "mol"}'::jsonb,
    '{"gia_tri": "0.1"}'::jsonb,
    'Ta có n_Fe = 5,6 / 56 = 0,1 mol. Phương trình: Fe + 2HCl -> FeCl2 + H2. Vậy n_H2 = n_Fe = 0,1 mol.',
    true, 0.005, NULL, 'free', 'published'
  ),
  (
    'CH_SINH_01', 'NH_SINH_2026', 'SINH_DT',
    'Trong phân tử ADN mạch kép, nuclêôtit loại Ađênin (A) luôn liên kết bổ sung với loại nào?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["Guanin (G)", "Xitôzin (X)", "Timin (T)", "Uraxin (U)"]}'::jsonb,
    '{"index": 2, "dap_an": "C"}'::jsonb,
    'Theo nguyên tắc bổ sung trong phân tử ADN: A liên kết với T bằng 2 liên kết hiđrô, G liên kết với X bằng 3 liên kết hiđrô.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_SINH_02', 'NH_SINH_2026', 'SINH_DT',
    'Một gen có 300 nuclêôtit loại A và 600 nuclêôtit loại G. Tổng số nuclêôtit của gen là bao nhiêu?',
    'tra_loi_ngan', 'hieu',
    '{"don_vi": "nu"}'::jsonb,
    '{"gia_tri": "1800"}'::jsonb,
    'Tổng số nuclêôtit của gen N = 2(A + G) = 2 × (300 + 600) = 1800.',
    true, 0, NULL, 'free', 'published'
  ),
  (
    'CH_SU_01', 'NH_SU_2026', 'SU_VN',
    'Chiến thắng Điện Biên Phủ năm 1954 của quân và dân Việt Nam đã dẫn đến việc ký kết hiệp định nào?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["Hiệp định Sơ bộ 1946", "Hiệp định Giơ-ne-vơ 1954", "Hiệp định Pa-ri 1973", "Hiệp ước Nhâm Tuất"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Chiến thắng Điện Biên Phủ (7/5/1954) buộc thực dân Pháp ký Hiệp định Giơ-ne-vơ (21/7/1954) về chấm dứt chiến tranh, lập lại hòa bình ở Đông Dương.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_DIA_01', 'NH_DIA_2026', 'DI_TN',
    'Tính chất cơ bản của khí hậu Việt Nam là:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["Ôn đới hải dương", "Nhiệt đới ẩm gió mùa", "Cận nhiệt đới địa trung hải", "Hàn đới lục địa"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Việt Nam nằm trong vùng nội chí tuyến bán cầu Bắc, chịu ảnh hưởng của biển Đông và gió mùa châu Á nên có khí hậu nhiệt đới ẩm gió mùa.',
    true, NULL, NULL, 'free', 'published'
  )
ON CONFLICT (ma_cau_hoi) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Bài luyện tập & Đề thi thử mẫu
-- ---------------------------------------------------------------------------
INSERT INTO bai_luyen_tap (ma_bai, ma_chu_de, ten_bai, so_cau, muc_do, dinh_dang_cau, ma_mon, che_do_hoc, muc_truy_cap, trang_thai) VALUES
  ('BLT_TOAN_KSHS_01', 'TOAN_KSHS', 'Luyện tập Khảo sát hàm số & Tích phân chuẩn 2026', 3, 'hon_hop', 'hon_hop', 'TOAN', true, 'free', 'published')
ON CONFLICT (ma_bai) DO NOTHING;

INSERT INTO bai_luyen_tap_cau_hoi (ma_bai, ma_cau_hoi, thu_tu, diem_toi_da) VALUES
  ('BLT_TOAN_KSHS_01', 'CH_TOAN_01', 1, 0.25),
  ('BLT_TOAN_KSHS_01', 'CH_TOAN_02', 2, 1.00),
  ('BLT_TOAN_KSHS_01', 'CH_TOAN_03', 3, 0.50)
ON CONFLICT (ma_bai, ma_cau_hoi) WHERE ma_bai IS NOT NULL AND ma_bai_lam IS NULL DO NOTHING;

INSERT INTO de_thi (
  ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, trang_thai,
  thang_diem, nguong_dat, nam, muc_truy_cap, ma_khoa, quy_tac_cham_diem
) VALUES
  (
    'DE_TOAN_MINH_HOA_2026', 'TOAN', 'Đề thi thử THPT Quốc gia 2026 — Môn Toán (Đề chuẩn 3 phần)',
    'thi_thu', 90, 'published', 10.00, 5.00, 2026, 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":0.25,"dung_sai":1.0,"tra_loi_ngan":0.5,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":0.25,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":1.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":0.5,"quy_tac_diem_dung_sai":null}]}'::jsonb
  )
ON CONFLICT (ma_de) DO UPDATE SET
  quy_tac_cham_diem = EXCLUDED.quy_tac_cham_diem;

INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da) VALUES
  ('DE_TOAN_MINH_HOA_2026', 'CH_TOAN_01', 'phan_I',   1, 0.25),
  ('DE_TOAN_MINH_HOA_2026', 'CH_TOAN_02', 'phan_II',  2, 1.00),
  ('DE_TOAN_MINH_HOA_2026', 'CH_TOAN_03', 'phan_III', 3, 0.50)
ON CONFLICT (ma_de, ma_cau_hoi) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Phụ lục C — quyền lợi & hạn mức mặc định theo cấp
-- ---------------------------------------------------------------------------
INSERT INTO quyen_loi_cap (cap, khoa_quyen, gia_tri, mo_ta) VALUES
  ('khach',    'lam_thu_so_cau',           '10'::jsonb,  'Số câu làm thử, không lưu kết quả'),
  ('khach',    'xem_loi_giai',             'false'::jsonb, 'Không có lời giải'),
  ('khach',    'tro_ly_ai_luot_ngay',      '0'::jsonb,   'Không dùng Trợ lý AI'),
  ('mien_phi', 'luyen_tap_cau_ngay',       '30'::jsonb,  'Tối đa 30 câu luyện tập/ngày'),
  ('mien_phi', 'so_cau_sai_toi_da',        '50'::jsonb,  'Sổ câu sai tối đa 50 câu'),
  ('mien_phi', 'de_thi_thu_thang',         '2'::jsonb,   'Tối đa 2 đề thi thử/tháng'),
  ('mien_phi', 'xem_loi_giai',             'true'::jsonb, 'Đáp án và lời giải rút gọn'),
  ('mien_phi', 'tro_ly_ai_luot_ngay',      '10'::jsonb,  '10 lượt hỏi AI/ngày'),
  ('mien_phi', 'lo_trinh_ca_nhan_hoa',     'false'::jsonb, 'Chưa có lộ trình theo tuần'),
  ('mien_phi', 'pho_diem_xep_hang',        'false'::jsonb, 'Không xem phổ điểm'),
  ('vip',      'luyen_tap_cau_ngay',       'null'::jsonb, 'Không giới hạn'),
  ('vip',      'so_cau_sai_toi_da',        'null'::jsonb, 'Không giới hạn'),
  ('vip',      'de_thi_thu_thang',         'null'::jsonb, 'Toàn bộ đề và kỳ thi mô phỏng'),
  ('vip',      'xem_loi_giai',             'true'::jsonb, 'Lời giải chi tiết đầy đủ'),
  ('vip',      'tro_ly_ai_luot_ngay',      '50'::jsonb,  '50 lượt hỏi AI/ngày'),
  ('vip',      'lo_trinh_ca_nhan_hoa',     'true'::jsonb, 'Kiểm tra đầu vào + lộ trình theo tuần'),
  ('vip',      'pho_diem_xep_hang',        'true'::jsonb, 'Xem phổ điểm và xếp hạng'),
  ('vip',      'xuat_bao_cao_pdf',         'true'::jsonb, 'Xuất báo cáo tiến độ PDF')
ON CONFLICT (cap, khoa_quyen) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Gói PRE thống nhất (bảng `goi_pre` duy nhất)
-- ---------------------------------------------------------------------------
INSERT INTO goi_pre (ma_goi, ten_goi, loai_goi, so_ngay, gia_vnd, mo_ta, thu_tu, dang_ban, quyen_loi, gioi_han) VALUES
  (
    'PRE_30', 'PRE 30 ngày', 'vip', 30, 79000, 'Gói trải nghiệm 1 tháng', 1, true,
    '{"features":{"unlimitedPractice":true,"fullMockExams":true,"aiTutorVip":true,"personalizedRoadmap":true,"scoreDistribution":true},"limits":{"dailyPractice":0,"mistakeNotebook":0,"aiQuestionsPerDay":50}}'::jsonb,
    '{"luyen_tap_cau_ngay":null,"so_cau_sai_toi_da":null,"tro_ly_ai_luot_ngay":50}'::jsonb
  ),
  (
    'PRE_90', 'PRE 90 ngày', 'vip', 90, 199000, 'Gói 3 tháng, tiết kiệm 16%', 2, true,
    '{"features":{"unlimitedPractice":true,"fullMockExams":true,"aiTutorVip":true,"personalizedRoadmap":true,"scoreDistribution":true},"limits":{"dailyPractice":0,"mistakeNotebook":0,"aiQuestionsPerDay":50}}'::jsonb,
    '{"luyen_tap_cau_ngay":null,"so_cau_sai_toi_da":null,"tro_ly_ai_luot_ngay":50}'::jsonb
  ),
  (
    'PRE_365', 'PRE 365 ngày', 'vip', 365, 499000, 'Gói năm học, tiết kiệm 47%', 3, true,
    '{"features":{"unlimitedPractice":true,"fullMockExams":true,"aiTutorVip":true,"personalizedRoadmap":true,"scoreDistribution":true},"limits":{"dailyPractice":0,"mistakeNotebook":0,"aiQuestionsPerDay":50}}'::jsonb,
    '{"luyen_tap_cau_ngay":null,"so_cau_sai_toi_da":null,"tro_ly_ai_luot_ngay":50}'::jsonb
  )
ON CONFLICT (ma_goi) DO UPDATE SET
  quyen_loi = EXCLUDED.quyen_loi,
  gioi_han = EXCLUDED.gioi_han;

-- ---------------------------------------------------------------------------
-- Khung ma trận đề tham chiếu THPT 2026 (BR-UNI-02: tỷ lệ 4:3:3)
--   Phần I  : 12 câu TN nhiều lựa chọn, 0,25 đ/câu  = 3,0 đ
--   Phần II : 4 câu Đúng/Sai, 1,0 đ/câu            = 4,0 đ
--   Phần III: 6 câu trả lời ngắn, 0,5 đ/câu (Toán) = 3,0 đ
-- ---------------------------------------------------------------------------
INSERT INTO khuon_mau_de (ma_khuon, ten_khuon, muc_dich, ma_mon, loai_de, thoi_luong_phut, thang_diem, nguong_dat, khong_lap_cau) VALUES
  ('KHUNG_TOAN_2026', 'Khung đề Toán 2026 (90 phút)', 'Ma trận chuẩn Bộ GD&ĐT cho môn Toán', 'TOAN', 'thi_thu', 90, 10.00, 5.00, true),
  ('KHUNG_KHTN_2026', 'Khung đề KHTN 2026 (50 phút)', 'Ma trận chuẩn cho Lý/Hóa/Sinh/Sử/Địa', 'VAT_LI', 'thi_thu', 50, 10.00, 5.00, true)
ON CONFLICT (ma_khuon) DO NOTHING;

INSERT INTO tieu_chi_ma_tran (ma_khuon, dinh_dang_cau, muc_do, so_cau, diem_moi_cau, ma_mon, phan_thi) VALUES
  -- Toán
  ('KHUNG_TOAN_2026', 'nhieu_lua_chon', 'biet',     4, 0.25, 'TOAN', 'phan_I'),
  ('KHUNG_TOAN_2026', 'nhieu_lua_chon', 'hieu',     5, 0.25, 'TOAN', 'phan_I'),
  ('KHUNG_TOAN_2026', 'nhieu_lua_chon', 'van_dung', 3, 0.25, 'TOAN', 'phan_I'),
  ('KHUNG_TOAN_2026', 'dung_sai',       'biet',     1, 1.00, 'TOAN', 'phan_II'),
  ('KHUNG_TOAN_2026', 'dung_sai',       'hieu',     1, 1.00, 'TOAN', 'phan_II'),
  ('KHUNG_TOAN_2026', 'dung_sai',       'van_dung', 2, 1.00, 'TOAN', 'phan_II'),
  ('KHUNG_TOAN_2026', 'tra_loi_ngan',   'biet',     2, 0.50, 'TOAN', 'phan_III'),
  ('KHUNG_TOAN_2026', 'tra_loi_ngan',   'hieu',     2, 0.50, 'TOAN', 'phan_III'),
  ('KHUNG_TOAN_2026', 'tra_loi_ngan',   'van_dung', 2, 0.50, 'TOAN', 'phan_III'),
  -- KHTN (0,25 đ/câu phần III theo quy chế)
  ('KHUNG_KHTN_2026', 'nhieu_lua_chon', 'biet',     4, 0.25, 'VAT_LI', 'phan_I'),
  ('KHUNG_KHTN_2026', 'nhieu_lua_chon', 'hieu',     5, 0.25, 'VAT_LI', 'phan_I'),
  ('KHUNG_KHTN_2026', 'nhieu_lua_chon', 'van_dung', 3, 0.25, 'VAT_LI', 'phan_I'),
  ('KHUNG_KHTN_2026', 'dung_sai',       'biet',     1, 1.00, 'VAT_LI', 'phan_II'),
  ('KHUNG_KHTN_2026', 'dung_sai',       'hieu',     1, 1.00, 'VAT_LI', 'phan_II'),
  ('KHUNG_KHTN_2026', 'dung_sai',       'van_dung', 2, 1.00, 'VAT_LI', 'phan_II'),
  ('KHUNG_KHTN_2026', 'tra_loi_ngan',   'biet',     2, 0.25, 'VAT_LI', 'phan_III'),
  ('KHUNG_KHTN_2026', 'tra_loi_ngan',   'hieu',     2, 0.25, 'VAT_LI', 'phan_III'),
  ('KHUNG_KHTN_2026', 'tra_loi_ngan',   'van_dung', 2, 0.25, 'VAT_LI', 'phan_III')
ON CONFLICT (ma_khuon, dinh_dang_cau, muc_do, phan_thi, ma_chu_de) DO NOTHING;

COMMIT;

-- ===== SOURCE: database/migrations/018_grants.sql =====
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

-- ===== SOURCE: database/migrations/019_mock_exam_enhancements.sql =====
-- ============================================================================
-- 019_mock_exam_enhancements.sql — Nâng cấp cho Chức năng Thi thử (Mock Exam)
-- ============================================================================
BEGIN;

-- Bổ sung môn Tiếng Anh. Hệ thống không hỗ trợ môn Ngữ văn.
INSERT INTO mon_hoc (ma_mon, ma_khoa, ten_mon, thu_tu, he_so_diem, la_mon_bat_buoc) VALUES
  ('TIENG_ANH', 'THPTQG2026', 'Tiếng Anh', 7, 1.00, false)
ON CONFLICT (ma_mon) DO NOTHING;

-- Index phục vụ tìm nhanh các phiên thi đang làm (`dang_lam`) đã quá hạn nộp (`han_nop_luc`)
CREATE INDEX IF NOT EXISTS bai_lam_expired_open_exam_idx
  ON bai_lam (han_nop_luc)
  WHERE trang_thai = 'dang_lam' AND ma_de IS NOT NULL AND han_nop_luc IS NOT NULL;

-- Index phục vụ thống kê phổ điểm & bảng xếp hạng cho lượt thi hợp lệ (`da_cham`)
CREATE INDEX IF NOT EXISTS bai_lam_valid_exam_stats_idx
  ON bai_lam (ma_de, tong_diem DESC, thoi_gian_lam_giay ASC, thoi_gian_nop ASC)
  WHERE trang_thai = 'da_cham' AND ma_de IS NOT NULL AND tong_diem IS NOT NULL AND la_lam_thu = false;

-- Index phục vụ lọc đề thi theo năm, môn, loại đề, trạng thái
CREATE INDEX IF NOT EXISTS de_thi_filter_idx
  ON de_thi (trang_thai, ma_mon, loai_de, nam, muc_truy_cap);

-- Nâng cấp view `de_thi_day_du`: Đọc cấu trúc phần từ `de_thi.quy_tac_cham_diem` và `cau_hoi_trong_de`.
CREATE OR REPLACE VIEW de_thi_day_du AS
SELECT
  d.ma_de,
  d.tieu_de,
  d.ma_mon,
  d.loai_de,
  d.thoi_gian_phut,
  d.trang_thai,
  d.thang_diem,
  d.nguong_dat,
  d.phien_ban,
  d.muc_truy_cap,
  COALESCE(
    CASE
      WHEN jsonb_typeof(d.quy_tac_cham_diem -> 'phan_thi') = 'array'
           AND jsonb_array_length(d.quy_tac_cham_diem -> 'phan_thi') > 0
      THEN jsonb_array_length(d.quy_tac_cham_diem -> 'phan_thi')
      ELSE c.so_phan_thuc_te
    END,
    0
  )::int                                                AS so_phan,
  COALESCE(c.so_cau, 0)                                 AS so_cau_thuc_te,
  COALESCE(c.tong_diem_toi_da, 0)                       AS tong_diem_toi_da,
  m.ten_mon                                             AS ten_mon,
  COALESCE(c.so_cau_biet, 0)                            AS so_cau_biet,
  COALESCE(c.so_cau_hieu, 0)                            AS so_cau_hieu,
  COALESCE(c.so_cau_van_dung, 0)                        AS so_cau_van_dung,
  CASE
    WHEN COALESCE(c.so_cau, 0) = 0 THEN 'hon_hop'
    WHEN COALESCE(c.so_cau_van_dung, 0)::numeric / GREATEST(c.so_cau, 1) >= 0.45 THEN 'van_dung'
    WHEN COALESCE(c.so_cau_biet, 0)::numeric / GREATEST(c.so_cau, 1) >= 0.60 THEN 'biet'
    WHEN COALESCE(c.so_cau_hieu, 0)::numeric / GREATEST(c.so_cau, 1) >= 0.50 THEN 'hieu'
    ELSE 'hon_hop'
  END                                                   AS muc_do_de,
  COALESCE(att.so_luot_thi, 0)                          AS so_luot_thi
FROM de_thi d
LEFT JOIN mon_hoc m ON m.ma_mon = d.ma_mon
LEFT JOIN (
  SELECT
    ctd.ma_de,
    count(DISTINCT ctd.phan_thi)::int AS so_phan_thuc_te,
    count(*)::int AS so_cau,
    sum(ctd.diem_toi_da) AS tong_diem_toi_da,
    count(*) FILTER (WHERE q.muc_do = 'biet')::int AS so_cau_biet,
    count(*) FILTER (WHERE q.muc_do = 'hieu')::int AS so_cau_hieu,
    count(*) FILTER (WHERE q.muc_do = 'van_dung')::int AS so_cau_van_dung
  FROM cau_hoi_trong_de ctd
  JOIN cau_hoi q ON q.ma_cau_hoi = ctd.ma_cau_hoi
  GROUP BY ctd.ma_de
) c ON c.ma_de = d.ma_de
LEFT JOIN (
  SELECT
    bl.ma_de,
    count(*)::int AS so_luot_thi
  FROM bai_lam bl
  WHERE bl.trang_thai = 'da_cham'
    AND bl.tong_diem IS NOT NULL
    AND bl.la_lam_thu = false
  GROUP BY bl.ma_de
) att ON att.ma_de = d.ma_de;

GRANT SELECT ON TABLE de_thi_day_du TO scholyx_user;

COMMIT;

-- ===== SOURCE: database/seeds/020_seed_mock_exam_and_test_data.sql =====
-- ============================================================================
-- 020_seed_mock_exam_and_test_data.sql — Dữ liệu thử nghiệm tích hợp toàn diện
--
-- Bao gồm:
-- 1. Seed 10 tài khoản kiểm thử (1 Admin QTV, 1 QTND, 2 Học sinh VIP, 6 Học sinh Free)
--    với mật khẩu băm chuẩn Argon2id; không xóa tài khoản khác.
-- 2. Mở rộng ngân hàng câu hỏi và bài luyện tập cho 7 môn THPT được hỗ trợ:
--    Chỉ có 3 dạng câu hỏi trắc nghiệm/điền số (nhieu_lua_chon, dung_sai, tra_loi_ngan)
--    và 3 mức độ nhận thức (biet, hieu, van_dung).
-- 3. Hệ thống 10 đề thi thử THPT chuẩn:
--    - DE_TOAN_MINH_HOA_2026 (Toán - chuẩn 3 phần, 10.00 điểm, 31 lượt thi hợp lệ -> Mở phổ điểm)
--    - DE_VAT_LI_THPT_2026 (Vật lí - chuẩn 3 phần, 10.00 điểm, 30 lượt thi hợp lệ -> Mở phổ điểm)
--    - DE_HOA_HOC_THPT_2026 (Hóa học - chuẩn 3 phần, 10.00 điểm, 29 lượt thi hợp lệ -> Chưa mở phổ điểm)
--    - DE_SINH_HOC_THPT_2026 (Sinh học - chuẩn 3 phần, 10.00 điểm)
--    - DE_LICH_SU_THPT_2026 (Lịch sử - chuẩn 3 phần, 10.00 điểm)
--    - DE_DIA_LI_THPT_2026 (Địa lí - chuẩn 3 phần, 10.00 điểm)
--    - DE_TIENG_ANH_THPT_2026 (Tiếng Anh - chuẩn trắc nghiệm, 10.00 điểm)
--    - DE_TOAN_VIP_CHUYEN_SAU_2026 (Toán VIP Vận dụng cao - 10.00 điểm, kiểm thử quyền VIP)
--    - DE_TOAN_CO_BAN_2025 (Toán Nhận biết năm 2025 - 10.00 điểm, kiểm thử lọc theo năm & độ khó)
-- 4. Lịch sử bài làm, câu trả lời chi tiết, sổ câu sai, tiến độ chủ đề và hoạt động học tập
--    nhất quán 100% với quy tắc chấm điểm BR-SCORE.
--
-- Idempotent: Có thể chạy lại nhiều lần mà không gây trùng lặp hoặc lỗi khóa ngoại.
-- ============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Khởi tạo 10 tài khoản thử nghiệm chuẩn RBAC (Argon2id hashes)
-- ---------------------------------------------------------------------------
INSERT INTO accounts (
  id, full_name, email, phone, grade, password_hash, status,
  consent_terms_version, consent_privacy_version, last_login_at
) VALUES
  (
    '10000000-0000-4000-8000-000000000001',
    'Nguyễn Quản Trị Hệ Thống (QTV)',
    'admin.qtv@scholyx.edu.vn',
    '0901000001',
    NULL,
    '$argon2id$v=19$m=65536,t=3,p=4$Z1mRxnhtOSL1pCUEsek/mw$VPjdw1bHAnS0wfccfIUAti4+pf5PbwGA2RwCQtUsxk8',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '1 hour'
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    'Trần Quản Trị Nội Dung (QTND)',
    'editor.qtnd@scholyx.edu.vn',
    '0901000002',
    NULL,
    '$argon2id$v=19$m=65536,t=3,p=4$5U0jYHdimoWypuCfAJaiRQ$6GEQY8nLNn+64pdKAKLyhZSGLd+qbEs7/XocITjhVUY',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '2 hours'
  ),
  (
    '10000000-0000-4000-8000-000000000003',
    'Lê Hoàng Minh (Học sinh VIP 1)',
    'vip1.hocsinh@scholyx.edu.vn',
    '0901000003',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$9g1bZNUAbnTrHzFB15Pu9g$FC+7fKlya6R4dhZCDIu2NGB9a5BW7XgLnbj62KjBZhA',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '30 minutes'
  ),
  (
    '10000000-0000-4000-8000-000000000004',
    'Phạm Ngọc Anh (Học sinh VIP 2)',
    'vip2.hocsinh@scholyx.edu.vn',
    '0901000004',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$GSk+zzOfzRA/H45N1an10A$geENNk7Vhsgf1ZbTglWEkJofbE++a/1dTIXn1thmGCg',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '45 minutes'
  ),
  (
    '10000000-0000-4000-8000-000000000005',
    'Vũ Đức Thắng (Học sinh Free 1)',
    'free1.hocsinh@scholyx.edu.vn',
    '0901000005',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$d8HusriQsyNxnpvY0+/Tuw$61DtVoZcFp1+4fb1WIJcBkQrofVabF5CkxOlmdIqlCc',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '3 hours'
  ),
  (
    '10000000-0000-4000-8000-000000000006',
    'Đặng Thu Thảo (Học sinh Free 2)',
    'free2.hocsinh@scholyx.edu.vn',
    '0901000006',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$oGt09wnlyLzKuiTV1yEDcQ$TtQy9HlHSleV2KM3JvEgPt8tFKx4ScYJdo9/fkxaQ1w',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '4 hours'
  ),
  (
    '10000000-0000-4000-8000-000000000007',
    'Bùi Quang Huy (Học sinh Free 3)',
    'free3.hocsinh@scholyx.edu.vn',
    '0901000007',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$oVT/u8Xmi24MYSA2qexFRA$8b7v/U5PomgOFX3RjCnQG1uLzYYGzgV8jU3lOZhts0g',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '5 hours'
  ),
  (
    '10000000-0000-4000-8000-000000000008',
    'Hoàng Khánh Linh (Học sinh Free 4)',
    'free4.hocsinh@scholyx.edu.vn',
    '0901000008',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$wB7arJiWvGBL10V0O3Mocg$fPPOFAh9LcW+D5RRjfqLDyvo/qEu/3tgy5MWxbEVwQs',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '6 hours'
  ),
  (
    '10000000-0000-4000-8000-000000000009',
    'Đỗ Tuấn Kiệt (Học sinh Free 5)',
    'free5.hocsinh@scholyx.edu.vn',
    '0901000009',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$6bwQlCoh3ZLXL/YZXpoAOw$ZpcZqtjLPKMoAZ3H1Cd8hhUMlwAlRR/wCwEYamKKqbc',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '7 hours'
  ),
  (
    '10000000-0000-4000-8000-000000000010',
    'Ngô Bảo Châu Anh (Học sinh Free 6)',
    'free6.hocsinh@scholyx.edu.vn',
    '0901000010',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$VJ6IloVbzRE/Xuf9Zg1WzA$hxkBvb53UfNlIN2q/yWUyuqalKEzEp5g+8jRXyDWZqo',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '8 hours'
  )
ON CONFLICT (email) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  status = 'active',
  grade = EXCLUDED.grade;

-- Phân quyền RBAC cho 10 tài khoản
DELETE FROM account_roles
WHERE account_id IN (
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000004',
  '10000000-0000-4000-8000-000000000005',
  '10000000-0000-4000-8000-000000000006',
  '10000000-0000-4000-8000-000000000007',
  '10000000-0000-4000-8000-000000000008',
  '10000000-0000-4000-8000-000000000009',
  '10000000-0000-4000-8000-000000000010'
);

INSERT INTO account_roles (account_id, role_id) VALUES
  ('10000000-0000-4000-8000-000000000001', 'qtv'),
  ('10000000-0000-4000-8000-000000000002', 'qtnd'),
  ('10000000-0000-4000-8000-000000000003', 'student'),
  ('10000000-0000-4000-8000-000000000004', 'student'),
  ('10000000-0000-4000-8000-000000000005', 'student'),
  ('10000000-0000-4000-8000-000000000006', 'student'),
  ('10000000-0000-4000-8000-000000000007', 'student'),
  ('10000000-0000-4000-8000-000000000008', 'student'),
  ('10000000-0000-4000-8000-000000000009', 'student'),
  ('10000000-0000-4000-8000-000000000010', 'student')
ON CONFLICT (account_id, role_id) DO NOTHING;

-- Hồ sơ học sinh (student_profiles) cho 8 học sinh
INSERT INTO student_profiles (account_id, school, province, selected_subjects, target_scores, target_exam_date, ai_personalization) VALUES
  ('10000000-0000-4000-8000-000000000003', 'THPT Chuyên Hà Nội - Amsterdam', 'Hà Nội', ARRAY['TOAN','VAT_LI','HOA_HOC'], '{"TOAN":9.2,"VAT_LI":9.0,"HOA_HOC":9.0}'::jsonb, '2026-06-25', true),
  ('10000000-0000-4000-8000-000000000004', 'THPT Chuyên Lê Hồng Phong', 'TP. Hồ Chí Minh', ARRAY['TOAN','HOA_HOC','SINH_HOC'], '{"TOAN":9.0,"HOA_HOC":9.2,"SINH_HOC":9.0}'::jsonb, '2026-06-25', true),
  ('10000000-0000-4000-8000-000000000005', 'THPT Chu Văn An', 'Hà Nội', ARRAY['TOAN','VAT_LI','TIENG_ANH'], '{"TOAN":8.5,"VAT_LI":8.0,"TIENG_ANH":8.5}'::jsonb, '2026-06-25', true),
  ('10000000-0000-4000-8000-000000000006', 'THPT Phan Châu Trinh', 'Đà Nẵng', ARRAY['TOAN','TIENG_ANH'], '{"TOAN":8.0,"TIENG_ANH":8.5}'::jsonb, '2026-06-25', true),
  ('10000000-0000-4000-8000-000000000007', 'THPT Quốc Học Huế', 'Thừa Thiên Huế', ARRAY['TOAN','LICH_SU','DIA_LI'], '{"TOAN":8.0,"LICH_SU":8.5,"DIA_LI":8.5}'::jsonb, '2026-06-25', true),
  ('10000000-0000-4000-8000-000000000008', 'THPT Thái Phiên', 'Hải Phòng', ARRAY['TOAN','VAT_LI','HOA_HOC'], '{"TOAN":8.0,"VAT_LI":7.8,"HOA_HOC":8.0}'::jsonb, '2026-06-25', true),
  ('10000000-0000-4000-8000-000000000009', 'THPT Châu Văn Liêm', 'Cần Thơ', ARRAY['TOAN','SINH_HOC','HOA_HOC'], '{"TOAN":7.5,"SINH_HOC":8.0,"HOA_HOC":7.8}'::jsonb, '2026-06-25', false),
  ('10000000-0000-4000-8000-000000000010', 'THPT Lương Thế Vinh', 'Đồng Nai', ARRAY['TOAN','LICH_SU'], '{"TOAN":7.5,"LICH_SU":8.0}'::jsonb, '2026-06-25', true)
ON CONFLICT (account_id) DO UPDATE SET
  school = EXCLUDED.school,
  province = EXCLUDED.province,
  selected_subjects = EXCLUDED.selected_subjects;

-- Cấp gói VIP/PRE còn hạn cho đúng 2 tài khoản VIP (vip1 và vip2)
INSERT INTO dang_ky_pre (
  ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat
) VALUES
  (
    'DK_VIP_SEED_01',
    '10000000-0000-4000-8000-000000000003',
    'PRE_365',
    NOW() - INTERVAL '15 days',
    NOW() + INTERVAL '350 days',
    'active',
    'thanh_toan'
  ),
  (
    'DK_VIP_SEED_02',
    '10000000-0000-4000-8000-000000000004',
    'PRE_90',
    NOW() - INTERVAL '5 days',
    NOW() + INTERVAL '85 days',
    'active',
    'thanh_toan'
  )
ON CONFLICT (ma_dang_ky) DO UPDATE SET
  ngay_het_han = EXCLUDED.ngay_het_han,
  trang_thai = 'active';

-- ---------------------------------------------------------------------------
-- 2. Bổ sung Chủ đề, Ngân hàng câu hỏi & Câu hỏi cho 7 môn THPT
-- ---------------------------------------------------------------------------
INSERT INTO chu_de (ma_chu_de, ma_mon, ten_chu_de, la_trong_tam, khoi_lop, thu_tu, trang_thai) VALUES
  ('ANH_GRAMMAR', 'TIENG_ANH', 'Ngữ pháp trọng tâm & Thì động từ',      true, 12, 1, 'published'),
  ('ANH_READING', 'TIENG_ANH', 'Đọc hiểu học thuật & Từ vựng theo chủ đề', true, 12, 2, 'published')
ON CONFLICT (ma_chu_de) DO NOTHING;

INSERT INTO ngan_hang_cau_hoi (ma_ngan_hang, ten_ngan_hang, ma_mon, ma_chu_de, muc_truy_cap, trang_thai) VALUES
  ('NH_ANH_2026', 'Ngân hàng câu hỏi Tiếng Anh THPT 2026', 'TIENG_ANH', 'ANH_GRAMMAR', 'free', 'active')
ON CONFLICT (ma_ngan_hang) DO NOTHING;

-- Bổ sung câu hỏi đầy đủ các môn, dạng thức và mức độ nhận thức
INSERT INTO cau_hoi (
  ma_cau_hoi, ma_ngan_hang, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
  du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, sai_so_cho_phep, huong_dan_cham, muc_truy_cap, trang_thai
) VALUES
  -- Toán bổ sung (để có đề chuẩn 10 điểm và đề VIP)
  (
    'CH_TOAN_11', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Đồ thị hàm số y = (2x + 1)/(x - 1) có đường tiệm cận ngang là:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["x = 1", "y = 2", "y = -1", "x = 2"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Ta có lim(x->±∞) (2x + 1)/(x - 1) = 2 nên đường thẳng y = 2 là tiệm cận ngang của đồ thị hàm số.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_12', 'NH_TOAN_2026', 'TOAN_HHKG',
    'Cho hình chóp S.ABC có đáy ABC là tam giác vuông tại B, AB = 3, BC = 4, SA vuông góc với đáy và SA = 5. Thể tích khối chóp S.ABC bằng bao nhiêu?',
    'tra_loi_ngan', 'hieu',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "10"}'::jsonb,
    'Diện tích đáy S_ABC = 1/2 × AB × BC = 1/2 × 3 × 4 = 6. Thể tích V = 1/3 × SA × S_ABC = 1/3 × 5 × 6 = 10.',
    true, 0.01, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_13', 'NH_TOAN_2026', 'TOAN_NT',
    'Cho hàm số f(x) = 3x^2 - 2x + 1. Xét tính đúng sai của các mệnh đề sau:',
    'dung_sai', 'van_dung',
    '{"menh_de": [{"id": "a", "text": "Hàm số F(x) = x^3 - x^2 + x là một nguyên hàm của f(x)"}, {"id": "b", "text": "Tích phân từ 0 đến 1 của f(x)dx bằng 1"}, {"id": "c", "text": "f(0) = 0"}, {"id": "d", "text": "Đạo hàm f''(1) = 4"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'F''(x) = 3x^2 - 2x + 1 = f(x) (a Đúng); ∫(0->1) f(x)dx = [x^3 - x^2 + x](0->1) = 1 (b Đúng); f(0) = 1 ≠ 0 (c Sai); f''(x) = 6x - 2 => f''(1) = 4 (d Đúng).',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_VIP_01', 'NH_TOAN_2026', 'TOAN_KSHS',
    '[VIP Vận dụng cao] Tìm số giá trị nguyên của tham số m thuộc [-10; 10] để hàm số y = x^3 - 3mx^2 + 3(m^2 - 1)x + 1 đồng biến trên khoảng (2; +∞).',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": "giá trị"}'::jsonb,
    '{"gia_tri": "12"}'::jsonb,
    'Ta có y'' = 3(x - m - 1)(x - m + 1). Để hàm số đồng biến trên (2; +∞) thì nghiệm lớn hơn m + 1 ≤ 2 <=> m ≤ 1. Với m nguyên thuộc [-10; 10], m thuộc {-10, -9, ..., 1} nên có 12 giá trị.',
    true, 0, NULL, 'vip', 'published'
  ),

  -- Vật lí bổ sung
  (
    'CH_LI_05', 'NH_LI_2026', 'LI_SD',
    'Trong chân không, sóng điện từ có bước sóng nào sau đây thuộc vùng ánh sáng nhìn thấy?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["0,55 μm", "10 nm", "2 mm", "15 m"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    'Ánh sáng nhìn thấy có bước sóng nằm trong khoảng từ 0,38 μm đến 0,76 μm. Vậy 0,55 μm thuộc vùng ánh sáng nhìn thấy.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_LI_06', 'NH_LI_2026', 'LI_DT',
    'Đặt điện áp xoay chiều u = 200√2 cos(100πt) (V) vào hai đầu đoạn mạch chỉ có điện trở thuần R = 100 Ω. Xét tính đúng sai của các mệnh đề sau:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Điện áp hiệu dụng hai đầu đoạn mạch là 200 V"}, {"id": "b", "text": "Cường độ dòng điện hiệu dụng trong mạch là 2 A"}, {"id": "c", "text": "Dòng điện lệch pha π/2 so với điện áp"}, {"id": "d", "text": "Công suất tiêu thụ của đoạn mạch là 400 W"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'U = 200 V (a Đúng); I = U/R = 200/100 = 2 A (b Đúng); mạch chỉ có R nên u và i cùng pha (c Sai); P = U.I = 200 × 2 = 400 W (d Đúng).',
    true, NULL, NULL, 'free', 'published'
  ),

  -- Hóa học bổ sung
  (
    'CH_HOA_04', 'NH_HOA_2026', 'HOA_VOCO',
    'Kim loại nào sau đây có tính dẫn điện tốt nhất trong tất cả các kim loại?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["Đồng (Cu)", "Bạc (Ag)", "Vàng (Au)", "Nhôm (Al)"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Thứ tự dẫn điện giảm dần của các kim loại là: Ag > Cu > Au > Al > Fe. Do đó Bạc (Ag) dẫn điện tốt nhất.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_HOA_05', 'NH_HOA_2026', 'HOA_HUUCO',
    'Đun nóng 6,0 gam CH3COOH với 6,0 gam C2H5OH (có H2SO4 đặc làm xúc tác) với hiệu suất phản ứng este hóa đạt 60%. Khối lượng este etyl axetat thu được bằng bao nhiêu gam? (Làm tròn 2 chữ số thập phân)',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": "gam"}'::jsonb,
    '{"gia_tri": "5.28"}'::jsonb,
    'n_CH3COOH = 6/60 = 0,1 mol; n_C2H5OH = 6/46 ≈ 0,13 mol. Hiệu suất tính theo CH3COOH: n_este = 0,1 × 60% = 0,06 mol. Khối lượng este = 0,06 × 88 = 5,28 gam.',
    true, 0.02, NULL, 'free', 'published'
  ),

  -- Sinh học bổ sung
  (
    'CH_SINH_03', 'NH_SINH_2026', 'SINH_DT',
    'Ở đậu Hà Lan, alen A quy định hạt vàng trội hoàn toàn so với alen a quy định hạt xanh. Phép lai Aa × Aa cho đời con F1. Xét tính đúng sai của các mệnh đề sau:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Tỉ lệ kiểu gen ở F1 là 1AA : 2Aa : 1aa"}, {"id": "b", "text": "Tỉ lệ kiểu hình ở F1 là 3 hạt vàng : 1 hạt xanh"}, {"id": "c", "text": "Tất cả các hạt vàng ở F1 đều có kiểu gen đồng hợp AA"}, {"id": "d", "text": "Xác suất thu được hạt xanh ở F1 là 25%"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'Aa × Aa -> 1/4 AA : 2/4 Aa : 1/4 aa (a Đúng), kiểu hình 3 vàng : 1 xanh (b Đúng, d Đúng). Hạt vàng gồm cả AA và Aa nên c Sai.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_SINH_04', 'NH_SINH_2026', 'SINH_TB',
    'Bào quan nào sau đây được mệnh danh là "nhà máy điện" cung cấp năng lượng ATP cho tế bào nhân thực?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["Ribôxôm", "Ti thể", "Bộ máy Gôngi", "Lưới nội chất"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Ti thể là nơi diễn ra quá trình hô hấp tế bào tạo phần lớn ATP cung cấp cho các hoạt động sống.',
    true, NULL, NULL, 'free', 'published'
  ),

  -- Lịch sử bổ sung
  (
    'CH_SU_02', 'NH_SU_2026', 'SU_VN',
    'Xét tính đúng sai của các mệnh đề lịch sử về Cách mạng tháng Tám năm 1945 ở Việt Nam:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Ngày 2/9/1945, Chủ tịch Hồ Chí Minh đọc Bản Tuyên ngôn Độc lập tại Quảng trường Ba Đình"}, {"id": "b", "text": "Cách mạng tháng Tám đã lật đổ chế độ phong kiến tồn tại hàng ngàn năm ở Việt Nam"}, {"id": "c", "text": "Tổng khởi nghĩa diễn ra sau khi Chiến tranh thế giới thứ hai vẫn chưa kết thúc ở châu Âu"}, {"id": "d", "text": "Thắng lợi của Cách mạng tháng Tám mở ra kỷ nguyên độc lập, tự do cho dân tộc"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'Tổng khởi nghĩa tháng 8/1945 nổ ra khi phát xít Nhật đầu hàng Đồng minh (sau khi chiến tranh ở châu Âu đã kết thúc vào tháng 5/1945), nên mệnh đề c Sai; a, b, d Đúng.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_SU_03', 'NH_SU_2026', 'SU_TG',
    'Tổ chức Liên hợp quốc (UN) chính thức được thành lập vào năm nào?',
    'tra_loi_ngan', 'biet',
    '{"don_vi": "năm"}'::jsonb,
    '{"gia_tri": "1945"}'::jsonb,
    'Ngày 24/10/1945, bản Hiến chương Liên hợp quốc chính thức có hiệu lực, đánh dấu sự thành lập Liên hợp quốc.',
    true, 0, NULL, 'free', 'published'
  ),

  -- Địa lí bổ sung
  (
    'CH_DIA_02', 'NH_DIA_2026', 'DI_TN',
    'Xét tính đúng sai của các mệnh đề về đặc điểm địa hình và thiên nhiên Việt Nam:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Địa hình đồi núi chiếm khoảng 3/4 diện tích phần đất liền nhưng chủ yếu là đồi núi thấp"}, {"id": "b", "text": "Hướng núi chính ở vùng Tây Bắc là hướng vòng cung"}, {"id": "c", "text": "Thiên nhiên Việt Nam phân hóa đa dạng theo chiều Bắc - Nam và Đông - Tây"}, {"id": "d", "text": "Biển Đông góp phần làm tăng độ ẩm tương đối của không khí nước ta"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": false, "c": true, "d": true}}'::jsonb,
    'Vùng núi Tây Bắc có hướng chính là Tây Bắc - Đông Nam (không phải vòng cung, hướng vòng cung là của vùng Đông Bắc). Vậy a Đúng, b Sai, c Đúng, d Đúng.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_DIA_03', 'NH_DIA_2026', 'DI_KT',
    'Giả sử tổng sản phẩm trong nước (GDP) của một quốc gia là 420 tỉ USD và quy mô dân số là 100 triệu người. GDP bình quân đầu người của quốc gia đó bằng bao nhiêu nghìn USD/người?',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": "nghìn USD"}'::jsonb,
    '{"gia_tri": "4.2"}'::jsonb,
    'GDP bình quân đầu người = 420 tỉ USD / 100 triệu người = 4200 USD = 4,2 nghìn USD/người.',
    true, 0.01, NULL, 'free', 'published'
  ),

  -- Tiếng Anh bổ sung
  (
    'CH_ANH_01', 'NH_ANH_2026', 'ANH_GRAMMAR',
    'Choose the correct answer: By the time we arrived at the conference hall, the keynote speaker ______ his presentation.',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["has already started", "had already started", "was starting", "will have started"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Cấu trúc "By the time + S + V2/ed, S + had + V3/ed" diễn tả một hành động đã hoàn tất trước một thời điểm hoặc hành động khác trong quá khứ.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_ANH_02', 'NH_ANH_2026', 'ANH_READING',
    'Read the following statements about Artificial Intelligence in Education and decide whether each proposition is True or False:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Adaptive learning platforms can personalize study paths based on student performance."}, {"id": "b", "text": "The word ''autonomous'' is closest in meaning to ''dependent''."}, {"id": "c", "text": "Immediate feedback helps learners identify and correct their mistakes early."}, {"id": "d", "text": "In standard English grammar, ''despite'' is followed by a noun phrase or V-ing."}]}'::jsonb,
    '{"menh_de": {"a": true, "b": false, "c": true, "d": true}}'::jsonb,
    '''Autonomous'' đồng nghĩa với ''independent'' (tự chủ/độc lập), trái nghĩa với ''dependent'' nên b Sai; a, c, d Đúng.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_ANH_03', 'NH_ANH_2026', 'ANH_GRAMMAR',
    'How many syllables are there in the English word "university"? Enter a number:',
    'tra_loi_ngan', 'biet',
    '{"don_vi": "syllables"}'::jsonb,
    '{"gia_tri": "5"}'::jsonb,
    'Từ "u-ni-ver-si-ty" (/ˌjuː.nɪˈvɜː.sə.ti/) có 5 âm tiết.',
    true, 0, NULL, 'free', 'published'
  )
ON CONFLICT (ma_cau_hoi) DO UPDATE SET
  noi_dung = EXCLUDED.noi_dung,
  du_lieu_cau_hoi = EXCLUDED.du_lieu_cau_hoi,
  dap_an_dung = EXCLUDED.dap_an_dung,
  loi_giai = EXCLUDED.loi_giai,
  trang_thai = 'published';

-- ---------------------------------------------------------------------------
-- 3. Hoàn thiện cấu trúc Đề thi thử THPT cho 7 môn (Thang điểm chuẩn)
-- ---------------------------------------------------------------------------
INSERT INTO de_thi (
  ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, trang_thai,
  thang_diem, nguong_dat, nam, so_lan_lam_toi_da, hien_dap_an, muc_truy_cap, ma_khoa, quy_tac_cham_diem
) VALUES
  (
    'DE_TOAN_MINH_HOA_2026', 'TOAN',
    'Đề thi thử THPT Quốc gia 2026 — Môn Toán (Đề chuẩn 3 phần)',
    'thi_thu', 90, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":0.25,"dung_sai":1.0,"tra_loi_ngan":0.5,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":0.25,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":1.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":0.5,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_VAT_LI_THPT_2026', 'VAT_LI',
    'Đề thi thử THPT Quốc gia 2026 — Môn Vật lí (Đề chuẩn QĐ 764)',
    'thi_thu', 50, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":2.0,"dung_sai":4.0,"tra_loi_ngan":2.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":2,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":2.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":2.0,"diem_moi_cau":2.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_HOA_HOC_THPT_2026', 'HOA_HOC',
    'Đề thi thử THPT Quốc gia 2026 — Môn Hóa học (Đề chuẩn 3 phần)',
    'thi_thu', 50, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":2.0,"dung_sai":4.0,"tra_loi_ngan":2.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":2,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":2.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":2.0,"diem_moi_cau":2.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_SINH_HOC_THPT_2026', 'SINH_HOC',
    'Đề thi thử THPT Quốc gia 2026 — Môn Sinh học (Di truyền & Tế bào)',
    'thi_thu', 50, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":3.0,"dung_sai":4.0,"tra_loi_ngan":3.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_LICH_SU_THPT_2026', 'LICH_SU',
    'Đề thi thử THPT Quốc gia 2026 — Môn Lịch sử (Việt Nam & Thế giới)',
    'thi_thu', 50, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":3.0,"dung_sai":4.0,"tra_loi_ngan":3.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai tư liệu lịch sử","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_DIA_LI_THPT_2026', 'DIA_LI',
    'Đề thi thử THPT Quốc gia 2026 — Môn Địa lí (Tự nhiên & Kinh tế)',
    'thi_thu', 50, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":3.0,"dung_sai":4.0,"tra_loi_ngan":3.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn số liệu","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_TIENG_ANH_THPT_2026', 'TIENG_ANH',
    'Đề thi thử THPT Quốc gia 2026 — Môn Tiếng Anh (Chuẩn Đánh Giá Năng Lực)',
    'thi_thu', 50, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":3.0,"dung_sai":4.0,"tra_loi_ngan":3.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Part I. Multiple Choice (Lexico & Grammar)","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Part II. Reading Comprehension True/False","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Part III. Short Answer","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_TOAN_VIP_CHUYEN_SAU_2026', 'TOAN',
    '[VIP] Đề thi thử Chuyên sâu Toán 2026 — Chinh phục điểm 9+ Vận dụng cao',
    'chuyen_de', 90, 'published', 10.00, 7.00, 2026, 5, 'sau_khi_nop', 'vip', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":0.25,"dung_sai":4.0,"tra_loi_ngan":2.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_II","ten_phan":"Phần I. Đúng/Sai nâng cao","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":2,"phan_thi":"phan_III","ten_phan":"Phần II. Trả lời ngắn vận dụng cao","thu_tu":2,"so_cau":3,"thoi_gian_phut":null,"thang_diem":6.0,"diem_moi_cau":2.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_TOAN_CO_BAN_2025', 'TOAN',
    'Đề luyện nền tảng Toán THPT 2025 — Mức độ Nhận biết cơ bản',
    'luyen_de', 45, 'published', 10.00, 5.00, 2025, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":2.0,"dung_sai":4.0,"tra_loi_ngan":0.5,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhận biết","thu_tu":1,"so_cau":3,"thoi_gian_phut":null,"thang_diem":6.0,"diem_moi_cau":2.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Đúng/Sai nhận biết","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}}]}'::jsonb
  )
ON CONFLICT (ma_de) DO UPDATE SET
  tieu_de = EXCLUDED.tieu_de,
  loai_de = EXCLUDED.loai_de,
  thoi_gian_phut = EXCLUDED.thoi_gian_phut,
  trang_thai = EXCLUDED.trang_thai,
  thang_diem = EXCLUDED.thang_diem,
  nam = EXCLUDED.nam,
  muc_truy_cap = EXCLUDED.muc_truy_cap,
  quy_tac_cham_diem = EXCLUDED.quy_tac_cham_diem;

-- Liên kết câu hỏi vào các đề thi (`cau_hoi_trong_de`)
-- Lưu ý: Giữ nguyên 3 câu của DE_TOAN_MINH_HOA_2026 như 017_seed_domain.sql để tương thích tuyệt đối với mọi test hiện có.
INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da) VALUES
  -- Vật lí (Tổng 10.00 điểm)
  ('DE_VAT_LI_THPT_2026', 'CH_LI_01', 'phan_I',   1, 2.00),
  ('DE_VAT_LI_THPT_2026', 'CH_LI_04', 'phan_I',   2, 2.00),
  ('DE_VAT_LI_THPT_2026', 'CH_LI_02', 'phan_II',  3, 4.00),
  ('DE_VAT_LI_THPT_2026', 'CH_LI_03', 'phan_III', 4, 2.00),

  -- Hóa học (Tổng 10.00 điểm)
  ('DE_HOA_HOC_THPT_2026', 'CH_HOA_01', 'phan_I',   1, 2.00),
  ('DE_HOA_HOC_THPT_2026', 'CH_HOA_04', 'phan_I',   2, 2.00),
  ('DE_HOA_HOC_THPT_2026', 'CH_HOA_02', 'phan_II',  3, 4.00),
  ('DE_HOA_HOC_THPT_2026', 'CH_HOA_03', 'phan_III', 4, 2.00),

  -- Sinh học (Tổng 10.00 điểm)
  ('DE_SINH_HOC_THPT_2026', 'CH_SINH_01', 'phan_I',   1, 3.00),
  ('DE_SINH_HOC_THPT_2026', 'CH_SINH_03', 'phan_II',  2, 4.00),
  ('DE_SINH_HOC_THPT_2026', 'CH_SINH_02', 'phan_III', 3, 3.00),

  -- Lịch sử (Tổng 10.00 điểm)
  ('DE_LICH_SU_THPT_2026', 'CH_SU_01', 'phan_I',   1, 3.00),
  ('DE_LICH_SU_THPT_2026', 'CH_SU_02', 'phan_II',  2, 4.00),
  ('DE_LICH_SU_THPT_2026', 'CH_SU_03', 'phan_III', 3, 3.00),

  -- Địa lí (Tổng 10.00 điểm)
  ('DE_DIA_LI_THPT_2026', 'CH_DIA_01', 'phan_I',   1, 3.00),
  ('DE_DIA_LI_THPT_2026', 'CH_DIA_02', 'phan_II',  2, 4.00),
  ('DE_DIA_LI_THPT_2026', 'CH_DIA_03', 'phan_III', 3, 3.00),

  -- Tiếng Anh (Tổng 10.00 điểm)
  ('DE_TIENG_ANH_THPT_2026', 'CH_ANH_01', 'phan_I',   1, 3.00),
  ('DE_TIENG_ANH_THPT_2026', 'CH_ANH_02', 'phan_II',  2, 4.00),
  ('DE_TIENG_ANH_THPT_2026', 'CH_ANH_03', 'phan_III', 3, 3.00),

  -- Đề Toán VIP Chuyên sâu (4 câu vận dụng, Tổng 10.00 điểm)
  ('DE_TOAN_VIP_CHUYEN_SAU_2026', 'CH_TOAN_13',     'phan_II',  1, 4.00),
  ('DE_TOAN_VIP_CHUYEN_SAU_2026', 'CH_TOAN_03',     'phan_III', 2, 2.00),
  ('DE_TOAN_VIP_CHUYEN_SAU_2026', 'CH_TOAN_09',     'phan_III', 3, 2.00),
  ('DE_TOAN_VIP_CHUYEN_SAU_2026', 'CH_TOAN_VIP_01', 'phan_III', 4, 2.00),

  -- Đề Toán cơ bản 2025 (4 câu Nhận biết, Tổng 10.00 điểm)
  ('DE_TOAN_CO_BAN_2025', 'CH_TOAN_01', 'phan_I',  1, 2.00),
  ('DE_TOAN_CO_BAN_2025', 'CH_TOAN_05', 'phan_I',  2, 2.00),
  ('DE_TOAN_CO_BAN_2025', 'CH_TOAN_08', 'phan_I',  3, 2.00),
  ('DE_TOAN_CO_BAN_2025', 'CH_TOAN_06', 'phan_II', 4, 4.00)
ON CONFLICT (ma_de, ma_cau_hoi) DO UPDATE SET
  diem_toi_da = EXCLUDED.diem_toi_da;

-- ---------------------------------------------------------------------------
-- 4. Bổ sung bài luyện tập mẫu cho các môn
-- ---------------------------------------------------------------------------
INSERT INTO bai_luyen_tap (ma_bai, ma_chu_de, ten_bai, so_cau, muc_do, dinh_dang_cau, ma_mon, che_do_hoc, muc_truy_cap, trang_thai) VALUES
  ('BLT_LI_DD_01',      'LI_DD',      'Luyện tập Dao động điều hòa & Sóng cơ', 4, 'hon_hop', 'hon_hop', 'VAT_LI',    true, 'free', 'published'),
  ('BLT_HOA_HUUCO_01',  'HOA_HUUCO',  'Luyện tập Este - Lipit & Hóa vô cơ',    4, 'hon_hop', 'hon_hop', 'HOA_HOC',   true, 'free', 'published'),
  ('BLT_SINH_DT_01',    'SINH_DT',    'Luyện tập Quy luật di truyền phân tử',  3, 'hon_hop', 'hon_hop', 'SINH_HOC',  true, 'free', 'published'),
  ('BLT_ANH_GRAM_01',   'ANH_GRAMMAR','Luyện tập Ngữ pháp & Đọc hiểu Tiếng Anh', 3, 'hon_hop', 'hon_hop', 'TIENG_ANH', true, 'free', 'published')
ON CONFLICT (ma_bai) DO NOTHING;

INSERT INTO bai_luyen_tap_cau_hoi (ma_bai, ma_cau_hoi, thu_tu, diem_toi_da) VALUES
  ('BLT_LI_DD_01', 'CH_LI_01', 1, 0.25),
  ('BLT_LI_DD_01', 'CH_LI_02', 2, 1.00),
  ('BLT_LI_DD_01', 'CH_LI_03', 3, 0.50),
  ('BLT_LI_DD_01', 'CH_LI_04', 4, 0.25),
  ('BLT_HOA_HUUCO_01', 'CH_HOA_01', 1, 0.25),
  ('BLT_HOA_HUUCO_01', 'CH_HOA_02', 2, 1.00),
  ('BLT_HOA_HUUCO_01', 'CH_HOA_03', 3, 0.50),
  ('BLT_HOA_HUUCO_01', 'CH_HOA_04', 4, 0.25),
  ('BLT_SINH_DT_01', 'CH_SINH_01', 1, 0.25),
  ('BLT_SINH_DT_01', 'CH_SINH_02', 2, 0.50),
  ('BLT_SINH_DT_01', 'CH_SINH_03', 3, 1.00),
  ('BLT_ANH_GRAM_01', 'CH_ANH_01', 1, 0.25),
  ('BLT_ANH_GRAM_01', 'CH_ANH_02', 2, 1.00),
  ('BLT_ANH_GRAM_01', 'CH_ANH_03', 3, 0.50)
ON CONFLICT (ma_bai, ma_cau_hoi) WHERE ma_bai IS NOT NULL AND ma_bai_lam IS NULL DO NOTHING;

-- ---------------------------------------------------------------------------
-- 5. Sinh dữ liệu Lịch sử Thi thử & Câu trả lời nhất quán tuyệt đối để kiểm thử Phổ điểm:
--    - DE_VAT_LI_THPT_2026: chính xác 30 lượt thi hợp lệ (đạt mốc mở khóa 30 lượt)
--    - DE_HOA_HOC_THPT_2026: chính xác 29 lượt thi hợp lệ (chưa đạt mốc 30 lượt)
--    - DE_TOAN_MINH_HOA_2026: chính xác 31 lượt thi hợp lệ (vượt mốc 30 lượt)
--    Mỗi lượt đều có đầy đủ bản ghi `cau_tra_loi` khớp 100% với `tong_diem` theo BR-SCORE!
-- ---------------------------------------------------------------------------
DELETE FROM hoat_dong_hoc_tap WHERE ma_bai_lam LIKE 'BL_SEED_%' OR ma_bai_lam LIKE 'BL_EXAM_%';
DELETE FROM so_cau_sai WHERE ma_bai_lam LIKE 'BL_SEED_%' OR ma_bai_lam LIKE 'BL_EXAM_%';
DELETE FROM bai_lam WHERE ma_bai_lam LIKE 'BL_SEED_%' OR ma_bai_lam LIKE 'BL_EXAM_%';

DO $$
DECLARE
  student_ids uuid[] := ARRAY[
    '10000000-0000-4000-8000-000000000003'::uuid,
    '10000000-0000-4000-8000-000000000004'::uuid,
    '10000000-0000-4000-8000-000000000005'::uuid,
    '10000000-0000-4000-8000-000000000006'::uuid,
    '10000000-0000-4000-8000-000000000007'::uuid,
    '10000000-0000-4000-8000-000000000008'::uuid,
    '10000000-0000-4000-8000-000000000009'::uuid,
    '10000000-0000-4000-8000-000000000010'::uuid
  ];
  i integer;
  acc_id uuid;
  att_id text;
  started_ts timestamptz;
  submitted_ts timestamptz;
  dur_sec integer;
  q1_right boolean;
  q2_right boolean;
  tf_level integer; -- 1, 2, 3, 4 propositions right
  sa_right boolean;
  pts_q1 numeric(4,2);
  pts_q2 numeric(4,2);
  pts_tf numeric(4,2);
  pts_sa numeric(4,2);
  total_pts numeric(4,2);
  c_cnt integer;
  w_cnt integer;
  tf_json jsonb;
  tf_bd jsonb;
BEGIN
  -- =========================================================================
  -- A. Tạo 30 lượt thi hợp lệ cho DE_VAT_LI_THPT_2026 (Thang điểm 10.00)
  --    Câu hỏi: CH_LI_01 (2đ), CH_LI_04 (2đ), CH_LI_02 (Đ/S 4đ), CH_LI_03 (TLN 2đ)
  -- =========================================================================
  FOR i IN 1..30 LOOP
    acc_id := student_ids[((i - 1) % 8) + 1];
    att_id := format('BL_SEED_LI2026_%s', lpad(i::text, 2, '0'));
    dur_sec := 1200 + (i * 37) % 1500;
    started_ts := NOW() - (interval '20 days') + (i * interval '8 hours');
    submitted_ts := started_ts + (dur_sec * interval '1 second');

    q1_right := (i % 5 <> 0);
    q2_right := (i % 4 <> 0);
    tf_level := ((i - 1) % 4) + 1; -- 1, 2, 3, 4 ý đúng
    sa_right := (i % 3 <> 0);

    pts_q1 := CASE WHEN q1_right THEN 2.00 ELSE 0.00 END;
    pts_q2 := CASE WHEN q2_right THEN 2.00 ELSE 0.00 END;
    pts_tf := CASE tf_level
      WHEN 4 THEN 4.00
      WHEN 3 THEN 2.00
      WHEN 2 THEN 1.00
      ELSE 0.40
    END;
    pts_sa := CASE WHEN sa_right THEN 2.00 ELSE 0.00 END;
    total_pts := pts_q1 + pts_q2 + pts_tf + pts_sa;

    c_cnt := (CASE WHEN q1_right THEN 1 ELSE 0 END)
           + (CASE WHEN q2_right THEN 1 ELSE 0 END)
           + (CASE WHEN tf_level = 4 THEN 1 ELSE 0 END)
           + (CASE WHEN sa_right THEN 1 ELSE 0 END);
    w_cnt := 4 - c_cnt;

    -- CH_LI_02 đúng là: a:true, b:true, c:false, d:true
    IF tf_level = 4 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":false,"d":true}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":true,"d":true}'::jsonb;
    ELSIF tf_level = 3 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":false,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":true,"d":false}'::jsonb;
    ELSIF tf_level = 2 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":true,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":false,"d":false}'::jsonb;
    ELSE
      tf_json := '{"selectedPropositions":{"a":true,"b":false,"c":true,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":false,"c":false,"d":false}'::jsonb;
    END IF;

    INSERT INTO bai_lam (
      ma_bai_lam, ma_tai_khoan, ma_de, thoi_gian_bat_dau, thoi_gian_nop, han_nop_luc,
      tong_diem, diem_tam_tinh, trang_thai, diem_theo_chu_de,
      so_cau_dung, so_cau_sai, so_cau_bo_trong, thoi_gian_lam_giay, phien_ban_de, che_do
    ) VALUES (
      att_id, acc_id, 'DE_VAT_LI_THPT_2026', started_ts, submitted_ts, started_ts + interval '50 minutes',
      total_pts, total_pts, 'da_cham',
      jsonb_build_object(
        'LI_DD', jsonb_build_object('topicName', 'Dao động điều hoà', 'earned', pts_q1 + pts_tf, 'max', 6.0, 'correct', (CASE WHEN q1_right THEN 1 ELSE 0 END) + (CASE WHEN tf_level = 4 THEN 1 ELSE 0 END), 'total', 2),
        'LI_DT', jsonb_build_object('topicName', 'Điện xoay chiều', 'earned', pts_q2, 'max', 2.0, 'correct', CASE WHEN q2_right THEN 1 ELSE 0 END, 'total', 1),
        'LI_SD', jsonb_build_object('topicName', 'Sóng và sóng điện từ', 'earned', pts_sa, 'max', 2.0, 'correct', CASE WHEN sa_right THEN 1 ELSE 0 END, 'total', 1)
      ),
      c_cnt, w_cnt, 0, dur_sec, 1, 'thi_thu'
    );

    INSERT INTO cau_tra_loi (ma_bai_lam, ma_cau_hoi, dap_an_da_luu, diem_dat, diem_toi_da, thu_tu_hien_thi, dung_sai_tung_y) VALUES
      (att_id, 'CH_LI_01', CASE WHEN q1_right THEN '{"selectedOptionIndex":1}'::jsonb ELSE '{"selectedOptionIndex":0}'::jsonb END, pts_q1, 2.00, 1, '{}'::jsonb),
      (att_id, 'CH_LI_04', CASE WHEN q2_right THEN '{"selectedOptionIndex":0}'::jsonb ELSE '{"selectedOptionIndex":2}'::jsonb END, pts_q2, 2.00, 2, '{}'::jsonb),
      (att_id, 'CH_LI_02', tf_json, pts_tf, 4.00, 3, tf_bd),
      (att_id, 'CH_LI_03', CASE WHEN sa_right THEN '{"shortAnswerText":"30"}'::jsonb ELSE '{"shortAnswerText":"15"}'::jsonb END, pts_sa, 2.00, 4, '{}'::jsonb);

    INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, ma_bai_lam, thoi_luong_giay, diem_dat, created_at)
    VALUES (acc_id, 'thi_thu', att_id, dur_sec, total_pts, submitted_ts);
  END LOOP;

  -- =========================================================================
  -- B. Tạo 29 lượt thi hợp lệ cho DE_HOA_HOC_THPT_2026 (Chưa đủ 30 lượt -> Khóa phổ điểm)
  --    Câu hỏi: CH_HOA_01 (2đ), CH_HOA_04 (2đ), CH_HOA_02 (Đ/S 4đ), CH_HOA_03 (TLN 2đ)
  -- =========================================================================
  FOR i IN 1..29 LOOP
    acc_id := student_ids[((i - 1) % 8) + 1];
    att_id := format('BL_SEED_HOA2026_%s', lpad(i::text, 2, '0'));
    dur_sec := 1100 + (i * 41) % 1400;
    started_ts := NOW() - (interval '18 days') + (i * interval '7 hours');
    submitted_ts := started_ts + (dur_sec * interval '1 second');

    q1_right := (i % 4 <> 0);
    q2_right := (i % 3 <> 0);
    tf_level := ((i - 1) % 4) + 1;
    sa_right := (i % 2 = 0);

    pts_q1 := CASE WHEN q1_right THEN 2.00 ELSE 0.00 END;
    pts_q2 := CASE WHEN q2_right THEN 2.00 ELSE 0.00 END;
    pts_tf := CASE tf_level
      WHEN 4 THEN 4.00
      WHEN 3 THEN 2.00
      WHEN 2 THEN 1.00
      ELSE 0.40
    END;
    pts_sa := CASE WHEN sa_right THEN 2.00 ELSE 0.00 END;
    total_pts := pts_q1 + pts_q2 + pts_tf + pts_sa;

    c_cnt := (CASE WHEN q1_right THEN 1 ELSE 0 END)
           + (CASE WHEN q2_right THEN 1 ELSE 0 END)
           + (CASE WHEN tf_level = 4 THEN 1 ELSE 0 END)
           + (CASE WHEN sa_right THEN 1 ELSE 0 END);
    w_cnt := 4 - c_cnt;

    -- CH_HOA_02 đúng là: a:true, b:true, c:false, d:true
    IF tf_level = 4 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":false,"d":true}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":true,"d":true}'::jsonb;
    ELSIF tf_level = 3 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":false,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":true,"d":false}'::jsonb;
    ELSIF tf_level = 2 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":true,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":false,"d":false}'::jsonb;
    ELSE
      tf_json := '{"selectedPropositions":{"a":true,"b":false,"c":true,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":false,"c":false,"d":false}'::jsonb;
    END IF;

    INSERT INTO bai_lam (
      ma_bai_lam, ma_tai_khoan, ma_de, thoi_gian_bat_dau, thoi_gian_nop, han_nop_luc,
      tong_diem, diem_tam_tinh, trang_thai, diem_theo_chu_de,
      so_cau_dung, so_cau_sai, so_cau_bo_trong, thoi_gian_lam_giay, phien_ban_de, che_do
    ) VALUES (
      att_id, acc_id, 'DE_HOA_HOC_THPT_2026', started_ts, submitted_ts, started_ts + interval '50 minutes',
      total_pts, total_pts, 'da_cham',
      jsonb_build_object(
        'HOA_HUUCO', jsonb_build_object('topicName', 'Hoá hữu cơ và este – lipit', 'earned', pts_q1 + pts_tf, 'max', 6.0, 'correct', (CASE WHEN q1_right THEN 1 ELSE 0 END) + (CASE WHEN tf_level = 4 THEN 1 ELSE 0 END), 'total', 2),
        'HOA_VOCO', jsonb_build_object('topicName', 'Hoá vô cơ và kim loại', 'earned', pts_q2 + pts_sa, 'max', 4.0, 'correct', (CASE WHEN q2_right THEN 1 ELSE 0 END) + (CASE WHEN sa_right THEN 1 ELSE 0 END), 'total', 2)
      ),
      c_cnt, w_cnt, 0, dur_sec, 1, 'thi_thu'
    );

    INSERT INTO cau_tra_loi (ma_bai_lam, ma_cau_hoi, dap_an_da_luu, diem_dat, diem_toi_da, thu_tu_hien_thi, dung_sai_tung_y) VALUES
      (att_id, 'CH_HOA_01', CASE WHEN q1_right THEN '{"selectedOptionIndex":1}'::jsonb ELSE '{"selectedOptionIndex":0}'::jsonb END, pts_q1, 2.00, 1, '{}'::jsonb),
      (att_id, 'CH_HOA_04', CASE WHEN q2_right THEN '{"selectedOptionIndex":1}'::jsonb ELSE '{"selectedOptionIndex":2}'::jsonb END, pts_q2, 2.00, 2, '{}'::jsonb),
      (att_id, 'CH_HOA_02', tf_json, pts_tf, 4.00, 3, tf_bd),
      (att_id, 'CH_HOA_03', CASE WHEN sa_right THEN '{"shortAnswerText":"0,1"}'::jsonb ELSE '{"shortAnswerText":"0,2"}'::jsonb END, pts_sa, 2.00, 4, '{}'::jsonb);

    INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, ma_bai_lam, thoi_luong_giay, diem_dat, created_at)
    VALUES (acc_id, 'thi_thu', att_id, dur_sec, total_pts, submitted_ts);
  END LOOP;

  -- =========================================================================
  -- C. Tạo 31 lượt thi hợp lệ cho DE_TOAN_MINH_HOA_2026 (31 lượt -> Mở phổ điểm)
  --    Câu hỏi: CH_TOAN_01 (0.25đ), CH_TOAN_02 (1.00đ), CH_TOAN_03 (0.50đ)
  -- =========================================================================
  FOR i IN 1..31 LOOP
    acc_id := student_ids[((i - 1) % 8) + 1];
    att_id := format('BL_SEED_TOAN2026_%s', lpad(i::text, 2, '0'));
    dur_sec := 1800 + (i * 53) % 1800;
    started_ts := NOW() - (interval '25 days') + (i * interval '6 hours');
    submitted_ts := started_ts + (dur_sec * interval '1 second');

    q1_right := (i % 3 <> 0);
    tf_level := ((i - 1) % 4) + 1;
    sa_right := (i % 4 <> 0);

    pts_q1 := CASE WHEN q1_right THEN 0.25 ELSE 0.00 END;
    pts_tf := CASE tf_level
      WHEN 4 THEN 1.00
      WHEN 3 THEN 0.50
      WHEN 2 THEN 0.25
      ELSE 0.10
    END;
    pts_sa := CASE WHEN sa_right THEN 0.50 ELSE 0.00 END;
    total_pts := pts_q1 + pts_tf + pts_sa;

    c_cnt := (CASE WHEN q1_right THEN 1 ELSE 0 END)
           + (CASE WHEN tf_level = 4 THEN 1 ELSE 0 END)
           + (CASE WHEN sa_right THEN 1 ELSE 0 END);
    w_cnt := 3 - c_cnt;

    -- CH_TOAN_02 đúng là: a:true, b:false, c:true, d:true
    IF tf_level = 4 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":false,"c":true,"d":true}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":true,"d":true}'::jsonb;
    ELSIF tf_level = 3 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":false,"c":true,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":true,"d":false}'::jsonb;
    ELSIF tf_level = 2 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":false,"c":false,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":false,"d":false}'::jsonb;
    ELSE
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":false,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":false,"c":false,"d":false}'::jsonb;
    END IF;

    INSERT INTO bai_lam (
      ma_bai_lam, ma_tai_khoan, ma_de, thoi_gian_bat_dau, thoi_gian_nop, han_nop_luc,
      tong_diem, diem_tam_tinh, trang_thai, diem_theo_chu_de,
      so_cau_dung, so_cau_sai, so_cau_bo_trong, thoi_gian_lam_giay, phien_ban_de, che_do
    ) VALUES (
      att_id, acc_id, 'DE_TOAN_MINH_HOA_2026', started_ts, submitted_ts, started_ts + interval '90 minutes',
      total_pts, total_pts, 'da_cham',
      jsonb_build_object(
        'TOAN_KSHS', jsonb_build_object('topicName', 'Khảo sát hàm số và ứng dụng', 'earned', pts_q1 + pts_tf, 'max', 1.25, 'correct', (CASE WHEN q1_right THEN 1 ELSE 0 END) + (CASE WHEN tf_level = 4 THEN 1 ELSE 0 END), 'total', 2),
        'TOAN_NT', jsonb_build_object('topicName', 'Nguyên hàm – Tích phân', 'earned', pts_sa, 'max', 0.50, 'correct', CASE WHEN sa_right THEN 1 ELSE 0 END, 'total', 1)
      ),
      c_cnt, w_cnt, 0, dur_sec, 1, 'thi_thu'
    );

    INSERT INTO cau_tra_loi (ma_bai_lam, ma_cau_hoi, dap_an_da_luu, diem_dat, diem_toi_da, thu_tu_hien_thi, dung_sai_tung_y) VALUES
      (att_id, 'CH_TOAN_01', CASE WHEN q1_right THEN '{"selectedOptionIndex":1}'::jsonb ELSE '{"selectedOptionIndex":0}'::jsonb END, pts_q1, 0.25, 1, '{}'::jsonb),
      (att_id, 'CH_TOAN_02', tf_json, pts_tf, 1.00, 2, tf_bd),
      (att_id, 'CH_TOAN_03', CASE WHEN sa_right THEN '{"shortAnswerText":"6"}'::jsonb ELSE '{"shortAnswerText":"4"}'::jsonb END, pts_sa, 0.50, 3, '{}'::jsonb);

    INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, ma_bai_lam, thoi_luong_giay, diem_dat, created_at)
    VALUES (acc_id, 'thi_thu', att_id, dur_sec, total_pts, submitted_ts);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 6. Bổ sung Sổ câu sai & Tiến độ chủ đề mẫu cho các tài khoản học sinh
-- ---------------------------------------------------------------------------
INSERT INTO so_cau_sai (ma_tai_khoan, ma_cau_hoi, ma_bai_lam, so_lan_sai, da_khac_phuc, lan_sai_cuoi) VALUES
  ('10000000-0000-4000-8000-000000000003', 'CH_TOAN_02', 'BL_SEED_TOAN2026_01', 2, false, NOW() - INTERVAL '2 days'),
  ('10000000-0000-4000-8000-000000000003', 'CH_LI_02',   'BL_SEED_LI2026_01',   1, false, NOW() - INTERVAL '1 day'),
  ('10000000-0000-4000-8000-000000000005', 'CH_TOAN_01', 'BL_SEED_TOAN2026_03', 2, false, NOW() - INTERVAL '3 days'),
  ('10000000-0000-4000-8000-000000000005', 'CH_HOA_02',  'BL_SEED_HOA2026_03',  1, false, NOW() - INTERVAL '1 day')
ON CONFLICT (ma_tai_khoan, ma_cau_hoi) DO UPDATE SET
  ma_bai_lam = EXCLUDED.ma_bai_lam,
  so_lan_sai = EXCLUDED.so_lan_sai,
  da_khac_phuc = EXCLUDED.da_khac_phuc;

COMMIT;

-- ===== SOURCE: database/migrations/021_remove_literature_and_essay.sql =====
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

-- ===== SOURCE: database/migrations/022_database_refactor.sql =====
-- ============================================================================
-- 022_database_refactor.sql
-- Tái cấu trúc Database Scholyx theo yêu cầu nghiệp vụ mới:
--   1. Giữ nguyên `tieu_chi_ma_tran` và `admin_account_links`.
--   2. Bổ sung cột `quy_tac_cham_diem JSONB` vào bảng `de_thi`, chuyển đổi toàn bộ
--      dữ liệu từ `de_thi_phan`, cập nhật View `de_thi_day_du` và loại bỏ `de_thi_phan`.
--   3. Giữ bảng `bai_luyen_tap_cau_hoi` và mở rộng để lưu bộ câu hỏi random độc lập
--      cho từng lượt luyện tập (`ma_bai_lam`) kèm thứ tự (`thu_tu`) và `diem_toi_da`.
--   4. Hợp nhất `vip_plans` và `goi_pre` thành bảng gói thống nhất `goi_pre`.
--   5. Hợp nhất `vip_transactions`, `pre_demo_transactions` và `thanh_toan` thành
--      bảng quản lý giao dịch thống nhất `giao_dich`.
--   6. Bổ sung Index tối ưu cho truy vấn lọc & random câu hỏi luyện tập, đề thi, giao dịch.
--
-- Idempotent & Bảo toàn dữ liệu 100%: Không làm mất lịch sử đề thi, bài làm, gói, giao dịch.
-- ============================================================================
BEGIN;

-- ============================================================================
-- PHẦN 1: BỔ SUNG `de_thi.quy_tac_cham_diem` VÀ LOẠI BỎ `de_thi_phan`
-- ============================================================================
ALTER TABLE de_thi
  ADD COLUMN IF NOT EXISTS quy_tac_cham_diem jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Chuyển đổi dữ liệu từ `de_thi_phan` (nếu bảng này đang tồn tại) sang `de_thi.quy_tac_cham_diem`
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'de_thi_phan'
  ) THEN
    UPDATE de_thi d
    SET quy_tac_cham_diem = sub.rules
    FROM (
      SELECT
        dtp.ma_de,
        jsonb_build_object(
          'thang_diem', MAX(d2.thang_diem),
          'mac_dinh_theo_dang', jsonb_build_object(
            'nhieu_lua_chon', COALESCE(
              MAX(dtp.diem_moi_cau) FILTER (WHERE dtp.phan_thi = 'phan_I'),
              0.25
            ),
            'dung_sai', COALESCE(
              MAX(dtp.diem_moi_cau) FILTER (WHERE dtp.phan_thi = 'phan_II'),
              1.00
            ),
            'tra_loi_ngan', COALESCE(
              MAX(dtp.diem_moi_cau) FILTER (WHERE dtp.phan_thi = 'phan_III'),
              CASE WHEN MAX(d2.ma_mon) = 'TOAN' THEN 0.50 ELSE 0.25 END
            ),
            'quy_tac_diem_dung_sai', COALESCE(
              (SELECT dtp2.quy_tac_diem_dung_sai
               FROM de_thi_phan dtp2
               WHERE dtp2.ma_de = dtp.ma_de AND dtp2.quy_tac_diem_dung_sai IS NOT NULL
               ORDER BY dtp2.thu_tu ASC LIMIT 1),
              '{"1":0.1,"2":0.25,"3":0.5,"4":1.0}'::jsonb
            )
          ),
          'phan_thi', jsonb_agg(
            jsonb_build_object(
              'id', dtp.id,
              'phan_thi', dtp.phan_thi,
              'ten_phan', dtp.ten_phan,
              'thu_tu', dtp.thu_tu,
              'so_cau', dtp.so_cau,
              'thoi_gian_phut', dtp.thoi_gian_phut,
              'thang_diem', dtp.thang_diem,
              'diem_moi_cau', dtp.diem_moi_cau,
              'quy_tac_diem_dung_sai', dtp.quy_tac_diem_dung_sai
            ) ORDER BY dtp.thu_tu ASC, dtp.id ASC
          )
        ) AS rules
      FROM de_thi_phan dtp
      JOIN de_thi d2 ON d2.ma_de = dtp.ma_de
      GROUP BY dtp.ma_de
    ) sub
    WHERE d.ma_de = sub.ma_de;
  END IF;
END $$;

-- Đảm bảo các đề thi chưa có quy_tac_cham_diem đều được khởi tạo cấu trúc chuẩn từ cau_hoi_trong_de
UPDATE de_thi d
SET quy_tac_cham_diem = jsonb_build_object(
  'thang_diem', d.thang_diem,
  'mac_dinh_theo_dang', jsonb_build_object(
    'nhieu_lua_chon', 0.25,
    'dung_sai', 1.00,
    'tra_loi_ngan', CASE WHEN d.ma_mon = 'TOAN' THEN 0.50 ELSE 0.25 END,
    'quy_tac_diem_dung_sai', '{"1":0.1,"2":0.25,"3":0.5,"4":1.0}'::jsonb
  ),
  'phan_thi', COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', sec.ord,
          'phan_thi', sec.phan_thi,
          'ten_phan', CASE sec.phan_thi
            WHEN 'phan_I' THEN 'Phần I. Trắc nghiệm nhiều phương án lựa chọn'
            WHEN 'phan_II' THEN 'Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)'
            WHEN 'phan_III' THEN 'Phần III. Trắc nghiệm trả lời ngắn'
            ELSE sec.phan_thi
          END,
          'thu_tu', sec.ord,
          'so_cau', sec.cnt,
          'thoi_gian_phut', NULL,
          'thang_diem', sec.total_pts,
          'diem_moi_cau', ROUND(sec.total_pts / GREATEST(sec.cnt, 1), 2),
          'quy_tac_diem_dung_sai', CASE
            WHEN sec.phan_thi = 'phan_II' THEN '{"1":0.1,"2":0.25,"3":0.5,"4":1.0}'::jsonb
            ELSE NULL
          END
        ) ORDER BY sec.ord ASC
      )
      FROM (
        SELECT
          ctd.phan_thi,
          CASE ctd.phan_thi WHEN 'phan_I' THEN 1 WHEN 'phan_II' THEN 2 WHEN 'phan_III' THEN 3 ELSE 4 END AS ord,
          COUNT(*)::int AS cnt,
          SUM(ctd.diem_toi_da) AS total_pts
        FROM cau_hoi_trong_de ctd
        WHERE ctd.ma_de = d.ma_de
        GROUP BY ctd.phan_thi
      ) sec
    ),
    '[]'::jsonb
  )
)
WHERE d.quy_tac_cham_diem = '{}'::jsonb OR d.quy_tac_cham_diem IS NULL;

-- Cập nhật View `de_thi_day_du` để không còn phụ thuộc vào bảng `de_thi_phan`
CREATE OR REPLACE VIEW de_thi_day_du AS
SELECT
  d.ma_de,
  d.tieu_de,
  d.ma_mon,
  d.loai_de,
  d.thoi_gian_phut,
  d.trang_thai,
  d.thang_diem,
  d.nguong_dat,
  d.phien_ban,
  d.muc_truy_cap,
  COALESCE(
    CASE
      WHEN jsonb_typeof(d.quy_tac_cham_diem -> 'phan_thi') = 'array'
           AND jsonb_array_length(d.quy_tac_cham_diem -> 'phan_thi') > 0
      THEN jsonb_array_length(d.quy_tac_cham_diem -> 'phan_thi')
      ELSE c.so_phan_thuc_te
    END,
    0
  )::int                                                AS so_phan,
  COALESCE(c.so_cau, 0)                                 AS so_cau_thuc_te,
  COALESCE(c.tong_diem_toi_da, 0)                       AS tong_diem_toi_da,
  m.ten_mon                                             AS ten_mon,
  COALESCE(c.so_cau_biet, 0)                            AS so_cau_biet,
  COALESCE(c.so_cau_hieu, 0)                            AS so_cau_hieu,
  COALESCE(c.so_cau_van_dung, 0)                        AS so_cau_van_dung,
  CASE
    WHEN COALESCE(c.so_cau, 0) = 0 THEN 'hon_hop'
    WHEN COALESCE(c.so_cau_van_dung, 0)::numeric / GREATEST(c.so_cau, 1) >= 0.45 THEN 'van_dung'
    WHEN COALESCE(c.so_cau_biet, 0)::numeric / GREATEST(c.so_cau, 1) >= 0.60 THEN 'biet'
    WHEN COALESCE(c.so_cau_hieu, 0)::numeric / GREATEST(c.so_cau, 1) >= 0.50 THEN 'hieu'
    ELSE 'hon_hop'
  END                                                   AS muc_do_de,
  COALESCE(att.so_luot_thi, 0)                          AS so_luot_thi
FROM de_thi d
LEFT JOIN mon_hoc m ON m.ma_mon = d.ma_mon
LEFT JOIN (
  SELECT
    ctd.ma_de,
    count(DISTINCT ctd.phan_thi)::int AS so_phan_thuc_te,
    count(*)::int AS so_cau,
    sum(ctd.diem_toi_da) AS tong_diem_toi_da,
    count(*) FILTER (WHERE q.muc_do = 'biet')::int AS so_cau_biet,
    count(*) FILTER (WHERE q.muc_do = 'hieu')::int AS so_cau_hieu,
    count(*) FILTER (WHERE q.muc_do = 'van_dung')::int AS so_cau_van_dung
  FROM cau_hoi_trong_de ctd
  JOIN cau_hoi q ON q.ma_cau_hoi = ctd.ma_cau_hoi
  GROUP BY ctd.ma_de
) c ON c.ma_de = d.ma_de
LEFT JOIN (
  SELECT
    bl.ma_de,
    count(*)::int AS so_luot_thi
  FROM bai_lam bl
  WHERE bl.trang_thai = 'da_cham'
    AND bl.tong_diem IS NOT NULL
    AND bl.la_lam_thu = false
  GROUP BY bl.ma_de
) att ON att.ma_de = d.ma_de;

-- Loại bỏ bảng `de_thi_phan` sau khi đã chuyển dữ liệu và cập nhật View
DROP TABLE IF EXISTS de_thi_phan;

-- ============================================================================
-- PHẦN 2: TÁI CẤU TRÚC `bai_luyen_tap_cau_hoi` VÀ `bai_lam` CHO NGHIỆP VỤ LUYỆN TẬP RANDOM
-- ============================================================================
-- Mở rộng `bai_lam` để lưu tiêu chí luyện tập trực tiếp trên từng lượt làm bài
ALTER TABLE bai_lam
  ADD COLUMN IF NOT EXISTS tieu_chi_luyen_tap jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Mở rộng `bai_luyen_tap_cau_hoi` để gắn trực tiếp bộ câu hỏi đã random với từng lượt luyện tập (`ma_bai_lam`)
-- và lưu trữ `snapshot_cau_hoi` tại thời điểm tạo bài làm để bảo toàn lịch sử khi câu hỏi gốc thay đổi
ALTER TABLE bai_luyen_tap_cau_hoi
  ADD COLUMN IF NOT EXISTS id bigserial,
  ADD COLUMN IF NOT EXISTS ma_bai_lam text REFERENCES bai_lam(ma_bai_lam) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS snapshot_cau_hoi jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Thay khóa chính cũ (ma_bai, ma_cau_hoi) bằng khóa chính id và cho phép ma_bai nullable
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'bai_luyen_tap_cau_hoi'::regclass
      AND conname = 'bai_luyen_tap_cau_hoi_pkey'
  ) THEN
    ALTER TABLE bai_luyen_tap_cau_hoi DROP CONSTRAINT bai_luyen_tap_cau_hoi_pkey;
  END IF;
END $$;

ALTER TABLE bai_luyen_tap_cau_hoi
  ALTER COLUMN ma_bai DROP NOT NULL;

ALTER TABLE bai_luyen_tap_cau_hoi
  ADD CONSTRAINT bai_luyen_tap_cau_hoi_pkey PRIMARY KEY (id);

-- Ràng buộc chống trùng câu hỏi và chống trùng thứ tự trong cùng một lượt luyện tập (`ma_bai_lam`)
CREATE UNIQUE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_attempt_question_uidx
  ON bai_luyen_tap_cau_hoi (ma_bai_lam, ma_cau_hoi)
  WHERE ma_bai_lam IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_attempt_order_uidx
  ON bai_luyen_tap_cau_hoi (ma_bai_lam, thu_tu)
  WHERE ma_bai_lam IS NOT NULL;

-- Ràng buộc duy nhất cho bộ câu hỏi của bài luyện tập mẫu (khi ma_bai_lam IS NULL)
CREATE UNIQUE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_template_question_uidx
  ON bai_luyen_tap_cau_hoi (ma_bai, ma_cau_hoi)
  WHERE ma_bai IS NOT NULL AND ma_bai_lam IS NULL;

CREATE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_bai_lam_idx
  ON bai_luyen_tap_cau_hoi (ma_bai_lam, thu_tu);

-- Đồng bộ dữ liệu lịch sử: Với mọi lượt luyện tập cũ trong `bai_lam` đã có câu hỏi trong `cau_tra_loi`
-- nhưng chưa có trong `bai_luyen_tap_cau_hoi(ma_bai_lam)`, tự động backfill kèm snapshot câu hỏi để không mất lịch sử
INSERT INTO bai_luyen_tap_cau_hoi (ma_bai, ma_bai_lam, ma_cau_hoi, thu_tu, diem_toi_da, snapshot_cau_hoi)
SELECT
  bl.ma_bai_luyen_tap,
  bl.ma_bai_lam,
  ctl.ma_cau_hoi,
  COALESCE(ctl.thu_tu_hien_thi, ROW_NUMBER() OVER (PARTITION BY bl.ma_bai_lam ORDER BY ctl.ma_cau_tra_loi ASC)),
  COALESCE(ctl.diem_toi_da, 0.25),
  jsonb_build_object(
    'ma_cau_hoi', q.ma_cau_hoi,
    'ma_ngan_hang', q.ma_ngan_hang,
    'ma_chu_de', q.ma_chu_de,
    'ten_chu_de', c.ten_chu_de,
    'ma_mon', c.ma_mon,
    'khoi_lop', c.khoi_lop,
    'noi_dung', q.noi_dung,
    'dinh_dang_cau', q.dinh_dang_cau,
    'muc_do', q.muc_do,
    'du_lieu_cau_hoi', q.du_lieu_cau_hoi,
    'dap_an_dung', q.dap_an_dung,
    'loi_giai', q.loi_giai,
    'sai_so_cho_phep', q.sai_so_cho_phep,
    'huong_dan_cham', q.huong_dan_cham,
    'the', q.the,
    'muc_truy_cap', q.muc_truy_cap,
    'trang_thai', q.trang_thai,
    'phien_ban', q.phien_ban
  )
FROM bai_lam bl
JOIN cau_tra_loi ctl ON ctl.ma_bai_lam = bl.ma_bai_lam
JOIN cau_hoi q ON q.ma_cau_hoi = ctl.ma_cau_hoi
JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
WHERE bl.ma_de IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM bai_luyen_tap_cau_hoi lq
    WHERE lq.ma_bai_lam = bl.ma_bai_lam AND lq.ma_cau_hoi = ctl.ma_cau_hoi
  );

-- Backfill `snapshot_cau_hoi` cho các dòng đã tồn tại trong `bai_luyen_tap_cau_hoi` nhưng snapshot đang rỗng
UPDATE bai_luyen_tap_cau_hoi lq
SET snapshot_cau_hoi = jsonb_build_object(
  'ma_cau_hoi', q.ma_cau_hoi,
  'ma_ngan_hang', q.ma_ngan_hang,
  'ma_chu_de', q.ma_chu_de,
  'ten_chu_de', c.ten_chu_de,
  'ma_mon', c.ma_mon,
  'khoi_lop', c.khoi_lop,
  'noi_dung', q.noi_dung,
  'dinh_dang_cau', q.dinh_dang_cau,
  'muc_do', q.muc_do,
  'du_lieu_cau_hoi', q.du_lieu_cau_hoi,
  'dap_an_dung', q.dap_an_dung,
  'loi_giai', q.loi_giai,
  'sai_so_cho_phep', q.sai_so_cho_phep,
  'huong_dan_cham', q.huong_dan_cham,
  'the', q.the,
  'muc_truy_cap', q.muc_truy_cap,
  'trang_thai', q.trang_thai,
  'phien_ban', q.phien_ban
)
FROM cau_hoi q
JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
WHERE lq.ma_cau_hoi = q.ma_cau_hoi
  AND (lq.snapshot_cau_hoi = '{}'::jsonb OR lq.snapshot_cau_hoi IS NULL);

-- Index tối ưu hóa truy vấn lọc ngân hàng câu hỏi khi học sinh bắt đầu luyện tập
CREATE INDEX IF NOT EXISTS cau_hoi_practice_filter_idx
  ON cau_hoi (ma_chu_de, muc_do, dinh_dang_cau, muc_truy_cap)
  WHERE trang_thai = 'published';

-- ============================================================================
-- PHẦN 3: HỢP NHẤT `vip_plans` VÀ `goi_pre` THÀNH BẢNG DUY NHẤT `goi_pre`
-- ============================================================================
ALTER TABLE goi_pre
  ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS loai_goi text NOT NULL DEFAULT 'vip'
    CHECK (loai_goi IN ('free', 'vip', 'premium', 'trial')),
  ADD COLUMN IF NOT EXISTS quyen_loi jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS gioi_han jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Chuyển đổi toàn bộ dữ liệu từ `vip_plans` sang `goi_pre` (nếu bảng `vip_plans` còn tồn tại)
-- Không phụ thuộc vào cột không tồn tại `legacy_plan_id` trong `goi_pre` (015_billing_domain.sql).
DO $$
DECLARE
  v_has_legacy_col boolean;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'vip_plans'
  ) THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'goi_pre'
        AND column_name = 'legacy_plan_id'
    ) INTO v_has_legacy_col;

    -- Nếu DB cũ từng có cột `legacy_plan_id`, đồng bộ sang `id` trước bằng Dynamic SQL an toàn
    IF v_has_legacy_col THEN
      EXECUTE 'UPDATE goi_pre SET id = legacy_plan_id WHERE legacy_plan_id IS NOT NULL';
      EXECUTE 'ALTER TABLE goi_pre DROP CONSTRAINT IF EXISTS goi_pre_legacy_plan_id_fkey';
      EXECUTE 'ALTER TABLE goi_pre DROP COLUMN IF EXISTS legacy_plan_id';
    END IF;

    -- 1. Đồng bộ thông tin cho các gói khớp chính xác theo ID hoặc khớp theo (ten_goi, so_ngay, gia_vnd).
    -- Không ghi đè nếu tên gói trùng nhưng cấu hình thời hạn/giá khác nhau.
    UPDATE goi_pre g
    SET id = CASE
          WHEN NOT EXISTS (SELECT 1 FROM goi_pre g2 WHERE g2.id = vp.id AND g2.ma_goi <> g.ma_goi)
          THEN vp.id
          ELSE g.id
        END,
        quyen_loi = CASE
          WHEN (g.quyen_loi = '{}'::jsonb OR g.quyen_loi IS NULL)
               AND vp.benefits IS NOT NULL AND vp.benefits <> '{}'::jsonb
          THEN vp.benefits
          ELSE g.quyen_loi
        END,
        mo_ta = CASE
          WHEN (g.mo_ta IS NULL OR btrim(g.mo_ta) = '') AND vp.description IS NOT NULL
          THEN vp.description
          ELSE g.mo_ta
        END,
        dang_ban = COALESCE(vp.active, g.dang_ban),
        updated_at = GREATEST(g.updated_at, vp.updated_at)
    FROM vip_plans vp
    WHERE g.id = vp.id
       OR (
         LOWER(BTRIM(g.ten_goi)) = LOWER(BTRIM(vp.name))
         AND g.so_ngay = vp.duration_days
         AND g.gia_vnd = vp.price_vnd
       );

    -- 2. Chèn các gói trong `vip_plans` chưa có trong `goi_pre` (kể cả gói trùng tên nhưng khác giá/thời hạn)
    INSERT INTO goi_pre (
      id, ma_goi, ten_goi, so_ngay, gia_vnd, mo_ta, thu_tu, dang_ban, loai_goi, quyen_loi, created_at, updated_at
    )
    SELECT
      CASE
        WHEN EXISTS (SELECT 1 FROM goi_pre g WHERE g.id = vp.id) THEN gen_random_uuid()
        ELSE vp.id
      END,
      CASE
        WHEN NOT EXISTS (
          SELECT 1 FROM goi_pre g
          WHERE g.ma_goi = 'VIP_' || UPPER(SUBSTRING(REPLACE(vp.id::text, '-', ''), 1, 8))
        )
        THEN 'VIP_' || UPPER(SUBSTRING(REPLACE(vp.id::text, '-', ''), 1, 8))
        ELSE 'VIP_' || UPPER(REPLACE(vp.id::text, '-', ''))
      END,
      vp.name,
      vp.duration_days,
      vp.price_vnd,
      COALESCE(vp.description, ''),
      COALESCE((SELECT MAX(thu_tu) FROM goi_pre), 0) + ROW_NUMBER() OVER (ORDER BY vp.price_vnd ASC, vp.created_at ASC)::int,
      vp.active,
      CASE WHEN vp.price_vnd = 0 THEN 'free' ELSE 'vip' END,
      COALESCE(vp.benefits, '{}'::jsonb),
      vp.created_at,
      vp.updated_at
    FROM vip_plans vp
    WHERE NOT EXISTS (
      SELECT 1 FROM goi_pre g
      WHERE g.id = vp.id
         OR (
           LOWER(BTRIM(g.ten_goi)) = LOWER(BTRIM(vp.name))
           AND g.so_ngay = vp.duration_days
           AND g.gia_vnd = vp.price_vnd
         )
    )
    ON CONFLICT (ma_goi) DO NOTHING;
  END IF;
END $$;

UPDATE goi_pre SET id = gen_random_uuid() WHERE id IS NULL;
ALTER TABLE goi_pre ALTER COLUMN id SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS goi_pre_id_uidx ON goi_pre (id);

-- Cập nhật quyền lợi & giới hạn mặc định cho 3 gói PRE_30, PRE_90, PRE_365 nếu đang rỗng
UPDATE goi_pre
SET quyen_loi = '{"features":{"unlimitedPractice":true,"fullMockExams":true,"aiTutorVip":true,"personalizedRoadmap":true,"scoreDistribution":true},"limits":{"dailyPractice":0,"mistakeNotebook":0,"aiQuestionsPerDay":50}}'::jsonb,
    gioi_han = '{"luyen_tap_cau_ngay":null,"so_cau_sai_toi_da":null,"tro_ly_ai_luot_ngay":50}'::jsonb
WHERE ma_goi IN ('PRE_30', 'PRE_90', 'PRE_365')
  AND (quyen_loi = '{}'::jsonb OR quyen_loi IS NULL);

-- ============================================================================
-- PHẦN 4: HỢP NHẤT `vip_transactions`, `pre_demo_transactions`, `thanh_toan` THÀNH `giao_dich`
-- ============================================================================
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

-- 4.1. Chuyển đổi dữ liệu từ `vip_transactions` (nếu tồn tại) sang `giao_dich`
DO $$
DECLARE
  v_src_cnt int;
  v_dst_cnt int;
  v_has_vip_plans boolean;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'vip_transactions'
  ) THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'vip_plans'
    ) INTO v_has_vip_plans;

    IF v_has_vip_plans THEN
      INSERT INTO giao_dich (
        id, ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi,
        loai_giao_dich, la_demo, phuong_thuc, nha_cung_cap, ma_tham_chieu_cong,
        so_tien_goc_vnd, so_tien_vnd, trang_thai, da_kich_hoat, du_lieu_doi_soat,
        created_at, updated_at, paid_at, completed_at, refunded_at
      )
      SELECT
        vt.id,
        'GD_' || UPPER(REPLACE(vt.id::text, '-', '')),
        vt.account_id,
        g.id,
        g.ma_goi,
        COALESCE(g.ten_goi, vp.name),
        CASE WHEN vt.status = 'simulated' OR vt.provider = 'scholyx_demo' THEN 'demo' ELSE 'mua_goi' END,
        (vt.status = 'simulated' OR vt.provider = 'scholyx_demo'),
        vt.provider,
        vt.provider,
        vt.provider_transaction_id,
        vt.amount_vnd,
        vt.amount_vnd,
        vt.status,
        (vt.status = 'paid'),
        jsonb_build_object(
          'source_table', 'vip_transactions',
          'source_plan_id', vt.plan_id,
          'duration_days', COALESCE(g.so_ngay, vp.duration_days, 30)
        ),
        vt.created_at,
        COALESCE(vt.paid_at, vt.demo_completed_at, vt.created_at),
        vt.paid_at,
        COALESCE(vt.paid_at, vt.demo_completed_at),
        vt.refunded_at
      FROM vip_transactions vt
      LEFT JOIN vip_plans vp ON vp.id = vt.plan_id
      LEFT JOIN LATERAL (
        SELECT gp.id, gp.ma_goi, gp.ten_goi, gp.so_ngay
        FROM goi_pre gp
        WHERE gp.id = vt.plan_id
           OR (
             vp.id IS NOT NULL
             AND LOWER(BTRIM(gp.ten_goi)) = LOWER(BTRIM(vp.name))
             AND gp.so_ngay = vp.duration_days
             AND gp.gia_vnd = vp.price_vnd
           )
        ORDER BY (gp.id = vt.plan_id) DESC, gp.thu_tu ASC
        LIMIT 1
      ) g ON true
      ON CONFLICT (id) DO NOTHING;
    ELSE
      INSERT INTO giao_dich (
        id, ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi,
        loai_giao_dich, la_demo, phuong_thuc, nha_cung_cap, ma_tham_chieu_cong,
        so_tien_goc_vnd, so_tien_vnd, trang_thai, da_kich_hoat, du_lieu_doi_soat,
        created_at, updated_at, paid_at, completed_at, refunded_at
      )
      SELECT
        vt.id,
        'GD_' || UPPER(REPLACE(vt.id::text, '-', '')),
        vt.account_id,
        g.id,
        g.ma_goi,
        g.ten_goi,
        CASE WHEN vt.status = 'simulated' OR vt.provider = 'scholyx_demo' THEN 'demo' ELSE 'mua_goi' END,
        (vt.status = 'simulated' OR vt.provider = 'scholyx_demo'),
        vt.provider,
        vt.provider,
        vt.provider_transaction_id,
        vt.amount_vnd,
        vt.amount_vnd,
        vt.status,
        (vt.status = 'paid'),
        jsonb_build_object(
          'source_table', 'vip_transactions',
          'source_plan_id', vt.plan_id,
          'duration_days', COALESCE(g.so_ngay, 30)
        ),
        vt.created_at,
        COALESCE(vt.paid_at, vt.demo_completed_at, vt.created_at),
        vt.paid_at,
        COALESCE(vt.paid_at, vt.demo_completed_at),
        vt.refunded_at
      FROM vip_transactions vt
      LEFT JOIN goi_pre g ON g.id = vt.plan_id
      ON CONFLICT (id) DO NOTHING;
    END IF;

    -- Đối soát an toàn trước khi xóa bảng nguồn
    SELECT COUNT(*)::int FROM vip_transactions INTO v_src_cnt;
    SELECT COUNT(*)::int FROM vip_transactions vt
      WHERE EXISTS (SELECT 1 FROM giao_dich gd WHERE gd.id = vt.id) INTO v_dst_cnt;
    IF v_src_cnt <> v_dst_cnt THEN
      RAISE EXCEPTION 'Data reconciliation failed for vip_transactions: % source rows vs % migrated rows', v_src_cnt, v_dst_cnt;
    END IF;
  END IF;
END $$;

-- 4.2. Chuyển đổi dữ liệu từ `pre_demo_transactions` (nếu tồn tại) sang `giao_dich`
DO $$
DECLARE
  v_src_cnt int;
  v_dst_cnt int;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'pre_demo_transactions'
  ) THEN
    INSERT INTO giao_dich (
      id, ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi,
      loai_giao_dich, la_demo, phuong_thuc, nha_cung_cap,
      ma_tham_chieu_client, so_tien_goc_vnd, so_tien_vnd, trang_thai, da_kich_hoat,
      du_lieu_doi_soat, created_at, updated_at, completed_at
    )
    SELECT
      pdt.id,
      'DEMO_' || pdt.client_reference || '_' || SUBSTRING(REPLACE(pdt.id::text, '-', ''), 1, 6),
      pdt.account_id,
      g.id,
      g.ma_goi,
      pdt.plan_name,
      'demo',
      true,
      pdt.payment_method,
      'pre_demo',
      pdt.client_reference,
      pdt.amount_vnd,
      pdt.amount_vnd,
      pdt.status,
      false,
      jsonb_build_object(
        'source_table', 'pre_demo_transactions',
        'plan_code', pdt.plan_code,
        'plan_name', pdt.plan_name
      ),
      pdt.created_at,
      COALESCE(pdt.completed_at, pdt.created_at),
      pdt.completed_at
    FROM pre_demo_transactions pdt
    LEFT JOIN goi_pre g ON g.ma_goi = CASE pdt.plan_code
      WHEN 'plan-comet' THEN 'PRE_30'
      WHEN 'plan-galaxy' THEN 'PRE_90'
      WHEN 'plan-cosmos' THEN 'PRE_365'
      ELSE pdt.plan_code
    END
    ON CONFLICT (id) DO NOTHING;

    -- Đối soát an toàn trước khi xóa bảng nguồn
    SELECT COUNT(*)::int FROM pre_demo_transactions INTO v_src_cnt;
    SELECT COUNT(*)::int FROM pre_demo_transactions pdt
      WHERE EXISTS (
        SELECT 1 FROM giao_dich gd
        WHERE gd.id = pdt.id
           OR (gd.ma_tai_khoan = pdt.account_id AND gd.ma_tham_chieu_client = pdt.client_reference)
      ) INTO v_dst_cnt;
    IF v_src_cnt <> v_dst_cnt THEN
      RAISE EXCEPTION 'Data reconciliation failed for pre_demo_transactions: % source rows vs % migrated rows', v_src_cnt, v_dst_cnt;
    END IF;
  END IF;
END $$;

-- 4.3. Chuyển đổi dữ liệu từ `thanh_toan` (nếu tồn tại) sang `giao_dich`
DO $$
DECLARE
  v_src_cnt int;
  v_dst_cnt int;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'thanh_toan'
  ) THEN
    INSERT INTO giao_dich (
      ma_giao_dich, ma_dang_ky, ma_tai_khoan, goi_id, ma_goi, ten_goi,
      loai_giao_dich, la_demo, phuong_thuc, nha_cung_cap, ma_tham_chieu_cong,
      so_tien_goc_vnd, so_tien_giam_vnd, so_tien_vnd, ma_giam_gia,
      trang_thai, da_kich_hoat, du_lieu_doi_soat, ghi_chu,
      created_at, updated_at, paid_at, completed_at, expired_at, refunded_at
    )
    SELECT
      tt.ma_thanh_toan,
      tt.ma_dang_ky,
      tt.ma_tai_khoan,
      g.id,
      tt.ma_goi,
      g.ten_goi,
      'dang_ky_goi',
      false,
      tt.phuong_thuc,
      COALESCE(tt.cong_thanh_toan, tt.phuong_thuc, 'scholyx'),
      tt.ma_giao_dich_cong,
      COALESCE(tt.so_tien_goc_vnd, tt.so_tien_vnd),
      COALESCE(tt.so_tien_giam_vnd, 0),
      tt.so_tien_vnd,
      tt.ma_giam_gia,
      CASE tt.trang_thai
        WHEN 'thanh_cong' THEN 'paid'
        WHEN 'that_bai' THEN 'failed'
        WHEN 'da_huy' THEN 'cancelled'
        WHEN 'het_han' THEN 'expired'
        WHEN 'da_hoan_tien' THEN 'refunded'
        ELSE 'pending'
      END,
      tt.da_kich_hoat,
      jsonb_build_object(
        'source_table', 'thanh_toan',
        'legacy_status', tt.trang_thai
      ),
      tt.ghi_chu,
      tt.tao_luc,
      COALESCE(tt.thanh_toan_luc, tt.tao_luc),
      tt.thanh_toan_luc,
      tt.thanh_toan_luc,
      tt.het_han_luc,
      tt.hoan_tien_luc
    FROM thanh_toan tt
    LEFT JOIN goi_pre g ON g.ma_goi = tt.ma_goi
    ON CONFLICT (ma_giao_dich) DO NOTHING;

    -- Đối soát an toàn trước khi xóa bảng nguồn
    SELECT COUNT(*)::int FROM thanh_toan INTO v_src_cnt;
    SELECT COUNT(*)::int FROM thanh_toan tt
      WHERE EXISTS (SELECT 1 FROM giao_dich gd WHERE gd.ma_giao_dich = tt.ma_thanh_toan) INTO v_dst_cnt;
    IF v_src_cnt <> v_dst_cnt THEN
      RAISE EXCEPTION 'Data reconciliation failed for thanh_toan: % source rows vs % migrated rows', v_src_cnt, v_dst_cnt;
    END IF;
  END IF;
END $$;

-- Loại bỏ 4 bảng cũ sau khi đã chuyển đổi và đối soát dữ liệu đầy đủ 100%
DROP TABLE IF EXISTS vip_transactions;
DROP TABLE IF EXISTS pre_demo_transactions;
DROP TABLE IF EXISTS thanh_toan;
DROP TABLE IF EXISTS vip_plans;

-- Đảm bảo bảng idempotency webhook tồn tại chuẩn trong schema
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

-- Cấp quyền cho role `scholyx_user` trên bảng và sequence mới
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scholyx_user') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
      de_thi, bai_luyen_tap, bai_luyen_tap_cau_hoi, bai_lam, cau_tra_loi,
      goi_pre, quyen_loi_cap, dang_ky_pre, giao_dich, payment_webhook_events,
      tieu_chi_ma_tran, admin_account_links
    TO scholyx_user;
    GRANT SELECT ON TABLE de_thi_day_du TO scholyx_user;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO scholyx_user;
  END IF;
END $$;

-- ============================================================================
-- PHẦN 5: MỞ RỘNG NGÂN HÀNG CÂU HỎI LUYỆN TẬP PHONG PHÚ CHO CÁC CHỦ ĐỀ / MỨC ĐỘ / DẠNG CÂU
-- Đảm bảo khi học sinh chọn 5 - 10 câu hỏi theo chủ đề/mức độ/dạng câu thì
-- ngân hàng có đủ câu hỏi đa dạng để random nhiều lượt khác nhau.
-- ============================================================================
INSERT INTO cau_hoi (
  ma_cau_hoi, ma_ngan_hang, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
  du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, sai_so_cho_phep, muc_truy_cap, trang_thai
) VALUES
  (
    'CH_TOAN_KSHS_06', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Cho hàm số y = x³ - 3x + 2. Giá trị cực đại của hàm số đã cho bằng bao nhiêu?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["0", "4", "2", "-1"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'y'' = 3x² - 3 = 0 ⇔ x = ±1. Tại x = -1 hàm số đạt cực đại y(-1) = 4.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_07', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Đồ thị hàm số y = (2x - 1)/(x + 1) có đường tiệm cận ngang là đường thẳng nào sau đây?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["y = 2", "y = -1", "x = -1", "x = 2"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    'lim(x→±∞) (2x - 1)/(x + 1) = 2 nên tiệm cận ngang là y = 2.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_08', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Đồ thị hàm số y = (x + 3)/(x - 2) có đường tiệm cận đứng là đường thẳng nào?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["x = -3", "x = 2", "y = 1", "y = 2"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Mẫu số x - 2 = 0 ⇔ x = 2 và tử số khác 0 nên x = 2 là tiệm cận đứng.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_09', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Hàm số y = x⁴ - 2x² + 1 có bao nhiêu điểm cực trị?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["1", "2", "3", "0"]}'::jsonb,
    '{"index": 2, "dap_an": "C"}'::jsonb,
    'y'' = 4x³ - 4x = 4x(x² - 1) có 3 nghiệm phân biệt x = 0, x = ±1 nên hàm số có 3 điểm cực trị.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_10', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Giá trị lớn nhất của hàm số f(x) = -x² + 4x - 1 trên đoạn [0; 3] bằng:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["2", "3", "-1", "4"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Đỉnh parabol tại x = 2 ∈ [0; 3], f(2) = 3 là GTLN.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_11', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Cho hàm số y = (x² - 3x + 2)/(x - 1). Khẳng định nào sau đây đúng trên khoảng (1; +∞)?',
    'nhieu_lua_chon', 'hieu',
    '{"phuong_an": ["Hàm số luôn đồng biến", "Hàm số luôn nghịch biến", "Hàm số không đổi", "Hàm số có cực đại tại x = 2"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    'Với x ≠ 1, y = x - 2 có đạo hàm y'' = 1 > 0 nên đồng biến trên (1; +∞).',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_12', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Cho hàm số bậc ba y = x³ - 3x² + 2. Xét tính đúng sai của các mệnh đề sau:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Đạo hàm của hàm số là y'' = 3x² - 6x"}, {"id": "b", "text": "Hàm số đạt cực đại tại x = 0"}, {"id": "c", "text": "Hàm số đồng biến trên khoảng (0; 2)"}, {"id": "d", "text": "Đồ thị hàm số cắt trục tung tại điểm (0; 2)"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'Trên (0; 2) ta có y'' = 3x(x - 2) < 0 nên hàm số nghịch biến, mệnh đề c Sai; a, b, d Đúng.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_13', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Gọi M và m lần lượt là giá trị lớn nhất và giá trị nhỏ nhất của hàm số y = x³ - 3x + 1 trên đoạn [0; 2]. Tính tổng M + m.',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "2"}'::jsonb,
    'Trên [0; 2]: y(0) = 1, y(1) = -1, y(2) = 3 ⇒ M = 3, m = -1 ⇒ M + m = 2.',
    true, 0, 'free', 'published'
  ),
  (
    'CH_TOAN_NT_04', 'NH_TOAN_2026', 'TOAN_NT',
    'Họ nguyên hàm của hàm số f(x) = 2x + cos(x) là:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["x² + sin(x) + C", "x² - sin(x) + C", "2 + sin(x) + C", "2x² + sin(x) + C"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    '∫(2x + cos x)dx = x² + sin x + C.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_NT_05', 'NH_TOAN_2026', 'TOAN_NT',
    'Tính tích phân I = ∫(từ 0 đến 1) (3x² + 1)dx.',
    'tra_loi_ngan', 'hieu',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "2"}'::jsonb,
    'I = (x³ + x)|_0^1 = 1 + 1 = 2.',
    true, 0, 'free', 'published'
  ),
  (
    'CH_LI_DD_03', 'NH_LI_2026', 'LI_DD',
    'Một chất điểm dao động điều hòa với phương trình x = 6cos(4πt) (cm). Biên độ dao động của chất điểm là bao nhiêu cm?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["4 cm", "6 cm", "4π cm", "12 cm"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Biên độ A = 6 cm.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_LI_DD_04', 'NH_LI_2026', 'LI_DD',
    'Con lắc lò xo có độ cứng k = 100 N/m, vật nặng khối lượng m = 0,25 kg dao động điều hòa. Tần số góc ω của dao động bằng bao nhiêu rad/s?',
    'tra_loi_ngan', 'hieu',
    '{"don_vi": "rad/s"}'::jsonb,
    '{"gia_tri": "20"}'::jsonb,
    'ω = √(k/m) = √(100 / 0,25) = √400 = 20 rad/s.',
    true, 0, 'free', 'published'
  )
ON CONFLICT (ma_cau_hoi) DO UPDATE SET
  noi_dung = EXCLUDED.noi_dung,
  du_lieu_cau_hoi = EXCLUDED.du_lieu_cau_hoi,
  dap_an_dung = EXCLUDED.dap_an_dung,
  loi_giai = EXCLUDED.loi_giai,
  da_duyet = true,
  trang_thai = 'published';

COMMIT;

