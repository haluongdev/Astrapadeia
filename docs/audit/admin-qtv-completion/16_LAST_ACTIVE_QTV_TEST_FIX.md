# 16 — LAST ACTIVE QTV TEST TRANSACTION FIX REPORT (TASK 21.4)

**Kết luận:** **`PASS WITH LIMITATIONS`** *(Đã sửa đúng lỗi transaction fixture trong `AdminQtvP0SecurityTest.php`; PHPUnit chưa chạy được trong sandbox do thiếu PHP/Composer/PostgreSQL).*

---

## 1. Nguyên nhân

- Trong [UnitOfWork.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Shared/Database/UnitOfWork.php#L69-L71) và [TransactionTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/TransactionTest.php#L36-L45), mọi transaction của ứng dụng đều được điều phối thông qua Laravel `DB::connection('pgsql')->transaction(...)`.
- Trước đây, `AdminQtvP0SecurityTest::testCannotRemoveLastActiveQtv()` gọi trực tiếp `$pdo->beginTransaction()` trên raw PDO. Vì vậy `DB::connection('pgsql')->transactionLevel()` vẫn bằng `0` trong khi PDO đã mở transaction; khi `UnitOfWork::withTransaction()` gọi `DB::connection('pgsql')->transaction(...)`, Laravel sẽ gọi lại `PDO::beginTransaction()` và ném `PDOException: There is already an active transaction`.

---

## 2. Thay đổi chính xác

Chỉ sửa duy nhất [AdminQtvP0SecurityTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvP0SecurityTest.php):
1. Bổ sung `use Illuminate\Support\Facades\DB;`.
2. Trong `testCannotRemoveLastActiveQtv()` (dòng 152–206):
   - Thay `$pdo = DatabaseConnection::getInstance(); $pdo->beginTransaction();` bằng:
     - `$conn = DB::connection('pgsql');`
     - `$pdo = $conn->getPdo();`
     - `$initialTxLevel = $conn->transactionLevel();`
     - `$conn->beginTransaction();`
   - Trong `finally`, thay `$pdo->rollBack()` bằng:
     - `while ($conn->transactionLevel() > $initialTxLevel) { $conn->rollBack(); }`

---

## 3. Transaction Lifecycle (Trước và Sau)

- **Trước:** `PDO::beginTransaction()` (Laravel `transactionLevel = 0`) → `UnitOfWork::withTransaction()` gọi `Connection::transaction()` → thấy `transactionLevel == 0` → gọi lại `PDO::beginTransaction()` → lỗi `PDOException`.
- **Sau:** `DB::connection('pgsql')->beginTransaction()` (`transactionLevel = $initialTxLevel + 1`) → `UnitOfWork::withTransaction()` thấy `transactionLevel >= 1` → dùng `SAVEPOINT` lồng nhau → `finally` rollback đúng về `$initialTxLevel`, không đụng transaction bên ngoài nếu có.

---

## 4. Fixture & Cleanup

- `$secondQtv` được tạo trước `$conn->beginTransaction()` và luôn được xóa bởi `$this->cleanupTestAccount($secondQtv['accountId'])` trong `finally` sau khi rollback toàn bộ tạm khóa QTV khác.
- Không thay đổi logic `RbacService.php` và giữ nguyên toàn bộ assertions bảo vệ QTV cuối cùng.

---

## 5. Kiểm thử & Regression Status

- **PHPUnit Execution Status:** `NOT TESTED` (sandbox không có `php`, `composer`, `backend/vendor/autoload.php` và PostgreSQL fixture).
- **Regression Status:** `NOT TESTED` (tương tự lý do môi trường; kiểm tra tĩnh cho thấy không ảnh hưởng tới các test RBAC khác).

---

## 6. Scope Verification & Giới hạn còn lại

- Chỉ sửa duy nhất `backend/tests/Integration/AdminQtvP0SecurityTest.php` và tạo báo cáo này.
- Không sửa `RbacService.php`, `UnitOfWork.php`, QTND, Học sinh, AI/RAG, Auth/Session, shared middleware, Payment, `InvitationService.php`, hoặc database schema.
- **Giới hạn còn lại:** Cần chạy `phpunit` trên môi trường có PHP >= 8.4.1, Composer (`backend/vendor`) và PostgreSQL fixture để xác nhận kết quả thực thi.
