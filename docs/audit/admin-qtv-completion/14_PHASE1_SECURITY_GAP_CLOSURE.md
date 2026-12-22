# 14 — PHASE 1 SECURITY GAP CLOSURE REPORT (P1/P2 ONLY)

**Kết luận:** **`PASS WITH LIMITATIONS`** *(Mã nguồn & test đã khắc phục đầy đủ P1 và P2; giới hạn duy nhất là PHPUnit chưa thực thi được trong sandbox do thiếu PHP/Composer/PostgreSQL).*

---

## 1. Preflight & Trạng thái Workspace

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Git:** Không có thư mục `.git` (không tự khởi tạo Git).
- **Môi trường:** Sandbox không có `php`, `composer`, `backend/vendor/autoload.php`, và PostgreSQL test fixture. Không tự cài đặt dependencies hoặc chỉnh sửa môi trường.
- **Đối chiếu trước khi sửa:** Mã nguồn `RbacService.php` và `AdminQtvP0SecurityTest.php` khớp hoàn toàn với kết quả audit tại [13_PHASE1_INDEPENDENT_SECURITY_REVIEW.md](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/docs/audit/admin-qtv-completion/13_PHASE1_INDEPENDENT_SECURITY_REVIEW.md).

---

## 2. Hai vấn đề ban đầu được xử lý

1. **P1 (`AdminQtvP0SecurityTest.php`):** `testCannotRemoveLastActiveQtv()` trước đây chỉ gọi self-revoke (chạm nhánh cấm tự gỡ QTV ở dòng 224 `RbacService.php`), chưa kiểm chứng trực tiếp nhánh bảo vệ QTV hoạt động cuối cùng `countActiveQtv() <= 1` (dòng 267 `RbacService.php`).
2. **P2 (`RbacService.php`):** Trong `changeAssignment()`, tài khoản không phải `qtv` nhưng có quyền `rbac.manage` bị chặn `grant` role có quyền vượt quá `effectivePermissions($actorId)`, nhưng chưa bị chặn `revoke` role có quyền vượt quá `effectivePermissions($actorId)` khỏi tài khoản khác.

---

## 3. File và dòng code đã thay đổi

1. [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L245-L257) — Mở rộng kiểm tra permission containment trong `changeAssignment()` cho cả `grant` và `revoke`.
2. [AdminQtvP0SecurityTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvP0SecurityTest.php#L151-L263) — Cập nhật `testCannotRemoveLastActiveQtv()` và bổ sung `testNonQtvRevokePermissionContainment()`.

---

## 4. Logic bảo mật trước và sau khi sửa

### `RbacService::changeAssignment()` (dòng 245–257)
- **Trước khi sửa:**
  - Nếu `!$actorIsQtv`: chặn `$roleId === 'qtv'`, và chỉ kiểm tra `array_diff($rolePerms, $actorPerms) !== []` khi `$action === 'grant'`. Do đó non-QTV có `rbac.manage` vẫn có thể `revoke` vai trò có quyền cao hơn (như `qtnd`) khỏi tài khoản khác.
- **Sau khi sửa:**
  - Nếu `!$actorIsQtv`: chặn `$roleId === 'qtv'`, và kiểm tra `array_diff($rolePerms, $actorPerms) !== []` cho **cả `grant` lẫn `revoke`** (`403 ForbiddenException`).
  - Giữ nguyên toàn bộ quyền quản trị hợp lệ của QTV (`$actorIsQtv === true`), quy tắc cấm tự gán thêm role cho chính mình (`403`), cấm tự gỡ `qtv` (`400`), và bảo vệ QTV cuối cùng (`countActiveQtv() <= 1`, `400`).

---

## 5. Test case mới & Kết quả thực thi

1. **`testCannotRemoveLastActiveQtv()` (Cập nhật — P1):**
   - Tạo thêm `$secondQtv`, mở transaction trên PDO và tạm thời khóa mọi active QTV khác ngoại trừ `$this->qtvUser` để `countActiveQtv() === 1`.
   - Kiểm tra cả self-revoke (`400`) và non-self QTV `$secondQtv` gọi `RbacService::changeAssignment(..., 'qtv', 'revoke')` → bắt `BadRequestException` đúng thông báo `'quản trị viên hoạt động cuối cùng'`.
   - Xác minh trong DB: `$this->qtvUser` vẫn giữ `status = 'active'` và role `'qtv'`.
   - Rollback transaction và cleanup `$secondQtv` trong `finally`.
2. **`testNonQtvRevokePermissionContainment()` (Thêm mới — P2):**
   - Non-QTV có `rbac.manage` + `study.practice` bị từ chối `403` khi `revoke` role `qtnd` hoặc `qtv` khỏi tài khoản khác.
   - Non-QTV vẫn `revoke` được custom role chỉ chứa `study.practice` (`200`).
   - QTV hợp lệ vẫn `revoke` được `qtnd` khỏi tài khoản khác (`200`).

- **Kết quả chạy PHPUnit:** **`NOT TESTED`** (sandbox không có `php`, `composer`, `backend/vendor` và PostgreSQL fixture).

---

## 6. Regression Test

- Các test RBAC hiện có ([RBACTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/RBACTest.php), [AIRagAndAdminVipContractTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Feature/AIRagAndAdminVipContractTest.php), [SecurityAndConcurrencyAuditTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/SecurityAndConcurrencyAuditTest.php)) **chưa chạy được (`NOT TESTED`)** trong sandbox vì lý do môi trường tương tự.

---

## 7. Kiểm tra phạm vi

- Chỉ sửa đúng 2 file được phép (`RbacService.php`, `AdminQtvP0SecurityTest.php`) và tạo báo cáo trong `docs/audit/admin-qtv-completion/`.
- Không sửa bất kỳ file nào thuộc QTND, Học sinh, AI/RAG, Auth/Session, shared middleware, PaymentWebhookService, `AIService.php`, `StudentBillingService.php`, `InvitationService.php`, hoặc database schema.

---

## 8. Giới hạn chưa thể xác minh

- Chưa chạy `phpunit` và `php -l` thực tế trên môi trường có PHP >= 8.4.1, Composer (`backend/vendor`) và PostgreSQL fixture. Cần chạy kiểm thử thực tế trước khi nghiệm thu cuối cùng.
