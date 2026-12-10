# SCHOLYX — CÁC VẤN ĐỀ ĐÃ BIẾT & LƯU Ý VẬN HÀNH (`KNOWN_ISSUES.md`)

1. **`14` tài liệu tri thức RAG đang giữ lại (`tai_lieu_tri_thuc = 0` trong `scholyx_release_clean`):**
   - Theo Quyết định **R1**, `14` bản ghi `tai_lieu_tri_thuc` trong `023_grade12_curriculum_and_rag_content.sql` được tách sang `04b_release_rag_docs_seed_HOLD.sql` và chưa nạp vào database phát hành sạch cho đến khi chủ dự án hoàn tất xác minh bản quyền / quyền sử dụng nguồn.
   - Khi chưa có tài liệu RAG và chưa cấu hình `GEMINI_API_KEY`, Trợ lý AI hoạt động ở chế độ `rag_local_demo` dựa trên `155` bài giảng `published` (đặc quyền VIP vẫn được lọc an toàn).

2. **`14` bài giảng ngắn đang ở trạng thái `draft` (chưa công khai):**
   - Theo Quyết định **S1**, `14` bài giảng dưới `200` ký tự được đặt `trang_thai = 'draft'` (`BG_ANH_U10_02`, `BG_SINH_ST_04`, `BG_ANH_GRAM_02`, `BG_ANH_U7_02`, `BG_ANH_READ_01`, `BG_DIA_15`, `BG_DIA_16`, `BG_ANH_U9_02`, `BG_SINH_TB_02`, `BG_ANH_GRAM_01`, `BG_SINH_TB_03`, `BG_ANH_U3_02`, `BG_ANH_U8_02`, `BG_ANH_U1_03`).
   - Hệ quả tức thời: chuyên đề `ANH_GRAMMAR` chỉ gồm `BG_ANH_GRAM_01` và `BG_ANH_GRAM_02` nên tạm có `0` bài `published` cho tới khi QTND biên tập và xuất bản lại qua CMS.

3. **Chưa có tài khoản quản trị hay mật khẩu mặc định trong DB sạch (`accounts = 0`):**
   - Để bảo đảm an toàn phát hành, DB sạch không chứa tài khoản mẫu. Người vận hành cần khởi tạo tài khoản QTV đầu tiên khi triển khai môi trường mới.

4. **Hai khóa `system_settings` mang tính tương thích (`registration_enabled`, `vip_sales_enabled`):**
   - Hai khóa này được giữ đủ trong `system_settings` (`5` khóa), nhưng backend hiện chưa đọc hai cờ này làm công tắc chặn thực tế; hiện chỉ `ai_enabled`, `minimum_password_length` và `session_idle_minutes` có hiệu lực thực thi trực tiếp.

5. **Kiểm thử `DatabaseAccessTest` trên Windows TCP:**
   - `5` ca kiểm thử trong `backend/tests/Integration/DatabaseAccessTest.php` yêu cầu kết nối PostgreSQL qua Linux Unix socket `/var/run/postgresql` và tên DB theo mẫu `scholyx_(option1|test)_*`, nên lỗi môi trường khi chạy trên Windows TCP (`127.0.0.1:2206`), trong khi `146/151` test còn lại đều đạt.

6. **Cảnh báo kích thước bundle Vite (`WARNING`) & Playwright E2E (`NOT RUN`):**
   - `vite build` thành công nhưng báo chunk JS chính `1,279.62 kB > 500 kB`.
   - Bộ test trình duyệt `tests/gd3/` chưa được chạy trong đợt đóng gói này vì yêu cầu server runtime + tài khoản kiểm thử đang hoạt động.
