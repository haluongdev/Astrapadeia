# SCHOLYX — BÁO CÁO DỌN DẸP MÃ NGUỒN (`CLEANUP_REPORT.md`)

- **Ngày thực hiện:** `2026-12-10`
- **Tài liệu kiểm kê chi tiết:** `SCHOLYX_CLEANUP_INVENTORY.md` (lưu tại thư mục kiểm toán ngoài repo)

---

## 1. Các tệp & thư mục đã xóa an toàn khỏi workspace

| Mục đã xóa | Lý do | Ảnh hưởng |
|---|---|---|
| `backend/storage/logs/laravel.log` (`20,418,851` bytes) | File log phát triển kích thước lớn | An toàn — Laravel tự tạo lại khi chạy |
| `backend/storage/framework/testing/**` | Dữ liệu disk giả lập (`g2-contract`, `g3-request`) sinh ra khi chạy test | An toàn — chỉ là dữ liệu test tạm |
| `backend/storage/uploads/private/**` | 9 thư mục chứa tệp upload thử nghiệm `*_ghi-chu-toan-12.md` | An toàn — không phải tài nguyên sản phẩm |
| `backend/.phpunit.result.cache` (`16,930` bytes) | File cache kết quả chạy PHPUnit | An toàn — không cần cho runtime |
| `frontend/README.md` (`0` bytes) | File README rỗng không nội dung | An toàn — tài liệu hợp nhất tại `README.md` và `docs/` |
| `frontend/metadata.json` (`8` dòng) | Stub cũ của AI Studio (`"name": "Remix app"`) không được code hay script nào tham chiếu | An toàn |
| `release-manifest.json` (`65,051` bytes) | Manifest cũ gắn với commit `2077302c` và thư mục `Tai-Lieu-thiet-ke-he-thong/` | Thay thế bằng [RELEASE_MANIFEST.md](./RELEASE_MANIFEST.md) |

---

## 2. Cấu trúc giữ sạch & loại trừ khỏi Git / ZIP

- **Cập nhật `.gitignore`:** Bỏ qua mọi nội dung sinh động trong `backend/bootstrap/cache/*`, `backend/storage/logs/*`, `backend/storage/framework/cache/data/*`, `backend/storage/framework/sessions/*`, `backend/storage/framework/views/*`, `backend/storage/framework/testing/`, `backend/storage/uploads/*`, đồng thời dùng `.gitkeep` để bảo đảm các thư mục khung luôn tồn tại sẵn sàng cho Laravel trên máy mới.
- **Loại trừ tuyệt đối khỏi Git & ZIP:** `backend/.env`, `frontend/node_modules/`, `backend/vendor/`, `frontend/dist/`, `.git/`, các file dump/backup DB ngoài repo.

---

## 3. Xác minh sau dọn dẹp

Sau khi xóa các mục trên, đã chạy lại đầy đủ:
- Frontend: `lint`, `test:registry` (`20/20`), `test:content` (`3/3`), `test:review` (`3/3`), `audit:screens`, `audit:architecture`, `build` -> **toàn bộ PASS**.
- Backend: `php -l` (`164/164` tệp, `0` lỗi), `artisan scholyx:health` (`PostgreSQL Connected: YES`), `phpunit --do-not-cache-result` (`146/151` passed, chỉ 5 error Unix socket trên Windows). Sau lần chạy test xác minh cuối, thư mục `backend/storage/framework/testing/` phát sinh lại tiếp tục được dọn sạch.
