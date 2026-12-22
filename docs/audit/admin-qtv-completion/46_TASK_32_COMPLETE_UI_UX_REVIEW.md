# TASK 32 — COMPLETE UI/UX AUDIT, ROLE-BASED MENU & FREE/VIP STUDENT INTERFACES

- **Workspace:** `D:\360ExtremeBrowserDownload\Astrapadeia-minhver3\Astrapadeia-minhver3`
- **Preview Servers (Running):** Frontend `http://127.0.0.1:3000/` · Backend `http://127.0.0.1:4000/`
- **Scope:** Frontend UI/UX only (0 thay đổi backend, API, database, auth hoặc nghiệp vụ tác nhân)

---

## 1. Danh sách giao diện đã rà soát
- **Điều hướng dùng chung:** `Navbar.tsx`, `CosmicSidebar.tsx`, `AccessGuard.tsx`, `screenRegistry.ts`
- **QTV:** `SystemAdminModule.tsx`, `SystemRealPanels.tsx`, `AdminAccountsReal.tsx`, `RBACAdminReal.tsx`, `SYSVipReal.tsx`
- **QTND:** `QtndWorkspaceLayout.tsx` (Dashboard, Soạn bài học, Ngân hàng câu hỏi, Ma trận & AI, Chấm lại bài thi, Kho tri thức RAG, Phản hồi & Báo lỗi)
- **Học sinh (Free & VIP) & Khách:** `StudentHome.tsx`, `FreeOverviewScreen.tsx`

## 2. Lỗi UI/UX phát hiện & Đã sửa

| Hạng mục | Lỗi phát hiện | Đã sửa tại |
|---|---|---|
| Menu sai quyền QTV | `Navbar.tsx` hiển thị `"Thống Kê Học Sinh"` (`overview-free`, vốn chỉ cho `student`/`guest`) trong menu `Khám Phá` của QTV, gây lỗi 403 khi bấm | `Navbar.tsx`: lọc `primaryNavItems`, `moreNavItems`, `practiceMenuItems`, `examMenuItems`, `progressMenuItems` qua `canAccessScreen(currentUser, ...)` và ẩn `Khám Phá` nếu rỗng |
| Menu Free/VIP lẫn lộn | Học sinh VIP vẫn thấy `"Tổng Quan Gói FREE"`; Học sinh Free vẫn thấy `"Lộ Trình Tuần VIP"` trong dropdown/card | `Navbar.tsx` & `StudentHome.tsx`: ẩn `overview-free` với học sinh VIP; ẩn `vip-roadmap` khi `canAccessScreen` trả `false` |
| Sidebar hiển thị mục bị khóa | `CosmicSidebar.tsx` hiển thị các màn hình không có quyền kèm icon khóa | `CosmicSidebar.tsx`: lọc `catScreens` theo `canAccessScreen(currentUser, s).allowed`, tự ẩn category rỗng |
| Bố cục cuộn QTND | `QtndWorkspaceLayout.tsx` chỉ cố định chiều cao khi `isHomeDashboard` là `home`; các trang con khác khiến toàn trang cuộn và mất sidebar dọc | `QtndWorkspaceLayout.tsx`: cố định `lg:h-screen lg:max-h-screen lg:overflow-hidden` cho shell và `lg:overflow-y-auto` độc lập cho `<main>` trên mọi màn hình QTND, giữ nguyên 100% menu dọc & thứ tự |
| Trải nghiệm Free vs VIP | `StudentHome.tsx` chưa phân biệt rõ nhận diện tài khoản Free (kèm quảng bá VIP nội bộ) và tài khoản VIP | `StudentHome.tsx`: thêm section nhận diện riêng cho Học sinh Free (badge `Tài khoản FREE`, quota ngày, lợi ích VIP, nút `Nâng cấp VIP`) và Học sinh VIP (badge `HỌC VIÊN VIP ĐANG HOẠT ĐỘNG`, quyền lợi đã mở, nút `Mở Lộ Trình Tuần VIP`, không hiện banner mời mua) |

## 3. Danh sách File Frontend đã thay đổi (4 files)
1. `frontend/src/components/Navbar.tsx`
2. `frontend/src/components/common/CosmicSidebar.tsx`
3. `frontend/src/components/admin/QtndWorkspaceLayout.tsx`
4. `frontend/src/components/StudentHome.tsx`

## 4. Kiểm tra sau chỉnh sửa
- **TypeScript (`tsc --noEmit`):** **PASS** (0 lỗi)
- **Vite Build (`npm run build`):** **PASS** (2176 modules, `2.21s`)
- **Playwright Browser Verification (`http://127.0.0.1:3000/`):**
  - **QTV (live backend `astrapeidia_qtv_test`):** `hasOverviewFreeInQtvMenu: false` (đã ẩn mục không có quyền).
  - **QTND (`1280x800` Night):** `asideFixedTop: true`, `asideHeight: 800`, `mainOverflowY: "auto"`, `overflowX: false`, `consoleErrors: []`.
  - **Học sinh Free (`1280x800` Day & `390x844` Night):** `hasFreeBanner: true`, `hasVipBanner: false`, `overflowX: false`, `consoleErrors: []`.
  - **Học sinh VIP (`1280x800` Day & `768x1024` Night):** `hasFreeBanner: false`, `hasVipBanner: true`, `overflowX: false`, `consoleErrors: []`.
- **Ảnh chụp bằng chứng:** Lưu tại `C:\Users\Admin\.gemini\antigravity\brain\1ee117a2-5827-41e5-a5d5-4478d53d4251\task32_ui_evidence\` (`qtv_live_desktop.png`, `qtnd_desktop_night.png`, `free_desktop_day.png`, `free_mobile_night.png`, `vip_desktop_day.png`, `vip_tablet_night.png`).

## 5. Giới hạn & Xác nhận
- Không sửa bất kỳ file PHP/Laravel backend, API, database, middleware hay nghiệp vụ của QTND/Học sinh/QTV.
- Hai server local (`http://127.0.0.1:3000/` và `http://127.0.0.1:4000/`) vẫn đang chạy để người dùng nghiệm thu trực tiếp.
- Chưa commit, push, merge hay tích hợp vào `minhver3`.
