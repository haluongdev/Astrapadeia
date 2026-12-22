# 24 — TASK 22.3 QTV RBAC BACKEND + UI/UX + SECURITY HARDENING REPORT

**Kết luận:** **`PASS WITH LIMITATIONS`** *(Hoàn thiện RBAC overview search/pagination, effective permissions, UI/UX & tương phản Light/Dark Mode cô lập trong `.qtv-rbac-root`, giữ nguyên toàn bộ security guards Task 21 và bổ sung `AdminQtvRbacTest.php`; giới hạn là PHPUnit/tsc/browser chưa chạy được trong sandbox do thiếu PHP/Composer/PostgreSQL/`node_modules`).*

---

## 1. Preflight, Workspace & Git

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Git:** Không có `.git`. Không tự khởi tạo Git.
- **Môi trường:** Node `v24.22.0`, npm `11.19.1`; thiếu `php`, `composer`, `backend/vendor/autoload.php`, `frontend/node_modules`, và PostgreSQL fixture.

---

## 2. Kiến trúc RBAC & Gap Analysis

- **Luồng:** `RBACAdminReal.tsx` → `adminApi.ts` (`rbacApi`) → `routes/api.php` (`/api/admin/rbac*`) → `AdminApiController` → `AdminController` → `RbacService` → `RbacRepository` → PostgreSQL (`roles`, `permissions`, `role_permissions`, `account_roles`, `sessions`, `audit_logs`).
- **Gap đã xử lý:**
  1. `RbacRepository::overview()` trước đây `LIMIT 100` cứng cho `assignments`, không hỗ trợ tìm kiếm/lọc/phân trang và thiếu `summary`.
  2. `RbacService::effectivePermissions()` chưa trả `roles` và `effectivePermissions` cùng `permissions`.
  3. `RBACAdminReal.tsx` trước đây dùng nền tối hardcoded (`bg-[#090d20]`, `text-white`), chưa hỗ trợ Light Mode (`html[data-theme="day"]`), thiếu tìm kiếm role/assignment, thiếu phân trang assignment, thiếu modal xem quyền hiệu lực và thiếu hiển thị khóa bảo vệ `QTV_CORE_PERMISSIONS`.

---

## 3. Các file đã thay đổi / tạo mới

| File | Vai trò | Phạm vi |
|---|---|---|
| [AdminController.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Controllers/AdminController.php#L56-L59) | Truyền `$req->query()` vào `RbacService::overview()` | Backend QTV RBAC |
| [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L44-L82) | Validate `q`, `role`, `page`/`limit` ở `overview()`; trả thêm `roles`, `effectivePermissions` ở `effectivePermissions()` | Backend QTV RBAC |
| [RbacRepository.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Repositories/RbacRepository.php#L20-L95) | Search/filter/pagination assignments, `assignmentsTotal`, `summary` | Backend QTV RBAC |
| [adminApi.ts](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/services/adminApi.ts#L104-L133) | Cập nhật `rbacApi.overview(query?)` & `rbacApi.effectivePermissions` | Frontend API Client QTV |
| [RBACAdminReal.css](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/components/RBACAdminReal.css) | CSS variables cô lập `.qtv-rbac-root` cho Light (`data-theme="day"`) & Dark (`data-theme="night"`) | Frontend QTV RBAC |
| [RBACAdminReal.tsx](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/components/RBACAdminReal.tsx) | Summary cards, tìm vai trò, nhóm quyền + khóa core QTV, phân trang assignment, modal quyền hiệu lực | Frontend QTV RBAC |
| [AdminQtvRbacTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvRbacTest.php) | Integration tests RBAC mở rộng (giữ nguyên `AdminQtvP0SecurityTest.php`) | Test QTV |

---

## 4. Security Hardening Verification (Static)

- Toàn bộ security guards từ Task 21 & 21.2 được **bảo toàn nguyên vẹn**:
  - `RESERVED_ROLE_IDS` (11 tên bảo lưu, lowercase + trim).
  - Non-QTV `rbac.manage` bị chặn sửa system role, chặn cấp/gỡ permission ngoài `effectivePermissions($actorId)`, chặn tự gán thêm role, chặn grant/revoke `qtv` và role vượt quyền.
  - Bảo vệ QTV hoạt động cuối cùng (`countActiveQtv() <= 1`) và `QTV_CORE_PERMISSIONS` trong `UnitOfWork::LOCK_ACCOUNT_STATE`.

---

## 5. UI/UX Contrast, Light/Dark Mode & Responsive (Static Analysis)

- **CSS Isolation:** `RBACAdminReal.css` chỉ import trong `RBACAdminReal.tsx`, toàn bộ rule nằm dưới `.qtv-rbac-root` và `html[data-theme="day"] .qtv-rbac-root` — không chạm `index.css` hay `ThemeToggle.tsx`.
- **Contrast:** Dùng cùng hệ màu tương phản cao như Task 22.2 (`#0f172a` trên `#ffffff` / `#f8fafc` ở Light Mode; `#f8fafc` trên `#0f172a` / `#1e293b` ở Dark Mode; checkbox `accent-color: #4f46e5` kích thước `18×18px`). *Chưa đo runtime bằng trình duyệt (`NOT TESTED`).*
- **Responsive:** Grid 1/2/3/5 cột, bảng assignments có `overflow-x-auto`, modal `max-h-[90vh] overflow-y-auto`. *Chưa chạy browser verification (`NOT TESTED`).*

---

## 6. Tests, Scope Audit & Giới hạn

- **PHPUnit (`AdminQtvRbacTest.php` + `AdminQtvP0SecurityTest.php`) & Frontend `tsc`/build/browser:** **`NOT TESTED — ENVIRONMENT UNAVAILABLE`** (sandbox thiếu PHP, Composer, `backend/vendor`, `frontend/node_modules`, PostgreSQL).
- **Scope Audit:** Không sửa `ScholyxPermissionMiddleware`, `ScholyxRoleMiddleware`, `ScholyxGuard`, `InvitationService`, `AIService`, `StudentBillingService`, `PaymentWebhookService`, `index.css`, `ThemeToggle`, `AppContext`, QTND, Học sinh, Accounts, System Settings, Audit Log hay schema.
