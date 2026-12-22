# 22 — TASK 22.2 QTV ACCOUNTS BACKEND & UI/UX ACCESSIBILITY REPORT

**Kết luận:** **`PASS WITH LIMITATIONS`** *(Đã hoàn thiện Backend QTV Accounts, nâng cấp UI/UX & tương phản Light/Dark Mode cô lập trong `AdminAccountsReal`, và bổ sung `AdminQtvAccountsTest.php`; giới hạn là PHPUnit/tsc/browser trên bản local chưa chạy được trong sandbox do thiếu PHP/Composer/PostgreSQL/`node_modules`).*

---

## 1. Preflight, Workspace & Trạng thái Git

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Git:** Không có `.git`. Không tự khởi tạo Git.
- **Môi trường:** Node `v24.22.0`, npm `11.19.1`; thiếu `php`, `composer`, `backend/vendor/autoload.php`, `frontend/node_modules`, và PostgreSQL fixture.

---

## 2. Kiến trúc Accounts & Gap Analysis

- **Luồng:** `AdminAccountsReal.tsx` → `adminApi.ts` (`adminAccountsApi`) → `routes/api.php` (`/api/admin/accounts*`, `/api/admin/audit`) → `AdminApiController` → `AdminController` → `AdminAccountService` → `AdminAccountRepository` → PostgreSQL (`accounts`, `account_roles`, `sessions`, `audit_logs`).
- **Gap đã xử lý:**
  1. `listAccounts` thiếu `lock_reason`, `last_login_at`, `anonymized_at`, thiếu `sort`/`direction` allowlist và thiếu `summary` số lượng theo trạng thái.
  2. `recentAudit` thiếu `actor_email`.
  3. `AdminAccountsReal.tsx` trước đây chỉ dùng chữ trắng/xám trên nền tối hardcoded (`bg-[#090d20]`, `text-slate-400`), thiếu KPI cards, thiếu cột `last_login_at`/`created_at`, thiếu modal chi tiết + giữ lỗi khi thất bại, và không tương thích Light Mode (`html[data-theme="day"]`).

---

## 3. Các file đã thay đổi / tạo mới

| File | Vai trò | Phạm vi |
|---|---|---|
| [AdminAccountService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/AdminAccountService.php#L44-L74) | Validate `status`, `sort` allowlist, `direction` allowlist | Backend QTV Accounts |
| [AdminAccountRepository.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Repositories/AdminAccountRepository.php#L19-L108) | Trả `lock_reason`, `last_login_at`, `anonymized_at`, `summary`, sort an toàn, `actor_email` trong `recentAudit` | Backend QTV Accounts |
| [adminApi.ts](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/services/adminApi.ts#L10-L71) | Cập nhật interface `AdminAccountRow`, `AdminAccountsSummary`, tham số `sort`/`direction` | Frontend API Client QTV |
| [AdminAccountsReal.css](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/components/AdminAccountsReal.css) | CSS variables scoped `.qtv-accounts-root` cho Light (`data-theme="day"`) & Dark (`data-theme="night"`) | Frontend QTV Accounts |
| [AdminAccountsReal.tsx](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/components/AdminAccountsReal.tsx) | KPI cards, Toolbar tìm/lọc/sắp xếp, Table + Mobile cards, Detail & Action Modal | Frontend QTV Accounts |
| [AdminQtvAccountsTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvAccountsTest.php) | Integration tests QTV Accounts | Test QTV |

---

## 4. Backend & Security Verification (Static)

- **Allowlist SQL Sort:** `AdminAccountService::ALLOWED_SORT_FIELDS` (`created_at`, `full_name`, `email`, `status`, `last_login_at`) + `match ($sort)` trong `AdminAccountRepository` — không nối chuỗi input người dùng.
- **Authorization:** Giữ nguyên `auth:scholyx` + `scholyx.permission:admin.accounts` (`/accounts*`) và `system.audit` (`/audit`).
- **Sensitive data:** Không SELECT hoặc trả `password_hash`, `token_hash`, OTP hay secrets.
- **Anonymized guard:** Đã bảo vệ ở backend (Phase 1) và ẩn nút thao tác + hiển thị thông báo trên UI.

---

## 5. UI/UX Contrast, Light/Dark Mode & Responsive (Static Analysis)

- **Light Mode (`html[data-theme="day"]`):**
  - Surface `#ffffff` / `#f8fafc`, border `#cbd5e1` (input border `#64748b`), text chính `#0f172a` (~17.8:1), text phụ `#334155` (~10.3:1), muted/placeholder `#475569` (~7.5:1), focus ring `#4338ca` (~8.6:1).
- **Dark Mode (`html[data-theme="night"]`):**
  - Surface `#0f172a` / `#1e293b`, border `#475569` (input border `#64748b`), text chính `#f8fafc` (~17.1:1), text phụ `#e2e8f0` (~14.3:1), muted `#cbd5e1` (~11.4:1), placeholder `#94a3b8` (~6.8:1 trên `#0b1120`), focus ring `#818cf8`.
- **Badges & Alerts:** Tất cả cặp màu nền/chữ đều thiết kế đạt độ tương phản cao (> 6.5:1 theo tính toán thiết kế; *chưa đo trực tiếp bằng công cụ trình duyệt trên bản local*).
- **Responsive:**
  - Desktop/Tablet (`>= 768px`, `md:block`): Bảng có `overflow-x-auto`, wrap text dài.
  - Mobile (`< 768px`, `md:hidden`): Chuyển sang dạng card dọc, nút thao tác tối thiểu `36px`, modal `max-h-[90vh] overflow-y-auto`.

---

## 6. Tests, Browser & Scope Audit

- **PHPUnit (`AdminQtvAccountsTest.php`):** **`NOT TESTED — ENVIRONMENT UNAVAILABLE`** (thiếu PHP, Composer, `backend/vendor`, PostgreSQL).
- **Frontend `tsc` / `vite build` / Browser verification 6 viewport-theme:** **`NOT TESTED — ENVIRONMENT UNAVAILABLE`** (thiếu `frontend/node_modules` và local dev server).
- **Scope Audit:** Không sửa `InvitationService.php`, `index.css` (global theme), `AppContext`, QTND, Học sinh, AI/RAG, Payment, Notifications/Feedback, hay database schema.
