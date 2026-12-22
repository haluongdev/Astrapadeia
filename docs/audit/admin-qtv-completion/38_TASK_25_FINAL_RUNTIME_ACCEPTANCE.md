# TASK 25 — FINAL RUNTIME ACCEPTANCE REPORT (ADMIN QTV)

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Acceptance Status:** **`READY FOR CI/DEV RUNTIME VERIFICATION (NOT TESTED IN SANDBOX)`**

---

## 1. Tổng quan tiến độ (Stages 1–5)
- **Giai đoạn 1 (Đóng P3 Task 24A):** Hoàn tất. Đã cập nhật `AdminQtvVipAndRevenueTest.php` để đo baseline `paid_vnd` và `paid_count` trước khi chèn fixture, sau đó xác minh delta chính xác `+250000` và `+1` (loại trừ giao dịch demo `+999000`).
- **Giai đoạn 2 (Kiểm tra môi trường dev):** Hoàn tất kiểm tra an toàn. Không có `.env`, không có PostgreSQL test DB, không có PHP/Composer/`vendor/`/`node_modules/` trong sandbox; không tự ý cài đặt dependencies hoặc kết nối DB Production.
- **Giai đoạn 3 (Runtime Test):** `NOT TESTED — ENVIRONMENT UNAVAILABLE` (do thiếu PHP, Composer, `vendor/`, `node_modules/`, PostgreSQL).
- **Giai đoạn 4 (UI/UX & Browser):** `NOT TESTED — ENVIRONMENT UNAVAILABLE` (CSS đã cô lập tĩnh theo QTV, chưa đo runtime render/WCAG contrast).
- **Giai đoạn 5 (Final Acceptance):** Hoàn tất báo cáo này.

---

## 2. File đã sửa trong Task 25
1. `backend/tests/Integration/AdminQtvVipAndRevenueTest.php`:
   - Bổ sung baseline `GET /api/admin/management/vip/reports?days=90` trước khi insert `giao_dich`.
   - Đổi assertion thành kiểm tra delta chính xác: `paid_vnd === $baselinePaidVnd + 250000` và `paid_count === $baselinePaidCount + 1` (chứng minh giao dịch `paid` thật được cộng đúng và giao dịch `la_demo = true` `999000` bị loại trừ).
2. `docs/audit/admin-qtv-completion/38_TASK_25_FINAL_RUNTIME_ACCEPTANCE.md` (báo cáo này).

Không sửa bất kỳ production source file, route, frontend file, config hay schema nào.

---

## 3. Kết quả PHPUnit (QTV Suite)
Tất cả 8 file test QTV đều ở trạng thái **`NOT TESTED — ENVIRONMENT UNAVAILABLE`**:
- `AdminQtvP0SecurityTest.php` — `NOT TESTED`
- `AdminQtvDashboardTest.php` — `NOT TESTED`
- `AdminQtvAccountsTest.php` — `NOT TESTED`
- `AdminQtvRbacTest.php` — `NOT TESTED`
- `AdminQtvSystemSettingsTest.php` — `NOT TESTED`
- `AdminQtvAuditLogTest.php` — `NOT TESTED`
- `AdminQtvDeletionRequestsTest.php` — `NOT TESTED`
- `AdminQtvVipAndRevenueTest.php` — `NOT TESTED`

---

## 4. Kết quả Regression (Auth / RBAC)
- `RBACTest.php`, `SecurityAndConcurrencyAuditTest.php`, `TransactionTest.php` — **`NOT TESTED — ENVIRONMENT UNAVAILABLE`**.

---

## 5. PHP Syntax Lint
- **`NOT TESTED — ENVIRONMENT UNAVAILABLE`** (`PHP: NOT FOUND` trong sandbox).

---

## 6. TypeScript (`tsc --noEmit` / `npm run lint`)
- **`NOT TESTED — ENVIRONMENT UNAVAILABLE`** (`frontend/node_modules` không tồn tại trong sandbox, dù `Node v24.22.0` và `npm 11.19.1` có sẵn).

---

## 7. Vite Production Build (`npm run build`)
- **`NOT TESTED — ENVIRONMENT UNAVAILABLE`** (`frontend/node_modules` không tồn tại trong sandbox).

---

## 8. Browser / UI / UX
- **Trạng thái tĩnh:** CSS QTV đã cô lập trong `.qtv-accounts-root`, `.qtv-rbac-root`, `.qtv-sys-root` với hỗ trợ `html[data-theme="night"]` và `html[data-theme="day"]`; không sửa `index.css` hay `ThemeToggle.tsx`.
- **Trạng thái runtime & WCAG AA:** **`NOT TESTED — ENVIRONMENT UNAVAILABLE`** (chưa chạy app local và chưa đo WCAG contrast thực tế).

---

## 9. Regression Risk đối với QTND / Học sinh / Giáo viên
- **Thấp / Không có thay đổi ngoài phạm vi:** Toàn bộ QTND, Học sinh, Giáo viên, AI/RAG, Matrix/Exam, Auth/Session, AppContext, shared RBAC middleware, `AIService.php`, `StudentBillingService.php`, `InvitationService.php`, `PaymentWebhookService.php`, Notifications/Feedback, và DB schema/migrations/seeds đều giữ nguyên.

---

## 10. Các vấn đề còn BLOCKED
1. **Shared Services (chờ phê duyệt riêng nếu muốn sửa):**
   - `AIService::updateAiConfig()` lưu `ai_api_key` plaintext và không ghi audit log.
   - `StudentBillingService.php` chưa kiểm tra `vip_sales_enabled`.
   - `InvitationService::consumeLink()` hardcode độ dài mật khẩu tối thiểu `8` thay vì đọc `minimum_password_length`.
2. **Irreversible / Financial Actions (cố ý giữ BLOCKED):**
   - `deletion_requests` `done` (xóa/ẩn danh dữ liệu thật).
   - Cấp/thu hồi/gia hạn VIP thủ công, hoàn tiền, điều chỉnh số dư, đồng bộ ghi nhận tài chính với cổng thanh toán.
3. **Môi trường thực thi:** Thiếu PHP, Composer, `backend/vendor`, `frontend/node_modules`, `.env`, PostgreSQL test DB trong sandbox.

---

## 11. Đánh giá khả năng nghiệm thu
- **Code & Test Coverage (Static):** Đã hoàn thiện đầy đủ 9 phân hệ QTV + P0 security guards + 8 bộ PHPUnit integration test + scoped Light/Dark UI/UX.
- **Nghiệm thu cuối cùng:** **`PASS WITH LIMITATIONS / CHỜ CHẠY RUNTIME TRÊN DEV-CI`** — chưa thể tuyên bố runtime PASS cho tới khi chạy xong toàn bộ lint, PHPUnit, `tsc`, `vite build` và browser smoke test trên môi trường có test DB.

---

## 12. Việc cần làm trước khi tích hợp (`minhver3`)
1. Trên máy dev/CI có PHP 8.x, Composer, Node.js và **PostgreSQL test DB độc lập** (không phải Production):
   - Cài dependencies (`composer install` trong `backend/`, `npm ci` trong `frontend/`).
   - Chạy PHP lint cho `backend/app`, `backend/routes`, `backend/tests`.
   - Chạy lần lượt 8 file `tests/Integration/AdminQtv*.php` và regression `RBACTest.php`, `SecurityAndConcurrencyAuditTest.php` (`php vendor/bin/phpunit ...`).
   - Chạy `npm run lint` (`tsc --noEmit`) và `npm run build` (`vite build`) trong `frontend/`.
   - Kiểm tra trực quan Light (`day`) / Dark (`night`), desktop/tablet/mobile (`1280x800`, `768x1024`, `390x844`) và đo WCAG contrast cho các màn hình QTV.
2. Quyết định riêng việc có mở task tiếp theo cho 3 shared services đang BLOCKED (`AIService`, `StudentBillingService`, `InvitationService`) hay giữ nguyên.
