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
