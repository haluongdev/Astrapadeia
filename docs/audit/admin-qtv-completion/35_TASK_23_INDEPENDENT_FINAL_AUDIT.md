# TASK 23 — INDEPENDENT FINAL SECURITY, SCOPE & REGRESSION AUDIT (READ-ONLY)

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Audit Scope:** Task 22.3C – Task 22.9 and `34_FINAL_ADMIN_QTV_HANDOVER.md`
- **Audit Mode:** **READ-ONLY** (no source code, test, config, CSS, or DB changes made)
- **Conclusion:** **`PASS WITH LIMITATIONS`** (Scope and production QTV security/business logic verified statically; 1 P1 test-fixture/assertion mismatch found in `AdminQtvVipAndRevenueTest.php`; runtime execution `NOT TESTED — ENVIRONMENT UNAVAILABLE` due to missing PHP, Composer, `vendor/`, `node_modules/`, and PostgreSQL in sandbox)

---

## 1. Executive Summary

- **Scope Integrity:** All modifications in Task 22.3C–22.9 are strictly confined to QTV Admin controllers, services, repositories, QTV frontend components/CSS, QTV routes (`/api/admin/*`), QTV PHPUnit integration tests, and audit documentation (`docs/audit/admin-qtv-completion/`). No QTND, Student, Teacher, AI/RAG, Matrix/Exam, Auth/Session, AppContext, shared RBAC middleware, `PaymentWebhookService`, `StudentBillingService`, `AIService`, `InvitationService`, `Notifications/Feedback`, global CSS (`index.css`, `ThemeToggle.tsx`), or DB schema/migrations/seeds were modified.
- **Security & RBAC:** Task 21 & Task 22.3 security guards (`RESERVED_ROLE_IDS`, permission containment on grant/revoke and `setPermissions()`, self-assignment block, system role protection, `QTV_CORE_PERMISSIONS`, `countActiveQtv() <= 1`, anonymized account guard) remain intact. All QTV endpoints require `auth:scholyx`, `scholyx.role:qtv`, and granular `scholyx.permission:*` middleware.
- **Key Audit Finding (P1):** Static audit of `backend/tests/Integration/AdminQtvVipAndRevenueTest.php` against `BillingAdminService.php` and `BillingAdminRepository.php` identified 3 mismatches in that test file (using `['item']['id']` instead of `['id']`/`['plan']['id']`, inserting into non-existent `giao_dich` columns `ma_goi`/`so_tien` instead of `goi_id`/`so_tien_vnd`, and asserting `totalRevenue`/`paidCount` instead of `paid_vnd`/`paid_count`). Because Task 23 is READ-ONLY, this was **not** edited and is reported below for remediation before running PHPUnit.
- **Runtime Verification:** `NOT TESTED — ENVIRONMENT UNAVAILABLE` (`php`, `composer`, `backend/vendor/autoload.php`, `frontend/node_modules`, `.git`, and PostgreSQL are absent in the sandbox).

---

## 2. File Inventory & Scope Classification (Task 22.3C–22.9)

| File | Classification | Scope & Impact Assessment |
|---|---|---|
| `backend/routes/api.php` | Shared router (QTV routes only modified) | Lines 115–138: added `GET /plans/{id}/history`, `GET /subscriptions`, `GET /transactions/{id}`, `POST /transactions/reconcile` under `/api/admin/management/vip` (`auth:scholyx`, `scholyx.role:qtv`, `scholyx.permission:vip.plans` / `vip.transactions`). Student `/api/pre/*` (lines 142–150) and `/api/payments/webhooks/{provider}` (line 153) untouched. |
| `backend/app/Http/Controllers/Api/BillingApiController.php` | Shared controller (QTV methods only modified) | Added `planHistory`, `subscriptions`, `transactionDetail`, `reconcileAction` delegating solely to `BillingAdminController`. All 7 student methods (`studentPlans`, `myTransactions`, `createTransaction`, `simulateTransaction`, `createDemo`, `completeDemo`, `demoEntitlement`) untouched. |
| `backend/app/Modules/Billing/Controllers/BillingAdminController.php` | QTV-only | Added `planHistory`, `subscriptions`, `transactionDetail`, `reconcileAction`; `reconciliation()` passes `recordAudit = false` on GET and `true` on POST. |
| `backend/app/Modules/Billing/Services/BillingAdminService.php` | QTV-only | Added `planHistory()`, `subscriptions()`, `transactionDetail()`, pagination on `transactionsDetailed()`, `bool $recordAudit = false` on `reconciliation()`, `summary` on `reporting()`. |
| `backend/app/Modules/Billing/Repositories/BillingAdminRepository.php` | QTV-only | Added `findPlanById()`, `planHistory()`, `listSubscriptions()`, `findTransactionDetail()`, `revenueSummary()`; updated `listPlans()`, `transactionsDetailed()` (pagination + `NOT t.la_demo`), `revenueByPeriod()` (`AT TIME ZONE 'Asia/Ho_Chi_Minh'`). |
| `backend/app/Modules/System/Controllers/SystemController.php` | Shared controller (QTV method only modified) | Updated `deletionRequests()` to pass `$req->query()`. `listNotifications`, `markNotificationRead`, `listFeedback`, `createFeedback`, `replyFeedback` (lines 84–136) untouched. |
| `backend/app/Modules/System/Services/SystemService.php` | Shared service (QTV methods only modified) | Updated `APPLIED_SETTINGS` (`ai_enabled`), `SETTING_META`, `listSettings()`, `parseAuditFilter()` (`result`), `deletionRequests()`, `reviewDeletion()` (`$actorId`, `done` still blocked). Notifications/Feedback methods untouched. |
| `backend/app/Modules/System/Repositories/SystemRepository.php` | Shared repository (QTV methods only modified) | Updated `listAudit()`, `listAuditForCsv()`, `listDeletionRequests()`, `updateDeletionRequestStatus()`; added `listSettingsHistory()`. Notifications/Feedback methods untouched. |
| `frontend/src/services/adminApi.ts` | QTV-only API client | Additive types & methods (`AuditFilter`, `DeletionRequestQuery`, `systemDashboardApi`, `systemSettingsApi`, `vipManagementApi`). |
| `frontend/src/components/SystemRealPanels.tsx` | QTV-only | Dashboard, Audit Log, Deletion Requests panels using real APIs. |
| `frontend/src/components/SYSVipReal.tsx` | QTV-only | System Settings, VIP/PRE Plans & Subscriptions, Transactions & Revenue panels using real APIs. |
| `frontend/src/components/QtvSystemPanels.css` | QTV-only | Scoped under `.qtv-sys-root` and `html[data-theme="day"] .qtv-sys-root`. |
| `backend/tests/Integration/AdminQtvSystemSettingsTest.php`, `AdminQtvAuditLogTest.php`, `AdminQtvDeletionRequestsTest.php`, `AdminQtvVipAndRevenueTest.php` | QTV-only tests | New PHPUnit integration tests (not yet executed). |
| `docs/audit/admin-qtv-completion/27_*.md` – `34_*.md` | QTV documentation | Task 22.3C–22.9 & Final Handover reports. |

---

## 3. Billing & API Audit (`BillingApiController`, `BillingAdminController`, `BillingAdminService`, `BillingAdminRepository`, `api.php`)

1. **Route & Actor Separation:**
   - Every QTV VIP/Billing route in `backend/routes/api.php` (lines 115–138) sits inside `Route::prefix('admin')->middleware(['auth:scholyx', 'scholyx.role:qtv'])` AND requires `scholyx.permission:vip.plans` (lines 116–124) or `scholyx.permission:vip.transactions` (lines 126–136).
   - Student billing routes (`/api/pre/*`, lines 142–150) use `scholyx.role:student` and delegate to `StudentBillingController`.
   - Webhook route (`/api/payments/webhooks/{provider}`, line 153) delegates to `PaymentWebhookApiController`.
2. **Impact on QTND / Student / Payment Flows:**
   - **None.** `StudentBillingService.php` and `PaymentWebhookService.php` were not modified. No QTV endpoint writes to `dang_ky_pre` or `giao_dich` (manual VIP grant/revoke/extend, refunds, and financial adjustments remain unimplemented/blocked).
3. **Audit Log Behavior on Reconciliation:**
   - `GET /api/admin/management/vip/reconciliation` calls `BillingAdminController::reconciliation()` -> `reconciliation(null, false)` (read-only, **no** audit log written).
   - `POST /api/admin/management/vip/transactions/reconcile` calls `BillingAdminController::reconcileAction()` -> `reconciliation($actorId, true)` (writes `VIP_TRANSACTION_RECONCILE_CHECK`).
4. **Transaction & Revenue Queries:**
   - All SQL queries in `BillingAdminRepository.php` use PDO prepared statements with bound parameters (no string interpolation of user input; `revenueByPeriod()` whitelists `$format` to `'YYYY-MM-DD'` or `'YYYY-MM'`).
   - `transactionsDetailed()` and `revenueSummary()` filter `NOT t.la_demo` and `t.ma_tham_chieu_client IS NULL`.

---

## 4. Security Audit

- **Authentication & RBAC (401/403):** All QTV routes enforce `auth:scholyx` (401 when unauthenticated) + `scholyx.role:qtv` (403 for student/qtnd) + granular `scholyx.permission:*`.
- **Privilege Escalation & Last Active QTV Guards (`RbacService.php`):**
  - `LOCKED_ROLES = ['student', 'qtnd', 'qtv']`, `RESERVED_ROLE_IDS` (11 reserved IDs), `QTV_CORE_PERMISSIONS = ['rbac.manage', 'admin.accounts', 'system.config']`, permission containment on `setPermissions()` and `changeAssignment()` (grant & revoke), self-assignment block, and `countActiveQtv() <= 1` protection remain intact.
- **IDOR & Input Validation:**
  - UUID validation via `ScholyxFormat::matches($id, ScholyxFormat::UUID)` on `planHistory()`, `transactionDetail()`, `reviewDeletion()`.
  - Pagination bounded via `Guards::parsePagination()` (`maxLimit` 100).
  - ISO date validation and `start <= end` checks on `overview()`, `parseAuditFilter()`, `deletionRequests()`.
- **Sensitive Data & Formula Injection:**
  - `ai_api_key` is filtered out in `SystemService::listSettings()`.
  - `SystemService::auditCsv()` prefixes values starting with `=`, `+`, `-`, `@` with `'` and `SystemController::auditCsv()` prepends UTF-8 BOM.
- **Blocked Irreversible / Financial Actions:**
  - `deletion_requests` status `done` returns HTTP 400 in `SystemService::reviewDeletion()` and is disabled in `SystemRealPanels.tsx`.
  - Manual VIP grant/revoke/extend, manual refunds, and financial adjustments remain absent/blocked.

---

## 5. QTV Functional Status Matrix

| Module | Production Code (Backend + UI) | PHPUnit Tests Written | Runtime Execution | Blocked / External Dependencies |
|---|---|---|---|---|
| Dashboard (`overview`) | Implemented (static evidence) | Yes (`AdminQtvDashboardTest.php`) | `NOT TESTED` | None |
| Accounts | Implemented (static evidence) | Yes (`AdminQtvAccountsTest.php`) | `NOT TESTED` | Anonymized ops guarded |
| RBAC | Implemented (static evidence) | Yes (`AdminQtvRbacTest.php`, `AdminQtvP0SecurityTest.php`) | `NOT TESTED` | None |
| System Settings | Implemented (static evidence) | Yes (`AdminQtvSystemSettingsTest.php`) | `NOT TESTED` | `AIService` (`ai_api_key` plaintext), `StudentBillingService` (`vip_sales_enabled`), `InvitationService` (`minimum_password_length`) remain **BLOCKED** |
| Audit Log | Implemented (static evidence) | Yes (`AdminQtvAuditLogTest.php`) | `NOT TESTED` | None |
| Deletion Requests | Implemented (static evidence) | Yes (`AdminQtvDeletionRequestsTest.php`) | `NOT TESTED` | `done` (delete/anonymize) **BLOCKED** |
| VIP/PRE Plans & Subscriptions | Implemented (static evidence) | Yes (`AdminQtvVipAndRevenueTest.php` — has P1 test bug) | `NOT TESTED` | Manual VIP grant/revoke/extend **BLOCKED** |
| Transactions & Reconciliation | Implemented (static evidence) | Yes (`AdminQtvVipAndRevenueTest.php` — has P1 test bug) | `NOT TESTED` | Provider sync/refunds **BLOCKED** |
| Revenue Reports | Implemented (static evidence) | Yes (`AdminQtvVipAndRevenueTest.php` — has P1 test bug) | `NOT TESTED` | None |

---

## 6. UI/UX Audit

- **CSS Isolation:** `QtvSystemPanels.css` is strictly scoped to `.qtv-sys-root` and `html[data-theme="day"] .qtv-sys-root` (matching `ThemeToggle.tsx` / `index.css` `data-theme="day" | "night"`). Global `index.css` and `ThemeToggle.tsx` were not modified.
- **Loading / Empty / Error / 403 / Mobile:** Handled in `SystemRealPanels.tsx` and `SYSVipReal.tsx` with desktop tables, mobile cards, and confirmation modals.
- **Runtime / Visual Contrast Check:** **`NOT TESTED — ENVIRONMENT UNAVAILABLE`** (`frontend/node_modules` and local rendered app absent; WCAG AA contrast and responsive rendering were not measured at runtime).

---

## 7. Regression Risk to Protected Actors

- **QTND / Student / Teacher / AI-RAG / Matrix-Exam / Auth-Session / Payment Webhooks:** **LOW / NO DIRECT REGRESSION RISK** from static inspection because none of their services, middleware, routes, or shared frontend contexts were modified.
- **Shared Controller/Service (`SystemController`/`SystemService`/`SystemRepository`, `BillingApiController`):** Only QTV-specific methods were modified or added; `Notifications`, `Feedback`, and `StudentBillingController` delegations remain untouched.

---

## 8. Environment & Unexecuted Checks

Verified directly in workspace:
- `PHP`: **NOT FOUND**
- `Composer`: **NOT FOUND**
- `backend/vendor/autoload.php`: **False**
- `backend/phpunit.xml`: **True**
- `Node.js`: **v24.22.0**, `npm`: **11.19.1**
- `frontend/node_modules`: **False**
- `frontend/tsconfig.json` & `frontend/package.json`: **True**
- `.git`: **False**
- PostgreSQL test DB: **Unavailable in sandbox**

### Recommended Verification Sequence on Target Dev/CI Environment
1. `Get-ChildItem -Recurse backend/app,backend/routes,backend/tests -Filter *.php | ForEach-Object { php -l $_.FullName }`
2. `cd backend && php vendor/bin/phpunit tests/Integration/AdminQtvP0SecurityTest.php tests/Integration/AdminQtvDashboardTest.php tests/Integration/AdminQtvAccountsTest.php tests/Integration/AdminQtvRbacTest.php tests/Integration/AdminQtvSystemSettingsTest.php tests/Integration/AdminQtvAuditLogTest.php tests/Integration/AdminQtvDeletionRequestsTest.php tests/Integration/AdminQtvVipAndRevenueTest.php`
3. `cd backend && php vendor/bin/phpunit tests/Integration/RBACTest.php tests/Integration/SecurityAndConcurrencyAuditTest.php`
4. `cd frontend && npx tsc --noEmit`
5. `cd frontend && npm run build`
6. Browser smoke test on `/admin` (QTV login, all QTV tabs, Light `day` / Dark `night` toggle, desktop `1280x800`, tablet `768x1024`, mobile `390x844`).

---

## 9. Findings (P0 / P1 / P2 / P3)

- **P0 (Critical):** None found in QTV scope.
- **P1 (Test Failure on Execution):**
  - `backend/tests/Integration/AdminQtvVipAndRevenueTest.php` (lines 63, 90, 97, 136–137):
    1. Line 63 reads `$createRes['body']['item']['id']`, whereas `BillingAdminService::createPlan()` (line 97) returns `['id' => ..., 'ok' => true, 'plan' => [...]]` (no `'item'` wrapper).
    2. Lines 90 & 97 insert into `giao_dich (ma_tai_khoan, ma_goi, so_tien, ...)`, whereas `BillingAdminRepository.php` uses `goi_id` and `so_tien_vnd`.
    3. Lines 136–137 assert `totalRevenue` and `paidCount` on `summary`, whereas `BillingAdminRepository::revenueSummary()` (lines 377–390) returns `paid_vnd` and `paid_count`.
    4. Line 39 cleans up `'VIP_PLAN_BENEFITS_UPDATE'` instead of `'PRE_PLAN_BENEFITS_UPDATE'` (`BillingAdminService.php` line 218).
  - **Impact:** `AdminQtvVipAndRevenueTest` will fail when executed against PostgreSQL unless corrected.
  - **Recommended Fix:** Update those 4 lines in `AdminQtvVipAndRevenueTest.php` to match the actual `BillingAdminService`/`BillingAdminRepository` contract and `giao_dich` schema.
- **P2 (Blocked Shared Dependencies — Expected):**
  - `AIService::updateAiConfig()` (`backend/app/Modules/AI/Services/AIService.php`), `StudentBillingService.php`, and `InvitationService.php` remain unmodified per QTV-only scope rules (`BLOCKED` pending separate approval).
- **P3:** None.

---

## 10. Next Steps Recommendation

1. Approve a minimal test-only fix for the P1 contract mismatches in `backend/tests/Integration/AdminQtvVipAndRevenueTest.php`.
2. Run the 6-step verification sequence above in a dev/CI environment with PHP 8.x, Composer dependencies, Node dependencies, and a test PostgreSQL 17 database.
3. Separately review whether to approve follow-up tasks for the 3 blocked shared services (`AIService`, `StudentBillingService`, `InvitationService`).
