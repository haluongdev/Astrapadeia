# TASK 22.6 — QTV DELETION REQUESTS BACKEND + UI/UX

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Scope:** QTV Deletion Requests only (`GET /api/admin/sys/deletion-requests`, `POST /api/admin/management/deletion-requests/{id}/review`)
- **Status:** `IMPLEMENTED (STATICALLY VERIFIED — RUNTIME NOT TESTED)`

## 1. Files Modified / Created
1. `backend/app/Modules/System/Controllers/SystemController.php`
   - Updated `deletionRequests()` to pass `$req->query()` to `SystemService::deletionRequests()`.
2. `backend/app/Modules/System/Services/SystemService.php`
   - Updated `deletionRequests()` to validate `status` (`new|in_review|done|rejected`), `q`, ISO `start`/`end` (`start <= end`), and pagination (`page`, `limit` default 20 max 100).
   - Updated `reviewDeletion()` to pass `$actorId` to `updateDeletionRequestStatus()`, keeping `done` strictly blocked (`400`) and requiring `reason` >= 5 characters.
3. `backend/app/Modules/System/Repositories/SystemRepository.php`
   - Updated `listDeletionRequests()` with filtering, pagination, `reason`, `handled_by`, `handled_by_email` (LEFT JOIN `accounts h ON h.id = d.handled_by`), and `summary` counts (`total`, `new`, `in_review`, `done`, `rejected`).
   - Updated `updateDeletionRequestStatus()` to persist `handled_by = :actor`.
4. `frontend/src/services/adminApi.ts`
   - Added `DeletionRequestQuery` and updated `systemDashboardApi.deletionRequests()`.
5. `frontend/src/components/SystemRealPanels.tsx` & `frontend/src/components/QtvSystemPanels.css`
   - Added summary KPI cards, status/search filters, pagination, and review modal allowing only `in_review` and `rejected` (with `done` explicitly disabled/blocked notice).
6. `backend/tests/Integration/AdminQtvDeletionRequestsTest.php`
   - Added integration tests for 401/403/200 authorization, filter/summary/pagination, blocking `done` (400), short reason validation (400), `new -> in_review -> rejected` workflow persisting `handled_by` + `DATA_DELETION_REVIEW` audit log, and rejecting re-review of finished requests (400).

## 2. Irreversible Action Guard (BLOCKED)
- Status `done` (actual personal data deletion or anonymization) remains **BLOCKED** at both backend (`SystemService::reviewDeletion()`) and frontend UI.

## 3. Verification Status
- **PHPUnit (`AdminQtvDeletionRequestsTest`):** `NOT TESTED — ENVIRONMENT UNAVAILABLE`.
- **Frontend build:** `NOT TESTED — ENVIRONMENT UNAVAILABLE`.
