# Scholyx Backend — Laravel Framework 13 (`backend/`)

Đây là Backend chính thức của hệ thống **Scholyx – Hệ thống học tập và ôn thi THPT**, được vận hành trên **Laravel Framework 13 (`v13.44.1`)** kết hợp **PHP 8.3+ / 8.4** và **PostgreSQL 16+ / 17 (`scholyx`)**.

---

## 1. Cấu trúc Thư mục Backend (`backend/`)

```text
backend/
├── app/
│   ├── Events/                 # ScholyxRealtimeEvent (Broadcasting qua kênh Private)
│   ├── Http/
│   │   ├── Controllers/Api/    # 18 Laravel API Controllers
│   │   ├── Middleware/         # NormalizeSubdirectoryPath, ScholyxSecurityAndCors, ScholyxAuth, ScholyxPermission, ScholyxRole
│   │   └── Support/            # ScholyxHttpBridge (Bảo toàn JSON flags, Cookie sx_session, CSV UTF-8 BOM)
│   ├── Jobs/                   # ProcessAttemptAnalyticsJob (Queue Job xử lý bất đồng bộ)
│   ├── Models/                 # Eloquent Models (Account, Subject, Exam, VipPlan)
│   ├── Modules/                # 16 Bounded Context Modules (Controllers, Services, Repositories, Validators, Gateways)
│   ├── Providers/              # AppServiceProvider
│   ├── Services/Storage/       # StorageService (Local / AWS S3 / Cloudflare R2 + Signed URLs)
│   └── Shared/                 # Audit, Config, Database (UnitOfWork, TransactionManager), Exceptions, Http, Middleware, Security, Validation
├── artisan                     # Laravel 13 CLI
├── bootstrap/                  # app.php, providers.php
├── config/                     # app, auth, broadcasting, cache, cors, database, filesystems, logging, mail, queue, services, session
├── database/migrations/        # Non-destructive Laravel infrastructure adoption migration
├── public/                     # Web root (index.php, .htaccess)
├── routes/                     # api.php (116 routes), web.php, channels.php, console.php
├── storage/                    # app, framework, logs, uploads
├── tests/                      # 31 PHPUnit tests / 408 assertions
├── .env.example                # Mẫu cấu hình môi trường
├── composer.json               # Cấu hình Composer Laravel 13
└── phpunit.xml                 # Cấu hình PHPUnit
```

---

## 2. Các Lệnh Thường dùng

```bash
# Kiểm tra phiên bản Laravel & sức khỏe kết nối PostgreSQL
php artisan --version
php artisan scholyx:health

# Liệt kê toàn bộ 116 API routes
php artisan route:list --path=api

# Chạy non-destructive migration (chỉ tạo bảng cache/jobs/webhooks nếu chưa có)
php artisan migrate --force

# Khởi chạy server phát triển trên cổng 4000
php artisan serve --host=0.0.0.0 --port=4000

# Chạy toàn bộ 31 bài kiểm thử tự động (408 assertions)
./vendor/bin/phpunit --configuration phpunit.xml --testdox
```
