# Nguồn SQL hoạt động & Thứ tự Bootstrap chuẩn

Thứ tự thực thi duy nhất do `scripts/bootstrap-database.php` điều phối trong một transaction (có `pg_advisory_xact_lock` và bảng `scholyx_bootstrap_history`):

1. **`database/scholyx_database.sql`** *(chỉ chạy khi schema `public` rỗng)*:
   - Nguồn chân lý duy nhất cho **SQL nền**: 50 bảng nền, 5 views, 68 indexes, RBAC (`roles`, `permissions`, `role_permissions`), dữ liệu danh mục nền (`017` + `019`, gồm đủ 7 môn học và chủ đề nền Tiếng Anh `ANH_GRAMMAR`, `ANH_READING` để đảm bảo toàn vẹn khóa ngoại cho `023`/`024`), và cấp quyền `018` cho `scholyx_user`.
   - Không còn nhúng tài khoản test hay lượt thi demo trong file này (đã tách ra bước 2).
2. **`database/seeds/020_seed_mock_exam_and_test_data.sql`** (`seed:020-demo`):
   - Dữ liệu demo/kiểm thử tách riêng (non-destructive, idempotent, không có lệnh `DELETE`): 10 tài khoản QTV/QTND/VIP/Free, 9 đề thi thử, 90 lượt thi mẫu (`31 Toán / 30 Lý / 29 Hóa`), sổ câu sai, hoạt động học tập và 12 câu hỏi luyện tập mở rộng (PHẦN 5).
   - **Tự động chạy trên DB mới rỗng** ở môi trường `local`/`development`/`testing` (trừ khi truyền `--no-demo-seed` hoặc `SCHOLYX_SEED_DEMO=0`).
   - **Không tự động chạy trên DB đã tồn tại** để bảo toàn dữ liệu hiện có (trừ khi chỉ định tường minh `--seed-demo` và chưa có trong ledger).
3. **`database/schema/023_ai_additive.sql`** (`sql:023-ai-additive`): bổ sung cột AI/RAG cho `tai_lieu_tri_thuc_doan`, `cau_hoi` và partial index `cau_hoi_ai_draft_idx`.
4. **`database/schema/023_rag_seed_insert_only.sql`** (`sql:023-rag-seed-insert-only`): seed insert-only (`ON CONFLICT DO NOTHING`) cho 7 tài liệu RAG nền `TL_RAG_*` và 7 đoạn chunk `ts_vector` từ bản `023_ai_service_integration.sql`.
5. **Curriculum lớp 12** (`sql:024-curriculum-insert-only`):
   - Trên **DB mới rỗng**: chạy `database/migrations/024_grade12_tai_lieu_content.sql` để nâng cấp đủ 43 chương, 169 bài giảng kèm video YouTube/công thức (bao gồm 5 bài trùng ID từ `017`) và 14 tài liệu RAG lớp 12.
   - Trên **DB đã tồn tại**: chạy `database/schema/024_curriculum_insert_only.sql` (`ON CONFLICT DO NOTHING`) để bảo toàn mọi chỉnh sửa CMS của QTND.
6. **Laravel migrations** (`backend/database/migrations/*.php`, tracking qua `laravel_migrations` và `scholyx_bootstrap_history`):
   - `2026_11_29_000001_adopt_scholyx_and_laravel_infrastructure`
   - `2026_12_08_000001_add_cms_assets` → `database/schema/cms_assets.sql`
   - `2026_12_08_000002_retain_cms_video_versions` → `database/schema/cms_video_versions.sql`
   - `2026_12_09_000001_reconcile_cms_schema`
   - `2026_12_15_000001_add_cms_lesson_revisions` → `database/schema/cms_lesson_revisions.sql`
   - `2026_12_16_000001_add_qtnd_domain_versions` (idempotent `ADD COLUMN IF NOT EXISTS`)
   - `2026_12_16_000002_add_rag_generation` → `database/schema/qtnd_rag_versions.sql` (idempotent)
7. **Hậu kiểm bắt buộc**:
   - `database/schema/verify_bootstrap.sql`: xác minh toàn bộ bảng CMS, cột, ràng buộc, indexes (`cms_lesson_open_draft`, `cau_hoi_ai_draft_idx`, GIN `ts_vector`) và trigger `qtnd_rag_invalidate`.
   - `database/schema/cms_signature.sql` đối chiếu `database/schema/cms_signature.json`.
   - Kiểm tra tương đương dữ liệu tối thiểu trên DB mới (có demo seed: 10 tài khoản, 7 môn, 43 chương, 169 bài giảng có video, 49 câu hỏi, 9 đề thi, 90 lượt thi, 4 sổ câu sai, 21 tài liệu RAG, 7 chunks; chế độ `--no-demo-seed`: `accounts = 0`, `bai_lam = 0`, đủ 7 môn, 43 chương, 169 bài giảng, 21 tài liệu RAG, 7 chunks).

## Kiểm thử thứ tự & tính nhất quán schema
- Windows: `powershell -ExecutionPolicy Bypass -File .\scripts\windows\verify-db-bootstrap.ps1`
- Linux/macOS: `bash scripts/test-f-bootstrap.sh`

Không tự chạy các file trong thư mục này bằng glob.
