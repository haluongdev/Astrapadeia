# TASK 24 — VIP & REVENUE TEST CONTRACT FIXES

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Scope:** **TEST ONLY** (`backend/tests/Integration/AdminQtvVipAndRevenueTest.php`)
- **Status:** `FIXED STATICALLY — RUNTIME NOT TESTED (ENVIRONMENT UNAVAILABLE)`

---

## 1. Root Cause of the 4 Mismatches

1. **F1 — `createPlan` Response Contract (line 75):**
   - `BillingAdminService::createPlan()` (`BillingAdminService.php` line 97) returns `array_merge($plan, ['ok' => true, 'plan' => $plan])`. There is no `'item'` wrapper; the plan ID is at `['body']['id']` and `['body']['plan']['id']`.
2. **F2 — `giao_dich` Table Columns (lines 100–115):**
   - Per `database/scholyx_database.sql` (lines 1012–1035), `giao_dich` requires `ma_giao_dich` (`NOT NULL UNIQUE`), `ma_tai_khoan`, `goi_id`, `so_tien_vnd` (`NOT NULL`), `trang_thai`, `la_demo`, `paid_at`, `created_at`. The test previously used non-existent `so_tien` and `ma_goi` (instead of `goi_id` / `so_tien_vnd`) and omitted `ma_giao_dich`. Also using `NOW() - interval '1 day'` ensures the `days=90` window always captures the paid fixture regardless of test execution date.
3. **F3 — `reporting()` Route & `revenueSummary()` Keys (lines 151–156):**
   - `GET /api/admin/management/vip/report` maps to `BillingAdminService::report()` (`['monthly', 'note']` only), whereas `GET /api/admin/management/vip/reports` maps to `BillingAdminService::reporting()` (`routes/api.php` line 134), which returns `summary` from `BillingAdminRepository::revenueSummary()` (`lines 377–390`).
   - `revenueSummary()` returns snake_case keys `paid_vnd` and `paid_count` (not `totalRevenue` / `paidCount`).
4. **F4 — Audit Action Cleanup (line 42):**
   - `BillingAdminService::updatePlanBenefits()` (`line 218`) and `BillingAdminRepository::planHistory()` (`line 62`) use `'PRE_PLAN_BENEFITS_UPDATE'`, not `'VIP_PLAN_BENEFITS_UPDATE'`.

---

## 2. Exact Changes in `backend/tests/Integration/AdminQtvVipAndRevenueTest.php`

- **Line 42 (`tearDown`):** Changed `'VIP_PLAN_BENEFITS_UPDATE'` to `'PRE_PLAN_BENEFITS_UPDATE'` (scoped to `$this->qtvUser['accountId']`).
- **Lines 74–79 (`testVipAuthorizationPlansHistoryAndSubscriptions`):** Verified `['body']['id']` and `['body']['plan']['id']` instead of `['body']['item']['id']`.
- **Lines 100–115 (`testTransactionsDetailReconciliationAndRevenueSummary`):** Updated both `INSERT INTO giao_dich` statements to use `(ma_giao_dich, ma_tai_khoan, goi_id, so_tien_vnd, trang_thai, la_demo, paid_at, created_at)` with unique `TEST_PAID_<suffix>` / `TEST_DEMO_<suffix>` codes and `NOW() - interval '1 day'`.
- **Lines 154–160 (`testTransactionsDetailReconciliationAndRevenueSummary`):** Switched `GET /api/admin/management/vip/report` to `GET /api/admin/management/vip/reports` and asserted `summary['paid_vnd'] >= 250000` and `summary['paid_count'] >= 1`.

---

## 3. Test Count & Regression Check

- **Test methods before:** 2 (`testVipAuthorizationPlansHistoryAndSubscriptions`, `testTransactionsDetailReconciliationAndRevenueSummary`).
- **Test methods after:** 2 (all assertions preserved and strengthened; no tests skipped or removed).
- **Runtime execution:** `NOT TESTED — ENVIRONMENT UNAVAILABLE` (`php`, `composer`, `backend/vendor/autoload.php`, and PostgreSQL are absent in the sandbox).

---

## 4. Scope Verification

- **Modified files:** Only `backend/tests/Integration/AdminQtvVipAndRevenueTest.php` (plus this report `docs/audit/admin-qtv-completion/36_TASK_24_VIP_REVENUE_TEST_FIX.md`).
- **Untouched:** All production source files, controllers, services, repositories, routes, frontend components, CSS, DB schema/migrations/seeds, and Git state.
