# SCHOLYX — CẤU HÌNH BIẾN MÔI TRƯỜNG (`ENVIRONMENT_CONFIGURATION.md`)

- **Tệp mẫu chính thức:**
  - Backend: [backend/.env.example](../../backend/.env.example) (`74` khóa cấu hình)
  - Frontend: [frontend/.env.example](../../frontend/.env.example) (`1` khóa cấu hình)
- **Nguyên tắc bảo mật:** Không bao giờ commit `.env`, `.env.local`, `.env.production` hoặc chèn mật khẩu/API key thật vào mã nguồn, `.env.example`, Git hay ZIP.

---

## 1. Cấu hình Backend (`backend/.env`)

### Ứng dụng & URL / CORS
| Biến | Giá trị mẫu | Mô tả |
|---|---|---|
| `APP_NAME` | `Scholyx` | Tên ứng dụng Laravel |
| `APP_ENV` | `local` / `production` | Môi trường vận hành |
| `APP_KEY` | *(sinh bằng `php artisan key:generate`)* | Khóa mã hóa Laravel |
| `APP_DEBUG` | `true` (dev) / `false` (prod) | Bật/tắt debug trace |
| `APP_URL`, `API_BASE_URL`, `PORT` | `http://localhost:4000`, `4000` | Địa chỉ & cổng API Backend |
| `FRONTEND_URL`, `FRONTEND_ORIGIN` | `http://localhost:3000` | Origin của Frontend React |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000,...` | Danh sách origin hợp lệ cho CORS/CSRF |

### Kết nối PostgreSQL
| Biến | Giá trị mẫu | Lưu ý |
|---|---|---|
| `DB_CONNECTION` | `pgsql` | Driver bắt buộc |
| `DB_HOST`, `DB_PORT` | `127.0.0.1`, `5432` (hoặc cổng thực tế như `2206`) | Tránh trỏ nhầm cổng khác giữa các bản Postgres |
| `DB_DATABASE` | `scholyx` / tên DB sạch | Khớp tên DB mục tiêu |
| `DB_USERNAME`, `DB_PASSWORD` | `scholyx_user` + mật khẩu riêng | Production nên dùng role quyền tối thiểu **PA-B** |
| `DB_SSLMODE` | `prefer` / `require` | SSL PostgreSQL |

### Phiên đăng nhập & Bảo mật Token
| Biến | Giá trị mẫu | Lưu ý |
|---|---|---|
| `SESSION_DRIVER`, `SESSION_NAME`, `SESSION_COOKIE_NAME` | `file`, `sx_session`, `sx_session` | Cookie opaque `sx_session` không mã hóa qua middleware Laravel |
| `SESSION_LIFETIME`, `SESSION_TTL`, `SESSION_IDLE_MINUTES` | `43200`, `43200`, `30` | TTL & timeout không hoạt động |
| `SESSION_SECRET`, `COOKIE_SECRET`, `OTP_SECRET` | Chuỗi ngẫu nhiên `>= 32` ký tự hex | Bắt buộc thay riêng trên production |

### Cache, Queue, Demo, AI, Thanh toán, Storage, Mail
| Nhóm | Khóa tiêu biểu | Hành vi mặc định |
|---|---|---|
| Cache/Queue/Broadcast | `CACHE_STORE=file`, `QUEUE_CONNECTION=sync`, `BROADCAST_CONNECTION=log` | Chạy đồng bộ ổn định không cần Redis/worker nền |
| Demo OTP | `DEMO_MODE=false` | `true` chỉ bật hộp thư OTP thử nghiệm ở localhost |
| AI Assistant | `AI_PROVIDER=gemini`, `GEMINI_API_KEY=`, `GEMINI_MODEL=gemini-2.0-flash`, `OPENAI_API_KEY=`, `AI_TIMEOUT_SECONDS=15` | Nếu để trống API key -> tự động chạy chế độ `rag_local_demo` tra cứu PostgreSQL |
| Thanh toán PRE | `PAYMENT_MODE=simulation`, `PAYMENT_WEBHOOK_SECRET=`, `PAYOS_*`, `VNPAY_*`, `MOMO_*` | Webhook thật bắt buộc cấu hình `PAYMENT_WEBHOOK_SECRET` & chữ ký cổng |
| Object Storage | `FILESYSTEM_DISK=local`, `AWS_*`, `R2_*` | Lưu cục bộ dưới `backend/storage/` hoặc chuyển S3/R2 |
| Mail / SMS | `MAIL_MAILER=log`, `RESEND_API_KEY=`, `SCHOLYX_MAIL_FROM=noreply@scholyx.edu.vn`, `SMS_*` | Mặc định ghi log khi chạy local |

---

## 2. Cấu hình Frontend (`frontend/.env`)

| Biến | Giá trị mặc định | Mô tả |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:4000` | URL gốc gọi API trong `frontend/src/services/http/apiClient.ts` |
