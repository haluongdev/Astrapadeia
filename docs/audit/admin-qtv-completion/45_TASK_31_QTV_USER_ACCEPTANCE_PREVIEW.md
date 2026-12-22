# TASK 31 — COMPLETE ADMIN QTV USER ACCEPTANCE PREVIEW

- **Workspace:** `D:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Status:** **`USER ACCEPTANCE READY`** (Môi trường local hoàn chỉnh đang chạy ổn định, đã xác minh đăng nhập thật và tải dữ liệu thật cho cả 9 khu vực QTV)

---

## 1. URL Truy cập & Trạng thái Server Local
- **Frontend Local (Vite Dev Server):** `http://localhost:3000` (hoặc `http://127.0.0.1:3000`) — **RUNNING** (Background daemon `task-891`)
- **Backend Local (Laravel 13 API):** `http://127.0.0.1:4000` (`APP_ENV=testing`, `/api/health` -> `200 OK`) — **RUNNING** (Background daemon `task-890`)
- **Database Test Cô lập:** `astrapeidia_qtv_test` trên PostgreSQL 18.7 (`127.0.0.1:2206`), cấu hình qua `backend/.env.testing` (tách biệt hoàn toàn khỏi `scholyx` và Production).

## 2. Tài khoản Kiểm thử (UAT Only — trong `astrapeidia_qtv_test`)
- **Tài khoản QTV:** `qtv.uat@scholyx.local` (`id: 731ef5bb-ed81-4cb1-bbcb-92e21794ad51`, role `qtv`, trạng thái `active`; mật khẩu UAT riêng được cung cấp trực tiếp cho người dùng khi bàn giao, không lưu vào repo).
- **Tài khoản Học sinh mẫu:** `student.uat@scholyx.local` (`id: 1cbcb66e-c54f-4755-a10c-f5ddccde83ac`, role `student`, trạng thái `active`) để thử tìm kiếm/khóa/mở khóa/gán quyền.

## 3. Kết quả kiểm tra 9 khu vực QTV với API thật (`verify_live_qtv.mjs`)
- **Đăng nhập (`POST /api/auth/login`):** `200 OK` (`role: qtv`, cookie phiên hoạt động qua Vite proxy `/api` -> `127.0.0.1:4000`).
- **6 Tab / 9 Khu vực QTV (`Tổng Quan`, `Tài Khoản`, `Vai Trò & Quyền`, `Cấu Hình`, `Audit Log` + Deletion Requests, `Doanh Thu` + VIP/PRE/Transactions/Reports):**
  - Tất cả 6 tab đều tải dữ liệu thật từ PostgreSQL (`astrapeidia_qtv_test`).
  - **Console errors:** `0` (`[]`).
  - **Failed API requests (`>= 400`):** `0` (`[]`).

## 4. Chức năng có thể thử & Chức năng đang khóa (BLOCKED)
- **Có thể thử ngay:**
  - Chuyển đổi **Light Mode (`day`) / Dark Mode (`night`)** bằng nút mặt trời/mặt trăng trên thanh Navbar.
  - Xem thống kê **Dashboard** (lọc khoảng ngày `days` / `start–end`).
  - **Accounts:** Tìm kiếm, lọc trạng thái/vai trò, sắp xếp, khóa/mở khóa (nhập lý do), thu hồi phiên (`force-logout`) trên `student.uat@scholyx.local`.
  - **RBAC:** Tạo vai trò tùy chỉnh, gán/gỡ quyền, gán/gỡ vai trò (bảo vệ reserved roles & QTV cuối cùng).
  - **System Settings:** Tìm kiếm tham số, cập nhật tham số hợp lệ (`minimum_password_length`, `session_idle_minutes`, `ai_enabled`...) và xem lịch sử thay đổi.
  - **Audit Log & Deletion Requests:** Lọc log, xuất CSV, xem chi tiết JSON.
  - **VIP/PRE, Transactions & Revenue Reports:** Tạo/sửa gói PRE, xem danh sách đăng ký, kiểm tra đối soát `reconcile`, xem báo cáo doanh thu.
- **Đang khóa (`BLOCKED` theo quy định bảo toàn):**
  - Xóa/ẩn danh dữ liệu cá nhân thật (`deletion_requests` trạng thái `done` bị chặn HTTP 400).
  - Cấp/thu hồi/gia hạn VIP thủ công, hoàn tiền, điều chỉnh số dư tài chính.
  - 3 shared services (`AIService::updateAiConfig()`, `StudentBillingService.php`, `InvitationService::consumeLink()`) giữ nguyên chưa sửa.

## 5. Phạm vi & Lỗi ngoài phạm vi
- **Files đã sửa trong Task 31:** Không sửa bất kỳ file production source code hay schema nào (chỉ chạy seed UAT trong `astrapeidia_qtv_test` và tạo báo cáo này).
- **Lỗi ngoài phạm vi đã ghi nhận trước đó:** `SecurityAndConcurrencyAuditTest.php` dòng 260 (`PUT /api/cms/lessons/{id}` của QTND trả `500`) vẫn giữ nguyên, không chỉnh sửa.
