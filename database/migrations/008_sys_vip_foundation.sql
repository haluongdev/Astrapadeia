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
