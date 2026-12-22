# TASK 22.7 — QTV VIP/PRE MANAGEMENT BACKEND + UI/UX

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Scope:** QTV VIP/PRE Plans & Subscriptions (`/api/admin/management/vip/plans*`, `/api/admin/management/vip/subscriptions`)
- **Status:** `IMPLEMENTED (STATICALLY VERIFIED — RUNTIME NOT TESTED)`

## 1. Files Modified / Created
1. `backend/routes/api.php`
   - Added `GET /api/admin/management/vip/plans/{id}/history` and `GET /api/admin/management/vip/subscriptions` under `scholyx.permission:vip.plans`.
2. `backend/app/Http/Controllers/Api/BillingApiController.php` & `backend/app/Modules/Billing/Controllers/BillingAdminController.php`
   - Added `planHistory()` and `subscriptions()`.
3. `backend/app/Modules/Billing/Services/BillingAdminService.php`
   - Added `planHistory()` (UUID check + 404 if plan not found + audit log lookup) and `subscriptions()` (validates `status` in `active|expired|revoked|refunded`, search `q`, pagination).
4. `backend/app/Modules/Billing/Repositories/BillingAdminRepository.php`
   - Added `findPlanById()`, `planHistory()`, and `listSubscriptions()` (joining `dang_ky_pre`, `accounts`, `goi_pre`).
   - Updated `listPlans()` to return `code`, `plan_type`, `sort_order`.
5. `frontend/src/services/adminApi.ts`, `frontend/src/components/SYSVipReal.tsx`, `frontend/src/components/QtvSystemPanels.css`
   - Added plan history modal and paginated/searchable/filterable Subscriptions view.
   - Kept manual VIP grant/revoke/extend actions **BLOCKED** (not implemented).
6. `backend/tests/Integration/AdminQtvVipAndRevenueTest.php`
   - Added integration tests for 401/403/200 authorization, plan creation + `planHistory`, and `subscriptions` filter/pagination.

## 2. Verification Status
- **PHPUnit (`AdminQtvVipAndRevenueTest`):** `NOT TESTED — ENVIRONMENT UNAVAILABLE`.
- **Frontend build:** `NOT TESTED — ENVIRONMENT UNAVAILABLE`.
- **Scope check:** `StudentBillingService.php` and `PaymentWebhookService.php` were not modified.
