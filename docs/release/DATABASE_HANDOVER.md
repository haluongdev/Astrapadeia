# SCHOLYX — BÀN GIAO CƠ SỞ DỮ LIỆU (`DATABASE_HANDOVER.md`)

- **Hệ quản trị:** PostgreSQL `18.7`, Encoding `UTF8`, Locale `English_United States.1252`
- **Database phát hành chuẩn:** `scholyx_release_clean` (đối chứng trên `scholyx_release_clean_verify` và bản khôi phục `scholyx_release_restore_verify_20261210`)
- **Owner database & schema `public`:** `scholyx_release_builder` (không `SUPERUSER`, không `CREATEDB`)
- **Role ứng dụng:** `scholyx_user` (`LOGIN`, áp ma trận tối thiểu **PA-B**)

---

## 1. Quy chuẩn phân tách Schema và Dữ liệu Sạch

1. **Extension bắt buộc (do `postgres` cài trước trên DB đích):** `plpgsql` (`pg_catalog`), `pgcrypto` (`public`), `pg_trgm` (`public`).
2. **Schema (`50` bảng, `5` views, `14` sequences, `1` trigger):**
   - Khớp cấu trúc cuối sau `022_database_refactor.sql`: không còn `de_thi_phan` và 4 bảng VIP cũ (`vip_plans`, `vip_transactions`, `pre_demo_transactions`, `thanh_toan`).
   - Tổng ràng buộc xác minh: `PK = 50`, `FK = 92`, `UNIQUE = 20`, `CHECK = 119`, `Indexes = 139`, `Trigger = 1` (`accounts_touch_updated_at`).
   - `5` Views: `de_thi_day_du`, `tai_khoan`, `tien_do_hoc_tap_tong_hop`, `vai_tro`, `vip_hien_hanh`.
3. **Dữ liệu phát hành sạch đã nạp (`18` bảng có dữ liệu, `32` bảng rỗng):**
   - **RBAC & Cấu hình:** `roles = 3` (`student`, `qtnd`, `qtv`), `permissions = 27`, `role_permissions = 35`, `system_settings = 5` (`ai_enabled='true'`, `minimum_password_length='8'`, `session_idle_minutes='30'`, cùng 2 khóa tương thích chưa bật toggle runtime là `registration_enabled='true'` và `vip_sales_enabled='false'`).
   - **Danh mục & Đề thi:** `khoa_on_luyen = 1` (`THPTQG2026`), `mon_hoc = 7` (không có `NGU_VAN`), `chu_de = 43`, `ngan_hang_cau_hoi = 7`, `cau_hoi = 49` (không có `tu_luan`), `de_thi = 9` (gồm `DE_TOAN_MINH_HOA_2026`), `cau_hoi_trong_de = 31`, `bai_luyen_tap = 5`, `bai_luyen_tap_cau_hoi = 17` (đã đồng bộ `snapshot_cau_hoi`), `quyen_loi_cap = 18`, `goi_pre = 3` (`PRE_30`, `PRE_90`, `PRE_365` kèm UUID cố định), `khuon_mau_de = 2`, `tieu_chi_ma_tran = 18`.
   - **Bài giảng (`169` bài):** giữ nguyên `embedUrl` YouTube từ kênh chính thức (Quyết định Y1); áp dụng Quyết định S1 chuyển `14` bài ngắn (`< 200` ký tự) sang `trang_thai = 'draft'`, giữ **`155` bài `published`** (`public=41`, `free=114`, `vip=0`).
   - **Tài khoản & Dữ liệu cá nhân/giao dịch (`0` dòng):** `accounts = 0`, `student_profiles = 0`, `dang_ky_pre = 0`, `bai_lam = 0`, `giao_dich = 0`, `audit_logs = 0` (loại bỏ toàn bộ 10 tài khoản seed, `DK_VIP_SEED_*`, `BL_SEED_*`).
   - **Tài liệu RAG (`0` dòng trong DB sạch):** `tai_lieu_tri_thuc = 0` (14 tài liệu từ `023` được giữ riêng trong `04b_release_rag_docs_seed_HOLD.sql` theo Quyết định R1 chờ xác minh bản quyền).

---

## 2. Phân quyền tối thiểu PA-B cho `scholyx_user`

- `CONNECT` trên DB phát hành + `USAGE` trên schema `public` (thu hồi `CREATE` và `TEMP`, không role membership, không `TRUNCATE`/`REFERENCES`/`TRIGGER`).
- **Nhóm 1 (`6` bảng, `SELECT`):** `permissions`, `khoa_on_luyen`, `mon_hoc`, `chu_de`, `cau_hoi_trong_de`, `quyen_loi_cap`.
- **Nhóm 2 (`7` bảng, `SELECT, INSERT`):** `audit_logs`, `payment_webhook_events`, `dang_ky_khoa_hoc`, `lich_su_cham_lai`, `hoat_dong_hoc_tap`, `chang_hoc_tap`, `bai_luyen_tap`.
- **Nhóm 3 (`25` bảng, `SELECT, INSERT, UPDATE`):** `accounts`, `one_time_codes`, `sessions`, `student_profiles`, `deletion_requests`, `admin_account_links`, `system_settings`, `bai_giang`, `tien_do_bai_giang`, `cau_hoi`, `de_thi`, `bai_luyen_tap_cau_hoi`, `cau_tra_loi`, `ho_so_hoc_tap`, `muc_tieu_mon_hoc`, `lo_trinh_hoc_tap`, `nhiem_vu_hoc_tap`, `tien_do_chu_de`, `phien_hoi_thoai`, `tin_nhan_ai`, `han_muc_ai_ngay`, `tai_lieu_tri_thuc`, `goi_pre`, `dang_ky_pre`, `giao_dich`.
- **Nhóm 4 (`6` bảng, `SELECT, INSERT, UPDATE, DELETE`):** `roles`, `account_roles`, `role_permissions`, `cms_documents`, `bai_lam`, `so_cau_sai`.
- **Nhóm 5 (`6` bảng chưa kích hoạt runtime, `SELECT`):** `ngan_hang_cau_hoi`, `khuon_mau_de`, `tieu_chi_ma_tran`, `tai_lieu_tri_thuc_doan`, `thong_bao`, `phan_hoi`.
- **Nhóm 6 (`5` views, `SELECT`):** toàn bộ 5 views.
- **Nhóm 7 (`14` sequences, `USAGE, SELECT`):** chặn `UPDATE` / `setval` trực tiếp từ tài khoản ứng dụng.

---

## 3. Backup phát hành sạch & Khôi phục trên máy mới

| Tệp backup (`D:\360ExtremeBrowserDownload\_db_backups_20261210\release_clean\`) | Kích thước | SHA-256 |
|---|---:|---|
| `scholyx_release_clean_20261210.dump` | `282,993` bytes | `5E2D30F52322CBA274111741D8F0F4175A3C45E8B2BF53F8F5582662216142E5` |
| `scholyx_release_clean_20261210.sql` | `485,563` bytes | `ED4B35974081F1AD5F3D5AC0926F1F601E84144440E50B2E04F937D274EF38A6` |

### Lệnh khôi phục nhanh lên DB trống mới trên máy đích
```powershell
psql -U postgres -h 127.0.0.1 -p 5432 -c "CREATE ROLE scholyx_user WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;"
psql -U postgres -h 127.0.0.1 -p 5432 -c "CREATE DATABASE scholyx_prod WITH ENCODING 'UTF8' TEMPLATE template0;"
pg_restore -h 127.0.0.1 -p 5432 -U postgres -d scholyx_prod --exit-on-error --no-owner --no-privileges "scholyx_release_clean_20261210.dump"
# Hoặc nạp trực tiếp bằng scholyx_release_clean_20261210.sql rồi áp lại phân quyền PA-B cho scholyx_user.
```
*(Nếu dựng lại từ SQL trong repo cho môi trường phát triển, xem lưu ý giữa `database/scholyx_database.sql` đầy đủ seed mẫu và bộ SQL sạch 6B.2 tại mục `INSTALLATION_GUIDE.md`.)*
