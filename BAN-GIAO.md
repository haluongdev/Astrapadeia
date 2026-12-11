# Báo cáo bàn giao – frontend (Astrapeidia)

Đã làm (chỉ trong frontend/, không đụng backend, database, API, auth, RBAC, thanh toán):
1. Thương hiệu: đổi toàn bộ chữ hiển thị Scholyx → Astrapeidia (index.html, Navbar, sidebar, footer, Auth, VIP, mockData, AppContext, screenRegistry, tên file tải về...). Giữ nguyên khóa storage scholyx_*, scholyx-ui-theme, class/biến nội bộ, email demo @scholyx.*, mã coupon SCHOLYX2025.
2. Breadcrumb: gỡ khỏi App.tsx, xóa Breadcrumbs.tsx (mất nút "Chép link").
3. Giao diện: mặc định sáng (Day); người đã chọn Night vẫn được giữ; còn nút chuyển. Bổ sung override cho màu tối còn sót, popup, chữ phụ đậm hơn, chữ 8–11px được nâng cỡ tối thiểu (index.css, toàn bộ 30 màn hình).
4. Toán: không còn nhãn "Bắt buộc" (frontend bỏ qua cờ server), Onboarding và Phòng luyện tập không chọn sẵn Toán (Luyện tập lấy môn đầu tiên trong danh mục). Onboarding vẫn yêu cầu tối thiểu 2 môn.

Kiểm tra: tsc --noEmit, vite build, test:registry (20), test:content (3), test:review (3), audit:screens, audit:architecture đều PASS. Chưa chạy kiểm thử trên trình duyệt, nên cần xem bằng mắt các màn ở chế độ sáng.

Chưa làm (cần duyệt riêng): migration đặt la_mon_bat_buoc=false cho TOAN; quy tắc BR-UNI-01 trong DATABASE.md vẫn còn. Email demo và coupon giữ nguyên.
