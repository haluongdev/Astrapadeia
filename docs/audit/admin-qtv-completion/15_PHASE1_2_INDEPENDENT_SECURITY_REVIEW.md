# 15 — INDEPENDENT SECURITY REVIEW OF PHASE 1.2 (READ-ONLY)

**Vai trò kiểm toán:** Independent Security Reviewer (Read-Only)  
**Đối tượng:** TASK 21.2 — Phase 1 Security Gap Closure (P1 & P2)  
**Thời điểm:** 2026-12-22  

---

## 1. Executive Summary

- Đã kiểm tra độc lập toàn bộ thay đổi của TASK 21.2 trong [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php) và [AdminQtvP0SecurityTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvP0SecurityTest.php), đồng thời đối chiếu với [UnitOfWork.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Shared/Database/UnitOfWork.php).
- **P2 (`RbacService::changeAssignment` revoke permission containment):** **ĐẠT** về mặt logic bảo mật; đóng triệt để lỗ hổng non-QTV revoke role vượt quyền, giữ nguyên quyền QTV hợp lệ và không gây regression.
- **P1 (`AdminQtvP0SecurityTest::testCannotRemoveLastActiveQtv`):** Ý đồ test đúng nhánh `countActiveQtv() <= 1`, **nhưng phát hiện 1 lỗi P1 trong fixture transaction**: test gọi `$pdo->beginTransaction()` trực tiếp trên PDO trong khi `UnitOfWork::withTransaction()` gọi `DB::connection('pgsql')->transaction()`. Khi chạy thật trên PHP/PostgreSQL, Laravel `Connection::beginTransaction()` sẽ gọi lại `PDO::beginTransaction()` và ném `PDOException: There is already an active transaction`.
- **Thực thi PHPUnit:** `NOT TESTED` (sandbox không có `php`, `composer`, `backend/vendor` và PostgreSQL).

**Kết luận:** **`PASS WITH LIMITATIONS`** *(Logic bảo mật `RbacService` đạt yêu cầu; cần sửa `$pdo->beginTransaction()` → `DB::connection('pgsql')->beginTransaction()` trong test P1 và chạy PHPUnit thực tế trước khi nghiệm thu).*

---

## 2. P1 — Last Active QTV Protection

Kiểm tra 8 điều kiện bắt buộc trên `testCannotRemoveLastActiveQtv()` ([AdminQtvP0SecurityTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvP0SecurityTest.php#L151-L201)):

1. **Fixture tạo tình huống chỉ còn 1 QTV active:** Logic SQL khóa mọi active QTV khác trừ `$this->qtvUser['accountId']` là đúng, nhưng mở transaction bằng `$pdo->beginTransaction()` (dòng 155) xung đột với `UnitOfWork::withTransaction()` (`DB::connection('pgsql')->transaction()` tại [UnitOfWork.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Shared/Database/UnitOfWork.php#L69-L71)).
2. **Actor không phải target:** Đúng (`$secondQtv['accountId'] !== $this->qtvUser['accountId']`).
3. **Actor đủ quyền đi đến nhánh `countActiveQtv() <= 1`:** Đúng (`$secondQtv` có role `qtv`, vượt qua `if (!$actorIsQtv)` ở dòng 245 `RbacService.php`).
4. **Đi vào nhánh `countActiveQtv() <= 1`:** Đúng (khi không bị `PDOException` từ transaction conflict, `$secondQtv` đi qua dòng 224, 245, 264 và chạm dòng 267 `countActiveQtv() <= 1`).
5. **Exception/status đúng:** Bắt `BadRequestException` và kiểm tra message `'quản trị viên hoạt động cuối cùng'`.
6. **Target giữ role QTV và trạng thái active:** Có assert `accounts.status === 'active'` và `account_roles` còn `'qtv'`.
7. **Rollback & cleanup:** Rollback trong `finally` + `cleanupTestAccount($secondQtv['accountId'])` an toàn (sau khi sửa sang `DB::connection('pgsql')->beginTransaction()` / `rollBack()`).
8. **Phân biệt lỗi guard vs lỗi fixture:** Có phân biệt thông qua kiểm tra chuỗi message cụ thể của `BadRequestException`.

---

## 3. P2 — Revoke Permission Containment

Truy vết `RbacService::changeAssignment()` ([RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L215-L295)):

- **Xác định permission của actor & role:**
  - Actor: `$repo->accountRoles($actorId)` và `$repo->effectivePermissions($actorId)` (`SELECT DISTINCT rp.permission_id FROM account_roles ar JOIN role_permissions rp ...`).
  - Role mục tiêu: `$repo->rolePermissions($roleId)`.
- **So sánh `grant` và `revoke`:**
  - Non-QTV bị chặn cả `grant` và `revoke` với role `qtv` (`403`).
  - Non-QTV bị chặn cả `grant` và `revoke` khi `array_diff($rolePerms, $actorPerms) !== []` (`403`).
  - Non-QTV tự `grant` cho chính mình bị chặn (`403`).
  - Non-QTV `revoke` role trong phạm vi quyền của mình khỏi tài khoản khác (hoặc khỏi chính mình nếu không phải `qtv` và còn >= 1 role khác) vẫn hoạt động (`200`).
- **Bypass / Race condition:** Toàn bộ nằm trong `UnitOfWork::LOCK_ACCOUNT_STATE` (`pg_advisory_xact_lock`), không thể thay đổi role/permission đồng thời để bypass.
- **QTV hợp lệ & System roles:** QTV (`$actorIsQtv === true`) vẫn `grant`/`revoke` bình thường; system roles và last active QTV vẫn được bảo vệ.

---

## 4. RBAC Regression Analysis

- Đối chiếu với `RBACTest.php`, `AIRagAndAdminVipContractTest.php`, `SecurityAndConcurrencyAuditTest.php`: không có xung đột logic với các test hiện có.
- `testNonQtvRevokePermissionContainment()` kiểm tra cả case âm (`403`) và case dương (`200`).
- **Trạng thái chạy thực tế:** `NOT TESTED` (do thiếu PHP/Composer/PostgreSQL trong sandbox).

---

## 5. Test Fixture & Cleanup Analysis

- `testNonQtvRevokePermissionContainment()`: Tạo/dọn `$inScopeRole` trong `createdRoles` + `tearDown()`, tạo/dọn `$qtndTarget` trong `try/finally` — sạch sẽ.
- `testCannotRemoveLastActiveQtv()`: **Có lỗi P1 ở dòng 155 & 197** do dùng `$pdo->beginTransaction()` / `$pdo->rollBack()` thay vì `DB::connection('pgsql')->beginTransaction()` / `DB::connection('pgsql')->rollBack()`.

---

## 6. Scope Verification

- Không có `.git` trong workspace nên không thể xác minh diff bằng `git diff`.
- Đọc trực tiếp xác nhận chỉ có `RbacService.php`, `AdminQtvP0SecurityTest.php` và báo cáo trong `docs/audit/admin-qtv-completion/` được chạm tới.
- Không sửa bất kỳ file nào thuộc QTND, Học sinh, AI/RAG, Auth/Session, shared middleware, Payment, `InvitationService.php`, hoặc database schema.

---

## 7. Findings P0 / P1 / P2

| Mức độ | File & Dòng | Mô tả | Đề xuất sửa (chưa tự sửa) |
|---|---|---|---|
| **P1** | [AdminQtvP0SecurityTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvP0SecurityTest.php#L155-L198) | Dùng `$pdo->beginTransaction()` / `$pdo->rollBack()` thay vì Laravel `DB::connection('pgsql')->beginTransaction()` / `rollBack()`, gây xung đột transaction counter với `UnitOfWork::withTransaction()` (`PDOException: There is already an active transaction`). | Thay `$pdo->beginTransaction()` bằng `\Illuminate\Support\Facades\DB::connection('pgsql')->beginTransaction()` (và tương ứng `rollBack()` trong `finally`) để Laravel dùng SAVEPOINT cho các transaction lồng nhau. |

*(Không phát hiện finding P0 hoặc P2 mới nào trong logic `RbacService.php`.)*

---

## 8. Những nội dung chưa thể xác minh

- Chưa chạy được `phpunit` và `php -l` trên môi trường thực tế do sandbox thiếu PHP, Composer, `backend/vendor/autoload.php` và PostgreSQL fixture.

---

## 9. Kết luận

**`PASS WITH LIMITATIONS`**
