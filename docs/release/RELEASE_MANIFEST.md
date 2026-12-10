# SCHOLYX — DANH MỤC PHÁT HÀNH (`RELEASE_MANIFEST.md`)

- **Phiên bản bàn giao:** `2026-12-10`
- **Nhánh GitHub phát hành:** `https://github.com/haluongdev/Astrapadeia` (nhánh `Ngoc`)
- **Database phát hành sạch:** `scholyx_release_clean` (`PostgreSQL 18.7`)

---

## 1. Thành phần trong gói mã nguồn sạch (`Scholyx-Release-2026-12-10.zip` & nhánh `Ngoc`)

| Thư mục / Tệp gốc | Vai trò |
|---|---|
| `frontend/` | Mã nguồn React 19 + TypeScript + Vite 8 (`src/`, `public/`, `scripts/`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.env.example`) |
| `backend/` | Mã nguồn API Laravel 13 (`app/`, `bootstrap/app.php`, `bootstrap/providers.php`, `config/`, `database/`, `public/`, `routes/`, `tests/`, `artisan`, `composer.json`, `composer.lock`, `phpunit.xml`, `.env.example`, `.htaccess`, khung `storage/*/.gitkeep` & `bootstrap/cache/.gitkeep`) |
| `database/` | SQL schema chuẩn `scholyx_database.sql`, `migrations/` (`000`–`023`), `seeds/` (`017`, `020`) |
| `docs/` | [SCHOLYX_SYSTEM_DOCUMENTATION.md](../SCHOLYX_SYSTEM_DOCUMENTATION.md) và 10 tài liệu bàn giao trong `docs/release/` |
| `scripts/` | Script Windows (`check-environment.ps1`, `setup-laragon.ps1`, `setup-xampp.ps1`, `start-project.ps1`, `stop-project.ps1`, `test-project.ps1`) và `package-release.sh` |
| `tests/` | Bộ kiểm thử Playwright (`scholyx.spec.ts`, `gd3/*.ts`) |
| `.gitignore`, `.htaccess`, `README.md` | Quy tắc bỏ qua Git, bảo vệ web root Apache và trang giới thiệu |

*(Đã loại trừ khỏi gói ZIP và Git: `.git/`, `frontend/node_modules/`, `backend/vendor/`, `frontend/dist/`, `backend/.env`, `backend/bootstrap/cache/*.php`, logs, uploads tạm, `.phpunit.result.cache`.)*

---

## 2. Thành phần cơ sở dữ liệu phát hành (lưu ngoài repo)

| Hiện vật (`D:\360ExtremeBrowserDownload\_db_backups_20261210\`) | Mô tả & Tham chiếu xác thực |
|---|---|
| `release_sql_6b2/01_release_schema_ddl.sql` | DDL sạch (`50` bảng, `5` views, `14` sequences, `1` trigger) |
| `release_sql_6b2/02_release_rbac_and_settings_seed.sql` | `3` roles, `27` permissions, `35` role_permissions, `5` system_settings, `0` accounts |
| `release_sql_6b2/03_release_catalog_and_pricing_seed.sql` | Danh mục `7` môn, `49` câu hỏi, `9` đề, `5` bài luyện tập, `3` gói PRE |
| `release_sql_6b2/04a_release_curriculum_chapters_lessons_seed.sql` | `43` chủ đề & `169` bài giảng (`155` published, `14` draft) |
| `release_sql_6b2/04b_release_rag_docs_seed_HOLD.sql` | `14` tài liệu RAG giữ riêng (**chưa nạp**) |
| `release_sql_6b2/05_release_app_grants_pa_b.sql` | Cấp quyền tối thiểu **PA-B** cho `scholyx_user` |
| `release_sql_6b2/99_verify_release_readonly.sql` | Kiểm toán read-only toàn diện |
| `release_clean/scholyx_release_clean_20261210.dump` | Custom backup (`282,993` bytes, SHA-256: `5E2D30F52322CBA274111741D8F0F4175A3C45E8B2BF53F8F5582662216142E5`) |
| `release_clean/scholyx_release_clean_20261210.sql` | Plain SQL UTF-8 (`485,563` bytes, SHA-256: `ED4B35974081F1AD5F3D5AC0926F1F601E84144440E50B2E04F937D274EF38A6`) |
