# SCHOLYX — NHẬT KÝ THAY ĐỔI PHÁT HÀNH (`CHANGELOG.md`)

Tóm tắt các mốc thay đổi từ lịch sử Git trên nhánh phát triển `prompt7-du-lieu-ai` hợp nhất vào bản phát hành `2026-12-10`:

## `[2026-12-10]` — Chuẩn hóa Phát hành & Bàn giao (`release`)

### Added / Changed
- **Hồ sơ cấu hình & vận hành:**
  - Thêm `frontend/.env.example` khai báo `VITE_API_BASE_URL=http://localhost:4000`.
  - Cập nhật `scripts/windows/start-project.ps1` tự đọc `DB_PORT` từ `backend/.env` thay vì cố định kiểm tra cổng `5432`.
  - Cập nhật `.gitignore` để giữ cấu trúc thư mục rỗng của Laravel (`backend/storage/logs/.gitkeep`, `backend/storage/framework/{cache/data,sessions,views}/.gitkeep`, `backend/storage/uploads/.gitkeep`, `backend/bootstrap/cache/.gitkeep`) mà không theo dõi log/cache/uploads phát sinh.
- **Bộ tài liệu bàn giao chính thức (`docs/release/`):** Khởi tạo đầy đủ 10 tài liệu hướng dẫn cài đặt, DB, API, cấu hình, kiểm thử, dọn dẹp, manifest và các vấn đề đã biết.

### Removed (Cleanup)
- Gỡ khỏi workspace và không đưa vào ZIP/GitHub: `backend/storage/logs/laravel.log` (`20.4 MB`), `backend/storage/framework/testing/`, `backend/storage/uploads/private/`, `backend/.phpunit.result.cache`, `frontend/README.md` (`0` bytes), `frontend/metadata.json` (`Remix app` stub), và `release-manifest.json` cũ.

### Database Clean Build (ngoài repo)
- Dựng sạch `scholyx_release_clean_verify` và `scholyx_release_clean` (`50` bảng, `5` views, `14` sequences, `43` chủ đề, `169` bài giảng [`155 published`, `14 draft`], `49` câu hỏi, `9` đề thi, `0` tài khoản seed, `0` tài liệu RAG giữ riêng).
- Áp dụng ma trận quyền **PA-B** cho `scholyx_user` và sao lưu `.dump`/`.sql` kèm kiểm tra khôi phục trên `scholyx_release_restore_verify_20261210`.

---

## Các mốc kỹ thuật trước ngày phát hành (Git log `Scholyx`)

- `cddaf17` — `feat(frontend)`: hiển thị video, công thức từ `tep_dinh_kem` và nhãn trạng thái / `RichLessonContent` cho Trợ lý AI.
- `5c3b02c` — `feat(ai)`: bổ sung dữ liệu bài giảng lớp 12 (`023_grade12_curriculum_and_rag_content.sql`), truy hồi RAG kết hợp bài giảng, `citations[]`, chặn nội dung PRE theo vai trò/gói.
- `7864478`, `72d329a`, `d5dc247` — Gỡ bỏ hoàn toàn cụm `"GDPT 2018"` và `"2018"` khỏi toàn bộ giao diện và dữ liệu.
- `97f1e34`..`5563cd4` — Hoàn thiện Prompts 1–6: RBAC quản lý vai trò/quyền, kiểm tra quyền middleware `/admin/sys` và `vip.revenue`, hợp đồng webhook & hoàn tất đồng bộ Laravel 13.
- `2e8e967` — `chore`: gỡ `composer.phar` và `.phpunit.result.cache` khỏi Git tracking.
