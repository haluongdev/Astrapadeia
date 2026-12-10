# SCHOLYX — BÁO CÁO KIỂM THỬ & ĐẢM BẢO CHẤT LƯỢNG (`TEST_AND_QA_REPORT.md`)

- **Ngày kiểm thử cuối:** `2026-12-10` (chạy lại toàn bộ sau bước dọn dẹp mã nguồn)
- **Nguyên tắc:** Tuyệt đối không chạy test ghi/phá hủy lên `scholyx_release_clean`. Mọi test DB phía backend chạy trên DB thử nghiệm riêng `scholyx_test`.

---

## 1. Tổng hợp kết quả kiểm thử (chạy thực tế sau dọn dẹp)

| Hạng mục | Lệnh thực thi | Kết quả | Chi tiết |
|---|---|---|---|
| **TypeScript Lint** | `npm --prefix frontend run lint` | **PASS** | `tsc --noEmit` — `0` lỗi |
| **Screen Registry Tests** | `npm --prefix frontend run test:registry` | **PASS** | `20/20` passed, `0` failed, `0` skipped |
| **Content Access Tests** | `npm --prefix frontend run test:content` | **PASS** | `3/3` passed, `0` failed |
| **Comprehensive Review Tests** | `npm --prefix frontend run test:review` | **PASS** | `3/3` passed, `0` failed |
| **Screen Static Audit** | `npm --prefix frontend run audit:screens` | **PASS** | `30` unique screens, paths & render branches |
| **Architecture Audit** | `npm --prefix frontend run audit:architecture` | **PASS** | `30` route IDs, hash navigation & `RichLessonContent` |
| **Vite Production Build** | `npm --prefix frontend run build` | **PASS (WITH WARNING)** | Build trong `2.65s`, `1,994` modules; cảnh báo chunk JS chính `1,279.62 kB > 500 kB` |
| **PHP Syntax Lint** | `php -l` trên `164` tệp `.php` | **PASS** | `164/164` tệp — `0` lỗi cú pháp |
| **Laravel Artisan Health** | `php artisan scholyx:health` (DB `scholyx_test`) | **PASS** | `PHP 8.4.28`, `Laravel 13.44.1`, `PostgreSQL Connected: YES` (`235ms`) |
| **PHPUnit Suite** | `php vendor/bin/phpunit --configuration phpunit.xml --do-not-cache-result` (`scholyx_test`, `127.0.0.1:2206`) | **146/151 PASS (`5` errors môi trường)** | `1,839` assertions đạt; `5` error đều tại `DatabaseAccessTest.php:27` do yêu cầu Linux Unix socket `/var/run/postgresql` trên Windows |
| **Database Release Verify** | `99_verify_release_readonly.sql` trên `scholyx_release_clean_verify`, `scholyx_release_clean` & `pg_restore` lên `scholyx_release_restore_verify_20261210` | **PASS** | `50` bảng, `5` views, `14` sequences, `50` PK, `92` FK, `20` UQ, `119` CHK, PA-B 100% khớp, backup & restore verify khớp |
| **Playwright E2E (`tests/gd3`)** | *(Chưa chạy trong đợt đóng gói)* | **NOT RUN** | Cần chạy server `:3000` + `:4000` và biến môi trường `SCHOLYX_TEST_*` trên môi trường staging đích |

---

## 2. Giải trình 5 lỗi của `DatabaseAccessTest` trên Windows

Trong `backend/tests/Integration/DatabaseAccessTest.php` dòng 23–28, bộ test `G6` kiểm tra cứng:
- Tên database khớp `/\Ascholyx_(?:option1|test)_[a-z0-9_]+\z/`
- Kết nối `host === '/var/run/postgresql'` (PostgreSQL Unix socket trên Linux).

Khi chạy trên máy Windows dùng TCP (`127.0.0.1:2206`, `DB_DATABASE=scholyx_test`), guard này ném `RuntimeException('G6 requires an isolated PostgreSQL fixture over the local Unix socket')`. Không nới lỏng hay bỏ qua assertion; cần chạy lại bộ test này trên Linux CI/staging nếu muốn xác nhận đủ `151/151`.
