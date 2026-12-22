# 13 — INDEPENDENT SECURITY REVIEW OF PHASE 1 (READ-ONLY)

**Vai trò kiểm toán:** Independent Security Reviewer (Read-Only)  
**Đối tượng:** TASK 21 — Admin QTV Phase 1 (P0 Security Hardening)  
**Thời điểm:** 2026-12-22  

---

## 1. Executive Summary

- Đã đọc và truy vết độc lập toàn bộ mã nguồn Phase 1 cùng các lớp liên quan (`AdminController`, `RbacService`, `RbacRepository`, `AdminAccountService`, `AdminAccountRepository`, `ScholyxFormat`, `routes/api.php`, `AdminQtvP0SecurityTest`, `TestCaseHelper`).
- **Không phát hiện lỗi P0** nào trong cơ chế chống leo thang đặc quyền (`setPermissions`, `changeAssignment`), kiểm tra tên vai trò bảo lưu (`createRole`), hay bảo vệ tài khoản đã ẩn danh (`AdminAccountService::manage`).
- **Phát hiện 1 điểm hạn chế mức P1** trong test `AdminQtvP0SecurityTest::testCannotRemoveLastActiveQtv()` (chỉ mới kích hoạt nhánh self-revoke, chưa kiểm chứng trực tiếp nhánh `countActiveQtv() <= 1`) và **1 điểm P2** trong `RbacService::changeAssignment()` (non-QTV có `rbac.manage` vẫn có thể `revoke` vai trò có quyền cao hơn mình khỏi tài khoản khác).
- **Giới hạn môi trường:** Sandbox không có `php`, `composer`, `backend/vendor/autoload.php` và PostgreSQL nên bộ test PHPUnit **chưa được thực thi** (`NOT TESTED`).

**Kết luận:** **`PASS WITH LIMITATIONS`**

---

## 2. Danh sách file đã đọc

- [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php)
- [AdminAccountService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/AdminAccountService.php)
- [AdminController.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Controllers/AdminController.php)
- [RbacRepository.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Repositories/RbacRepository.php)
- [AdminAccountRepository.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Repositories/AdminAccountRepository.php)
- [ScholyxFormat.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Validation/ScholyxFormat.php)
- [api.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/routes/api.php)
- [AdminQtvP0SecurityTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvP0SecurityTest.php)
- [TestCaseHelper.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/TestCaseHelper.php)
- [12_P0_SECURITY_IMPLEMENTATION.md](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/docs/audit/admin-qtv-completion/12_P0_SECURITY_IMPLEMENTATION.md)

---

## 3. RBAC Privilege Escalation Findings

Truy vết đầy đủ `AdminController` → `RbacService` → `RbacRepository`:

1. **Tự cấp role hoặc permission cho chính mình (Non-QTV):**
   - `changeAssignment()` (dòng 242–244): `$accountId === $actorId && $action === 'grant'` bị chặn với `403 ForbiddenException`.
   - `setPermissions()` (dòng 185–195): Non-QTV bị cấm sửa system roles (`is_system` hoặc `LOCKED_ROLES`), và bị cấm thêm/gỡ bất kỳ permission nào không nằm trong `effectivePermissions($actorId)`. Không thể tự mở rộng quyền thông qua role hiện tại của mình.
2. **Cấp role cho tài khoản khác để gián tiếp tạo quyền vượt quá mình:**
   - `changeAssignment()` (dòng 246–255): Non-QTV bị cấm `grant` vai trò `qtv`, và với mọi role khác chỉ được `grant` khi `array_diff($rolePerms, $actorPerms) === []`.
3. **Cấp permission qua role trung gian / kế thừa:**
   - Hệ thống RBAC phẳng (`account_roles` → `role_permissions`), không có kế thừa role. Đường `setPermissions` + `changeAssignment` đều kiểm tra đối chiếu tập quyền hiệu lực của actor.
4. **Thu hồi permission của QTV hoặc thay đổi system role:**
   - Non-QTV bị chặn hoàn toàn ở `setPermissions()` dòng 186–188 (`403`).
   - QTV sửa `qtv` vẫn bị ràng buộc giữ `QTV_CORE_PERMISSIONS` (dòng 163–169).
5. **Đường gọi khác bỏ qua `RbacService`:**
   - Quét toàn bộ `backend/app/**/*.php`: chỉ `AdminController` gọi `RbacService`. Các nơi khác ghi `account_roles` là `AccountRepository::createStudent()` (chỉ gán `student`) và `AccountLinkRepository::createPendingInternalAccount()` qua `InvitationService` (yêu cầu `admin.accounts`). Không có đường vòng nào.
6. **Thao tác QTV hợp lệ & Bảo vệ QTV cuối cùng:**
   - QTV hợp lệ vẫn tạo/sửa/xóa custom role, gán/gỡ quyền, gán/gỡ role cho tài khoản khác.
   - Bảo vệ QTV cuối cùng hoạt động tại dòng 224 (cấm tự gỡ `qtv`) và dòng 267 (`countActiveQtv() <= 1`).

---

## 4. Reserved Role Names Findings

- `createRole()` (`RbacService.php` dòng 72–77) thực hiện:
  - Trim + lowercase (`strtolower(trim($rawId))`).
  - Kiểm tra `ScholyxFormat::ROLE_ID` (`/^[a-z0-9_-]{2,40}$/`) — tự động loại bỏ khoảng trắng giữa, ký tự đặc biệt và Unicode.
  - Kiểm tra `in_array($id, self::RESERVED_ROLE_IDS, true)` gồm: `student`, `qtnd`, `qtv`, `admin`, `giao_vien`, `hoc_sinh`, `superadmin`, `root`, `system`, `public`, `guest`.
- `updateRole()` và `deleteRole()` chỉ thao tác trên role đã tồn tại và chặn sửa/xóa khi `is_system` là `true`.
- Không chặn nhầm các role tùy biến hợp lệ (vd: `verifier_...`, `moderator`, `support_staff`).

---

## 5. Anonymized Account Guard Findings

- `AdminAccountService::manage()` (`AdminAccountService.php` dòng 95–97) kiểm tra `$target['status'] === 'anonymized'` ngay sau `findAccountForUpdate($accountId)`.
- Mọi action trong `ACCOUNT_ACTIONS` (`lock`, `unlock`, `disable`, `force-logout`, `revoke_sessions`) đều bị từ chối với `400 BadRequestException`.
- Giá trị `'anonymized'` khớp chính xác với constraint trong `database/scholyx_database.sql` dòng 82.
- Tài khoản bình thường (`active`, `locked`, `pending`, `disabled`) không bị thay đổi hành vi.

---

## 6. PHPUnit Test Quality Findings

- `AdminQtvP0SecurityTest.php` sử dụng `TestCaseHelper::request()` đi qua Laravel HTTP Kernel thật, không mock.
- Có fixture cô lập (`createAuthenticatedUser()`) và cleanup (`tearDown()`), không phụ thuộc dữ liệu Production.
- Có cả test âm (`403`, `400`) và test dương (`200`, `201`).
- **Điểm yếu phát hiện (P1):** Trong `testCannotRemoveLastActiveQtv()` (dòng 142–167), test gọi `POST /api/admin/rbac/accounts/{$this->qtvUser['accountId']}/role` bằng chính cookie của `$this->qtvUser`. Lời gọi này kích hoạt nhánh **cấm tự gỡ QTV** (dòng 224 của `RbacService.php`), chứ **chưa kích hoạt nhánh `countActiveQtv() <= 1`** (dòng 267).
- **Trạng thái thực thi:** `NOT TESTED` (chưa chạy PHPUnit do sandbox thiếu PHP/Composer/PostgreSQL).

---

## 7. Scope Verification

- Không có `.git` trong workspace nên không thể xác minh diff bằng `git diff`.
- Dựa trên đọc trực tiếp các file liên quan: các thay đổi Phase 1 chỉ nằm trong `RbacService.php`, `AdminAccountService.php`, `AdminQtvP0SecurityTest.php` và tài liệu báo cáo.
- Các file bị cấm (`AIService.php`, `StudentBillingService.php`, `InvitationService.php`, Auth/Session, shared middleware, `PaymentWebhookService.php`, QTND/Student components, schema) không bị sửa đổi.

---

## 8. Danh sách lỗi P0 / P1 / P2

| Mức độ | File & Dòng | Mô tả | Đề xuất sửa (chưa tự sửa) |
|---|---|---|---|
| **P1** | [AdminQtvP0SecurityTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvP0SecurityTest.php#L142-L167) | `testCannotRemoveLastActiveQtv()` chỉ test self-revoke (dòng 224 `RbacService`), chưa test nhánh `countActiveQtv() <= 1` (dòng 267 `RbacService`). | Bổ sung test gọi trực tiếp `(new RbacService())->changeAssignment(...)` với actor khác khi chỉ còn 1 active QTV (trong transaction rollback), xác nhận ném `BadRequestException` ở dòng 267. |
| **P2** | [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L245-L256) | Trong `changeAssignment()`, non-QTV có `rbac.manage` bị chặn `grant` role có quyền cao hơn mình, nhưng **không bị chặn `revoke`** role có quyền cao hơn mình khỏi tài khoản khác (vd: non-QTV có thể gỡ role `qtnd` của QTND). | Mở rộng kiểm tra dòng 249–255 cho cả `$action === 'revoke'` (nếu role bị gỡ có quyền ngoài `$actorPerms`, ném `ForbiddenException`). |
| **P2** | [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L186-L188) | QTV có thể tự gỡ các quyền QTV không nằm trong `QTV_CORE_PERMISSIONS` (như `system.audit`, `system.deletions`, `vip.plans`, `vip.transactions`, `vip.revenue`). | Cân nhắc giữ nguyên nếu muốn linh hoạt, hoặc bổ sung vào `QTV_CORE_PERMISSIONS` nếu bắt buộc QTV luôn có đủ quyền quản trị. |

---

## 9. Kết luận

**`PASS WITH LIMITATIONS`**

- Logic bảo mật P0 cốt lõi (chống leo thang quyền RBAC, reserved role names, anonymized account guard) **đạt yêu cầu về mặt phân tích tĩnh** và không có thay đổi ngoài phạm vi QTV.
- Giới hạn cần lưu ý trước khi nghiệm thu cuối cùng: (1) cần chạy PHPUnit thực tế trên môi trường có PHP/PostgreSQL, (2) cần khắc phục P1 trong `testCannotRemoveLastActiveQtv()` và P2 ở nhánh `revoke` của `changeAssignment()`.
