# TASK 27 — WINDOWS DEV ENVIRONMENT PREFLIGHT & SETUP PLAN

- **Workspace:** `D:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Input Report:** `docs/audit/admin-qtv-completion/39_TASK_26_FINAL_RUNTIME_ACCEPTANCE.md`
- **Conclusion:** **`READY FOR INSTALLATION APPROVAL`**

---

## 1. Windows Environment (Stage A)
- **OS:** `Microsoft Windows NT 10.0.26300.0` (Windows 11, 64-bit)
- **PowerShell:** `5.1.26100.9818`
- **Current Privilege:** `IsAdmin: False` (Standard user; sandboxed command execution)
- **Package Managers:** `winget` (`C:\Users\Admin\AppData\Local\Microsoft\WindowsApps\winget.exe`); `choco`: NOT FOUND; `scoop`: NOT FOUND
- **Disk Space:** `Get-CimInstance` / `Get-PSDrive` free-space counters returned `0` / CIM access denied inside the sandbox; actual disk free space on `C:` and `D:` should be confirmed directly by the user (`~600–800 MB` total needed for `vendor`, `node_modules`, and test DB).

## 2. PHP & Composer Inventory (Stage B)
- **PHP in PATH:** NOT FOUND
- **PHP Found on Disk:** `D:\360ExtremeBrowserDownload\PHP8.4\PHP8.4\php.exe`
  - **Version:** `PHP 8.4.28 (cli) (built: Nov 18 2026 00:57:45) (NTS Visual C++ 2022 x64)`
  - **Loaded Extensions (`php -m`):** `bcmath`, `bz2`, `calendar`, `Core`, `ctype`, `curl`, `date`, `dom`, `exif`, `fileinfo`, `filter`, `hash`, `iconv`, `json`, `libxml`, `mbstring`, `mysqlnd`, `odbc`, `openssl`, `pcre`, `PDO`, `pdo_pgsql`, `pgsql`, `Phar`, `random`, `readline`, `Reflection`, `session`, `SimpleXML`, `SPL`, `standard`, `tokenizer`, `xml`, `xmlreader`, `xmlwriter`, `zip`, `zlib`
- **Composer in PATH:** NOT FOUND
- **Composer Found on Disk:** `D:\360ExtremeBrowserDownload\Astrapadeia-Final\Astrapadeia-Final\composer.phar` (and sibling copies)
  - **Version:** `Composer version 2.11.3 2026-11-24 10:14:18`

## 3. PostgreSQL Inventory (Stage C)
- **Installation Directory:** `C:\Program Files\PostgreSQL\18`
- **Version (`psql --version`):** `psql (PostgreSQL) 18.7`
- **Binaries Verified:** `psql.exe`, `pg_ctl.exe`, `pg_dump.exe` all present in `C:\Program Files\PostgreSQL\18\bin\`
- **Service Status & Databases:** `Get-Service` returned `Cannot open Service Control Manager` inside sandbox; no `.env` exists in `Astrapadeia-minhver3`, and no connection to `scholyx` or Production DB was attempted.

## 4. Node.js & npm Inventory (Stage D)
- **Node.js:** `v24.22.0` (`D:\node.exe`)
- **npm:** `11.19.1` (`D:\npm.ps1`)
- **Lockfiles:** `frontend/package.json` and `frontend/package-lock.json` exist (`True`); `frontend/node_modules` is missing (`False`).

## 5. Project Compatibility Requirements
- **Backend (`backend/composer.json` & `composer.lock`):**
  - `php`: `^8.3` -> **Satisfied** by PHP `8.4.28`
  - Required extensions: `ext-json`, `ext-mbstring`, `ext-pdo`, `ext-pdo_pgsql` -> **All enabled** in PHP `8.4.28`
  - Framework: `laravel/framework: ^13.17`, `phpunit/phpunit: ^11.5 || ^12.5`
  - Lockfile: `backend/composer.lock` present
- **Frontend (`frontend/package.json` & `package-lock.json`):**
  - `react`: `^19.0.1`, `vite`: `^8.3.0`, `typescript`: `^7.0.2`, `@playwright/test`: `^1.64.1`
  - Scripts: `lint` (`tsc --noEmit`), `build` (`vite build`), `dev` (`vite --port=3000 --host=0.0.0.0`)

## 6. Estimated Disk Space Required
- **PHP 8.4.28 & PostgreSQL 18.7:** `0 MB` additional (already installed on disk)
- **Backend `vendor/` (`composer install`):** ~80–120 MB
- **Composer cache:** ~50–100 MB (can stay in isolated `COMPOSER_CACHE_DIR` or `%LOCALAPPDATA%\Composer`)
- **Frontend `node_modules/` (`npm ci`):** ~250–350 MB
- **Playwright Chromium (if needed for Stage D):** ~150–250 MB (or use existing browser)
- **PostgreSQL test DB `astrapeidia_qtv_test`:** ~20–50 MB
- **Total additional space:** ~550–870 MB

## 7. Proposed Isolated Installation Plan (Stage F)

| Thành phần | Hiện trạng | Phiên bản yêu cầu | Đề xuất |
|---|---|---|---|
| PHP CLI | Có sẵn ngoài PATH (`D:\360ExtremeBrowserDownload\PHP8.4\PHP8.4\php.exe`, v8.4.28) | `^8.3` | Dùng trực tiếp đường dẫn tuyệt đối (không sửa Windows PATH) |
| PHP extensions | Đã bật `json`, `mbstring`, `PDO`, `pdo_pgsql`, `pgsql`, `openssl`, `curl`, `xml`, `zip` | `ext-json`, `ext-mbstring`, `ext-pdo`, `ext-pdo_pgsql` | Không cần cài thêm |
| Composer | Có sẵn `composer.phar` v2.11.3 ở thư mục anh em; chưa có trong PATH | Composer 2.x | Chạy qua `php composer.phar` hoặc tải bản chính thức vào `.tools\composer.phar` (không sửa PATH) |
| PostgreSQL | Đã cài `PostgreSQL 18.7` (`C:\Program Files\PostgreSQL\18\bin\psql.exe`) | PostgreSQL 17+ | Dùng instance PostgreSQL 18 hiện có (nếu service chưa chạy, người dùng bật service với quyền Admin) |
| Test database | Chưa xác minh / chưa tạo `astrapeidia_qtv_test` | DB test độc lập (không trùng `scholyx` / Production) | Tạo DB `astrapeidia_qtv_test` + role test riêng + nạp `database/scholyx_database.sql` sau khi người dùng phê duyệt |
| Node.js | Có sẵn trong PATH (`D:\node.exe`, `v24.22.0`) | Node 20+/22+ | Giữ nguyên |
| npm | Có sẵn trong PATH (`D:\npm.ps1`, `11.19.1`) | npm 10+ | Giữ nguyên |
| Backend vendor | Chưa có (`backend/vendor/autoload.php` = False) | Theo `backend/composer.lock` | Chạy `composer install --no-interaction --prefer-dist` từ lockfile (cần mạng / `BypassSandbox` nếu composer tải gói) |
| Frontend node_modules | Chưa có (`frontend/node_modules` = False) | Theo `frontend/package-lock.json` | Chạy `npm ci` trong `frontend/` từ lockfile |
| Browser automation | `@playwright/test` `^1.64.1` đã khai báo trong `package.json` | Playwright / Browser subagent | Cài qua `npm ci`, kiểm tra Chromium hoặc mở server local để kiểm thử 6 tổ hợp + WCAG |

- **Rollback:**
  - `backend/vendor/` và `frontend/node_modules/` chỉ nằm trong thư mục dự án, xóa trực tiếp là sạch hoàn toàn.
  - `astrapeidia_qtv_test` là database tách biệt hoàn toàn với `scholyx`, có thể `DROP DATABASE astrapeidia_qtv_test;` mà không ảnh hưởng dữ liệu khác.

## 8. Database Isolation Plan
1. Tuyệt đối **không** dùng database `scholyx` hay bất kỳ DB Production nào.
2. Tạo database test độc lập `astrapeidia_qtv_test` trên PostgreSQL 18 local (`127.0.0.1:5432`) với user riêng (ví dụ `qtv_test_runner`) hoặc cấu hình `DB_DATABASE=astrapeidia_qtv_test` trong `backend/.env.testing` / `backend/.env` cục bộ.
3. Nạp schema chuẩn từ `database/scholyx_database.sql` vào `astrapeidia_qtv_test` (chỉ sau khi người dùng phê duyệt).
4. Sao lưu trước khi test nếu cần bằng `pg_dump -Fc -d astrapeidia_qtv_test -f astrapeidia_qtv_test_baseline.dump`.

## 9. Estimated Installation Steps (After Approval)
1. Xác minh service PostgreSQL 18 đang chạy trên `127.0.0.1:5432` (cần Admin nếu service đang stopped).
2. Tạo database `astrapeidia_qtv_test` và nạp `database/scholyx_database.sql`.
3. Tạo file cấu hình test cục bộ (`backend/.env` hoặc `phpunit.xml` override cục bộ — không commit) trỏ `DB_DATABASE=astrapeidia_qtv_test`.
4. Chạy `composer install` trong `backend/` (dùng `D:\360ExtremeBrowserDownload\PHP8.4\PHP8.4\php.exe`).
5. Chạy `npm ci` trong `frontend/`.
6. Chạy lại toàn bộ Task 26 (PHP lint, 8 QTV PHPUnit suites, 3 regression suites, `tsc --noEmit`, `vite build`, Browser UI/UX & WCAG).

## 10. Risks & Rollback
- **Rủi ro ghi nhầm DB:** Giảm thiểu bằng cách kiểm tra `DB_DATABASE=astrapeidia_qtv_test` trước khi chạy PHPUnit.
- **Rủi ro xung đột PATH hệ thống:** Giảm thiểu bằng cách gọi trực tiếp `D:\360ExtremeBrowserDownload\PHP8.4\PHP8.4\php.exe` và không sửa Windows Environment Variables.

## 11. Components Requiring Administrator
- Chỉ **bật/kiểm tra Windows Service PostgreSQL 18** (nếu service chưa chạy) mới cần quyền Administrator. Các bước `composer install`, `npm ci`, `php -l`, `phpunit`, `tsc`, `vite build` đều chạy được với quyền user thường.

## 12. Exact Commands to Run After User Approval
```powershell
# 1. Backend dependencies (trong backend/)
D:\360ExtremeBrowserDownload\PHP8.4\PHP8.4\php.exe D:\360ExtremeBrowserDownload\Astrapadeia-Final\Astrapadeia-Final\composer.phar install --no-interaction --prefer-dist

# 2. Frontend dependencies (trong frontend/)
npm ci

# 3. Tạo DB test độc lập & nạp schema (sau khi xác minh PostgreSQL 18 đang chạy)
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -c "CREATE DATABASE astrapeidia_qtv_test;"
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -d astrapeidia_qtv_test -f database\scholyx_database.sql
```
