# 04 — SECURITY AND RBAC AUDIT (TASK 6, 7, 13)

## 1. Phân quyền tuyến đường (Route Authorization)

| Nhóm Endpoint | Middleware hiện tại | Đánh giá |
|---|---|---|
| `/api/admin/accounts*`, `/api/admin/internal-invite` | `auth:scholyx`, `scholyx.permission:admin.accounts` | Đúng; tách biệt `student` và `qtnd` (403) |
| `/api/admin/audit` | `auth:scholyx`, `scholyx.permission:system.audit` | Đúng |
| `/api/admin/rbac*` | `auth:scholyx`, `scholyx.permission:rbac.manage` | **Thiếu kiểm soát chống privilege escalation ở tầng Service** (xem mục 2) |
| `/api/admin/sys/*` | `auth:scholyx`, `scholyx.role:qtv` | Đúng cho QTV |
| `/api/admin/management/settings*` | `auth:scholyx`, `scholyx.permission:system.config` | Đúng |
| `/api/admin/management/deletion-requests/{id}/review` | `auth:scholyx`, `scholyx.permission:system.deletions` | Đúng |
| `/api/admin/management/vip/plans*` | `auth:scholyx`, `scholyx.permission:vip.plans` | Đúng |
| `/api/admin/management/vip/transactions*`, `/reconciliation`, `/report*`, `/demo-transactions` | `auth:scholyx`, `scholyx.permission:vip.transactions` | Lưu ý: RBAC có quyền `vip.revenue` trong DB nhưng các route báo cáo đang dùng `vip.transactions` |
| `/api/ai/config*` | `auth:scholyx`, `scholyx.permission:system.config` | Đúng |

---

## 2. Các lỗ hổng / rủi ro bảo mật phát hiện

1. **Privilege Escalation trong `RbacService` (P0)**:
   - Một tài khoản không phải `qtv` nhưng được gán quyền `rbac.manage` có thể:
     - Gọi `POST /api/admin/rbac/assign` để tự gán vai trò `qtv` cho chính mình.
     - Gọi `PUT /api/admin/rbac/roles/{role}/permissions` để thêm các quyền mình không có (như `system.config`, `admin.accounts`, `vip.transactions`) vào vai trò của mình.
   - **Khắc phục**: Trong `RbacService`, nếu actor không có vai trò `qtv`, chặn gán vai trò `qtv` (hoặc bất kỳ vai trò nào có quyền mà actor không có) và chặn cấp bất kỳ permission nào mà actor chưa sở hữu.
2. **Reserved Role Names (P0)**:
   - `RbacService::createRole` chưa chặn các tên alias (`admin`, `giao_vien`, `hoc_sinh`) và tên nhạy cảm (`root`, `system`, `superadmin`, `public`, `guest`).
3. **Plaintext API Key & Thiếu Audit Log ở `AIService::updateAiConfig` (P0)**:
   - `ai_api_key` đang lưu plaintext JSONB trong `system_settings` và `updateAiConfig` không ghi `audit_logs`.
   - Tuy nhiên `getAiConfig()` đã mask key (`substr($key, 0, 6) . '••••' . substr($key, -4)`), và `SystemService::listSettings()` đã lọc bỏ `ai_api_key`.
4. **SQL Injection & Mass Assignment**:
   - Các repository đều dùng PDO prepared statements (`?` hoặc `:name`), không nối chuỗi input trực tiếp vào SQL.
   - Khi thêm tính năng sort trong `AdminAccountRepository`, bắt buộc dùng allowlist mapping cứng từ key sang tên cột SQL.
5. **CSV Injection**:
   - `SystemService::auditCsv` đã có prefix `'` cho các ô bắt đầu bằng `=`, `+`, `-`, `@` — đạt yêu cầu chống CSV formula injection.
6. **Error Handling & Stack Trace**:
   - `bootstrap/app.php` xử lý `Throwable` tập trung, không trả stack trace ra client.
   - `SystemRepository::overview()` nuốt `Throwable` khi query `hoat_dong_hoc_tap`; cần ghi `error_log` / Laravel `Log::warning` thay vì nuốt im lặng.
