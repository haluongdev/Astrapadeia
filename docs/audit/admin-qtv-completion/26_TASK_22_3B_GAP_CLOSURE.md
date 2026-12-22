# 26 — TASK 22.3B TARGETED GAP CLOSURE REPORT (F-01, F-02, F-03)

**Kết luận:** **`PASS WITH LIMITATIONS`** *(Đã xử lý đầy đủ cả F-01, F-02, F-03 theo đúng giới hạn phạm vi và bảo toàn 100% security guards Task 21; giới hạn là PHPUnit/tsc/browser chưa chạy được trong sandbox do thiếu PHP/Composer/PostgreSQL/`node_modules`).*

---

## 1. Preflight & Findings Ban Đầu

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3` (không có `.git`).
- **Callers đã kiểm tra:** `RBACAdminReal.tsx` là caller duy nhất của `rbacApi.overview()` và `rbacApi.effectivePermissions()` ở frontend; trong `backend/tests/`, tất cả test chỉ gọi với UUID tài khoản có thật.
- **3 Findings từ Task 22.3A:**
  - **F-01 (P2):** Bảng `assignments` trên mobile dùng `overflow-x-auto`.
  - **F-02 (P3):** `RbacService::effectivePermissions()` trả `200` rỗng khi UUID hợp lệ nhưng tài khoản không tồn tại.
  - **F-03 (P3):** `RbacService::overview()` đổi `defaultLimit` assignments từ `100` xuống `50`.

---

## 2. Chi tiết xử lý từng Finding

### F-01 — Mobile Assignments Card View (`FIXED`)
- **File:** [RBACAdminReal.tsx](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/components/RBACAdminReal.tsx#L427-L510)
- **Trước:** Một bảng `<div className="overflow-x-auto">` cho cả desktop lẫn mobile.
- **Sau:**
  - Desktop/Tablet (`hidden md:block`): Giữ nguyên bảng hiện có, không đổi cột hay chức năng.
  - Mobile (`md:hidden`): Card view riêng (`qtv-rbac-card-alt`) hiển thị đầy đủ Tên, Email/ID, Badge Vai trò (`role_id`), Trạng thái (`status`), nút `Chọn` và `Quyền hiệu lực` (`min-h-[36px]`), không tràn ngang, dùng CSS variables cô lập trong `.qtv-rbac-root` hỗ trợ cả Light Mode (`html[data-theme="day"]`) và Dark Mode (`html[data-theme="night"]`).

### F-02 — Effective Permissions UUID Not Found (`FIXED`)
- **File:** [RbacRepository.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Repositories/RbacRepository.php#L148-L153), [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L66-L85)
- **Quyết định API contract:** `RBACAdminReal.tsx` bắt lỗi qua `try/catch` và hiển thị message lỗi API, không phụ thuộc `200` rỗng cho ID không tồn tại.
- **Hành vi mới:**
  - Tài khoản tồn tại nhưng chưa có role → `200 OK` với `roles: []`, `permissions: []`, `effectivePermissions: []`.
  - UUID hợp lệ nhưng tài khoản không tồn tại (`!$repo->accountExists($accountId)`) → `404 NotFoundException('Không tìm thấy tài khoản')`.
  - UUID không hợp lệ → `400 BadRequestException`.

### F-03 — Default Assignments Limit (`FIXED`)
- **File:** [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L55-L58)
- **Quyết định:** Khôi phục `'defaultLimit' => 100` (giữ `'maxLimit' => 100`) để bảo toàn 100% tương thích ngược với behavior `LIMIT 100` trước Task 22.3, trong khi vẫn hỗ trợ pagination khi truyền `limit` nhỏ hơn (như `RBACAdminReal.tsx` truyền `limit: 20`).

---

## 3. Security Regression & Tests

- **Security Regression (Static):** Không chạm tới `RESERVED_ROLE_IDS`, `setPermissions` containment, `changeAssignment` grant/revoke containment, self-assignment, system role protection, `QTV_CORE_PERMISSIONS`, hay `countActiveQtv() <= 1`.
- **Tests bổ sung ([AdminQtvRbacTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvRbacTest.php#L148-L202)):**
  - `testEffectivePermissionsNotFoundAndNoRoleCases()`: account tồn tại không có role (`200`), UUID không tồn tại (`404`), unauthorized (`403`).
  - `testOverviewAssignmentsDefaultLimitAndPagination()`: mặc định `100`, `limit=50`, `limit=100`, clamp `limit=500 -> 100`, pagination page 1 & page 2.
- **Runtime PHPUnit / Frontend `tsc` / Browser / Contrast:** **`NOT TESTED — ENVIRONMENT UNAVAILABLE`** (sandbox thiếu PHP, Composer, `backend/vendor`, `frontend/node_modules`, PostgreSQL).

---

## 4. Scope Audit

- Chỉ sửa 4 file trong phạm vi cho phép (`RbacRepository.php`, `RbacService.php`, `RBACAdminReal.tsx`, `AdminQtvRbacTest.php`) và tạo báo cáo này.
- Không chạm QTND, Học sinh, Accounts, System Settings, Audit Log, Auth/Session, AppContext, shared middleware, `index.css`, `ThemeToggle`, Payment, `InvitationService`, `AIService`, `StudentBillingService` hoặc database schema.
