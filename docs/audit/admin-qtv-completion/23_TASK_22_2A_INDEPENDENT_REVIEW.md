# 23 — INDEPENDENT REVIEW OF TASK 22.2 QTV ACCOUNTS (READ-ONLY)

**Vai trò kiểm toán:** Independent Reviewer (Read-Only)  
**Đối tượng:** TASK 22.2 (`AdminAccountService`, `AdminAccountRepository`, `AdminAccountsReal.tsx`, `AdminAccountsReal.css`, `adminApi.ts`, `AdminQtvAccountsTest.php`)  
**Thời điểm:** 2026-12-22  

---

## 1. Executive Summary & Kết luận

- **Kết luận:** **`PASS WITH LIMITATIONS`**
- **Theme Integration, Backend Data/Summary, Security, Frontend Integration & CSS Isolation:** **PASS (Static Review)**.
- **Runtime Verification (PHPUnit, `tsc`, Browser 6 viewport/theme & measured contrast):** **`NOT TESTED — ENVIRONMENT UNAVAILABLE`** (sandbox thiếu PHP, Composer, `backend/vendor`, `frontend/node_modules` và PostgreSQL).

---

## 2. REVIEW A — Theme Integration (Ưu tiên cao) — PASS

Xác minh trực tiếp từ [ThemeToggle.tsx](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/components/common/ThemeToggle.tsx#L4-L46) và [index.css](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/index.css#L168-L203):

1. **Cơ chế chuyển theme:** Nằm tại `ThemeToggle.tsx`, lưu vào `localStorage` (`scholyx-ui-theme`) và cập nhật trực tiếp lên `document.documentElement.dataset.theme` (`<html>`).
2. **Giá trị Light Mode:** `day` → `html[data-theme="day"]` (mặc định nếu chưa lưu).
3. **Giá trị Dark Mode:** `night` → `html[data-theme="night"]`.
4. **Khớp selector với `AdminAccountsReal.css`:** [AdminAccountsReal.css](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/components/AdminAccountsReal.css#L3-L31) dùng `.qtv-accounts-root` làm mặc định Dark và `html[data-theme="day"] .qtv-accounts-root` cho Light Mode — **khớp chính xác 100%** với `document.documentElement.dataset.theme`.
5. **Cập nhật tức thì:** Khi `ThemeToggle` gọi `applyDocumentTheme(theme)`, attribute `data-theme` trên `<html>` đổi ngay lập tức, CSS variables dưới `.qtv-accounts-root` cập nhật tức thời không cần reload.

---

## 3. REVIEW B — Backend Data & Summary — PASS

Kiểm tra [AdminAccountRepository.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Repositories/AdminAccountRepository.php#L19-L108) và [AdminAccountService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/AdminAccountService.php#L44-L74):

- **B1. Summary:** Tính bằng truy vấn riêng trên `accounts` (không JOIN `account_roles`, không chịu ảnh hưởng của filter/search/pagination). Các trạng thái `active`, `locked`, `pending`, `disabled`, `anonymized` khớp `CHECK` constraint trong `scholyx_database.sql` dòng 82, loại trừ lẫn nhau và không đếm trùng.
- **B2. Sorting:** Allowlist `ALLOWED_SORT_FIELDS` + `ALLOWED_SORT_DIRECTIONS` ở Service; Repository dùng `match ($sort)` với tie-breaker `a.id ASC` và `NULLS LAST` cho `last_login_at`. Không nối chuỗi input người dùng.
- **B3. Search & Pagination:** Dùng PDO positional binding `?`; `page >= 1`, `limit` trong `1..50`; `total` dùng `COUNT(*) OVER()::int` trên kết quả sau filter & `GROUP BY a.id`; giữ nguyên keys cũ (`items`, `total`, `page`, `limit`) để tương thích ngược.
- **B4. `recentAudit()`:** `LEFT JOIN accounts a ON a.id = l.actor_id` (PK `id` unique nên không nhân bản dòng; an toàn nếu actor `NULL` hoặc đã ẩn danh).

---

## 4. REVIEW C & D — Security & Frontend API Integration — PASS

- **Phân quyền:** `/api/admin/accounts*` giữ `auth:scholyx` + `scholyx.permission:admin.accounts`; `/api/admin/audit` giữ `system.audit`.
- **Nút thao tác trong Modal:** Tất cả hành động (`lock`, `unlock`, `disable`, `force-logout`, `reset-link`) đều gọi API thật, ẩn/vô hiệu hóa khi `status === 'anonymized'`, bảo vệ self-lock và QTV cuối cùng.
- **Trạng thái lỗi:** `403` hiển thị banner `"Không đủ quyền truy cập"` (không nhầm với empty list); lỗi trong modal giữ modal mở và hiển thị message API.

---

## 5. REVIEW E — UI/UX Contrast & Responsive

- **CSS Isolation:** `AdminAccountsReal.css` chỉ được import bởi `AdminAccountsReal.tsx` và toàn bộ selector đều scoped dưới `.qtv-accounts-root`, không rò rỉ sang QTND, Học sinh hoặc shared components.
- **Contrast (Static Calculation vs Runtime):**
  - Đã kiểm tra cặp màu khai báo trong `AdminAccountsReal.css` (Light text `#0f172a`/`#334155`/`#475569` trên `#ffffff`, Dark text `#f8fafc`/`#e2e8f0`/`#cbd5e1` trên `#0f172a`/`#1e293b`, badges > 6.5:1).
  - **Chưa đo trên trình duyệt (`NOT TESTED`)**; không tuyên bố WCAG AA runtime PASS khi chưa chạy browser.
- **Responsive (Desktop 1280×800, Tablet 768×1024, Mobile 390×844):** Cấu trúc JSX có `hidden md:block` cho table và `md:hidden` cho card list; **chưa chạy kiểm thử trình duyệt (`NOT TESTED`)**.

---

## 6. REVIEW F & G — Test Quality & Scope Audit

- [AdminQtvAccountsTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvAccountsTest.php): Đi qua Laravel HTTP Kernel thật, cleanup an toàn, kiểm tra `401`/`403`/`200`, `400` cho invalid sort/status/direction, `lock_reason`, không lộ `password_hash`/`token_hash`, `anonymized` guard.
- **Phát hiện P3:** `AdminQtvAccountsTest.php` chưa test riêng `self-lock` (`403`), `last-QTV lock` (`403`), và `disable` (`200`) trực tiếp trong file test này (dù logic trong `AdminAccountService::manage` đã có).
- **Scope Audit:** `adminApi.ts` chỉ sửa phần `AdminAccountRow`/`adminAccountsApi`; không chạm tới QTND, Học sinh, AI/RAG, Auth/Session, `InvitationService.php`, `index.css`, Payment, Notifications/Feedback hoặc schema.
- **Runtime PHPUnit / Frontend Build:** **`NOT TESTED — ENVIRONMENT UNAVAILABLE`**.
