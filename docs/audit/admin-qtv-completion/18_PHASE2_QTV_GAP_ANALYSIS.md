# 18 — PHASE 2 ADMIN QTV GAP ANALYSIS & IMPLEMENTATION PLAN

**Trạng thái tài liệu:** `READ-ONLY AUDIT & PLAN` (Chưa sửa code Phase 2)  
**Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`  
**Thời điểm:** 2026-12-22  

---

## 1. Executive Summary

- **Phase 1 đã đóng:** RBAC privilege escalation (cả `grant`, `revoke`, `setPermissions`), reserved role names (`RESERVED_ROLE_IDS`), anonymized account guard (`AdminAccountService::manage`), và transaction fixture của `AdminQtvP0SecurityTest::testCannotRemoveLastActiveQtv`.
- **Trạng thái kiểm thử Phase 1:** `NOT TESTED` (sandbox không có `php`, `composer`, `backend/vendor` và PostgreSQL). Không ghi nhận runtime PASS.
- **Trọng tâm Phase 2:** Hoàn thiện các module nghiệp vụ QTV thuần túy (Dashboard, Accounts, RBAC UX/Pagination, System Settings, Audit Log, Deletion Requests, VIP/PRE, Revenue Reports) theo từng task nhỏ, độc lập, **tuyệt đối không chạm vào code của tác nhân khác hay shared files** nếu chưa có phê duyệt riêng.
- **Đề xuất task triển khai đầu tiên:** **Task 22.1 — QTV Dashboard (`SystemController` / `SystemService` / `SystemRepository`)** (rủi ro thấp, additive JSON fields, không đụng shared code).

---

## 2. Workspace & Môi trường

- **Workspace thực tế:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Git:** Không có `.git` (bản giải nén ZIP). Không tự khởi tạo Git.
- **Môi trường:** Node.js `v24.22.0`, npm `11.19.1`; chưa có `php`, `composer`, `backend/vendor/autoload.php`, `frontend/node_modules`, `.env`, hoặc PostgreSQL trong sandbox.

---

## 3. Phase 1 Status

| Hạng mục Phase 1 | Trạng thái | Bằng chứng |
|---|---|---|
| RBAC Privilege Escalation (`grant`, `revoke`, `setPermissions`) | Đã sửa (Static PASS) | [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L181-L257) |
| Reserved Role Names (`RESERVED_ROLE_IDS`) | Đã sửa (Static PASS) | [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L27-L77) |
| Anonymized Account Guard (`lock`/`unlock`/`disable`/`force-logout`) | Đã sửa (Static PASS) | [AdminAccountService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/AdminAccountService.php#L95-L97) |
| P1/P2 Test Suite & Transaction Fixture Fix | Đã sửa (Static PASS) | [AdminQtvP0SecurityTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvP0SecurityTest.php#L152-L263) |
| Thực thi PHPUnit (`AdminQtvP0SecurityTest` & Regression) | **`NOT TESTED`** | Thiếu PHP/Composer/PostgreSQL trong sandbox |

---

## 4. Inventory 9 Nhóm Chức Năng QTV

| # | Nhóm chức năng | Frontend | API Endpoint & Method | Controller → Service → Repository | Bảng/Cột DB chính | Permission Middleware | Test hiện có | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| 1 | **Dashboard & Thống kê** | `SystemRealPanels.tsx` (`overview`) | `GET /api/admin/sys/overview` | `SystemApiController::overview` → `SystemController` → `SystemService` → `SystemRepository` | `accounts`, `roles`, `account_roles`, `sessions`, `deletion_requests`, `hoat_dong_hoc_tap` | `auth:scholyx`, `scholyx.role:qtv` | `RBACTest` (chỉ check keys) | **PARTIAL** |
| 2 | **Quản lý tài khoản** | `AdminAccountsReal.tsx` | `GET /api/admin/accounts`, `POST /api/admin/accounts/{id}/{action}`, `POST /api/admin/accounts/{id}/reset-link`, `POST /api/admin/internal-invite` | `AdminApiController` → `AdminController` → `AdminAccountService` / `InvitationService` → `AdminAccountRepository` / `AccountLinkRepository` | `accounts`, `account_roles`, `sessions`, `admin_account_links`, `audit_logs` | `auth:scholyx`, `scholyx.permission:admin.accounts` | `RBACTest`, `SecurityAndConcurrencyAuditTest`, `ValidationApiContractTest`, `AdminQtvP0SecurityTest` | **PARTIAL** |
| 3 | **RBAC & Phân quyền** | `RBACAdminReal.tsx` | `GET /api/admin/rbac`, `GET .../accounts/{id}/effective`, `POST/PATCH/DELETE .../roles*`, `PUT .../permissions`, `POST .../role`, `POST .../assign` | `AdminApiController` → `AdminController` → `RbacService` → `RbacRepository` | `roles`, `permissions`, `role_permissions`, `account_roles`, `sessions`, `audit_logs` | `auth:scholyx`, `scholyx.permission:rbac.manage` | `AIRagAndAdminVipContractTest`, `SecurityAndConcurrencyAuditTest`, `ValidationApiContractTest`, `AdminQtvP0SecurityTest` | **PARTIAL** (còn thiếu search/pagination assignments) |
| 4 | **System Settings** | `SYSSettingsReal` (`SYSVipReal.tsx`) | `GET /api/admin/management/settings`, `PUT /api/admin/management/settings/{key}`; `GET/PUT /api/ai/config`, `POST /api/ai/config/test` | `SystemApiController` → `SystemController` → `SystemService` → `SystemRepository`; `AIApiController` → `AIController` → `AIService` | `system_settings`, `audit_logs` | `auth:scholyx`, `scholyx.permission:system.config` | `AIRagAndAdminVipContractTest` (chỉ test `GET /api/ai/config`) | **PARTIAL** (`AIService` là shared/cấm sửa trực tiếp nếu chưa duyệt) |
| 5 | **Audit Log** | `SystemRealPanels.tsx` (`audit`), `AdminAccountsReal.tsx` | `GET /api/admin/audit`, `GET /api/admin/sys/audit`, `GET /api/admin/sys/audit.csv` | `AdminApiController::recentAudit` / `SystemApiController::audit*` → `AdminAccountService` / `SystemService` → `AdminAccountRepository` / `SystemRepository` | `audit_logs`, `accounts` | `system.audit` (`/admin/audit`), `scholyx.role:qtv` (`/admin/sys/audit*`) | `AIRagAndAdminVipContractTest`, `ResponseCompatibilityTest`, `SecurityAndConcurrencyAuditTest`, `ValidationApiContractTest` | **PARTIAL** |
| 6 | **Deletion Requests** | `SystemRealPanels.tsx` (`DeletionRequests`) | `GET /api/admin/sys/deletion-requests`, `POST /api/admin/management/deletion-requests/{id}/review` | `SystemApiController` → `SystemController` → `SystemService` → `SystemRepository` | `deletion_requests`, `accounts`, `audit_logs` | `scholyx.role:qtv` (list), `system.deletions` (review) | Chưa có test riêng | **PARTIAL** (`done` **BLOCKED**) |
| 7 | **VIP/PRE Plans** | `SYSVipReal.tsx` | `GET /vip/overview`, `GET/POST /vip/plans`, `PATCH /vip/plans/{id}`, `PUT /vip/plans/{id}/benefits` | `BillingApiController` → `BillingAdminController` → `BillingAdminService` → `BillingAdminRepository` | `goi_pre`, `audit_logs` (thiếu `dang_ky_pre` & plan history) | `auth:scholyx`, `scholyx.permission:vip.plans` | `AIRagAndAdminVipContractTest` (chỉ test `GET /plans`) | **PARTIAL** (Subscriptions & History **MISSING**) |
| 8 | **VIP Transactions** | `SYSVipReal.tsx` | `GET /vip/transactions`, `GET /vip/transactions-detailed`, `GET /vip/reconciliation`, `POST /vip/transactions/reconcile`, `GET /vip/demo-transactions` | `BillingApiController` → `BillingAdminController` → `BillingAdminService` → `BillingAdminRepository` | `giao_dich`, `accounts`, `goi_pre`, `audit_logs` | `auth:scholyx`, `scholyx.permission:vip.transactions` | `AIRagAndAdminVipContractTest` (chỉ test `GET`) | **PARTIAL** (Ghi/Refund/Điều chỉnh **BLOCKED**) |
| 9 | **Revenue Reports** | `SYSVipReal.tsx` | `GET /vip/report`, `GET /vip/report-full`, `GET /vip/reports` | `BillingApiController` → `BillingAdminController` → `BillingAdminService` → `BillingAdminRepository` | `giao_dich`, `dang_ky_pre`, `accounts`, `account_roles` | `auth:scholyx`, `scholyx.permission:vip.transactions` | `AIRagAndAdminVipContractTest` (chỉ test `GET`) | **PARTIAL** |

---

## 5. API / Frontend / Backend Mapping & Contract Notes

- Contract giữa `frontend/src/services/adminApi.ts` và `backend/routes/api.php` hiện tại **khớp hoàn toàn** về URL, HTTP verb và cấu trúc response tối thiểu (`items`, `total`, `page`, `limit`, `ok`, `daily`, `monthly`, `conversion`).
- **Nguyên tắc Phase 2:** Mọi cải tiến API hiện có chỉ được **mở rộng additive** (thêm field tùy chọn, thêm query param tùy chọn có giá trị mặc định giữ nguyên hành vi cũ) hoặc **thêm endpoint mới** (như `/vip/subscriptions`, `/vip/plans/{id}/history`, `/vip/transactions/{id}`), tuyệt đối không làm gãy contract frontend hiện tại.
- Lưu ý trong [SystemRealPanels.tsx](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/components/SystemRealPanels.tsx#L23-L27): Nhánh `view==='config'` vẫn còn text cũ *"Chưa triển khai lưu tham số vào backend"*, dù `SystemAdminModule.tsx` đang mount `SYSSettingsReal`. Có thể giữ nguyên frontend hoặc chỉ cập nhật nếu được phép ở task tích hợp.

---

## 6. Phân loại Gap (P0 – P3, không lặp lại Phase 1 đã đóng)

### P0 — Security / Dữ liệu nhạy cảm
1. **[Xác nhận — Shared/Blocked]** `AIService::updateAiConfig()` ([AIService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/AI/Services/AIService.php#L1545-L1566)):
   - Lưu `ai_api_key` dưới dạng plaintext trong `system_settings` và **không ghi `AuditLogRepository`** khi QTV cập nhật `ai_provider`, `ai_model`, `ai_api_key`.
   - *Ràng buộc phạm vi:* `AIService.php` thuộc module `AI` dùng chung. **Đánh dấu BLOCKED — cần phê duyệt riêng mới được sửa `AIService.php`.**

### P1 — Chức năng QTV quan trọng chưa đầy đủ / chưa đúng
1. **[Xác nhận]** **Dashboard thiếu bộ lọc thời gian, doanh thu/PRE & timezone** ([SystemRepository.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/System/Repositories/SystemRepository.php#L22-L69)):
   - `overview()` không nhận `days`/`start`/`end`, không có thống kê giao dịch/doanh thu/PRE conversion, không có chuỗi theo ngày/tháng, dùng `date_trunc('day', now())` theo timezone DB thay vì `Asia/Ho_Chi_Minh`, và `catch (\Throwable)` (dòng 55) nuốt lỗi `hoat_dong_hoc_tap`.
2. **[Xác nhận]** **Accounts thiếu `lock_reason`, `last_login_at`, `anonymized_at` & sort allowlist** ([AdminAccountRepository.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Repositories/AdminAccountRepository.php#L25-L37)):
   - `listAccounts()` không SELECT 3 cột trạng thái quan trọng của tài khoản và chưa hỗ trợ `sort`/`dir` theo allowlist.
3. **[Xác nhận]** **Deletion Requests thiếu `handled_by`, `reason`, filter & pagination** ([SystemRepository.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/System/Repositories/SystemRepository.php#L165-L191)):
   - `listDeletionRequests()` thiếu filter `status`/`q`, thiếu pagination, thiếu cột `reason`, `handled_by`.
   - `updateDeletionRequestStatus()` (dòng 187–190) **không cập nhật cột `handled_by`** dù schema `deletion_requests` có cột `handled_by uuid REFERENCES accounts(id)`.
4. **[Xác nhận]** **`GET /vip/reconciliation` ghi Audit Log trên HTTP GET** ([BillingAdminService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Billing/Services/BillingAdminService.php#L280-L297)):
   - Mỗi lần mở màn hình VIP/PRE, frontend gọi `GET /vip/reconciliation` và backend ghi `VIP_TRANSACTION_RECONCILE_CHECK` vào `audit_logs`. Chỉ nên ghi audit ở `POST /vip/transactions/reconcile`.
5. **[Xác nhận]** **Revenue Reports thiếu tổng hợp `pending` / `failed` / `cancelled` / `refunded`** ([BillingAdminService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Billing/Services/BillingAdminService.php#L303-L319)):
   - `reporting()` mới trả `daily`, `monthly` (chỉ `paid`/`thanh_cong`) và `conversion`, thiếu summary số tiền/số lượng `pending`, `failed`, `cancelled`, `refunded`.
6. **[Xác nhận — Shared/Blocked]** **`vip_sales_enabled` chưa được enforce khi học sinh mua gói** ([SystemService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/System/Services/SystemService.php#L119)):
   - QTV lưu được `vip_sales_enabled`, nhưng `StudentBillingService` không đọc cờ này. Vì `StudentBillingService.php` thuộc tác nhân Học sinh, **đánh dấu BLOCKED — cần phê duyệt riêng**.
7. **[Xác nhận — Shared/Blocked]** **`InvitationService::consumeLink` hardcode `strlen($password) < 8`** ([InvitationService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/InvitationService.php#L113)):
   - Không đọc `minimum_password_length` từ `system_settings`. Tuy nhiên `InvitationService` thuộc danh sách hạn chế chạm vào luồng đặt lại mật khẩu; cần xác nhận có được phép sửa trong Phase 2 hay giữ nguyên.

### P2 — Thiếu tính năng quản trị, lọc, tìm kiếm
1. **[Chưa có]** **VIP Subscriptions (`dang_ky_pre`) & Lịch sử thay đổi gói (`goi_pre`)**: Chưa có API `GET /api/admin/management/vip/subscriptions` và `GET /api/admin/management/vip/plans/{id}/history`.
2. **[Chưa có]** **Transaction Detail & Pagination**: Chưa có `GET /api/admin/management/vip/transactions/{id}`; `transactionsDetailed` đang `LIMIT 500` không có `page`/`limit`/`total`.
3. **[Xác nhận]** **Audit Log**:
   - `AdminAccountRepository::recentAudit()` (dòng 69–85) không join `accounts` để trả `actor_email`.
   - `SystemRepository::listAudit()` (dòng 78–82) chưa tìm `actor` theo UUID `CAST(l.actor_id AS text)` và chưa hỗ trợ filter `result`.
4. **[Xác nhận]** **RBAC Assignments Pagination/Search**: `RbacRepository::overview()` (dòng 45–49) giới hạn cứng `LIMIT 100` assignments, chưa có endpoint/filter tìm kiếm assignment khi số tài khoản lớn.
5. **[Xác nhận]** **System Settings**: `SystemService::APPLIED_SETTINGS` (dòng 23–27) chưa liệt kê `ai_enabled` (dù `AIRepository` đã đọc `ai_enabled`), làm response `applied` trả `false` khi bật/tắt `ai_enabled`.

### P3 — Cải tiến chất lượng / UX contract
1. Bổ sung PHPUnit coverage cho toàn bộ các module QTV (Dashboard, Accounts, System Settings, Audit Log, Deletion Requests, VIP/PRE, Revenue Reports).
2. `BillingAdminRepository::listPlans()` bổ sung trả `loai_goi`, `thu_tu`, `gioi_han` để đồng bộ đầy đủ cột bảng `goi_pre`.

---

## 7. Shared Dependency Risks (Đánh dấu BLOCKED nếu chưa phê duyệt)

| Shared File / Module | Lý do liên quan tới QTV | Tác nhân bị ảnh hưởng | Phương án an toàn đề xuất | Trạng thái |
|---|---|---|---|---|
| `backend/app/Modules/AI/Services/AIService.php` | `updateAiConfig()` lưu `ai_api_key` plaintext và thiếu `AuditLogRepository::record()` | AI/RAG, Học sinh (chat), QTND (generate) | Chỉ sửa 1 hàm `updateAiConfig()` + `resolveLlmConfig()` (fallback plaintext cũ), không chạm chat/RAG | **BLOCKED (Chờ duyệt)** |
| `backend/app/Modules/Billing/Services/StudentBillingService.php` | Enforce cờ `vip_sales_enabled` từ `system_settings` | Học sinh mua gói PRE | Thêm check `vip_sales_enabled` trong `createTransaction()`/`createDemo()` nếu được duyệt | **BLOCKED (Chờ duyệt)** |
| `backend/app/Modules/Admin/Services/InvitationService.php` | Đọc `minimum_password_length` khi `consumeLink()` | Nhân sự nội bộ/reset link | Chỉ sửa dòng check min length nếu được duyệt | **BLOCKED (Chờ duyệt)** |
| `backend/app/Modules/System/*` (Notifications & Feedback) | `SystemController`/`SystemService`/`SystemRepository` chứa cả `listNotifications`, `listFeedback`, `createFeedback`, `replyFeedback` | Học sinh, QTND | **Tuyệt đối không sửa** các method Notifications & Feedback trong `System*` | **PROTECTED** |

---

## 8. Business Decisions Required (Vẫn giữ BLOCKED)

Theo mục G của Task 22, các nghiệp vụ sau **tiếp tục BLOCKED** cho đến khi có phê duyệt nghiệp vụ riêng:
- Hoàn tất xóa/ẩn danh tài khoản (`deletion_requests.status = 'done'`).
- Cấp hoặc thu hồi VIP/PRE thủ công.
- Hoàn tiền (manual refund).
- Đối soát giao dịch thanh toán có ghi dữ liệu.
- Điều chỉnh giao dịch tài chính.

---

## 9. Task Implementation Roadmap (Đề xuất thứ tự triển khai)

| Thứ tự | Task | Phạm vi | File dự kiến sửa | Acceptance Criteria | Test cần có |
|---|---|---|---|---|---|
| **1** | **Task 22.1 — QTV Dashboard** | `SystemController::overview`, `SystemService::overview`, `SystemRepository::overview` | `SystemController.php`, `SystemService.php`, `SystemRepository.php` | Hỗ trợ `days` (7–365)/`start`/`end`; timezone `Asia/Ho_Chi_Minh`; trả thêm `revenue`, `conversion`, `dailyActivity`, `dailyRevenue`; không nuốt exception; giữ nguyên keys cũ | `AdminQtvDashboardTest.php` |
| **2** | **Task 22.2 — QTV Accounts** | `AdminAccountService::list`, `AdminAccountRepository::listAccounts`, `recentAudit` | `AdminAccountService.php`, `AdminAccountRepository.php` | Trả thêm `lock_reason`, `last_login_at`, `anonymized_at`; sort allowlist (`created_at`, `full_name`, `email`, `status`, `last_login_at`); invalid sort trả `400`; `recentAudit` có `actor_email` | `AdminQtvAccountsTest.php` |
| **3** | **Task 22.3 — QTV RBAC (Read/Search)** | `RbacRepository::overview` / search assignments | `AdminController.php`, `RbacService.php`, `RbacRepository.php` | Hỗ trợ lọc assignments theo `q`/role mà không phá `overview()` | Bổ sung vào `AdminQtvP0SecurityTest.php` |
| **4** | **Task 22.4 — QTV System Settings** | `SystemService::APPLIED_SETTINGS` & validation | `SystemService.php` | `ai_enabled` trả `applied: true`; test validation tất cả settings keys (`400` khi sai kiểu/miền giá trị); ghi audit log đầy đủ | `AdminQtvSystemSettingsTest.php` |
| **5** | **Task 22.5 — QTV Audit Log** | `SystemService::audit`, `SystemRepository::listAudit*` | `SystemService.php`, `SystemRepository.php` | Lọc `actor` hỗ trợ cả UUID `actor_id` & email/tên; hỗ trợ lọc `result` tùy chọn; giữ nguyên CSV BOM & CSV injection guard | `AdminQtvAuditLogTest.php` |
| **6** | **Task 22.6 — QTV Deletion Requests** | `SystemController`, `SystemService`, `SystemRepository` | `SystemController.php`, `SystemService.php`, `SystemRepository.php` | Filter `status`/`q` + pagination; trả `reason`, `handled_by`, `handled_by_email`; ghi `handled_by` khi `reviewDeletion`; `done` giữ bị chặn `400` | `AdminQtvDeletionRequestsTest.php` |
| **7** | **Task 22.7 — QTV VIP/PRE Management** | Plans, Subscriptions, Plan History | `api.php` (nhánh `/admin/management/vip`), `BillingApiController.php`, `BillingAdminController.php`, `BillingAdminService.php`, `BillingAdminRepository.php` | Thêm `GET /vip/plans/{id}/history`, `GET /vip/subscriptions` (filter/pagination), trả thêm `loai_goi`/`thu_tu`; không cấp/thu hồi VIP thủ công | `AdminQtvVipTest.php` |
| **8** | **Task 22.8 — QTV Transactions & Revenue** | Transaction detail, pagination, reconciliation GET/POST, revenue summary | `api.php` (nhánh `/admin/management/vip`), `BillingApiController.php`, `BillingAdminController.php`, `BillingAdminService.php`, `BillingAdminRepository.php` | Thêm `GET /vip/transactions/{id}`; pagination cho `transactionsDetailed`; bỏ audit ở `GET /reconciliation`; `reporting()` có summary `paid`/`pending`/`failed`/`cancelled`/`refunded` (không cộng demo/pending/refund vào paid) | `AdminQtvRevenueTest.php` |
| **9** | **Task 22.9 — API Integration & Regression** | Toàn bộ QTV endpoints & regression | Bộ test `backend/tests/Integration/` & `Feature/` | Chạy toàn bộ suite QTV + RBAC + QTND/Student regression trên PostgreSQL fixture | Full PHPUnit Suite |

> [!IMPORTANT]
> **Điều kiện dừng:** Nếu trong quá trình triển khai bất kỳ task nào phát hiện cần sửa `AIService.php`, `StudentBillingService.php`, `InvitationService.php`, `ScholyxGuard`, `ScholyxPermissionMiddleware`, `ScholyxRoleMiddleware` hoặc bảng dùng chung, phải **dừng ngay và báo cáo** để xin phê duyệt.

---

## 10. Test Strategy

- **Kiểm thử tĩnh (trong sandbox hiện tại nếu chưa có PHP):** Kiểm tra chặt chẽ SQL prepared statements, type hints, API contracts, authorization middleware và không chạm ngoài phạm vi.
- **Kiểm thử thực thi (trên môi trường có PHP >= 8.4.1 + Composer + PostgreSQL fixture):**
  - Chạy `php -l` toàn bộ file PHP sửa/thêm mới.
  - Chạy từng bộ test theo task (`AdminQtvDashboardTest`, `AdminQtvAccountsTest`, ..., `AdminQtvP0SecurityTest`).
  - Mỗi test kiểm tra: QTV `200`/`201`, Student `403`, QTND `403`, chưa đăng nhập `401`, invalid input `400`, ID không tồn tại `404`, DB state + audit log thực tế.
  - Chạy regression toàn suite (`RBACTest`, `SecurityAndConcurrencyAuditTest`, `AIRagAndAdminVipContractTest`, `QtndDomainTest`, ...).

---

## 11. Những điều chưa thể xác minh

- Chưa thể chạy `phpunit`, `php -l`, `artisan route:list`, hoặc truy vấn PostgreSQL thực tế trong sandbox hiện tại do thiếu PHP, Composer (`backend/vendor`) và PostgreSQL fixture.
- Chưa xác minh được hiệu năng thực tế của các câu query tổng hợp trên tập dữ liệu lớn.
