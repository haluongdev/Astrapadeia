# SCHOLYX — Hệ thống học tập và ôn thi THPT (Laravel 13 · PHP 8.3+/8.4 · React 19 · PostgreSQL 17)

Dự án **Scholyx – Hệ thống học tập và ôn thi THPT** đã được chuyển đổi hoàn toàn từ PHP Native sang **Laravel Framework 13 (`backend/`)** kết nối trực tiếp tới **PostgreSQL (`scholyx` — 53 bảng + 5 views)** và tương thích **100% API Contract** với **Frontend React 19 (`frontend/`)** mà không cần sửa bất kỳ dòng code Frontend nào.

---

## 1. Cấu trúc Dự án Chuẩn hóa (Laravel 13 + React 19)

```text
scholyx-php-backend/
├── backend/                        # Backend Laravel 13.44.1 (PHP 8.3+ / 8.4 — Đã xóa hoàn toàn Native Router/Bootstrap cũ)
│   ├── app/
│   │   ├── Events/                 # ScholyxRealtimeEvent (Private Channel Broadcasting)
│   │   ├── Http/
│   │   │   ├── Controllers/Api/    # 18 Laravel API Controllers (Health, Auth, Profile, Admin, System, Billing, PaymentWebhook, Cms, AI, Course, Lesson, Question, Practice, Exam, Attempt, Grading, Progress, Analytics, PersonalizedLearning, Storage)
│   │   │   ├── Middleware/         # NormalizeSubdirectoryPath, ScholyxSecurityAndCors, ScholyxAuth, ScholyxPermission, ScholyxRole
│   │   │   └── Support/            # ScholyxHttpBridge (Bảo toàn JSON flags, Cookie sx_session, CSV UTF-8 BOM)
│   │   ├── Jobs/                   # ProcessAttemptAnalyticsJob (Queueable Job cho sync/database/redis)
│   │   ├── Models/                 # Eloquent Models (Account, Subject, Exam, VipPlan)
│   │   ├── Modules/                # 16 Bounded Context Modules (Controllers, Services, Repositories, Validators, Gateways)
│   │   ├── Providers/              # AppServiceProvider (Singleton PDO pgsql binding & Laravel Gate RBAC)
│   │   ├── Services/Storage/       # StorageService (Local / AWS S3 / Cloudflare R2 + HMAC Signed URLs)
│   │   └── Shared/                 # Audit, Config, Database (UnitOfWork, TransactionManager), Exceptions, Http, Middleware, Security, Validation
│   ├── artisan                     # Laravel 13 CLI
│   ├── bootstrap/                  # app.php (Routing, Middleware, Cookie Exception, Error Handler), providers.php
│   ├── config/                     # app, auth, broadcasting, cache, cors, database, filesystems, logging, mail, queue, services, session
│   ├── database/migrations/        # Non-destructive Laravel infrastructure adoption migration
│   ├── public/                     # Web root cho Apache (XAMPP/Laragon) & `php artisan serve`
│   ├── routes/                     # api.php (116 routes), web.php, channels.php, console.php
│   ├── storage/                    # app, framework, logs, uploads
│   ├── tests/                      # 31 PHPUnit tests / 408 assertions (Unit, Feature, Integration, APIContract, Compatibility)
│   ├── .env.example                # Mẫu biến môi trường đầy đủ cho Laravel 13 trên Windows Local & Production
│   ├── composer.json               # Cấu hình Laravel 13 & PSR-4 Autoload (App\, Scholyx\)
│   └── phpunit.xml                 # Cấu hình PHPUnit (5 Testsuites)
├── frontend/                       # Ứng dụng SPA 30 màn hình (React 19 + TypeScript + Vite + Tailwind 4 + KaTeX)
├── database/                       # Cơ sở dữ liệu PostgreSQL
│   ├── scholyx_database.sql        # Bản SQL đầy đủ duy nhất (53 bảng + 5 views + dữ liệu mẫu)
│   ├── migrations/                 # Các file SQL migration gốc (000 -> 021)
│   ├── seeds/                      # Dữ liệu mẫu kiểm thử (017, 020)
│   └── TEST_CREDENTIALS_DEV.md     # Danh sách tài khoản kiểm thử (Mật khẩu: ScholyxTest2026!)
├── scripts/
│   ├── windows/                    # Bộ 6 script PowerShell tự động hóa trên Windows 11 (XAMPP & Laragon)
│   └── package-release.sh          # Script đóng gói phát hành an toàn (quét secret & loại bỏ .env)
└── docs/                           # Bộ 14 tài liệu kỹ thuật, kiểm toán, kiến trúc và nghiệm thu Laravel 13
```

---

## 2. Hướng dẫn Cài đặt & Chạy Nhanh trên Windows 11 (XAMPP / Laragon + PostgreSQL)

### Bước 1: Kiểm tra môi trường Windows
Mở PowerShell tại thư mục gốc của dự án và chạy:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\windows\check-environment.ps1
```
> Đảm bảo PHP `>= 8.3` đã bật các extension `pdo_pgsql`, `pgsql`, `mbstring`, `openssl`, `curl`, `fileinfo` trong `php.ini`.

### Bước 2: Cấu hình `backend\.env` & Kết nối PostgreSQL (`scholyx`)
```powershell
if (-not (Test-Path .\backend\.env)) {
    Copy-Item .\backend\.env.example .\backend\.env
}
# Cập nhật DB_PASSWORD trong backend\.env rồi kiểm tra kết nối Laravel 13:
cd .\backend
composer install
php artisan scholyx:health
php artisan migrate --force
cd ..
```

### Bước 3: Khởi chạy Hệ thống (Laravel 13 `:4000` + React 19 `:3000`)
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\windows\start-project.ps1
```
- **Frontend UI (30 màn hình)**: `http://localhost:3000`
- **Backend API Health Check**: `http://localhost:4000/api/health`
- **Dừng hệ thống**: `powershell -ExecutionPolicy Bypass -File .\scripts\windows\stop-project.ps1`

---

## 3. Tài khoản Kiểm thử (Development / QA)

Mật khẩu dùng chung cho tất cả tài khoản mẫu: **`ScholyxTest2026!`**

| Vai trò | Email đăng nhập | Quyền hạn / Gói |
|---|---|---|
| **Quản trị viên (QTV)** | `admin.qtv@scholyx.edu.vn` | Toàn quyền hệ thống (27 permissions), RBAC, VIP, Audit CSV |
| **Quản trị nội dung (QTND)** | `editor.qtnd@scholyx.edu.vn` | Quản lý CMS, môn học, bài học, câu hỏi, đề thi, chấm tự luận |
| **Học sinh VIP** | `vip1.hocsinh@scholyx.edu.vn` | Gói `PRE_365`, không giới hạn câu luyện tập, 50 lượt hỏi AI/ngày |
| **Học sinh Free** | `free1.hocsinh@scholyx.edu.vn` | Giới hạn 30 câu luyện tập/ngày, 50 câu sổ tay lỗi sai, 10 lượt AI/ngày |

---

## 4. Kiểm thử Tự động (Verification Suite)

### Trên Windows PowerShell:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\windows\test-project.ps1
```

### Trên Linux / macOS / Git Bash:
```bash
# 1. Kiểm tra Backend Laravel 13 (PHP Lint + Composer Validate + Artisan Health + 31 PHPUnit tests / 408 assertions)
cd backend
find app bootstrap config database public routes tests -name "*.php" -exec php -l {} +
composer validate --strict
php artisan scholyx:health
./vendor/bin/phpunit --configuration phpunit.xml --testdox

# 2. Kiểm tra Frontend React 19 (TypeScript lint + Vite build + 26 Unit/Registry tests + 2 Screen Audits)
cd ../frontend
npm run lint
npm run build
npm run test:registry
npm run test:content
npm run test:review
npm run audit:screens
npm run audit:architecture
```

---

## 5. Danh mục 14 Tài liệu Kỹ thuật & Nghiệm thu (`docs/`)

1. [`docs/MIGRATION_AUDIT_NATIVE_TO_LARAVEL.md`](./docs/MIGRATION_AUDIT_NATIVE_TO_LARAVEL.md)
2. [`docs/MIGRATION_PLAN.md`](./docs/MIGRATION_PLAN.md)
3. [`docs/MIGRATION_PROGRESS.md`](./docs/MIGRATION_PROGRESS.md)
4. [`docs/MIGRATION_API_INVENTORY.md`](./docs/MIGRATION_API_INVENTORY.md)
5. [`docs/MIGRATION_DATABASE_INVENTORY.md`](./docs/MIGRATION_DATABASE_INVENTORY.md)
6. [`docs/API_COMPATIBILITY_REPORT.md`](./docs/API_COMPATIBILITY_REPORT.md)
7. [`docs/FRONTEND_LARAVEL_COMPATIBILITY_REPORT.md`](./docs/FRONTEND_LARAVEL_COMPATIBILITY_REPORT.md)
8. [`docs/LARAVEL_ARCHITECTURE.md`](./docs/LARAVEL_ARCHITECTURE.md)
9. [`docs/LARAVEL_SECURITY_AUDIT.md`](./docs/LARAVEL_SECURITY_AUDIT.md)
10. [`docs/LARAVEL_TEST_REPORT.md`](./docs/LARAVEL_TEST_REPORT.md)
11. [`docs/LOCAL_SETUP_LARAVEL_WINDOWS.md`](./docs/LOCAL_SETUP_LARAVEL_WINDOWS.md)
12. [`docs/PRODUCTION_DEPLOYMENT.md`](./docs/PRODUCTION_DEPLOYMENT.md)
13. [`docs/MIGRATION_FINAL_ACCEPTANCE_REPORT.md`](./docs/MIGRATION_FINAL_ACCEPTANCE_REPORT.md)
14. [`docs/API_CONTRACT_FINAL.md`](./docs/API_CONTRACT_FINAL.md)
