# Tài liệu Seed Database (Scholyx / Astrapeidia)

## Tách bạch SQL nền và Seed demo
1. **`database/scholyx_database.sql`** (SQL nền, 1.717 dòng):
   - Khởi tạo schema chuẩn trên schema `public` rỗng: 50 bảng, 5 views, 68 indexes, RBAC (`roles`, `permissions`, `role_permissions`), cấp quyền `018_grants`, và dữ liệu danh mục nền (`017` + `019`, gồm đủ 7 môn học, chủ đề nền kể cả `ANH_GRAMMAR`/`ANH_READING`, gói PRE, quyền lợi cấp, khung ma trận đề).
   - **Không chứa** tài khoản demo hay lượt thi mẫu.
2. **`database/seeds/020_seed_mock_exam_and_test_data.sql`** (Seed demo chuẩn, 936 dòng):
   - Đã được tách độc lập khỏi `database/scholyx_database.sql` và chuẩn hóa thành **non-destructive & idempotent** (không có lệnh `DELETE FROM`).
   - Chứa đầy đủ 10 tài khoản kiểm thử QTV/QTND/VIP/Free (`ScholyxTest2026!`), 9 đề thi thử, 90 lượt thi mẫu (`31 Toán / 30 Lý / 29 Hóa`), sổ câu sai, hoạt động học tập và 12 câu hỏi luyện tập mở rộng (PHẦN 5).
   - Được `scripts/bootstrap-database.php` **tự động gọi trên DB mới** (và lưu checksum `seed:020-demo` trong `scholyx_bootstrap_history`).

## Quy tắc vận hành
- Luôn khởi tạo hoặc nâng cấp DB local qua:
  ```bash
  php scripts/bootstrap-database.php
  ```
- Muốn khởi tạo DB nền sạch **không kèm dữ liệu demo** (chỉ schema + catalog + curriculum + RAG):
  ```bash
  php scripts/bootstrap-database.php --no-demo-seed
  ```
- Muốn chủ động nạp seed demo lên một DB local đã có schema nền nhưng chưa từng chạy `seed:020-demo`:
  ```bash
  php scripts/bootstrap-database.php --seed-demo
  ```
- **Không chạy lại** `017_seed_domain.sql` sau `database/scholyx_database.sql` (đây là file lịch sử dùng khi dựng thủ công `database/migrations/000..016`).
