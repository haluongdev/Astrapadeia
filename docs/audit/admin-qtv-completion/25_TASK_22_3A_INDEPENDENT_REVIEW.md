# 25 — INDEPENDENT SECURITY & UI/UX REVIEW OF TASK 22.3 (READ-ONLY)

**Vai trò kiểm toán:** Independent Security & UI/UX Reviewer (Read-Only)  
**Đối tượng:** Task 21 (P0), Task 21.1–21.5, và Task 22.3 (QTV RBAC Backend + UI/UX)  
**Thời điểm:** 2026-12-22  

---

## 1. Executive Summary & Kết luận

- **Kết luận:** **`PASS WITH LIMITATIONS`**
- **Security Guards (Task 21 & 21.2):** **PASS (Static Review)** — Toàn bộ guards chống privilege escalation (`grant`, `revoke`, `setPermissions`), `RESERVED_ROLE_IDS` (11 tên), self-assignment, system roles, `QTV_CORE_PERMISSIONS` và bảo vệ QTV cuối cùng (`countActiveQtv() <= 1`) đều còn nguyên vẹn và không bị làm yếu.
- **API, Repository & Effective Permissions:** **PASS (Static Review)** — Query binding đầy đủ, không SQL injection, `adminApi.ts` chỉ mở rộng `rbacApi` theo hướng additive.
- **Frontend CSS Isolation & Light/Dark Support:** **PASS (Static Review)** — Cô lập hoàn toàn dưới `.qtv-rbac-root` và `html[data-theme="day"] .qtv-rbac-root`, không chạm `index.css` hay `ThemeToggle.tsx`.
- **Runtime Verification (PHPUnit, `tsc`, Browser, Contrast measurement, Concurrency):** **`NOT TESTED — ENVIRONMENT UNAVAILABLE`** (sandbox thiếu PHP, Composer, `backend/vendor`, `frontend/node_modules`, và PostgreSQL).

---

## 2. Preflight

- **Workspace:** `d:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Git:** Không có `.git`.
- **Môi trường:** Node `v24.22.0`, npm `11.19.1`; thiếu PHP, Composer, `backend/vendor/autoload.php`, `frontend/node_modules`, PostgreSQL. Không cài dependencies, không chạy migration/seed.

---

## 3. Security Guards Task 21 & Last Active QTV (Static Review)

1. **Reserved role IDs ([RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L27-L77)):**
   - Danh sách 11 tên (`student`, `qtnd`, `qtv`, `admin`, `giao_vien`, `hoc_sinh`, `superadmin`, `root`, `system`, `public`, `guest`) được giữ nguyên; `createRole()` chuẩn hóa `strtolower(trim($rawId))` và kiểm tra `ScholyxFormat::ROLE_ID` (`/^[a-z0-9_-]{2,40}$/`). `updateRole()` không cho đổi `id`.
2. **Permission containment (`setPermissions` dòng 181–195 & `changeAssignment` dòng 245–256):**
   - Non-QTV bị chặn sửa system role (`403`), chặn thêm/gỡ permission ngoài `effectivePermissions($actorId)` (`403`), và chặn cả `grant` lẫn `revoke` role `qtv` hoặc role có permission vượt quá `effectivePermissions($actorId)` (`403`).
3. **Self-assignment (dòng 224–226 & 242–244):**
   - Cấm tự `grant` thêm role (`403`); cấm tự `revoke` `qtv` (`400`).
4. **System roles & Last active QTV (dòng 106–138 & 267):**
   - `is_system` / `LOCKED_ROLES` được bảo vệ khỏi sửa/xóa; `countActiveQtv() <= 1` chạy trong `UnitOfWork::LOCK_ACCOUNT_STATE` (`pg_advisory_xact_lock`) + `FOR UPDATE` trên `accounts`.
   - *Lưu ý:* Concurrency thực tế đa tiến trình chưa được chạy runtime (`NOT TESTED`).

---

## 4. AdminController, Effective Permissions & Repository/Pagination

- **Controller ([AdminController.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Controllers/AdminController.php#L56-L59)):** Truyền `$req->query()` chỉ cho `rbacOverview()`, không ảnh hưởng Accounts, System Settings, Audit Log, QTND hay Học sinh.
- **Effective permissions ([RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L66-L82)):** Trả `roles` từ `accountRoles($accountId)` và `effectivePermissions`/`permissions` từ `effectivePermissions($accountId)` (`SELECT DISTINCT rp.permission_id ...`). Tài khoản không có role trả mảng rỗng; tài khoản nhiều role hợp nhất không trùng lặp.
- **Repository ([RbacRepository.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Repositories/RbacRepository.php#L20-L95)):** Dùng PDO positional binding `?` cho `q` và `roleFilter`, `LIMIT`/`OFFSET` kiểu `PDO::PARAM_INT`, `COUNT(*) OVER()::int` cho `assignmentsTotal`, `COUNT(DISTINCT account_id)` cho `assignedAccounts`. Không có SQL injection hay nhân bản dòng do JOIN.

---

## 5. Frontend RBAC UI/UX, Light/Dark Mode, Contrast & Responsive

- **CSS Isolation ([RBACAdminReal.css](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/components/RBACAdminReal.css)):** Toàn bộ rules scoped dưới `.qtv-rbac-root` và `html[data-theme="day"] .qtv-rbac-root`, khớp chính xác với `ThemeToggle.tsx` (`data-theme="day"` / `"night"`). Không có selector global.
- **Static Contrast Review:** Khai báo màu text `#0f172a`/`#334155`/`#475569` trên `#ffffff`/`#f8fafc` (Light) và `#f8fafc`/`#e2e8f0`/`#cbd5e1` trên `#0f172a`/`#1e293b` (Dark); checkbox `18×18px`; focus ring `2px solid`. **Chưa đo trên trình duyệt (`NOT TESTED`)**; không tuyên bố WCAG runtime PASS.
- **Responsive:** Có grid responsive cho summary/roles/permissions và `overflow-x-auto` cho bảng assignments. **Chưa chạy browser test 6 tổ hợp viewport/theme (`NOT TESTED`).**

---

## 6. Test Quality & Runtime Results

- [AdminQtvRbacTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvRbacTest.php) & [AdminQtvP0SecurityTest.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/tests/Integration/AdminQtvP0SecurityTest.php): Không test nào bị xóa/skip; đi qua HTTP Kernel thật và PostgreSQL thật; rollback/cleanup an toàn.
- **Runtime PHP Lint / PHPUnit / `tsc` / Build / Browser:** **`NOT TESTED — ENVIRONMENT UNAVAILABLE`**.

---

## 7. Scope Audit

- Chỉ sửa/thêm đúng 8 file thuộc phạm vi QTV RBAC (3 file backend RBAC, 3 file frontend RBAC, 1 file test RBAC, 1 báo cáo).
- Không chạm QTND, Học sinh, Accounts, System Settings, Audit Log, Auth/Session, AppContext, shared middleware, AI/RAG, Payment, `index.css`, `ThemeToggle`, hoặc database schema.

---

## 8. Findings (P0–P3)

*(Không phát hiện finding P0 hoặc P1 nào.)*

| ID | Mức độ | File & Dòng | Bằng chứng & Tác động | Khuyến nghị (chưa tự sửa) |
|---|---|---|---|---|
| **F-01** | **P2** | [RBACAdminReal.tsx](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/frontend/src/components/RBACAdminReal.tsx#L296-L340) | Bảng `assignments` chỉ dùng `overflow-x-auto` trên mobile (`< 768px`) thay vì card layout chuyên biệt như `AdminAccountsReal.tsx`, khiến người dùng mobile phải cuộn ngang để bấm nút `Chọn` / `Quyền hiệu lực`. | Có thể bổ sung mobile card view (`md:hidden`) ở vòng hoàn thiện UI/UX sau. |
| **F-02** | **P3** | [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L66-L82) | `effectivePermissions($accountId)` trả `200` với mảng rỗng khi UUID hợp lệ nhưng không tồn tại trong `accounts`, và không phân biệt tài khoản đang `locked`/`disabled`. | Giữ nguyên tương thích ngược; cân nhắc thêm field `accountStatus` nếu cần hiển thị rõ hơn. |
| **F-03** | **P3** | [RbacService.php](file:///d:/360ExtremeBrowserDownload/Astrapadeia-minhver3/Astrapadeia-minhver3/backend/app/Modules/Admin/Services/RbacService.php#L55-L58) | `overview()` đổi mặc định `limit` assignments từ `100` xuống `50` (khi không truyền `limit`). | Đã trả `assignmentsTotal` và pagination, an toàn; có thể đặt `defaultLimit => 100` nếu muốn giữ nguyên số dòng mặc định cũ. |

---

## 9. Những giới hạn chưa xác minh & Khuyến nghị tiếp theo

- Chưa chạy được `phpunit`, `php -l`, `tsc --noEmit`, `vite build`, kiểm thử concurrency đa luồng và kiểm thử trình duyệt thực tế do thiếu môi trường trong sandbox.
- Đề xuất tiếp theo: Chuyển sang **Task 22.4 (QTV System Settings)** khi bạn phê duyệt.
