# SCHOLYX / ASTRAPEIDIA — TÀI LIỆU BÀN GIAO TỔNG THỂ (`HANDOVER.md`)

- **Ngày phát hành bàn giao:** `2026-12-10`
- **Tên kỹ thuật / Hệ thống:** Scholyx (giao diện thương hiệu **Astrapeidia — Ôn luyện & Thi thử THPT**)
- **Kho lưu trữ GitHub:** `https://github.com/haluongdev/Astrapadeia` (nhánh `Ngoc`)
- **Database phát hành sạch:** `scholyx_release_clean` (PostgreSQL `18.7`, encoding `UTF8`)

---

## 1. Phạm vi bàn giao

Gói bàn giao bao gồm toàn bộ mã nguồn sạch (React 19 + TypeScript + Vite 8 Frontend; PHP 8.4 + Laravel 13.44.1 Backend), kịch bản cài đặt/kiểm thử Windows, bộ tài liệu kỹ thuật hệ thống và bộ SQL dựng cơ sở dữ liệu phát hành sạch:

1. `frontend/` — Ứng dụng React SPA (`30` màn hình qua `screenRegistry.ts`, KaTeX Markdown, hệ thống 7 môn THPT lớp 12, AI Assistant, Luyện tập & Thi thử).
2. `backend/` — API Laravel 13 chuẩn hóa (`17` module nghiệp vụ dưới `app/Modules/`, `app/Shared/`, xác thực cookie opaque `sx_session`, RBAC 3 vai trò `student` / `qtnd` / `qtv` với `27` quyền).
3. `database/` — `scholyx_database.sql`, `migrations/` (`000`–`023`), `seeds/` (`017`, `020`).
4. `scripts/windows/` & `scripts/package-release.sh` — Bộ script kiểm tra môi trường, cấu hình XAMPP/Laragon, khởi động, dừng và kiểm thử.
5. `tests/` & `backend/tests/` — Bộ test Playwright và PHPUnit (`151` test PHPUnit; `26` test + `2` static audit Frontend).
6. `docs/SCHOLYX_SYSTEM_DOCUMENTATION.md` & `docs/release/*` — Bộ tài liệu kiến trúc, cơ sở dữ liệu, cài đặt, cấu hình, API và kiểm thử.

---

## 2. Những thay đổi chính đã hoàn thiện trước bàn giao

- **Chuẩn hóa thương hiệu & nội dung hiển thị:** Gỡ hoàn toàn chuỗi `"GDPT 2018"` và `"2018"` khỏi sản phẩm và dữ liệu nguồn; cập nhật tiêu đề ôn thi Tốt nghiệp THPT nhất quán.
- **Tích hợp AI Assistant & Dữ liệu Lớp 12 (`023`):**
  - Bổ sung dữ liệu chương trình lớp 12 (`43` chủ đề, `169` bài giảng kèm `tep_dinh_kem` chứa `embedUrl` YouTube và công thức).
  - Nâng cấp `/api/ai/chat`, `/api/ai/status` với truy hồi RAG từ `bai_giang` + `tai_lieu_tri_thuc`, trả về `citations[]`, chặn rò rỉ nội dung PRE theo phân quyền, hiển thị `RichLessonContent` và nhãn trạng thái kết nối AI.
- **Phân tách & làm sạch Cơ sở dữ liệu Phát hành (`Checkpoint 6A – 6B.2`):**
  - Dựng và xác minh thành công `scholyx_release_clean` (`50` bảng, `5` views, `14` sequences, `0` tài khoản/giao dịch thử nghiệm, `0` câu hỏi/bài tự luận/Ngữ văn).
  - Loại `14` tài liệu tri thức RAG chưa xác minh bản quyền ra khỏi DB sạch (`04b_release_rag_docs_seed_HOLD.sql`).
  - Chuyển `14` bài giảng ngắn (`< 200` ký tự) sang `trang_thai = 'draft'`; giữ `155` bài `published`.
  - Áp dụng ma trận quyền tối thiểu **PA-B** cho `scholyx_user` (không `SUPERUSER`, không `CREATEDB`, không `CREATE` trên `public`, không `UPDATE` sequence).
- **Dọn dẹp mã nguồn & chuẩn hóa đóng gói:** Loại bỏ file log lớn (`20.4 MB`), file upload thử nghiệm, cache PHPUnit, stub cũ (`frontend/README.md`, `frontend/metadata.json`, `release-manifest.json`), bổ sung `frontend/.env.example`, giữ an toàn `.env` cục bộ ngoài Git và ZIP.

---

## 3. Hướng dẫn đọc tài liệu theo vai trò tiếp nhận

| Vai trò | Tài liệu ưu tiên đọc |
|---|---|
| **DevOps / Cài đặt máy mới** | [INSTALLATION_GUIDE.md](./INSTALLATION_GUIDE.md), [ENVIRONMENT_CONFIGURATION.md](./ENVIRONMENT_CONFIGURATION.md), [DATABASE_HANDOVER.md](./DATABASE_HANDOVER.md) |
| **Backend / Frontend Developer** | [../SCHOLYX_SYSTEM_DOCUMENTATION.md](../SCHOLYX_SYSTEM_DOCUMENTATION.md), [API_DOCUMENTATION.md](./API_DOCUMENTATION.md), [CHANGELOG.md](./CHANGELOG.md) |
| **QA / Quản lý phát hành** | [TEST_AND_QA_REPORT.md](./TEST_AND_QA_REPORT.md), [CLEANUP_REPORT.md](./CLEANUP_REPORT.md), [KNOWN_ISSUES.md](./KNOWN_ISSUES.md), [RELEASE_MANIFEST.md](./RELEASE_MANIFEST.md) |
