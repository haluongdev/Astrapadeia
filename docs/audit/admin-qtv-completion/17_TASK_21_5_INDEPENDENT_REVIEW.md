# 17 — INDEPENDENT REVIEW OF TASK 21.4 TRANSACTION FIX (READ-ONLY)

**Vai trò kiểm toán:** Independent Reviewer (Read-Only)  
**Đối tượng:** TASK 21.4 (`AdminQtvP0SecurityTest::testCannotRemoveLastActiveQtv`)  
**Thời điểm:** 2026-12-22  

---

## 1. Executive Summary & Kết luận

- **Kết luận:** **`PASS WITH LIMITATIONS`**
- **Static Code Review:** **PASS.** Giao dịch lồng nhau giữa `AdminQtvP0SecurityTest.php` và `UnitOfWork.php` đã được đồng bộ hoàn toàn trên `DB::connection('pgsql')`, bảo vệ transaction bên ngoài bằng `$initialTxLevel` và rollback an toàn trong `finally`.
- **Fixture & Cleanup Verification:** **PASS.** `$secondQtv` khác `$qtvUser`, có role `qtv`, đi đúng vào nhánh `countActiveQtv() <= 1`, giữ nguyên trạng thái & role của QTV cuối cùng, và cleanup sạch sẽ trong `finally`.
- **Test Execution Status:** **`NOT TESTED`** (sandbox hiện tại thiếu `php`, `composer`, `backend/vendor/autoload.php` và PostgreSQL fixture; không tự cài dependencies hay thay đổi môi trường).

---

## 2. Preflight Verification

- Workspace: `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- Nội dung thực tế của [AdminQtvP0SecurityTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvP0SecurityTest.php#L152-L204), [UnitOfWork.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Shared/Database/UnitOfWork.php#L67-L78), và [TransactionTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/TransactionTest.php#L34-L46) khớp hoàn toàn với [16_LAST_ACTIVE_QTV_TEST_FIX.md](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/docs/audit/admin-qtv-completion/16_LAST_ACTIVE_QTV_TEST_FIX.md).

---

## 3. Static Code Review — Transaction Lifecycle

Truy vết dòng 154–203 của `AdminQtvP0SecurityTest.php` đối chiếu với `UnitOfWork::withTransaction()`:

1. **Laravel connection nhất quán:** Test dùng `$conn = DB::connection('pgsql')` (dòng 154), trùng khớp với `$connection = DB::connection('pgsql')` trong `UnitOfWork.php` (dòng 69). Không trộn raw `$pdo->beginTransaction()`.
2. **`$initialTxLevel` trước `beginTransaction()`:** Dòng 157 lấy `$initialTxLevel = $conn->transactionLevel()` ngay trước `$conn->beginTransaction()` (dòng 158).
3. **5 kịch bản transaction:**
   - *Ban đầu level 0:* `beginTransaction()` nâng lên 1; `UnitOfWork` tạo `SAVEPOINT` (level 2) rồi rollback savepoint khi `BadRequestException` xảy ra; `finally` rollback từ 1 về 0.
   - *Ban đầu level 1:* `beginTransaction()` tạo `SAVEPOINT` (level 2); `UnitOfWork` tạo `SAVEPOINT` (level 3) rồi rollback về 2; `finally` dùng `while ($conn->transactionLevel() > $initialTxLevel)` chỉ rollback về 1 — **không rollback transaction bên ngoài**.
   - *Exception trước `beginTransaction()`:* Nếu lỗi xảy ra ở `$this->createAuthenticatedUser(['qtv'])` (dòng 156), chưa mở transaction nên không ảnh hưởng trạng thái transaction nào.
   - *Exception sau `beginTransaction()`:* Khối `finally` (dòng 198–203) luôn thực thi, rollback về `$initialTxLevel` trước khi dọn `$secondQtv`.
   - *Transaction lồng nhau bởi `UnitOfWork`:* Đều đi qua `Illuminate\Database\Connection`, sử dụng `SAVEPOINT` chuẩn của Laravel như đã xác nhận trong `TransactionTest.php` dòng 39–45.

---

## 4. Fixture & Cleanup Verification (Last Active QTV)

1. **Actor khác target:** `$secondQtv['accountId'] !== $this->qtvUser['accountId']`.
2. **Actor đủ quyền đi tới `countActiveQtv() <= 1`:** `$secondQtv` có role `qtv` (`accountRoles($secondQtv)` chứa `'qtv'`), vượt qua `if (!$actorIsQtv)` ở dòng 245 `RbacService.php`.
3. **Cô lập còn 1 active QTV:** Lệnh `UPDATE` (dòng 162–167) tạm khóa mọi active QTV khác trừ `$this->qtvUser['accountId']` (bao gồm cả `$secondQtv`), khiến `countActiveQtv() === 1`.
4. **Đường thực thi:** `$secondQtv` gọi `RbacService::changeAssignment($secondQtv['accountId'], $this->qtvUser['accountId'], 'qtv', 'revoke')` (dòng 179–184), vượt qua self-revoke (dòng 224), vượt qua non-QTV check (dòng 245), vượt qua check target có role `qtv` (dòng 264) và kích hoạt đúng nhánh `countActiveQtv() <= 1` (dòng 267–268 `RbacService.php`).
5. **Assertions:** Kiểm tra đúng `BadRequestException` chứa `'quản trị viên hoạt động cuối cùng'`, xác nhận `accounts.status === 'active'` và `account_roles` vẫn giữ `'qtv'`.
6. **Cleanup:** Rollback toàn bộ thay đổi khóa tạm các QTV khác, sau đó `$this->cleanupTestAccount($secondQtv['accountId'])` (dòng 202) xóa `$secondQtv` kể cả khi test thất bại.

---

## 5. Test Thực Thi Thực Tế & Những Điểm Chưa Thể Xác Minh

- **Test execution:** **`NOT TESTED`** (sandbox không có `php`, `composer`, `backend/vendor/autoload.php`, và PostgreSQL test fixture).
- **Chưa thể xác minh runtime:** Kết quả chạy thực tế của `AdminQtvP0SecurityTest` và bộ regression RBAC trên PostgreSQL.

---

## 6. Scope Verification

- Tuân thủ READ-ONLY tuyệt đối: không chỉnh sửa bất kỳ file nào ngoài việc tạo báo cáo này.
- Không chạm tới `RbacService.php`, `AdminAccountService.php`, `AdminQtvP0SecurityTest.php`, QTND, Học sinh, AI/RAG, Auth/Session, shared middleware, Payment, `InvitationService.php`, hoặc database schema.
