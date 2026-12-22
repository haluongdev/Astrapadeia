# 00 — PREFLIGHT REPORT (TASK 1)

**Dự án:** Astrapeidia / Scholyx V2  
**Phạm vi kiểm toán:** Backend Admin QTV (`Laravel 13` + `PostgreSQL`)  
**Thời điểm kiểm tra:** 2026-12-22

---

## 1. Workspace & Git Repository

| Hạng mục | Kết quả kiểm tra thực tế |
|---|---|
| Workspace root được mở | `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3` |
| Project root thực tế (nested) | `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3` |
| Git repository (`.git`) | **Không tồn tại** (`fatal: not a git repository`) tại cả root và thư mục lồng nhau |
| Branch hiện tại / HEAD commit | Không xác định được do không có `.git` (đây là bản giải nén source) |
| Git status / Thay đổi chưa commit | Không áp dụng (không có `.git`) |

> [!WARNING]
> Do workspace không phải Git repository, mọi thay đổi code sau khi được phê duyệt cần được theo dõi thủ công cẩn thận và không tự ý ghi đè các module ngoài phạm vi QTV.

---

## 2. Cấu trúc thư mục dự án

Tại `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`:
- `backend/` — Laravel 13 API (`app/`, `bootstrap/`, `config/`, `database/`, `public/`, `routes/`, `storage/`, `tests/`, `composer.json`, `composer.lock`, `phpunit.xml`, `.env.example`)
- `frontend/` — React 19 + TypeScript + Vite (`src/`, `scripts/`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`)
- `ai_service/` — Python AI Service (`.env.example`)
- `database/` — SQL chuẩn `scholyx_database.sql` và các script lịch sử
- `docs/` — Tài liệu hệ thống (`SCHOLYX_SYSTEM_DOCUMENTATION.md`)
- `scripts/` — Scripts hỗ trợ Windows (`one-click-run.ps1`, `resolve-php.ps1`, ...)

---

## 3. Công cụ & Môi trường thực thi

| Thành phần | Trạng thái trong sandbox hiện tại | Ghi chú từ `composer.json` / `package.json` |
|---|---|---|
| Node.js | `v24.22.0` (có sẵn) | Khai báo `frontend/package.json` |
| npm | `11.19.1` (có sẵn) | `frontend/node_modules` hiện **chưa cài** (`False`) |
| PHP | **Không tìm thấy trong PATH** (`php` not recognized) | `backend/composer.json` yêu cầu `php: ^8.3` (`SCHOLYX_SYSTEM_DOCUMENTATION.md` ghi lock `symfony/console` cần `>=8.4.1`) |
| Composer | **Không tìm thấy trong PATH**; `composer.phar` không có ở root; `backend/vendor/autoload.php` **chưa tồn tại** (`False`) | Cần PHP & Composer ngoài sandbox hoặc cài đặt môi trường để chạy PHPUnit / `php -l` / `artisan` |
| PostgreSQL | Chưa kiểm chứng kết nối trong sandbox | `composer.json` yêu cầu `ext-pdo_pgsql` |

---

## 4. Dependencies chính

- **Backend (`backend/composer.json`)**:
  - `laravel/framework`: `^13.17`
  - `laravel/tinker`: `^3.0`
  - `league/flysystem-aws-s3-v3`: `^3.0`
  - Dev: `phpunit/phpunit` (`^11.5 || ^12.5`), `mockery/mockery` (`^1.6`), `laravel/pint` (`^1.27`), `fakerphp/faker` (`^1.23`), `nunomaduro/collision` (`^8.6`)
- **Frontend (`frontend/package.json`)**:
  - `react` / `react-dom`: `^19.0.1`, `vite`: `^8.3.0`, `typescript`: `^7.0.2`, `tailwindcss`: `^4.3.3`

---

## 5. Kiểm tra `.env` (chỉ tên biến, không đọc giá trị secret)

- Không có file `.env` thực tế nào tồn tại trong `backend/`, `frontend/`, hoặc `ai_service/`.
- Chỉ tồn tại các file mẫu: `ai_service/.env.example` và `backend/.env.example`.
- Các nhóm biến trong `backend/.env.example`:
  - App & URLs: `APP_NAME`, `APP_ENV`, `APP_KEY`, `APP_DEBUG`, `APP_URL`, `PORT`, `FRONTEND_URL`, `FRONTEND_ORIGIN`, `API_BASE_URL`, `CORS_ALLOWED_ORIGINS`
  - Database: `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SSLMODE`
  - Session & Security: `SESSION_DRIVER`, `SESSION_NAME`, `SESSION_COOKIE_NAME`, `SESSION_LIFETIME`, `SESSION_TTL`, `SESSION_IDLE_MINUTES`, `SESSION_SECRET`, `COOKIE_SECRET`, `OTP_SECRET`
  - Cache / Queue / Broadcast: `CACHE_STORE`, `QUEUE_CONNECTION`, `REDIS_CLIENT`, `REDIS_HOST`, `REDIS_PASSWORD`, `REDIS_PORT`, `BROADCAST_CONNECTION`, `REVERB_*`
  - AI: `DEMO_MODE`, `AI_SERVICE_URL`, `AI_INTERNAL_KEY`, `AI_SERVICE_TIMEOUT_SECONDS`, `AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_EMBEDDING_MODEL`, `AI_TIMEOUT_SECONDS`
  - Payment: `PAYMENT_MODE`, `PAYMENT_WEBHOOK_SECRET`, `PAYOS_*`, `VNPAY_*`, `MOMO_*`
  - Storage & Mail/SMS: `FILESYSTEM_DISK`, `CMS_STORAGE_DISK`, `CMS_*`, `AWS_*`, `R2_*`, `MAIL_MAILER`, `RESEND_API_KEY`, `SCHOLYX_MAIL_FROM`, `SMS_*`
