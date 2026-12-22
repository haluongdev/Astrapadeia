# 05 — DATABASE COMPATIBILITY AUDIT (TASK 14)

Đối chiếu giữa `database/scholyx_database.sql` và các Repository của QTV (`Admin`, `System`, `Billing`).

## 1. Kiểm tra bảng & cột

| Bảng (`scholyx_database.sql`) | Cột quan trọng | Tình trạng sử dụng trong Repository |
|---|---|---|
| `accounts` | `id`, `full_name`, `email`, `phone`, `grade`, `status`, `lock_reason`, `created_at`, `updated_at`, `last_login_at`, `anonymized_at` | `AdminAccountRepository::listAccounts` hiện bỏ qua `lock_reason`, `last_login_at`, `anonymized_at` — cần bổ sung vào SELECT. Constraint `CHECK (status <> 'locked' OR lock_reason IS NOT NULL)` khớp với `AdminAccountService::manage`. |
| `roles`, `permissions`, `role_permissions`, `account_roles` | `roles.is_system`, `account_roles(account_id, role_id)` | Khớp hoàn toàn với `RbacRepository`. |
| `admin_account_links` | `id`, `account_id`, `purpose`, `token_hash`, `expires_at`, `used_at`, `created_by` | Khớp hoàn toàn với `AccountLinkRepository`. |
| `audit_logs` | `id`, `actor_id`, `action`, `target_id`, `details` (jsonb), `created_at` | Khớp hoàn toàn với `AuditLogRepository` và `SystemRepository`. |
| `system_settings` | `key`, `value` (jsonb), `updated_by`, `updated_at` | Khớp hoàn toàn với `SystemRepository` và `AIRepository`. |
| `deletion_requests` | `id`, `account_id`, `status`, `reason`, `handled_by`, `created_at`, `handled_at` | `SystemRepository` chưa đọc `reason`, `handled_by` và chưa ghi `handled_by` khi `reviewDeletion` — cần bổ sung. |
| `goi_pre` | `ma_goi`, `id`, `ten_goi`, `loai_goi`, `so_ngay`, `gia_vnd`, `mo_ta`, `quyen_loi` (jsonb), `gioi_han` (jsonb), `thu_tu`, `dang_ban` | `BillingAdminRepository` hiện dùng `quyen_loi` để lưu cả `features` và `limits`, chưa expose `loai_goi`, `thu_tu`. |
| `dang_ky_pre` | `ma_dang_ky`, `ma_tai_khoan`, `ma_goi`, `ngay_het_han`, `ngay_bat_dau`, `trang_thai`, `nguon_kich_hoat`, `ma_thanh_toan`, `created_at` | Bảng đã có sẵn nhưng chưa có Repository/API liệt kê danh sách subscriptions cho QTV. |
| `giao_dich` | `id`, `ma_giao_dich`, `ma_tai_khoan`, `goi_id`, `ma_goi`, `ten_goi`, `ma_dang_ky`, `la_demo`, `nha_cung_cap`, `ma_tham_chieu_cong`, `ma_tham_chieu_client`, `so_tien_vnd`, `trang_thai`, `paid_at`, `refunded_at`, `created_at` | Khớp với `BillingAdminRepository`. Cần bổ sung endpoint chi tiết 1 giao dịch (`WHERE id = :id`). |

## 2. Kết luận Schema

- **Không cần tạo thêm bảng hay cột mới** để hoàn thiện toàn bộ các gap P0–P2 của QTV! Mọi cột cần thiết (`lock_reason`, `last_login_at`, `anonymized_at`, `deletion_requests.reason`, `deletion_requests.handled_by`, `dang_ky_pre`, `giao_dich`, `audit_logs`) đều **đã tồn tại sẵn** trong `database/scholyx_database.sql`.
- Không thực thi migration hoặc seed lên Production DB.
