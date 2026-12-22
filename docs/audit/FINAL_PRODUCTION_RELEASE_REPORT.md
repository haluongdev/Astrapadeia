# FINAL PRODUCTION RELEASE REPORT — ASTRAPEIDIA / SCHOLYX (`minhver3`)

- **Ngày báo cáo:** 2026-12-22
- **Repository:** `https://github.com/haluongdev/Astrapadeia.git`
- **Branch đích:** `minhver3`
- **Commit trước tích hợp:** `bd90f56`
- **Commit đã đẩy lên `minhver3`:** `9ad38dc` (`feat(qtv,ui): complete Admin QTV backend hardening, RBAC/VIP/audit modules, role-based UI visibility and audit docs`)
- **Production Website:** `https://astrapeidia.vercel.app/`
- **Quyết định phát hành:** **GO WITH EXPLICIT LIMITATIONS** *(Admin QTV & UI/UX toàn hệ thống đạt chuẩn triển khai production; ghi nhận 1 lỗi pre-existing ngoài phạm vi QTV ở endpoint QTND/CMS `PUT /api/cms/lessons/{id}` trong `SecurityAndConcurrencyAuditTest` và 3 thao tác shared-service giữ nguyên trạng thái BLOCKED có chủ đích)*

---

## A. Danh sách file đã thay đổi / thêm mới và đưa lên `minhver3`

Tổng cộng **77 files** (`25` file chỉnh sửa, `52` file mới: `8` file PHPUnit QTV, `3` file CSS QTV, `41` báo cáo audit trong `docs/audit/admin-qtv-completion/`).

### 1. Backend Production Files (13 files chỉnh sửa)
- `backend/routes/api.php`
- `backend/app/Http/Controllers/Api/BillingApiController.php`
- `backend/app/Modules/Admin/Controllers/AdminController.php`
- `backend/app/Modules/Admin/Repositories/AdminAccountRepository.php`
- `backend/app/Modules/Admin/Repositories/RbacRepository.php`
- `backend/app/Modules/Admin/Services/AdminAccountService.php`
- `backend/app/Modules/Admin/Services/RbacService.php`
- `backend/app/Modules/Billing/Controllers/BillingAdminController.php`
- `backend/app/Modules/Billing/Repositories/BillingAdminRepository.php`
- `backend/app/Modules/Billing/Services/BillingAdminService.php`
- `backend/app/Modules/System/Controllers/SystemController.php`
- `backend/app/Modules/System/Repositories/SystemRepository.php`
- `backend/app/Modules/System/Services/SystemService.php`

### 2. Frontend Production Files (12 files chỉnh sửa + 3 file CSS mới)
- `frontend/src/services/adminApi.ts`
- `frontend/src/components/AdminAccountsReal.tsx` + `AdminAccountsReal.css`
- `frontend/src/components/RBACAdminReal.tsx` + `RBACAdminReal.css`
- `frontend/src/components/SystemRealPanels.tsx` + `QtvSystemPanels.css`
- `frontend/src/components/SYSVipReal.tsx`
- `frontend/src/components/Navbar.tsx`
- `frontend/src/components/common/CosmicSidebar.tsx`
- `frontend/src/components/common/AccessGuard.tsx`
- `frontend/src/components/admin/QtndWorkspaceLayout.tsx`
- `frontend/src/components/StudentHome.tsx`
- `frontend/src/components/PracticeModule.tsx`
- `frontend/src/components/SystemAdminModule.tsx`

### 3. Tests & Audit Docs (8 test files + 41 báo cáo)
- `backend/tests/Integration/AdminQtvP0SecurityTest.php`
- `backend/tests/Integration/AdminQtvDashboardTest.php`
- `backend/tests/Integration/AdminQtvAccountsTest.php`
- `backend/tests/Integration/AdminQtvRbacTest.php`
- `backend/tests/Integration/AdminQtvSystemSettingsTest.php`
- `backend/tests/Integration/AdminQtvAuditLogTest.php`
- `backend/tests/Integration/AdminQtvDeletionRequestsTest.php`
- `backend/tests/Integration/AdminQtvVipAndRevenueTest.php`
- `docs/audit/admin-qtv-completion/00_PREFLIGHT.md` → `46_TASK_32_COMPLETE_UI_UX_REVIEW.md`

### 4. Thành phần dùng chung được giữ nguyên (KHÔNG chỉnh sửa)
- `AIService.php`, `StudentBillingService.php`, `InvitationService.php`, `PaymentWebhookService.php`
- Shared RBAC/Auth middleware (`ScholyxGuard.php`, `ScholyxRoleMiddleware.php`, `ScholyxPermissionMiddleware.php`)
- Database schema, migrations, seeds (`database/scholyx_database.sql`, `database/migrations/`, `database/seeds/`)
- Global CSS & ThemeToggle (`frontend/src/index.css`)

---

## B. Kết quả dọn dẹp & kiểm tra `.gitignore` / `.vercelignore`

- **File rác/tạm:** Không phát hiện file `.tmp`, `.bak`, `.old`, `.orig`, `.dump`, `.log`, `.pid`, `.zip` ngoài thư mục ignored.
- **Bảo vệ secrets & artifact:** `.gitignore` đã loại trừ `.env`, `.env.*` (nhưng giữ `!.env.example`), `backend/vendor/`, `frontend/node_modules/`, `dist/`, `composer.phar`, `.vercel/`, `database/TEST_CREDENTIALS_DEV.md`, `backend/storage/logs/*`, `backend/bootstrap/cache/*`.
- **`.vercelignore`:** Đã loại trừ `.git`, `.github`, `.env*`, `node_modules`, `dist`, `backend/vendor`, `ai_service`, `database`, `docs`, `scripts`, `tests`, `composer.phar`, `*.bat`, `*.zip`, `*.log`, `*.pid`.
- **Commit hygiene:** Xác nhận qua `git status -s` và `git diff --cached --stat` trước khi commit `9ad38dc`: chỉ gồm đúng 77 file thuộc phạm vi đã kiểm thử, không có `.env.testing`, không có secret, không có `vendor/` hoặc `node_modules/`.

---

## C. Kết quả Build, Lint & Kiểm thử (Chạy thực tế trước khi push)

| Kiểm tra | Lệnh / Phạm vi | Kết quả | Chi tiết |
|---|---|---|---|
| TypeScript | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Frontend Registry & Flows | `npm run test:registry` | **PASS** | 20/20 tests passed (0 failed, 0 skipped) |
| Frontend Production Build | `npm run build` (`vite build`) | **PASS** | 2176 modules, built in 3.57s |
| PHP Syntax Lint | `php -l` (`app`, `routes`, `tests`) | **PASS** | 181/181 files, 0 errors |
| Backend Unit Tests | `phpunit tests/Unit` | **PASS** | 83/83 tests, 235 assertions |
| QTV Integration Suites | `phpunit --filter AdminQtv` (`APP_ENV=testing`) | **PASS** | 27/27 tests, 328 assertions, 0 failures |
| RBAC Regression | `phpunit tests/Integration/RBACTest.php` | **PASS** | 3/3 tests, 12 assertions |
| Transaction Regression | `phpunit tests/Integration/TransactionTest.php` | **PASS** | 3/3 tests, 16 assertions |
| Security & Concurrency Audit *(Task 29)* | `tests/Integration/SecurityAndConcurrencyAuditTest.php` | **FAIL (Non-QTV)** | 4/5 PASS; 1 FAIL tại dòng 260 (`PUT /api/cms/lessons/{$cmsId}` của QTND trả HTTP 500 — lỗi pre-existing ngoài phạm vi QTV, không tự sửa) |

---

## D. Cấu hình Production & Biến môi trường

### 1. Kiến trúc triển khai Vercel (`vercel.json`)
- **Frontend service:** `root: frontend`, framework `vite`, build `npm run build`, output `dist`, SPA rewrite `/(.*) -> /index.html`.
- **Backend service:** `root: backend`, runtime `container`, `entrypoint: Dockerfile.vercel` (`php:8.4-apache`, `pdo_pgsql`, `pgsql`, `mbstring`, `zip`, `composer install --no-dev --optimize-autoloader`).
- **Routing:** `/api/(.*)` chuyển tới service `backend`; `/(.*)` chuyển tới service `frontend`.
- **Frontend API Client (`frontend/src/services/http/apiClient.ts`):** Trong production khi `VITE_API_BASE_URL` không đặt, tự động dùng `window.location.origin` (`https://astrapeidia.vercel.app`), khớp với rewrite `/api/(.*)` cùng origin (không vướng cross-origin cookie).

### 2. Bảng biến môi trường Production cần kiểm soát trên Vercel Dashboard *(chỉ tên biến, không ghi giá trị)*

| Biến môi trường | Thành phần | Mục đích |
|---|---|---|
| `APP_ENV`, `APP_KEY`, `APP_DEBUG`, `APP_URL` | Backend Laravel | Khóa ứng dụng, tắt debug (`APP_DEBUG=false`), URL gốc |
| `FRONTEND_URL`, `FRONTEND_ORIGIN`, `CORS_ALLOWED_ORIGINS` | Backend CORS | Cho phép origin `https://astrapeidia.vercel.app` |
| `DATABASE_URL` hoặc `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SSLMODE` | Backend PostgreSQL | Kết nối PostgreSQL production |
| `SESSION_SECRET`, `COOKIE_SECRET`, `OTP_SECRET` | Backend Auth | Ký session cookie (`sx_session`) và OTP |
| `AI_SERVICE_URL`, `AI_INTERNAL_KEY`, `GEMINI_API_KEY` | Backend AI | Kết nối AI microservice / Gemini (nếu bật) |
| `PAYMENT_MODE`, `PAYMENT_WEBHOOK_SECRET`, `PAYOS_*` / `VNPAY_*` / `MOMO_*` | Backend Billing | Cấu hình cổng thanh toán |
| `FILESYSTEM_DISK`, `CMS_STORAGE_DISK`, `AWS_*` | Backend Storage | Lưu trữ file CMS bền vững |

---

## E. Kết quả kiểm tra Production Live sau khi Push (`https://astrapeidia.vercel.app/`)

Sau khi push commit `9ad38dc` lên `minhver3`, Vercel đã tự động build và phát hành bundle mới (`/assets/index-Dl09iNjr.js`, `/assets/index-Dcw9aV6l.css`).

1. **API Health (`GET https://astrapeidia.vercel.app/api/health`):**
   - HTTP **200**, `status: "healthy"`, `env: "production"`, `phpVersion: "8.4.29"`, `framework: "Laravel 13.45.0"`, `environmentValid: true`, `database.connected: true` (`latencyMs: 54`).
2. **Giao diện Khách tham quan (`/`):**
   - Tải sạch (HTTP 200), không có lỗi JS nghiêm trọng.
   - "Trung Tâm Điều Hướng Toàn Diện" hiển thị đủ **8 module cards**.
   - Menu chính có **Đăng Ký**; ẩn **Cài Đặt Tài Khoản** và các mục quản trị/học sinh không có quyền.
   - Chuyển đổi Light/Night (`html[data-theme="day"` <-> `"night"`) hoạt động bình thường.
3. **Đăng nhập & kiểm tra QTV (`admin.qtv@scholyx.edu.vn`, read-only):**
   - `POST /api/auth/login` HTTP **200**.
   - Menu QTV hiển thị đúng các mục được phép; mục **Khám Phá** đã được ẩn khỏi menu QTV.
   - Các API QTV trả HTTP **200** với dữ liệu PostgreSQL thật: `overview?days=30`, `deletion-requests`, `accounts`, `rbac`, `settings`, `audit`, `vip/plans`, `demo-transactions`, `transactions-detailed`, `reconciliation`, `subscriptions`, `report-full`.
   - Màn hình Cấu Hình xác nhận đã ẩn 2 tùy chọn **"Cho phép đăng ký tài khoản mới"** và **"Bật cờ bán gói PRE"**.

---

## F. Giới hạn & Rủi ro còn lại (Explicit Limitations)

1. **Lỗi pre-existing ngoài phạm vi QTV:** `SecurityAndConcurrencyAuditTest::testCmsPreBillingAndAdminEndpointsContract` (dòng 260, endpoint QTND `PUT /api/cms/lessons/{id}`) trả HTTP 500 trên môi trường test local; cần được xử lý ở task riêng thuộc phạm vi QTND/CMS.
2. **Các thao tác giữ nguyên BLOCKED có chủ đích:**
   - Sửa trực tiếp `AIService::updateAiConfig()`, `StudentBillingService.php`, `InvitationService::consumeLink()`.
   - Các thao tác tài chính/dữ liệu nhạy cảm không đảo ngược (cấp/thu hồi VIP thủ công, refund, điều chỉnh số dư, ghi nhận tài chính trực tiếp qua reconciliation).

---

## G. Kết luận

- **Trạng thái Git:** `haluongdev/Astrapadeia` nhánh `minhver3` đã cập nhật sạch lên commit `9ad38dc` (fast-forward từ `bd90f56`, không force push, không lẫn secret/artifact).
- **Trạng thái Production:** `https://astrapeidia.vercel.app/` đã triển khai bản mới thành công, kết nối PostgreSQL production bình thường, các màn hình và API QTV + phân quyền hiển thị menu hoạt động đúng.
- **Quyết định:** **GO WITH EXPLICIT LIMITATIONS**.
