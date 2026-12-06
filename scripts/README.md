# Hướng dẫn Sử dụng Các Script Hỗ Trợ Dự Án Scholyx (`scripts/`)

Thư mục `scripts/` cung cấp bộ công cụ tự động hóa kiểm tra môi trường, thiết lập XAMPP/Laragon, khởi chạy, dừng, kiểm thử và đóng gói an toàn cho dự án **Scholyx**.

---

## 1. Các Script PowerShell dành cho Windows 10/11 (`scripts/windows/`)

Mở **PowerShell** tại thư mục gốc của dự án `scholyx` (nếu gặp thông báo ExecutionPolicy, chạy `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass`):

| Script | Công dụng | Lệnh thực thi |
| :--- | :--- | :--- |
| `check-environment.ps1` | Kiểm tra phiên bản PHP (`>= 8.2`), 8 PHP extensions (`pdo`, `pdo_pgsql`, `pgsql`, `mbstring`, `openssl`, `json`, `fileinfo`, `curl`), Composer, PostgreSQL (`psql`), Node.js, npm, `backend/.env` và trạng thái các cổng `3000`, `4000`, `5432`. | `.\scripts\windows\check-environment.ps1` |
| `setup-xampp.ps1` | Tự động tạo `backend\.env` từ `backend\.env.example`, cập nhật Composer autoload, kiểm tra `C:\xampp\php\php.ini` và in cấu hình VirtualHost cho XAMPP Apache. | `.\scripts\windows\setup-xampp.ps1` |
| `setup-laragon.ps1` | Tự động tạo `backend\.env` từ `backend\.env.example`, cập nhật Composer autoload và in cấu hình `auto.scholyx.local.conf` cho Laragon Apache. | `.\scripts\windows\setup-laragon.ps1` |
| `start-project.ps1` | Kiểm tra PostgreSQL, khởi chạy PHP Backend (`http://localhost:4000`), kiểm tra `/api/health`, khởi chạy React Vite (`http://localhost:3000`) và mở trình duyệt. Không tự ý xóa hoặc reset Database. | `.\scripts\windows\start-project.ps1` |
| `stop-project.ps1` | Dừng an toàn các tiến trình dev PHP và Vite đã được tạo bởi `start-project.ps1`. | `.\scripts\windows\stop-project.ps1` |
| `test-project.ps1` | Chạy tuần tự: PHP Syntax Lint (`php -l`), `composer validate --strict`, PHPUnit Test Suite, Frontend `npm run lint` và `npm run build`. | `.\scripts\windows\test-project.ps1` |

---

## 2. Script Đóng Gói Phát Hành An Toàn (`scripts/package-release.sh`)

Dùng trên Git Bash / WSL / Linux để đóng gói mã nguồn sạch, tự động loại trừ `.env`, `node_modules/`, `dist/`, `.git/`, và quét kiểm tra không để lộ khóa bí mật:

```bash
./scripts/package-release.sh
```
