# 20 — INDEPENDENT REVIEW OF TASK 22.1 QTV DASHBOARD (READ-ONLY)

**Vai trò kiểm toán:** Independent Reviewer (Read-Only)  
**Đối tượng:** TASK 22.1 (`SystemController`, `SystemService`, `SystemRepository`, `AdminQtvDashboardTest`)  
**Thời điểm:** 2026-12-22  

---

## 1. Executive Summary & Kết luận

- **Kết luận:** **`PASS WITH LIMITATIONS`**
- **Production Code (`SystemController.php`, `SystemService.php`, `SystemRepository.php`):** **PASS (Static Review)** — Đáp ứng đầy đủ date filter (`days` 7–365, `start`/`end`), timezone `Asia/Ho_Chi_Minh`, công thức revenue & PRE conversion khớp schema và `BillingAdminRepository`, zero-fill `dailyActivity`/`dailyRevenue`, không nuốt exception, giữ nguyên 100% backward compatibility với `SystemRealPanels.tsx`, và không chạm tới Notifications/Feedback hay tác nhân khác.
- **Test Code (`AdminQtvDashboardTest.php`):** **Phát hiện 1 lỗi P2** tại dòng 120 (`':demo' => false` trong `PDOStatement::execute()` sẽ bị PHP PDO ép thành `""` và gây lỗi PostgreSQL `22P02` khi chạy thật), cùng một số thiếu sót nhỏ về ranh giới `dailyActivity` và test ưu tiên `days` + `start`/`end`.
- **Runtime Execution:** **`NOT TESTED`** (sandbox không có `php`, `composer`, `backend/vendor/autoload.php`, và PostgreSQL).

---

## 2. Kiểm tra nghiệp vụ

### A. Revenue (`SystemRepository::overview`) — PASS
- Nguồn: `giao_dich` (`scholyx_database.sql` dòng 1012–1046).
- Điều kiện paid: `NOT la_demo AND trang_thai IN ('paid', 'thanh_cong') AND paid_at IS NOT NULL`.
- Loại trừ đúng: `pending`, `processing`, `khoi_tao`, `cho_thanh_toan`, `failed`, `that_bai`, `cancelled`, `da_huy`, `expired`, `het_han`, `refunded`, `da_hoan_tien`, `simulated`, và `la_demo = true`.
- Tổng `revenue.paidVnd` và `dailyRevenue` dùng chung một điều kiện và cùng đơn vị `VND` (kiểu `int`).

### B. PRE Conversion — PASS
- Đối chiếu trực tiếp với `BillingAdminRepository::conversion()` (dòng 212–235):
  - Mẫu số (`total_students`): `count(DISTINCT a.id)` học sinh `active`.
  - Tử số (`active_pre`): `count(DISTINCT a.id)` học sinh `active` có `dang_ky_pre` `trang_thai = 'active' AND ngay_het_han > now()` hoặc có `giao_dich` paid còn hạn (`p.so_ngay IS NOT NULL AND t.paid_at + (p.so_ngay * interval '1 day') > now()`).
  - Không đếm trùng tài khoản, không đếm đăng ký hết hạn/bị hủy (`expired`/`revoked`/`refunded`), giữ nguyên tên keys `total_students`, `active_pre`, `conversion_pct`.

### C. Date Range & Timezone — PASS
- `SystemService::parseOverviewRange()` (dòng 39–115):
  - Không truyền tham số: `filtered = false`, `range` mặc định 30 ngày gần nhất (`Asia/Ho_Chi_Minh`), giữ nguyên hành vi tổng hợp cũ cho `learningAttempts`/`examAttempts`/`aiQuestions`.
  - `days=7`, `days=365`: hợp lệ (`200`). `days=6`, `days=366`, `days='abc'`, `days=['7']`: trả `400`.
  - `start > end`, ngày sai (`2026-02-30`), thiếu `start` khi có `end`, khoảng > 365 ngày: trả `400`.
  - Truyền đồng thời `days` và `start`/`end`: validate `days` trước rồi ưu tiên `start`/`end`.
- Timezone `Asia/Ho_Chi_Minh`:
  - Sử dụng `AT TIME ZONE 'Asia/Ho_Chi_Minh'` cho mốc `00:00:00+07` đến `next_day 00:00:00+07` và `loginAccountsToday`, không sửa timezone toàn cục của DB/app.

### D. Daily Activity — PASS
- Nguồn: `hoat_dong_hoc_tap` (`scholyx_database.sql` dòng 903–917).
- Dùng `generate_series(CAST(:start_date AS date), CAST(:end_date AS date), INTERVAL '1 day') AS gs(day)` đảm bảo đủ mọi ngày, ngày trống trả `0`.
- `COUNT(DISTINCT h.ma_tai_khoan)::int` đảm bảo không đếm trùng tài khoản trong cùng ngày.
- `learning`, `exam`, `ai`, `totalEvents` khớp các giá trị `CHECK` của `loai_hoat_dong`.

### E. Backward Compatibility — PASS
- Toàn bộ 8 keys cũ (`accounts`, `roles`, `loginAccountsToday`, `pendingDeletionRequests`, `learningAttempts`, `examAttempts`, `aiQuestions`, `metricsNote`) giữ nguyên tên và kiểu dữ liệu.
- `SystemRealPanels.tsx` (`view === 'overview'`) đọc các keys này không bị ảnh hưởng.

---

## 3. Kiểm tra bảo mật & Phạm vi — PASS

- Route `GET /api/admin/sys/overview` giữ nguyên `auth:scholyx` và `scholyx.role:qtv` (QTV `200`, QTND `403`, Student `403`, Unauthenticated `401`).
- Toàn bộ SQL dùng prepared statements (`?` / `:param`), không nối chuỗi input.
- Không trả dữ liệu nhạy cảm (`password_hash`, token, secret).
- GET Dashboard chỉ đọc, không ghi bảng nghiệp vụ và không ghi `audit_logs`.
- Không sửa Notifications, Feedback, QTND, Học sinh, AI/RAG, Auth/Session, shared middleware, Payment, `StudentBillingService`, `InvitationService`, frontend hoặc schema.

---

## 4. Phân loại phát hiện (P0–P3)

| Mức độ | File & Dòng | Bằng chứng | Ảnh hưởng & Điều kiện tái hiện | Đề xuất xử lý (chưa tự sửa) | Mở rộng phạm vi? |
|---|---|---|---|---|---|
| **P2** | [AdminQtvDashboardTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvDashboardTest.php#L120) | Truyền `':demo' => false` (PHP bool) vào `PDOStatement::execute()` | Khi chạy trên PostgreSQL thật, PDO ép `false` thành `""`, gây lỗi `SQLSTATE[22P02]` (`invalid input syntax for type boolean: ""`). | Đổi `':demo' => false` thành `':demo' => 'false'` (giống dòng 135). | Không (chỉ file test QTV) |
| **P2** | [AdminQtvDashboardTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvDashboardTest.php#L140-L143) | Test timezone mới kiểm tra `17:30:00Z` cho `dailyRevenue`, chưa kiểm tra ranh giới `16:59:59Z` (`23:59:59+07`) vs `17:00:00Z` (`00:00:00+07`) cho `dailyActivity`. | Chưa chứng minh qua test ranh giới 00:00/23:59:59 cho `dailyActivity`. | Bổ sung case `16:59:59Z` và `17:00:00Z` cho `dailyActivity` và case truyền đồng thời `days` + `start`/`end`. | Không (chỉ file test QTV) |
| **P3** | [SystemRepository.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/System/Repositories/SystemRepository.php#L94-L100) | Điều kiện paid chưa kiểm tra thêm `AND refunded_at IS NULL`. | Rủi ro cực thấp vì trạng thái hoàn tiền đổi `trang_thai` sang `refunded`/`da_hoan_tien`. | Có thể thêm `AND refunded_at IS NULL` để phòng vệ sâu hơn. | Không (chỉ QTV `SystemRepository`) |

---

## 5. Những điều chưa thể xác minh (`NOT TESTED`)

- Thực thi thực tế `AdminQtvDashboardTest.php`, `php -l`, và regression suite (`RBACTest`, Notifications/Feedback) trên PostgreSQL do sandbox thiếu PHP, Composer (`backend/vendor`) và PostgreSQL.
