# 12 — P0 SECURITY IMPLEMENTATION REPORT (PHASE 1)

**Trạng thái thực thi kiểm thử:** `NOT TESTED` (chỉ kiểm tra tĩnh qua đọc mã nguồn; môi trường sandbox hiện tại không có `php`, `composer`, `backend/vendor/autoload.php` và PostgreSQL).

---

## 1. Xác minh Workspace & Git

- Workspace thực tế: `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- Git repository (`.git`): **Không tồn tại** (bản giải nén source). Không tự khởi tạo Git.
- Không có file nào ngoài phạm vi Admin QTV bị thay đổi.

---

## 2. Danh sách file đã sửa / thêm mới

1. [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php) — Sửa
2. [AdminAccountService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/AdminAccountService.php) — Sửa
3. [AdminQtvP0SecurityTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvP0SecurityTest.php) — Thêm mới

### Xác nhận các file bị cấm không bị chạm tới
- `backend/app/Modules/AI/Services/AIService.php` — Không sửa.
- `backend/app/Modules/Billing/Services/StudentBillingService.php` — Không sửa.
- `backend/app/Modules/Admin/Services/InvitationService.php` — Không sửa.
- Auth, Session, RBAC middleware dùng chung (`ScholyxPermissionMiddleware`, `ScholyxRoleMiddleware`), `AppContext.tsx`, `PaymentWebhookService.php`, các component QTND/Học sinh, và database schema dùng chung — Không sửa.

---

## 3. Chi tiết thay đổi (Logic cũ vs Logic mới)

### 3.1. `RbacService.php` — Chống leo thang đặc quyền & Reserved role names
- **Reserved role names (`createRole`)**:
  - *Logic cũ*: Chỉ chặn `LOCKED_ROLES = ['student', 'qtnd', 'qtv']`.
  - *Logic mới*: Bổ sung `RESERVED_ROLE_IDS` gồm `student`, `qtnd`, `qtv`, `admin`, `giao_vien`, `hoc_sinh`, `superadmin`, `root`, `system`, `public`, `guest`. Mọi yêu cầu tạo role trùng danh sách này đều bị từ chối với `BadRequestException` (HTTP `400`).
- **Privilege escalation trong `setPermissions`**:
  - *Logic cũ*: Bất kỳ user nào có quyền `rbac.manage` đều có thể sửa tập quyền của mọi role (kể cả `qtnd`, `student`, hoặc các role có quyền cao hơn).
  - *Logic mới*: Trong transaction `UnitOfWork`, kiểm tra `accountRoles($actorId)`. Nếu actor **không phải `qtv`**:
    - Cấm sửa quyền của system roles (`is_system` hoặc thuộc `LOCKED_ROLES`) → `ForbiddenException` (`403`).
    - Cấm thêm hoặc gỡ bất kỳ permission nào mà actor không sở hữu trong `effectivePermissions($actorId)` → `ForbiddenException` (`403`).
- **Privilege escalation trong `changeAssignment`**:
  - *Logic cũ*: Bất kỳ user nào có quyền `rbac.manage` đều có thể gán `qtv` cho người khác hoặc tự gán role cho chính mình.
  - *Logic mới*:
    - Cấm mọi tài khoản tự `grant` thêm role cho chính mình (`$accountId === $actorId && $action === 'grant'`) → `ForbiddenException` (`403`).
    - Nếu actor không phải `qtv`: cấm `grant`/`revoke` role `qtv`, và cấm `grant` bất kỳ role nào chứa permission vượt quá `effectivePermissions($actorId)` → `ForbiddenException` (`403`).
    - Giữ nguyên cơ chế bảo vệ QTV hoạt động cuối cùng (`countActiveQtv() <= 1`) và cấm tự gỡ `qtv` của chính mình.

### 3.2. `AdminAccountService.php` — Anonymized Account Guard
- *Logic cũ*: `manage()` cho phép `disable` hoặc `force-logout` trên tài khoản có `status === 'anonymized'` vì chỉ kiểm tra `status !== 'active'` ở `lock` và `status !== 'locked'` ở `unlock`.
- *Logic mới*: Ngay sau `findAccountForUpdate($accountId)`, nếu `$target['status'] === 'anonymized'`, từ chối mọi thao tác (`lock`, `unlock`, `disable`, `force-logout`, `revoke_sessions`) với `BadRequestException` (HTTP `400`).

---

## 4. Kiểm thử & Kết quả thực tế

- Đã bổ sung [AdminQtvP0SecurityTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvP0SecurityTest.php) kiểm tra:
  - Non-QTV có `rbac.manage` không thể gán `qtv`, không thể tự nâng quyền, không thể gán role chứa quyền vượt phạm vi.
  - Non-QTV không thể cấp quyền vượt phạm vi hoặc sửa quyền system role.
  - Reserved role names (`admin`, `giao_vien`, `hoc_sinh`, `root`, ...) bị từ chối `400`; system roles không thể bị xóa.
  - Tài khoản `anonymized` bị từ chối `lock`/`unlock`/`disable`/`force-logout`.
  - Thao tác QTV hợp lệ tiếp tục hoạt động bình thường.
- **Kết quả chạy PHPUnit:** `NOT TESTED` — Sandbox không có `php`, `composer`, `backend/vendor/autoload.php` và PostgreSQL test fixture để thực thi `phpunit`. Không tự ý cài đặt dependencies hoặc chỉnh sửa môi trường.

---

## 5. Các vấn đề còn tồn tại (ngoài Phase 1)

- Các hạng mục P0/P1 đã ghi nhận ở [03_GAP_ANALYSIS.md](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/docs/audit/admin-qtv-completion/03_GAP_ANALYSIS.md) ngoài phạm vi Phase 1 (`AIService::updateAiConfig` audit/encryption, Dashboard filtering/revenue, Account `listAccounts` fields/sorting, Deletion Requests pagination/`handled_by`, VIP Subscriptions/Plan history/Transaction detail/Reconciliation GET audit, Audit Log UUID/result filter) chưa triển khai, chờ phê duyệt Phase tiếp theo.
