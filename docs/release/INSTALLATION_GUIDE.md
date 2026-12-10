# SCHOLYX — HƯỚNG DẪN CÀI ĐẶT & CHẠY TRÊN MÁY MỚI (`INSTALLATION_GUIDE.md`)

## 1. Yêu cầu môi trường

- **PHP:** `>= 8.4.1` (đã kiểm chứng trên `PHP 8.4.28`) với các extension: `pdo`, `pdo_pgsql`, `pgsql`, `mbstring`, `openssl`, `json`, `fileinfo`, `curl`, `xml`/`dom`.
- **Composer:** `2.x` (`composer install`).
- **Node.js & npm:** `Node >= 22.x` (đã kiểm chứng trên `Node 22.x` / `24.22.0`), `npm`.
- **PostgreSQL:** `PostgreSQL 16–18` (đã kiểm chứng trên `PostgreSQL 18.7`, cần extension `pgcrypto`, `pg_trgm`).

---

## 2. Cài đặt Backend (`backend/`)

```powershell
cd backend
composer install
copy .env.example .env
php artisan key:generate
```

Cấu hình các biến PostgreSQL, URL và secret tối thiểu trong `backend/.env` (xem chi tiết tại [ENVIRONMENT_CONFIGURATION.md](./ENVIRONMENT_CONFIGURATION.md)), đồng thời bảo đảm các thư mục sau có quyền ghi:
- `backend/bootstrap/cache/`
- `backend/storage/logs/`
- `backend/storage/framework/cache/data/`
- `backend/storage/framework/sessions/`
- `backend/storage/framework/views/`
- `backend/storage/uploads/`

Kiểm tra kết nối hệ thống:
```powershell
php artisan scholyx:health
```

---

## 3. Khởi tạo Cơ sở dữ liệu

Chọn một trong hai phương án tùy mục đích:

1. **Môi trường phát hành sạch (khuyến nghị cho Production / Staging):**
   - Khôi phục từ bản backup sạch `scholyx_release_clean_20261210.dump` / `scholyx_release_clean_20261210.sql` hoặc bộ SQL `release_sql_6b2` (`01`, `02`, `03`, `04a`, `05`).
   - Sau đó khởi tạo tài khoản QTV đầu tiên qua quy trình bootstrap quản trị (do DB phát hành không chứa tài khoản hay mật khẩu mặc định).
2. **Môi trường phát triển / kiểm thử có sẵn tài khoản & bài làm mẫu:**
   - Nạp trên DB trống riêng biệt (ví dụ `scholyx_dev`):
     ```powershell
     psql -X -h 127.0.0.1 -p 5432 -U postgres -d scholyx_dev -v ON_ERROR_STOP=1 -f database\scholyx_database.sql
     ```
   - Tuyệt đối không chạy lại các migration lịch sử chồng lên DB đã dựng sẵn, và không dùng `php artisan migrate:fresh` cho schema nghiệp vụ Scholyx.

---

## 4. Cài đặt & Build Frontend (`frontend/`)

```powershell
cd frontend
npm ci
# Tùy chọn nếu API khác http://localhost:4000:
copy .env.example .env

# Chạy môi trường phát triển (cổng 3000):
npm run dev

# Kiểm tra & build production:
npm run lint
npm run build
```

---

## 5. Khởi chạy hệ thống cục bộ

- **Khởi chạy thủ công 2 cửa sổ terminal:**
  - Terminal 1 (Backend): `cd backend` -> `php artisan serve --host=127.0.0.1 --port=4000`
  - Terminal 2 (Frontend): `cd frontend` -> `npm run dev`
- **Hoặc dùng script Windows có sẵn:**
  - Kiểm tra môi trường: `.\scripts\windows\check-environment.ps1`
  - Cấu hình Laragon / XAMPP: `.\scripts\windows\setup-laragon.ps1` hoặc `.\scripts\windows\setup-xampp.ps1`
  - Khởi động: `.\scripts\windows\start-project.ps1`
  - Dừng: `.\scripts\windows\stop-project.ps1`
  - Kiểm thử: `.\scripts\windows\test-project.ps1`

*(Khi triển khai qua Apache XAMPP/Laragon, trỏ `DocumentRoot` vào `backend/public` và giữ nguyên `.htaccess` gốc để chặn truy cập trực tiếp vào `.env`, `database/`, `scripts/`, `docs/`, `tests/`.)*
