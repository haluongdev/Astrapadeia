# 21 — TASK 22.1B DASHBOARD TEST GAP CLOSURE & REFUND SEMANTICS REVIEW

**Kết luận:** **`PASS WITH LIMITATIONS`** *(Đã đóng toàn bộ P2 trong `AdminQtvDashboardTest.php` và hoàn tất rà soát `refunded_at` với kết luận `NO CHANGE REQUIRED`; giới hạn duy nhất là PHPUnit chưa chạy được trong sandbox do thiếu PHP/Composer/PostgreSQL).*

---

## 1. Workspace, Môi trường & Trạng thái Git

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Git:** Không có `.git`. Không tự khởi tạo Git.
- **Môi trường:** Node.js `v24.22.0`, npm `11.19.1`; thiếu `php`, `composer`, `backend/vendor/autoload.php`, và PostgreSQL test fixture. Không cài dependencies hay chỉnh sửa môi trường.

---

## 2. Files Read & Files Changed

- **Chỉ đọc (không sửa):** `SystemController.php`, `SystemService.php`, `SystemRepository.php`, `BillingAdminRepository.php`, `BillingAdminService.php`, `PaymentWebhookService.php`, `database/scholyx_database.sql`.
- **File được sửa (duy nhất 1 file test):** [AdminQtvDashboardTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvDashboardTest.php)
- **Không sửa bất kỳ production code nào.**

---

## 3. TASK A — PDO Boolean Parameter Fix

- **Trước khi sửa ([AdminQtvDashboardTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvDashboardTest.php#L122)):** `':demo' => false` trong `PDOStatement::execute([...])`, có thể bị PHP PDO ép thành `""` và gây `SQLSTATE[22P02]` trên PostgreSQL.
- **Sau khi sửa:** `':demo' => 'false'` (đồng nhất với dòng 142 `':demo' => $isDemo ? 'true' : 'false'`). Đã rà soát toàn bộ file, không còn tham số boolean nào khác truyền trực tiếp vào `execute()`.

---

## 4. TASK B — Vietnam Timezone Midnight Boundary Tests

- Đã bổ sung `testVietnamTimezoneMidnightBoundaries()` kiểm tra hai thời điểm ranh giới tại `Asia/Ho_Chi_Minh`:
  - `2026-11-04T16:59:59Z` (`23:59:59+07` ngày `2026-11-04`)
  - `2026-11-04T17:00:00Z` (`00:00:00+07` ngày `2026-11-05`)
- Xác nhận cả `dailyActivity` và `dailyRevenue` phân bổ đúng vào `2026-11-04` và `2026-11-05`, chạy trong Laravel `DB::connection('pgsql')` transaction rollback ở `finally`.

---

## 5. TASK C — Simultaneous `days` + `start/end` Tests

- Đã bổ sung `testOverviewSimultaneousDaysAndStartEndPrecedence()` kiểm tra:
  1. `days=7` + `start=2026-11-01&end=2026-11-10`: `start/end` được ưu tiên (`range.days === 10`).
  2. `days=6` và `days=366` + `start/end` hợp lệ: vẫn bị từ chối `400`.
  3. `days=7` + `start > end`: trả `400`.
  4. `days=7` + khoảng > 365 ngày: trả `400`.
  5. Chỉ truyền `start` không truyền `end`: `end` mặc định là ngày hiện tại theo `Asia/Ho_Chi_Minh`.
- Tái sử dụng các case cơ bản đã có trong `testOverviewDateValidationAndCompatibility()` (không trùng lặp).

---

## 6. TASK D — `refunded_at` Semantics Review (READ-ONLY)

- **Kết luận:** **`NO CHANGE REQUIRED`**
- **Bằng chứng từ Schema (`database/scholyx_database.sql` dòng 1012–1046):**
  - `giao_dich` có `trang_thai` (`pending`, `processing`, `paid`, `simulated`, `failed`, `cancelled`, `expired`, `refunded`, `khoi_tao`, `cho_thanh_toan`, `thanh_cong`, `that_bai`, `da_huy`, `het_han`, `da_hoan_tien`), `paid_at`, `refunded_at`.
  - Không có cột hoàn tiền một phần (vd: `refunded_amount_vnd`).
- **Bằng chứng từ Source Code:**
  - `PaymentWebhookService::handleWebhook()` (dòng 196–262) chỉ cập nhật `paid`/`failed`/`cancelled`; không có luồng webhook hay service nào cập nhật `refunded_at` hoặc giữ `trang_thai = 'paid'` khi đã hoàn tiền.
  - `BillingAdminRepository::monthlyRevenue()` (dòng 185), `revenueByPeriod()` (dòng 201), và `conversion()` (dòng 225) đều dùng `NOT la_demo AND trang_thai IN ('paid','thanh_cong') AND paid_at ...` (không lọc `refunded_at IS NULL`).
  - Khi hoàn tiền toàn phần, `trang_thai` chuyển sang `refunded`/`da_hoan_tien`, tự động bị loại trừ bởi `trang_thai IN ('paid', 'thanh_cong')`. Cách tính tại `SystemRepository.php` nhất quán 100% với Billing.

---

## 7. Static Review, Runtime Test Status & Scope Audit

- **Static Review:** **PASS** — Test mới đi qua HTTP Kernel thật (`$this->request()`), tuân thủ schema `giao_dich` & `hoat_dong_hoc_tap`, cleanup bằng `DB::connection('pgsql')` rollback trong `finally`, giữ nguyên toàn bộ assertions cũ và không sửa production code.
- **Runtime PHP Lint / PHPUnit:** **`NOT TESTED — ENVIRONMENT UNAVAILABLE`** (thiếu PHP, Composer, `backend/vendor/autoload.php`, và PostgreSQL).
- **Scope Audit:** Chỉ sửa `AdminQtvDashboardTest.php` và tạo báo cáo này. Không chạm `SystemController`, `SystemService`, `SystemRepository`, `BillingAdminRepository`, QTND, Học sinh, AI/RAG, Auth/Session, shared middleware, `PaymentWebhookService`, `StudentBillingService`, `AIService`, `InvitationService`, frontend hoặc schema.
