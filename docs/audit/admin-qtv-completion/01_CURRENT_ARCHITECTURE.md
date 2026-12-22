# 01 — CURRENT ARCHITECTURE AUDIT (TASK 2)

## 1. Kiến trúc tổng thể hiện tại

Hệ thống vận hành theo mô hình **Modular Clean Architecture trên Laravel 13** kết hợp **React 19 SPA** và **PostgreSQL**:
- **Entry & Routing**: `backend/routes/api.php` định tuyến trực tiếp tới các facade controller trong `App\Http\Controllers\Api\*`, các controller này ủy quyền sang module controller trong `Scholyx\Modules\<Module>\Controllers\*`.
- **Module QTV liên quan trực tiếp**:
  1. `Scholyx\Modules\Admin`: `AdminController` → `AdminAccountService`, `InvitationService`, `RbacService` → `AdminAccountRepository`, `AccountLinkRepository`, `RbacRepository`.
  2. `Scholyx\Modules\System`: `SystemController` → `SystemService` → `SystemRepository` (phục vụ Overview, Audit Log/CSV, System Settings, Deletion Requests, và cả Notifications/Feedback dùng chung).
  3. `Scholyx\Modules\Billing`: `BillingAdminController` → `BillingAdminService` → `BillingAdminRepository` (tách biệt khỏi `StudentBillingController` và `PaymentWebhookService`).
  4. `Scholyx\Modules\AI`: `AIController` → `AIService` → `AIRepository` (cung cấp 3 endpoint QTV `GET/PUT /api/ai/config` và `POST /api/ai/config/test` dưới middleware `scholyx.permission:system.config`).
- **Database Access**: Dùng raw **PDO** thông qua `DatabaseConnection::getInstance()` và `UnitOfWork::withTransaction(...)` (kèm `pg_advisory_xact_lock` cho các thao tác nhạy cảm như khóa/mở khóa tài khoản, thay đổi RBAC, mời nhân sự).
- **Authentication & Authorization**:
  - Guard `auth:scholyx` (`ScholyxGuard`) đọc cookie `sx_session` (opaque token, tra SHA-256 trong bảng `sessions`).
  - Middleware route: `scholyx.permission:<perm>` (`ScholyxPermissionMiddleware`) và `scholyx.role:<role>` (`ScholyxRoleMiddleware`).
  - Lưu ý từ `AppServiceProvider::boot()`: `Gate::before` có QTV override (`if ($repo->hasRole($accountId, 'qtv')) return true;`), nhưng `ScholyxPermissionMiddleware` kiểm tra quyền tường minh trong `role_permissions` (không dùng Gate override).
- **Exception Handling (`backend/bootstrap/app.php`)**:
  - Mọi `AppError` (`BadRequestException` 400, `UnauthorizedException` 401, `ForbiddenException` 403, `NotFoundException` 404, `ConflictException` 409) được render ra JSON `{ error, code, details? }` kèm `X-Request-Id` và không trả stack trace cho client.

---

## 2. Điểm không thống nhất giữa tài liệu và source code thực tế

1. **`ARCHITECTURE.md` vs `docs/`**: `ARCHITECTURE.md` trỏ tới `./docs/LARAVEL_ARCHITECTURE.md`, nhưng file này **không tồn tại** trong `docs/`. Tài liệu kỹ thuật hiện hành duy nhất là `docs/SCHOLYX_SYSTEM_DOCUMENTATION.md`.
2. **PostgreSQL version & Tài liệu thiết kế lịch sử**: Tài liệu chuyên đề gốc nhắc tới `FilamentPHP v3`, `Next.js`, `29 bảng`, trong khi source thực tế là **Laravel 13 + React 19 SPA + PostgreSQL (51 bảng trong `database/scholyx_database.sql`)**.
3. **Frontend `SystemRealPanels.tsx` vs `SYSVipReal.tsx`**: `SystemRealPanels.tsx` có nhánh `view === 'config'` ghi *"Chưa triển khai lưu tham số vào backend"*, nhưng `SystemAdminModule.tsx` đã gắn tab `config` sang `SYSSettingsReal` (trong `SYSVipReal.tsx`), gọi thật tới `/api/admin/management/settings` và `/api/ai/config`.
4. **`BAN-GIAO.md` về môn Toán**: `BAN-GIAO.md` ghi chú chưa chạy migration đặt `la_mon_bat_buoc=false` cho `TOAN`; điều này thuộc phạm vi học tập/QTND, nằm ngoài phạm vi QTV.
