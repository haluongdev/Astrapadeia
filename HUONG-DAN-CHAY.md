# Hướng dẫn chạy nhanh dự án Astrapeidia (Đầy đủ AI thật + Laravel 13 + React 19)

## Cách chạy đơn giản nhất (1 click / 1 lệnh)
1. Đảm bảo đã cài **PostgreSQL 15+** (đang chạy cổng `5432`, user mặc định `postgres`), **PHP 8.3+**, **Node.js LTS** và **Python 3.10+** (Laragon/XAMPP đều tự nhận diện được).
2. Nhấp đúp **`CHAY-DU-AN.bat`** tại thư mục gốc dự án (hoặc chạy `powershell -ExecutionPolicy Bypass -File .\scripts\windows\one-click-run.ps1`).
3. Khi được hỏi, dán **`GEMINI_API_KEY`** (lấy miễn phí tại Google AI Studio) và nhấn Enter — script sẽ tự:
   - Tạo `backend/.env` & `ai_service/.env`, đồng bộ `AI_INTERNAL_KEY`, `DATABASE_URL`, `STORAGE_ROOT` và `GEMINI_API_KEY`.
   - Cài đặt `backend/vendor` (dùng sẵn `composer.phar` đi kèm), `frontend/node_modules`, và `ai_service/.venv` (gói nhẹ `requirements-lite.txt`, không cần tải PyTorch 2GB).
   - Tự tạo database `scholyx` (nếu chưa có) và nạp schema + dữ liệu mẫu + trọn bộ chương trình Lớp 12 (7 môn, 43 chương, 169 bài học kèm video YouTube, kiến thức trọng tâm, ngân hàng câu hỏi 70/30, đề thi thật các năm và tài liệu RAG).
   - Khởi chạy cả 3 dịch vụ:
     - **Frontend React**: `http://localhost:3000`
     - **Backend Laravel API**: `http://localhost:4000/api/health`
     - **Python AI Service**: `http://127.0.0.1:8001/health`

## Thay đổi hoặc kiểm tra API Key AI trực tiếp trên Web
- Đăng nhập tài khoản **QTV** (`admin.qtv@scholyx.edu.vn` / `ScholyxTest2026!`) → **Quản trị hệ thống → Cấu hình**.
- Nhập `GEMINI_API_KEY` (hoặc `OPENAI_API_KEY`), nhấn **Lưu API Key AI**, rồi nhấn **Kiểm tra kết nối AI thật**.

## Tài khoản kiểm thử có sẵn (Mật khẩu chung: `ScholyxTest2026!`)
- **QTV**: `admin.qtv@scholyx.edu.vn`
- **QTND (Quản trị nội dung & Kho RAG / Sinh đề AI)**: `editor.qtnd@scholyx.edu.vn`
- **Học sinh PRE (50 lượt AI/ngày)**: `vip1.hocsinh@scholyx.edu.vn`
- **Học sinh Miễn phí (10 lượt AI/ngày)**: `free1.hocsinh@scholyx.edu.vn`

## Dừng hệ thống
- Nhấp đúp **`DUNG-DU-AN.bat`** (hoặc chạy `.\scripts\windows\stop-project.ps1`).
