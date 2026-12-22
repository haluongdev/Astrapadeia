# 19 — TASK 22.1 QTV DASHBOARD IMPLEMENTATION REPORT

**Kết luận:** **`PASS WITH LIMITATIONS`** *(Triển khai đầy đủ theo đặc tả, bảo toàn contract cũ và phạm vi QTV; giới hạn duy nhất là PHPUnit chưa chạy được trong sandbox do thiếu PHP/Composer/PostgreSQL).*

---

## 1. Preflight

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Git:** Không có `.git`.
- **Schema đã kiểm chứng:** `accounts`, `roles`, `account_roles`, `sessions`, `deletion_requests`, `hoat_dong_hoc_tap` (dòng 903–917 `scholyx_database.sql`), `giao_dich`, `goi_pre`, `dang_ky_pre`.
- **Frontend đã kiểm chứng:** `SystemRealPanels.tsx` (`view === 'overview'`) đọc `accounts`, `roles`, `loginAccountsToday`, `pendingDeletionRequests`, `metricsNote`.

---

## 2. Files Changed

Chỉ sửa đúng 3 file được phép và tạo 1 file test + 1 báo cáo:
1. [SystemController.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/System/Controllers/SystemController.php#L20-L26) — Truyền `$req->query()` vào `SystemService::overview()`.
2. [SystemService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/System/Services/SystemService.php#L30-L115) — Thêm `parseOverviewRange()` kiểm tra `days`, `start`, `end`.
3. [SystemRepository.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/System/Repositories/SystemRepository.php#L19-L195) — Mở rộng `overview()` tính `revenue`, `conversion`, `dailyActivity`, `dailyRevenue` theo `Asia/Ho_Chi_Minh` và bỏ `catch (\Throwable)` nuốt lỗi.
4. [AdminQtvDashboardTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvDashboardTest.php) — Thêm mới bộ integration test.

*Xác nhận không sửa các phương thức Notifications/Feedback trong 3 file trên.*

---

## 3. API Contract (Trước / Sau)

- **Endpoint:** `GET /api/admin/sys/overview` (middleware `auth:scholyx`, `scholyx.role:qtv`).
- **Keys cũ được giữ nguyên 100% kiểu dữ liệu:** `accounts`, `roles`, `loginAccountsToday`, `pendingDeletionRequests`, `learningAttempts`, `examAttempts`, `aiQuestions`, `metricsNote`.
- **Keys mới bổ sung (additive):**
  - `range`: `{ start, end, days, timezone: "Asia/Ho_Chi_Minh", filtered }`
  - `revenue`: `{ paidVnd, paidTransactions, pendingVnd, pendingTransactions, currency: "VND" }`
  - `conversion`: `{ total_students, active_pre, conversion_pct }`
  - `dailyActivity`: `[{ date, activeAccounts, learning, exam, ai, totalEvents }]`
  - `dailyRevenue`: `[{ date, revenueVnd, transactions }]`

---

## 4. Date Filter & Timezone Implementation

- **Validation:**
  - `days`: số nguyên `7..365` (ngoài khoảng hoặc không phải số nguyên → HTTP `400`).
  - `start` / `end`: `Guards::isIsoDate()` (`YYYY-MM-DD`); `start <= end`; khoảng ngày `<= 365` (vi phạm → HTTP `400`). Truyền `end` thiếu `start` → `400`; truyền `start` thiếu `end` → mặc định `end = today` (`Asia/Ho_Chi_Minh`).
  - **Quy tắc ưu tiên:** Nếu truyền đồng thời `start`/`end` và `days`, hệ thống vẫn validate `days` rồi ưu tiên khoảng `start`/`end`.
  - **Không truyền tham số:** `filtered = false`, `range` mặc định 30 ngày gần nhất cho biểu đồ ngày & `revenue`, còn `learningAttempts`/`examAttempts`/`aiQuestions` giữ tổng toàn hệ thống để tương thích ngược.
- **Timezone:** Tính ngày và ranh giới `[00:00:00+07, next_day 00:00:00+07)` bằng `AT TIME ZONE 'Asia/Ho_Chi_Minh'` trên SQL mà không thay đổi cấu hình timezone toàn cục của DB/app.

---

## 5. Revenue, PRE Conversion, Daily Activity & Daily Revenue

- **Revenue (`giao_dich`):** Chỉ tính `NOT la_demo AND trang_thai IN ('paid', 'thanh_cong') AND paid_at IS NOT NULL`. Không cộng `pending`, `failed`, `cancelled`, `refunded`, `simulated` hay `la_demo = true`.
- **PRE Conversion:** Nhất quán với `BillingAdminRepository::conversion()`: tử số là `COUNT(DISTINCT a.id)` học sinh `active` có `dang_ky_pre` active còn hạn hoặc `giao_dich` paid còn hạn; mẫu số là tổng học sinh `active`.
- **Daily Activity (`hoat_dong_hoc_tap`):** Dùng `generate_series` đủ mọi ngày trong khoảng (ngày trống trả `0`), `COUNT(DISTINCT h.ma_tai_khoan)` cho `activeAccounts` (không đếm trùng).
- **Daily Revenue (`giao_dich`):** Dùng `generate_series` đủ mọi ngày (ngày trống trả `0`), nhóm theo `(paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`. Không ghi dữ liệu và không ghi `audit_logs` khi GET.
- **Error handling:** Đã gỡ bỏ `try/catch (\Throwable)` nuốt lỗi `hoat_dong_hoc_tap`.

---

## 6. Security, Test Results & Scope Verification

- **Security:** Giữ nguyên `auth:scholyx` + `scholyx.role:qtv`; toàn bộ SQL dùng PDO prepared statements.
- **Test Results:**
  - *Static review:* Đã đối chiếu toàn bộ cột SQL, bindings, validation rules và tương thích frontend `SystemRealPanels.tsx`.
  - *Runtime PHPUnit / `php -l`:* **`NOT TESTED`** (sandbox không có `php`, `composer`, `backend/vendor/autoload.php`, và PostgreSQL).
- **Scope Verification:** Không chạm vào Notifications, Feedback, QTND, Học sinh, AI/RAG, Auth/Session, shared middleware, PaymentWebhookService, `StudentBillingService`, `InvitationService`, frontend hoặc schema.

---

## 7. Known Limitations

- Chưa chạy được `AdminQtvDashboardTest.php` và regression suite trên PostgreSQL thực tế do hạn chế môi trường sandbox.
