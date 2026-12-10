# SCHOLYX — TÀI LIỆU HỢP ĐỒNG API (`API_DOCUMENTATION.md`)

- **Nguồn xác thực duy nhất:** [backend/routes/api.php](../../backend/routes/api.php) (tiền tố `/api`)
- **Cơ chế phiên & bảo mật:** Cookie HTTP-Only `sx_session` (không mã hóa qua middleware), kiểm tra CORS + CSRF `Origin`/`Sec-Fetch-Site`, trả lỗi chuẩn JSON `{ error, code, details? }` kèm `X-Request-Id`.

---

## 1. Hệ thống & Xác thực (`/api/health`, `/api/auth/*`, `/api/profile/*`)

| Nhóm | Method & Endpoint | Quyền | Mô tả |
|---|---|---|---|
| Health | `GET /api/health` | Public | Trả trạng thái server, phiên bản PHP/Laravel, kết nối PostgreSQL |
| Auth | `POST /api/auth/register`, `resend-otp`, `activate`, `dev-otp`, `forgot-password`, `reset-password`, `login`, `admin-password-link` | Public / Guest | Đăng ký, OTP kích hoạt/khôi phục, đăng nhập, đặt mật khẩu tài khoản nội bộ |
| Auth Session | `GET /api/auth/me`, `POST /api/auth/logout` | `auth:scholyx` | Lấy thông tin người dùng hiện tại (`roles[]`, `permissions[]`) và thu hồi phiên |
| Profile | `GET /api/profile`, `PATCH /api/profile`, `POST /api/profile/delete-request`, `GET /api/profile/export` | `auth:scholyx` | Xem/cập nhật hồ sơ học tập, xuất dữ liệu cá nhân, yêu cầu xóa |

---

## 2. Quản trị hệ thống, RBAC & Billing Admin (`/api/admin/*`)

| Tiền tố | Endpoints chính | Middleware / Permission |
|---|---|---|
| `/api/admin` | `GET /accounts`, `GET /audit`, `POST /accounts/{id}/reset-link`, `POST /accounts/{id}/{action}`, `POST /internal-invite` | `auth:scholyx` + `qtv` / `admin.accounts` / `system.audit` |
| `/api/admin/rbac` | `GET /`, `GET /accounts/{id}/effective`, `POST/PATCH/DELETE /roles*`, `PUT /roles/{id}/permissions`, `POST /accounts/{id}/role`, `POST /assign` | `auth:scholyx` + `rbac.manage` |
| `/api/admin/sys` | `GET /overview`, `GET /audit`, `GET /audit.csv`, `GET /deletion-requests`, `GET /settings`, `PUT /settings/{key}`, `POST /deletion-requests/{id}/review` | `auth:scholyx` + `system.stats` / `system.audit` / `system.config` / `system.deletions` |
| `/api/admin/management/vip` | `GET /overview`, `GET/POST/PATCH /plans*`, `PUT /plans/{id}/benefits`, `GET /transactions*`, `GET/POST /reconciliation`, `GET /demo-transactions`, `GET/POST /subscriptions*`, `GET /report*` | `auth:scholyx` + `vip.plans` / `vip.transactions` / `vip.revenue` |

---

## 3. Thanh toán PRE & Webhook (`/api/pre/*`, `/api/payments/webhooks/*`)

- **Student PRE (`/api/pre/*`, `auth:scholyx`, `scholyx.role:student`):**
  `GET /plans`, `GET/POST /transactions`, `POST /transactions/{id}/simulate`, `POST /demo-transactions`, `POST /demo-transactions/{reference}/complete`, `GET /demo-entitlement`.
- **Production Webhook:**
  `POST /api/payments/webhooks/{provider}` — bỏ kiểm tra CSRF trình duyệt để xác minh chữ ký HMAC/webhook secret theo từng cổng (`payos`, `vnpay`, `momo`, ...), chống replay qua bảng `payment_webhook_events`.

---

## 4. Học liệu, CMS, AI Assistant & Storage

| Nhóm | Endpoints chính | Ghi chú |
|---|---|---|
| **CMS** (`/api/cms/*`) | `GET /{kind}`, `PUT /{kind}/{id}`, `DELETE /{kind}/{id}` | Yêu cầu quyền `cms.*` (`qtnd`) |
| **AI Assistant** (`/api/ai/*`) | `GET /status`, `GET /history`, `POST /chat`, `POST /chat/stream` (SSE), `POST /messages/{messageId}/feedback` | `/status` trả `mode` (`rag_local_demo` hoặc `live_gemini_rag`); `/chat` trả kèm `sources` & `citations[]`; chặn tài liệu PRE theo quyền người gọi |
| **Courses** (`/api/courses/*`) | `GET /catalog`, `GET /`, `GET /subjects`, `GET /topics`, `GET /enrollments/me`, `POST /enroll`, `POST /{courseId}/enroll` | Đăng ký khóa học có kiểm tra trạng thái `published` & audit log |
| **Lessons** (`/api/lessons/*`) | `GET /`, `GET /progress/me`, `GET /continue`, `GET /{lessonId}`, `POST/PATCH /{lessonId}/progress` | Chỉ trả bài `trang_thai = 'published'` cho học sinh/khách; hỗ trợ `tep_dinh_kem` |
| **Questions** | `GET /api/questions` | Lọc câu hỏi `published`, ẩn đáp án nếu chưa đủ điều kiện |
| **Storage** (`/api/storage/*`) | `GET /download`, `POST /upload`, `GET /signed-url` | Nhận field văn bản `filename`, `content`, `visibility` và cấp URL ký |

---

## 5. Luyện tập, Thi thử, Chấm bài & Cá nhân hóa

- **Practice (`/api/practice/*`):** `GET /exercises`, `GET /quota`, `GET /sessions/active`, `GET /sessions/{attemptId}`, `DELETE /sessions/active`, `DELETE /sessions/{attemptId}`, `POST /sessions`, `PATCH /sessions/{attemptId}/answers`, `POST /sessions/{attemptId}/submit`, `GET /mistakes`, `POST /mistakes/{questionId}/resolve`.
- **Exams (`/api/exams/*`):** `GET /`, `GET /sessions/active`, `GET /{examId}`, `GET /{examId}/statistics`, `GET /{examId}/leaderboard`, `POST /{examId}/start`, `GET /attempts/{attemptId}/result`, `POST /attempts/{attemptId}/submit`.
- **Attempts (`/api/attempts/*`):** `GET /`, `GET /{attemptId}`, `PATCH /{attemptId}/answers`, `POST /{attemptId}/submit`.
- **Grading (`/api/grading/*`):** `GET /queue`, `GET /{attemptId}/history`, `POST /{attemptId}/regrade`.
- **Progress, Analytics & Personalized Learning:**
  - `GET /api/progress`, `GET /api/progress/dashboard`, `POST /api/progress/activity`, `GET /api/analytics`.
  - `GET /api/personalized-learning`, `GET /countdown`, `GET /roadmap`, `POST /roadmap`, `PATCH /tasks/{taskId}`, `GET /comprehensive-review`.
