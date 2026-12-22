# TASK 22.4 — QTV SYSTEM SETTINGS BACKEND + UI/UX

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Scope:** QTV System Settings only (`GET /api/admin/management/settings`, `PUT /api/admin/management/settings/{key}`)
- **Status:** `IMPLEMENTED (STATICALLY VERIFIED — RUNTIME NOT TESTED)`

## 1. Files Modified / Created
1. `backend/app/Modules/System/Services/SystemService.php`
   - Added `'ai_enabled'` to `APPLIED_SETTINGS` alongside `'registration_enabled'`, `'minimum_password_length'`, and `'session_idle_minutes'`.
   - Added `SETTING_META` (`group`, `description`, `defaultValue`) for all 5 editable settings keys.
   - Updated `listSettings()` to keep filtering out `ai_api_key` and return enriched `items` + recent `history` (`SYSTEM_SETTING_UPDATE` audit logs).
   - Preserved strict validation in `updateSetting()` (`registration_enabled`, `ai_enabled`, `vip_sales_enabled` boolean; `minimum_password_length` int 8–128; `session_idle_minutes` int 5–240) and transactional `AuditLogRepository::record()` (`SYSTEM_SETTING_UPDATE`).
2. `backend/app/Modules/System/Repositories/SystemRepository.php`
   - Added `listSettingsHistory(int $limit = 30)` querying `audit_logs` joined with `accounts` for `action = 'SYSTEM_SETTING_UPDATE'`.
3. `frontend/src/services/adminApi.ts`
   - Updated `systemSettingsApi.list()` response type with `group`, `description`, `defaultValue`, `applied`, and `history`.
4. `frontend/src/components/SYSVipReal.tsx` (`SYSSettingsReal`) & `frontend/src/components/QtvSystemPanels.css`
   - Added search/filter bar, clear `Áp dụng trên server` vs `Chưa áp dụng runtime` badges, confirmation modal before saving changes, settings change history panel, and Light/Dark Mode contrast styles scoped under `.qtv-sys-root` / `html[data-theme="day"] .qtv-sys-root`.
5. `backend/tests/Integration/AdminQtvSystemSettingsTest.php`
   - Added integration tests for 401/403/200 authorization, `ai_api_key` redaction, validation boundaries (400), and `SYSTEM_SETTING_UPDATE` audit persistence.

## 2. Protected Shared Gaps (BLOCKED — Not Modified)
- `AIService::updateAiConfig()` (`backend/app/Modules/AI/Services/AIService.php`) still writes `ai_api_key` in plaintext and does not emit an audit log.
- `StudentBillingService.php` (`backend/app/Modules/Billing/Services/StudentBillingService.php`) does not enforce `vip_sales_enabled` yet.
- `InvitationService::consumeLink()` (`backend/app/Modules/Auth/Services/InvitationService.php`) still enforces hardcoded min length `8` instead of `minimum_password_length`.

## 3. Verification Status
- **PHPUnit (`AdminQtvSystemSettingsTest`):** `NOT TESTED — ENVIRONMENT UNAVAILABLE` (`php`, `composer`, `backend/vendor/autoload.php`, PostgreSQL absent in sandbox).
- **Frontend build (`tsc` / `vite build`):** `NOT TESTED — ENVIRONMENT UNAVAILABLE` (`frontend/node_modules` absent in sandbox).
- **Scope check:** Notifications/Feedback methods in `SystemController`/`SystemService`/`SystemRepository`, shared auth/middleware, and global CSS (`index.css`, `ThemeToggle.tsx`) were not modified.
