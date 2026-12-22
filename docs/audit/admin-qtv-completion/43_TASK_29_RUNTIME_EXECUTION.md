# TASK 29 — RUNTIME EXECUTION & FINAL QTV ACCEPTANCE

- **Workspace:** `D:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Database Test:** `astrapeidia_qtv_test` on PostgreSQL 18.7 (`127.0.0.1:2206`), schema loaded from `database/scholyx_database.sql` (exit code `0`)
- **Config:** `backend/.env.testing` (`APP_ENV=testing`, `DB_DATABASE=astrapeidia_qtv_test`, `DB_PORT=2206`; credentials omitted)
- **Overall Status:** **`PASS WITH LIMITATIONS`** (8/8 QTV PHPUnit suites = **26/26 PASS, 322 assertions**; `RBACTest` & `TransactionTest` **PASS**; 1 unrelated QTND/CMS test in `SecurityAndConcurrencyAuditTest` failed at `PUT /api/cms/lessons/{id}`)

---

## 1. Kết quả 8 suite PHPUnit QTV (Thực thi trên `astrapeidia_qtv_test`)

| Suite | Tests | Passed | Failed / Errors | Assertions | Duration | Trạng thái |
|---|---|---|---|---|---|---|
| `AdminQtvP0SecurityTest.php` | 7 | 7 | 0 | 55 | 23,937 ms | **PASS** |
| `AdminQtvDashboardTest.php` | 5 | 5 | 0 | 74 | 8,026 ms | **PASS** |
| `AdminQtvAccountsTest.php` | 3 | 3 | 0 | 37 | 6,594 ms | **PASS** |
| `AdminQtvRbacTest.php` | 4 | 4 | 0 | 49 | 9,329 ms | **PASS** |
| `AdminQtvSystemSettingsTest.php` | 2 | 2 | 0 | 42 | 3,814 ms | **PASS** |
| `AdminQtvAuditLogTest.php` | 2 | 2 | 0 | 18 | 3,378 ms | **PASS** |
| `AdminQtvDeletionRequestsTest.php` | 1 | 1 | 0 | 18 | 2,293 ms | **PASS** |
| `AdminQtvVipAndRevenueTest.php` | 2 | 2 | 0 | 29 | 3,991 ms | **PASS** |
| **Tổng QTV Suite** | **26** | **26** | **0** | **322** | — | **100% PASS** |

---

## 2. Kết quả 3 suite Regression DB

| Suite | Tests | Passed | Failed | Assertions | Trạng thái | Ghi chú |
|---|---|---|---|---|---|---|
| `tests/Integration/RBACTest.php` | 3 | 3 | 0 | 12 | **PASS** | — |
| `tests/Integration/TransactionTest.php` | 3 | 3 | 0 | 16 | **PASS** | — |
| `tests/Integration/SecurityAndConcurrencyAuditTest.php` | 5 | 4 | 1 | 30 | **FAIL (Non-QTV)** | Lỗi tại dòng 260 (`testCmsPreBillingAndAdminEndpointsContract`: `PUT /api/cms/lessons/{$cmsId}` của QTND trả `500` thay vì `200`). Không liên quan đến thay đổi QTV. |

---

## 3. Các sửa đổi test fixture/cleanup trong lượt chạy này (TEST ONLY — 0 thay đổi production code)
1. `backend/tests/Integration/AdminQtvP0SecurityTest.php`: `createDelegatedRbacManager()` cấp lại session mới cho `$delegatedUser` sau khi `changeAssignment()` thu hồi session cũ (khắc phục lỗi 401 thay vì 403).
2. `backend/tests/Integration/AdminQtvAccountsTest.php`: Tạo lại 1 session hoạt động cho `$targetId` trước bước `force-logout` (vì bước `lock` trước đó đã thu hồi toàn bộ session).
3. `backend/tests/Integration/AdminQtvSystemSettingsTest.php`: Lưu và khôi phục cả `updated_by` trong `tearDown()` để tránh vi phạm FK `system_settings_updated_by_fkey` khi xóa `$qtvUser`.
4. `backend/tests/Integration/AdminQtvAuditLogTest.php`: Sửa `DELETE FROM audit_logs WHERE id = ?::bigint` (cột `id` là `bigserial`, không phải `uuid`).
5. `backend/tests/Integration/AdminQtvDeletionRequestsTest.php`: Dùng đúng tên cột `created_at` thay cho `requested_at` khi chèn fixture `deletion_requests`.

---

## 4. Tổng hợp toàn bộ các kiểm thử khác (đã xác minh ở Task 28–29)
- **PHP Syntax Lint (`php -l`):** **PASS** (181/181 file)
- **PHPUnit `tests/Unit`:** **PASS** (83/83 tests, 235 assertions)
- **Frontend `npm run test:registry`:** **PASS** (20/20 tests)
- **TypeScript (`tsc --noEmit`) & Vite Build:** **PASS** (0 lỗi, 2176 modules, `3.74s`)
- **Playwright UI/UX & WCAG AA (6 tổ hợp × 6 tab QTV, mock API):** **PASS WITH LIMITATIONS** (`overflowX: false`, `consoleErrors: 0`, `minRatio: 4.74:1–5.45:1`, `lowContrastSamples: []`)

---

## 5. Giới hạn còn lại
1. `SecurityAndConcurrencyAuditTest::testCmsPreBillingAndAdminEndpointsContract` (dòng 260, endpoint CMS QTND `PUT /api/cms/lessons/{id}`) trả 500 — nằm ngoài phạm vi QTV nên không tự sửa.
2. Browser UI/UX đã đo WCAG AA & responsive trên `vite preview` với API mock; nếu cần có thể chạy thêm smoke test nối trực tiếp backend PHP local với `astrapeidia_qtv_test`.
3. 3 shared services (`AIService::updateAiConfig()`, `StudentBillingService.php`, `InvitationService::consumeLink()`) và các thao tác không đảo ngược (`deletion_requests` `done`, cấp/thu hồi VIP thủ công, refund) tiếp tục **BLOCKED**.
