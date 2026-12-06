# Báo cáo đối chiếu & cải tiến Cơ sở dữ liệu — Scholyx

> Tài liệu đối chiếu: `Cơ sở dữ liệu.pdf` (từ điển dữ liệu 29 bảng), `Biểu đồ tổng quan csdl.pdf`,
> `Class_Diagram_THPT.pdf`, `TL Đặc tả hệ thống.docx` (SRS ISO/IEC/IEEE 29148:2018).
> Đối tượng kiểm tra: `Astrapadeia-scholyx-v3-gd3-refactored.zip`.

---

## 1. Kết luận tổng quát

| Hạng mục | Trước khi sửa | Sau khi sửa |
|---|---|---|
| Bảng nghiệp vụ theo từ điển dữ liệu | **0 / 29** | **29 / 29** |
| Tổng số bảng | 18 | **53** |
| View tương thích tên tài liệu | 0 | 5 |
| Khoá ngoại (FK) trên 40 bảng nghiệp vụ mới | 0 | **86** |
| Ràng buộc CHECK trên 40 bảng nghiệp vụ mới | 0 | **123** |
| Tổng FK / CHECK toàn schema (đo trên DB sạch) | 21 / 24 | **109 / 149** |
| Chức năng "khoá sau 5 lần nhập sai" | Có | **Đã xoá** |

**Phát hiện quan trọng:** source code trong zip **chưa trùng khớp** với tài liệu thiết kế.
Toàn bộ 21 bảng của 5 phân hệ nghiệp vụ (khóa ôn luyện → bài giảng → ngân hàng câu hỏi → đề thi → lộ trình thích ứng AI → trợ lý AI → thanh toán) **chưa được hiện thực**.
Code chỉ có 18 bảng phục vụ xác thực, RBAC, CMS dạng JSON và VIP — tức là phần "khung" chứ không phải phần "lõi nghiệp vụ".

### 1.1. Những gì khớp tài liệu

| Tài liệu | Hiện thực trong code | Đánh giá |
|---|---|---|
| `vai_tro` (admin/hoc_sinh/qtnd) | `roles` + `permissions` + `role_permissions` | ✅ Đúng ngữ nghĩa, chuẩn hoá tốt hơn (mảng json → bảng n-n) |
| `tai_khoan` | `accounts` + `account_roles` | ✅ Đúng ngữ nghĩa, thêm trạng thái `anonymized` theo BR-ACC-03 |
| OTP 10 phút / 5 lần thử (BR-ACC-04) | `one_time_codes` (expires_at, attempts) | ✅ Khớp |
| Phiên 12 giờ / idle 30 phút (FR-AUTH-10) | `sessions` | ✅ Khớp |
| Audit log không xoá được (NFR-AUD-01) | `audit_logs` | ✅ Khớp |
| 27 quyền Phụ lục A | `007_rbac_appendix_a.sql` | ✅ Khớp đủ 27 |
| Gói PRE + giao dịch | `vip_plans` / `vip_transactions` | ⚠️ Có danh mục và giao dịch, **thiếu bảng đăng ký có thời hạn** |

### 1.2. Những gì thiếu hoàn toàn (đã bổ sung)

- Phân hệ 2 — Khung môn học & khóa ôn luyện: **5 bảng thiếu**
- Phân hệ 3 — Bài giảng & tiến độ: **2 bảng thiếu**
- Phân hệ 4 — Ngân hàng câu hỏi: **2 bảng thiếu**
- Phân hệ 5 — Đề thi & bài làm: **5 bảng thiếu**
- Phân hệ 6 — Cá nhân hoá AI & RAG: **9 bảng thiếu**
- Phân hệ 7 — Gói PRE & thanh toán: **1 bảng thiếu** (`dang_ky_pre`) + `quyen_loi_cap` + `goi_pre` + `thanh_toan`

---

## 2. Ba dạng thức trắc nghiệm & ba cấp độ tư duy

Thiết kế **không hard-code** dạng câu và mức độ, đúng ràng buộc 2.5 của SRS ("phải cấu hình được, không cố định trong mã nguồn"):

```sql
-- cau_hoi
dinh_dang_cau  text CHECK (dinh_dang_cau IN ('nhieu_lua_chon','dung_sai','tra_loi_ngan'))
muc_do         text CHECK (muc_do IN ('biet','hieu','van_dung'))
```

Quy tắc chấm Phần I/II/III được **dữ liệu hoá** trong `de_thi_phan` thay vì viết cứng:

| Cột | Ý nghĩa |
|---|---|
| `diem_moi_cau` | Phần I = 0,25đ; Phần III Toán = 0,5đ, KHTN = 0,25đ |
| `quy_tac_diem_dung_sai` (jsonb) | `{"1":0.1,"2":0.25,"3":0.5,"4":1.0}` — BR-SCORE-04 |

---

## 3. Bảng & cột đã cải tiến — chi tiết từng bảng

Ký hiệu: **+** = cột/bảng **bổ sung** so với từ điển dữ liệu (kèm mã yêu cầu SRS) · **!** = khác biệt **chủ ý**.

### 3.1. Phân hệ 1 — Xác thực & Người dùng

#### `accounts` (hiện thực của `tai_khoan`) — 15 cột

| Thay đổi | Cột | Lý do |
|---|---|---|
| **− XOÁ** | `failed_logins` | **Yêu cầu của bạn:** bỏ cơ chế khoá sau 5 lần nhập sai |
| **− XOÁ** | `locked_until` | Cùng lý do trên |
| **+** | `lock_reason text` | BR-ACC-03: khoá do QTV phải có lý do; `CHECK (status <> 'locked' OR lock_reason IS NOT NULL)` |
| **+** | `updated_at timestamptz` | Trigger `touch_updated_at()` tự cập nhật |
| **+** | `anonymized_at timestamptz` | BR-DATA-02: xoá/ẩn danh dữ liệu cá nhân |
| **!** | `status` | Mở rộng thành 5 trạng thái đúng BR-ACC-03: `pending, active, locked, disabled, anonymized` |
| **+** | unique index `LOWER(email)` | BR-ACC-01: "email không phân biệt chữ hoa/thường" |

> **Điểm sửa lỗi thực tế:** trước đây `status` cho phép `'locked'` nhưng **không có** `lock_reason`, nên không phân biệt được "khoá do nhập sai" và "khoá do QTV". Sau khi bỏ auto-lock, ràng buộc mới buộc mọi bản ghi `locked` phải có lý do → dữ liệu luôn truy vết được.

#### `roles`, `account_roles`, `permissions`

| Thay đổi | Cột | Lý do |
|---|---|---|
| **+** | `roles.description`, `roles.created_at` | BR-RBAC-01: 3 vai trò mặc định có mô tả, không xoá được |
| **+** | `account_roles.assigned_by`, `assigned_at` | BR-RBAC-09: mọi thay đổi vai trò phải ghi audit, cần biết ai cấp |
| **+** | `permissions.module`, `permissions.action` | Nhóm quyền theo module để render ma trận Phụ lục A |

#### `sessions`

| Thay đổi | Cột | Lý do |
|---|---|---|
| **+** | `user_agent text`, `ip_address inet` | NFR-SEC: phát hiện phiên bất thường, hỗ trợ thu hồi |

### 3.2. Phân hệ 2 — Khung môn học & Khóa ôn luyện

#### `khoa_on_luyen` — 8 cột (tài liệu: 2)

| Cột | Loại | Nguồn |
|---|---|---|
| `ma_khoa`, `ten_khoa` | PK, text | Từ điển |
| **+** `khoi_lop` | smallint CHECK 10/11/12 | Class diagram `KhoaOnLuyen.khoiLop` |
| **+** `trang_thai` | draft/published/archived | Class diagram `KhoaOnLuyen.trangThai`, BR-CONT-01 |
| **+** `mo_ta`, `thu_tu` | text, int | FR-CMS-01 (sắp xếp thứ tự, mô tả) |
| **+** `created_at`, `updated_at` | timestamptz | Vận hành |

#### `mon_hoc` — 7 cột (tài liệu: 4)

| Cột | Nguồn |
|---|---|
| `ma_mon` PK, `ma_khoa` FK, `ten_mon`, `thu_tu` | Từ điển — đủ 7 môn: `TOAN, VAT_LI, HOA_HOC, SINH_HOC, LICH_SU, DIA_LI, TIENG_ANH` |
| **+** `he_so_diem numeric(4,2)` | BR-SCORE-02: trọng số điểm từng môn |
| **+** `la_mon_bat_buoc boolean` | BR-UNI-01: Toán bắt buộc, các môn khác tự chọn |
| **+** `created_at` | Vận hành |

#### `chu_de` — 10 cột (tài liệu: 4)

| Cột | Nguồn |
|---|---|
| `ma_chu_de` PK, `ma_mon` FK, `ten_chu_de`, `la_trong_tam` | Từ điển |
| **+** `ma_chu_de_cha` FK tự tham chiếu | FR-CMS-01: cây chương/chủ đề nhiều cấp |
| **+** `khoi_lop` | FR-CONT-01: lọc nội dung theo lớp 10/11/12 |
| **+** `thu_tu`, `trang_thai` | FR-CMS-01 (sắp xếp, ẩn) |
| **+** index `(ma_mon) WHERE la_trong_tam` | BR-PERS-02: tìm nhanh chủ đề trọng tâm |

#### `dang_ky_khoa_hoc` — 6 cột (tài liệu: 5)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `ma_dang_ky, ma_tai_khoan, ma_khoa, ngay_dang_ky, trang_thai` | — |
| **+** | `ngay_het_han timestamptz` | Hạn dùng khóa (NULL = vô hạn) |
| **+** | unique index partial `WHERE trang_thai='active'` | Chống đăng ký trùng cùng khóa |

### 3.3. Phân hệ 3 — Bài giảng & Tiến độ

#### `bai_giang` — 13 cột (tài liệu: 4)

| Cột | Nguồn |
|---|---|
| `ma_bai_giang, ma_chu_de, tieu_de, noi_dung` | Từ điển |
| **+** `trang_thai` (draft/published/archived) | FR-CMS-02, BR-CONT-01 |
| **+** `muc_truy_cap` (public/free/vip) | FR-CMS-03, BR-VIP-02 — **cột then chốt** cho phân cấp Miễn phí/VIP |
| **+** `tep_dinh_kem jsonb` | FR-CONT-04: ảnh, video, tệp đính kèm |
| **+** `thoi_luong_phut`, `thu_tu`, `phien_ban` | FR-CMS-02, BR-CONT-04 |
| **+** `created_by`, `created_at`, `updated_at` | Truy vết nội dung |
| **+** index GIN `gin_trgm_ops` trên `tieu_de` | FR-CONT-05: tìm kiếm tiếng Việt có dấu/không dấu |

#### `tien_do_bai_giang` — 9 cột (tài liệu: 5)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `ma_tien_do, ma_tai_khoan, ma_bai_giang, da_hoan_thanh, lan_hoc_cuoi` | — |
| **+** | `la_yeu_thich boolean` | FR-CONT-07: lưu bài yêu thích (quyền lợi VIP) |
| **+** | `ghi_chu text` | FR-CONT-08: ghi chú cá nhân (VIP) |
| **+** | `tien_do_doc smallint CHECK 0..100` | FR-CONT-10: mục "Tiếp tục học" |
| **+** | `so_lan_hoc int` | FR-PROG-02: thống kê |
| **+** | `UNIQUE(ma_tai_khoan, ma_bai_giang)` | Chống ghi trùng tiến độ |

### 3.4. Phân hệ 4 — Ngân hàng câu hỏi

#### `ngan_hang_cau_hoi` — 7 cột (tài liệu: 2)

| Cột | Nguồn |
|---|---|
| `ma_ngan_hang, ten_ngan_hang` | Từ điển |
| **+** `ma_mon`, `ma_chu_de` | FR-CMS-04: ngân hàng gắn môn/chủ đề |
| **+** `muc_truy_cap` | FR-CMS-03 |
| **+** `trang_thai`, `created_at` | FR-CMS-06 |

#### `cau_hoi` — 20 cột (tài liệu: 10)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `ma_cau_hoi, ma_ngan_hang, ma_chu_de, noi_dung, dinh_dang_cau, muc_do, du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet` | — |
| **+** | `phien_ban int` | BR-CONT-04: sửa câu đã có lượt làm ⇒ tạo phiên bản mới |
| **+** | `ma_cau_hoi_goc` FK tự tham chiếu | BR-CONT-04: truy vết chuỗi phiên bản |
| **+** | `sai_so_cho_phep numeric(10,6)` | BR-CONT-03: đáp án số chấp nhận dấu phẩy/chấm + sai số |
| **+** | `huong_dan_cham text` | FR-CMS-14: câu tự luận thay lời giải bằng hướng dẫn chấm |
| **+** | `the text[]` + index GIN | FR-CMS-04: thẻ phân loại |
| **+** | `muc_truy_cap` | FR-CMS-03 |
| **+** | `trang_thai` (draft/published/archived) | FR-CMS-06, BR-CONT-01 |
| **+** | `created_by`, `created_at`, `updated_at` | Truy vết |

**Ràng buộc nghiệp vụ mới (quan trọng):**

```sql
-- BR-CONT-02: không cho xuất bản câu thiếu đáp án / lời giải
CONSTRAINT cau_hoi_publish_needs_answer CHECK (
  trang_thai <> 'published'
  OR (dap_an_dung <> '{}'::jsonb AND loi_giai IS NOT NULL))

-- BR-CONT-03: câu nhiều lựa chọn phải đúng 4 phương án
CONSTRAINT cau_hoi_mcq_four_options CHECK (
  dinh_dang_cau <> 'nhieu_lua_chon'
  OR jsonb_array_length(du_lieu_cau_hoi -> 'phuong_an') = 4)
```

### 3.5. Phân hệ 5 — Đề thi, Đánh giá đầu vào & Bài làm

#### `khuon_mau_de` — 11 cột (tài liệu: 3)

| Cột | Nguồn |
|---|---|
| `ma_khuon, ten_khuon, muc_dich` | Từ điển |
| **+** `ma_mon`, `loai_de`, `thoi_luong_phut`, `thang_diem`, `nguong_dat` | Class diagram `KhuonMauDe`, FR-CMS-09 |
| **+** `khong_lap_cau boolean` | Class diagram `KhuonMauDe.khongLapCau` |
| **+** `trang_thai`, `created_at` | Vận hành |

#### `tieu_chi_ma_tran` — 9 cột (tài liệu: 5)

| Cột | Nguồn |
|---|---|
| `id, ma_khuon, dinh_dang_cau, muc_do, so_cau` | Từ điển |
| **+** `diem_moi_cau` | Class diagram `TieuChiMaTran.diemMoiCau` |
| **+** `ma_mon`, `ma_chu_de` | Class diagram: ma trận theo môn/chủ đề |
| **+** `phan_thi` | Ánh xạ Phần I/II/III |

> **Lỗi đã sửa trong quá trình kiểm thử:** ràng buộc `UNIQUE (ma_khuon, dinh_dang_cau, muc_do, phan_thi, ma_chu_de)` **không hoạt động** vì `ma_chu_de` là `NULL` — trong SQL, `NULL` không bao giờ bằng `NULL`, nên `ON CONFLICT` không bao giờ kích hoạt. Chạy seed 2 lần cho ra **36 dòng thay vì 18**. Đã sửa bằng `UNIQUE ... NULLS NOT DISTINCT` (PostgreSQL 15+), kiểm chứng 3 lần chạy liên tiếp đều giữ đúng 18 dòng.

#### `de_thi` — 23 cột (tài liệu: 6)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, trang_thai` | — |
| **+** | `ten_de` | Class diagram `DeThi.tenDe` |
| **+** | `thang_diem numeric(4,2)`, `nguong_dat` | BR-SCORE-01/02 |
| **+** | `phien_ban int` | BR-CONT-04 |
| **+** | `nam smallint` | FR-EXAM-01 (lọc theo năm) |
| **+** | `so_lan_lam_toi_da` | BR-EXAM-03 |
| **+** | `mo_luc`, `dong_luc` + CHECK `dong_luc > mo_luc` | BR-EXAM-04 |
| **+** | `xao_tron_cau`, `xao_tron_phuong_an` | FR-EXAM-04 |
| **+** | `hien_dap_an` (sau_khi_nop/sau_khi_dong/khong_hien) | BR-EXAM-05 |
| **+** | `muc_truy_cap` | BR-VIP-02 |
| **+** | `ma_khuon`, `ma_khoa` | Truy vết nguồn sinh đề |
| **+** | `created_by`, `created_at`, `updated_at` | Truy vết |

#### `de_thi_phan` — **BẢNG MỚI** (không có trong từ điển) — 10 cột

**Lý do tồn tại:** FR-EXAM-13 và BR-SCORE-06 yêu cầu *"đề nhiều phần, mỗi phần có thời lượng và thang điểm riêng"*, nhưng từ điển không có bảng nào lưu cấu hình phần. Nếu không có bảng này thì quy tắc Phần II (0,1/0,25/0,5/1,0 điểm) **không thể lưu trữ** và sẽ phải hard-code trong code — vi phạm ràng buộc 2.5 của SRS.

| Cột | Ý nghĩa |
|---|---|
| `ma_de` FK | Thuộc đề nào |
| `phan_thi` | `phan_I` / `phan_II` / `phan_III` |
| `so_cau`, `thoi_gian_phut`, `thang_diem` | Cấu hình phần |
| `diem_moi_cau` | 0,25đ (P.I) · 0,5đ Toán P.III · 0,25đ KHTN P.III |
| `quy_tac_diem_dung_sai jsonb` | `{"1":0.1,"2":0.25,"3":0.5,"4":1.0}` |

#### `cau_hoi_trong_de` — 7 cột (tài liệu: 6)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `id, ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da` | — |
| **+** | `phien_ban_cau_hoi int` | Class diagram + BR-EXAM-02: chốt phiên bản câu tại thời điểm bắt đầu |
| **+** | `UNIQUE(ma_de, ma_cau_hoi)` và `UNIQUE(ma_de, thu_tu)` | Chống trùng câu / trùng thứ tự |

#### `bai_luyen_tap` — 12 cột (tài liệu: 4)

| Cột | Nguồn |
|---|---|
| `ma_bai, ma_chu_de, ten_bai, so_cau` | Từ điển |
| **+** `muc_do`, `dinh_dang_cau` | Class diagram `BaiLuyenTap.mucDo`, FR-PRAC-01 |
| **+** `ma_mon`, `che_do_hoc boolean` | FR-PRAC-08 (chế độ học xem đáp án ngay) |
| **+** `muc_truy_cap`, `trang_thai`, `created_by`, `created_at` | FR-CMS-03/06 |

#### `bai_lam` — 18 cột (tài liệu: 9)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `ma_bai_lam, ma_tai_khoan, ma_de, ma_bai_luyen_tap, thoi_gian_bat_dau, thoi_gian_nop, tong_diem, trang_thai` | — |
| **+** | `han_nop_luc` | Class diagram `BaiLam.hanNopLuc`, BR-EXAM-06 |
| **+** | `diem_theo_chu_de jsonb` | Class diagram `BaiLam.diemTheoChuDe`, FR-EXAM-10 |
| **+** | `diem_tam_tinh` | BR-EXAM-11: bài có tự luận chưa chấm ⇒ điểm tạm tính |
| **+** | `so_cau_dung`, `so_cau_sai`, `so_cau_bo_trong` | FR-PRAC-07 |
| **+** | `thoi_gian_lam_giay` | FR-PRAC-07 |
| **+** | `phien_ban_de` | BR-EXAM-02 |
| **+** | `la_lam_thu`, `che_do` | FR-PRAC-13 (khách làm thử không lưu), phân biệt luyện tập/thi thử/đầu vào |
| **!** | `trang_thai` mở rộng | Từ điển `dang_lam, da_nop, da_cham` → thêm `cho_cham` theo FR-EXAM-09 |

**Ràng buộc mới:**

```sql
-- Bài làm phải gắn đúng một nguồn
CONSTRAINT bai_lam_mot_nguon CHECK (ma_de IS NOT NULL OR ma_bai_luyen_tap IS NOT NULL)

-- BR-EXAM-01: tối đa MỘT phiên đang mở cho mỗi học sinh/đề
CREATE UNIQUE INDEX bai_lam_open_exam_uidx ON bai_lam (ma_tai_khoan, ma_de)
  WHERE trang_thai = 'dang_lam' AND ma_de IS NOT NULL;
```

#### `cau_tra_loi` — 9 cột (tài liệu: 5)

| Cột | Nguồn |
|---|---|
| `ma_cau_tra_loi, ma_bai_lam, ma_cau_hoi, dap_an_da_luu, diem_dat` | Từ điển |
| **+** `thu_tu_hien_thi` | Class diagram `CauTraLoi.thuTuHienThi`, FR-EXAM-04 (xáo trộn) |
| **+** `dung_sai_tung_y jsonb` | BR-SCORE-04: lưu đúng/sai từng ý a,b,c,d để chấm lại |
| **+** `diem_toi_da` | Cần để tính lại khi chấm lại |
| **+** `danh_dau_xem_lai` | FR-PRAC-04/12 |

#### `so_cau_sai` — **BẢNG MỚI** (ngoài từ điển) — 7 cột

FR-PRAC-09 yêu cầu "sổ câu sai". Từ điển không có bảng này. Không thể suy ra thuần từ `cau_tra_loi` vì cần 2 thứ: cờ `da_khac_phuc` (đã làm lại đúng chưa) và hạn mức **50 câu với cấp Miễn phí** (Phụ lục C).

#### `lich_su_cham_lai` — **BẢNG MỚI** — 7 cột

BR-EXAM-09: *"phải lưu điểm cũ, điểm mới, lý do, người thực hiện và thời điểm"*. Không có bảng trong từ điển ⇒ bổ sung.

### 3.6. Phân hệ 6 — Cá nhân hoá & AI Adaptive

#### `ho_so_hoc_tap` — 10 cột (tài liệu: 6)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `ma_ho_so, ma_tai_khoan, ma_bai_lam_dau_vao, lop_dang_hoc, ngay_thi_muc_tieu, so_phut_hoc_moi_ngay` | — |
| **+** | `ngay_nghi date[]` | Class diagram `HoSoHocTap.ngayNghi`, FR-PERS-06 |
| **+** | `cho_phep_ca_nhan_hoa_ai boolean` | FR-PRO-08 / FR-AI-08: tắt dùng dữ liệu để cá nhân hoá |
| **!** | `UNIQUE(ma_tai_khoan)` | Từ điển ghi FK "ho_so_hoc_tap (Unique)" — hiểu là 1-1 với tài khoản |
| **+** | `created_at`, `updated_at` | Vận hành |

#### `lo_trinh_hoc_tap` — 10 cột (tài liệu: 5)

| Cột | Nguồn |
|---|---|
| `ma_lo_trinh, ma_ho_so, phien_ban, danh_gia_diem_yeu, dang_ap_dung` | Từ điển |
| **+** `ngay_bat_dau`, `ngay_ket_thuc` + CHECK | Class diagram `LoTrinhHocTap`, FR-PERS-04 |
| **+** `canh_bao_thieu_thoi_gian boolean` | BR-PERS-04: cảnh báo khi thời gian không đủ |
| **+** `ghi_chu`, `created_at` | Vận hành |
| **+** | unique index partial `WHERE dang_ap_dung` | Chỉ một lộ trình hiện hành (từ điển `dang_ap_dung`) |

#### `chang_hoc_tap` — 9 cột (tài liệu: 6)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `ma_chang, ma_lo_trinh, thu_tu, loai_chang, muc_tieu_can_dat, trang_thai` | — |
| **+** | `nguong_dat numeric(4,2)` | Class diagram `ChangHocTap.nguongDat` |
| **+** | `ngay_bat_dau`, `ngay_ket_thuc` | FR-PERS-04 |
| **!** | `trang_thai` thêm `tre_han` | FR-PERS-07: "chưa làm, hoàn thành, trễ hạn" |

#### `nhiem_vu_hoc_tap` — 13 cột (tài liệu: 6)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `ma_nhiem_vu, ma_chang, ma_chu_de, tuan, ngay_hoc, ly_do_de_xuat` | — |
| **+** | `thu_tu_trong_ngay`, `so_phut_du_kien`, `trang_thai` | Class diagram `NhiemVuHocTap` (đủ 3 thuộc tính), FR-PERS-07 |
| **+** | `ma_bai_giang`, `ma_bai_luyen_tap`, `ma_de` | Nhiệm vụ phải trỏ tới nội dung cụ thể để bấm vào học được |
| **+** | `hoan_thanh_luc` | FR-PERS-07 |
| **+** | `UNIQUE(ma_chang, ngay_hoc, thu_tu_trong_ngay)` | Chống trùng nhiệm vụ |

#### `tien_do_chu_de` — 11 cột (tài liệu: 7)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `id, ma_ho_so, ma_chu_de, ti_le_dung_biet, ti_le_dung_hieu, ti_le_dung_van_dung, muc_thanh_thao, cap_do` | — |
| **+** | `so_cau_gan_nhat int` | Class diagram `TienDoChuDe.soCauGanNhat`, BR-PERS-01 (tối thiểu 10 câu) |
| **+** | `ty_le_bai_da_hoc` | Class diagram; FR-PROG-03 |
| **+** | `cap_nhat_luc timestamptz` | Class diagram `capNhatLuc` |
| **!** | `cap_do` thêm `chua_du_du_lieu` | BR-PERS-01: *"chưa đủ 10 câu ⇒ hiển thị Chưa đủ dữ liệu"* |
| **!** | `cap_do` thêm `kha` | BR-PERS-01 quy định **4 mức**: Yếu <50%, TB 50–70%, **Khá 70–85%**, Tốt ≥85%. Từ điển chỉ ghi 3 mức + `thanh_thao` ⇒ **từ điển thiếu mức "Khá"**, đã sửa |

#### `phien_hoi_thoai` — 8 cột (tài liệu: 4)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `ma_phien, ma_tai_khoan, tieu_de, tao_luc` | — |
| **+** | `tin_nhan_cuoi_luc` | BR-AI-05: lưu 12 tháng kể từ tin nhắn cuối |
| **+** | `xoa_luc` | FR-AI-10: học sinh xoá lịch sử (xoá mềm) |
| **+** | `ma_cau_hoi_ngu_canh` | FR-AI-07: hỏi AI từ một câu hỏi trong kết quả thi |
| **+** | `so_tin_nhan` | Phân trang, thống kê |

#### `tin_nhan_ai` — 12 cột (tài liệu: 5)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `ma_tin_nhan, ma_phien, ben_gui, noi_dung, nguon_trich_dan` | — |
| **+** | `huu_ich boolean` | Class diagram `TinNhanAI.huuIch`, FR-AI-09 (hữu ích/không) |
| **+** | `bao_cao_sai text`, `bao_cao_luc` | Class diagram `baoCaoSai`, FR-AI-09 (báo cáo câu trả lời sai) |
| **+** | `da_huy boolean` | FR-AI-06: huỷ yêu cầu đang chờ |
| **+** | `do_tre_ms`, `so_token` | Giám sát chất lượng/chi phí AI |

> **Sửa kiểu dữ liệu:** từ điển ghi `nguon_trich_dan text`, nhưng FR-AI-02 yêu cầu *"hiển thị nguồn tham chiếu (tên tài liệu/bài học, mục) cho mỗi câu trả lời"* — tức là **nhiều nguồn có cấu trúc**. Đã đổi thành `jsonb` mảng. Tương tự `ma_tin_nhan` đổi sang `bigserial` (từ điển ghi `int`).

#### `han_muc_ai_ngay` — **BẢNG MỚI** — 3 cột

BR-AI-04: *"Miễn phí 10 lượt/ngày, VIP 50 lượt/ngày"*. Cần bộ đếm theo ngày, từ điển không có.

#### `tai_lieu_tri_thuc` — 20 cột (tài liệu: 3)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `ma_tai_lieu, ten_tai_lieu, noi_dung` | — |
| **+** | `ma_chu_de`, `ma_mon`, `khoi_lop` | FR-CMS-16: gắn siêu dữ liệu môn/lớp/chủ đề |
| **+** | `nguon`, `giay_phep` | FR-CMS-16, BR-CONT-05 (bắt buộc ghi nguồn + giấy phép) |
| **+** | `loai_tep`, `duong_dan_tep` | FR-CMS-16: PDF/DOCX/TXT |
| **+** | `trang_thai` (draft/processing/approved/revoked/archived) | FR-CMS-17 + NFR-AIQ-05 |
| **+** | `da_duyet`, `nguoi_duyet`, `duyet_luc`, `thu_hoi_luc` | FR-CMS-17: chỉ tài liệu Đã duyệt mới dùng cho AI |
| **+** | `so_doan`, `lan_lap_chi_muc_cuoi` | FR-CMS-18: trạng thái xử lý + lập chỉ mục lại |
| **+** | `created_by`, `created_at`, `updated_at` | Truy vết |
| **!** | `noi_dung` từ `longtext` → `text` | `longtext` là kiểu MySQL; PostgreSQL dùng `text` không giới hạn |

#### `tai_lieu_tri_thuc_doan` — **BẢNG MỚI** — 9 cột

Phục vụ RAG. Tài liệu "Công nghệ ht.pdf" yêu cầu pgvector, nhưng extension này **không có sẵn** trong PostgreSQL sandbox. Thiết kế chọn `embedding jsonb` để **chạy được ngay**, kèm ghi chú: khi có pgvector chỉ cần `ALTER COLUMN embedding TYPE vector(1536)` và thêm index HNSW — không phải đổi schema. Đồng thời có `ts_vector` + index GIN để tìm kiếm từ khoá dự phòng.

#### Các bảng bổ sung khác (Phụ hệ 6)

| Bảng | Cột | Nguồn |
|---|---|---|
| `hoat_dong_hoc_tap` | 9 | FR-PROG-01: "module duy nhất ghi nhận lịch sử hoạt động" |
| `thong_bao` | 8 | FR-NOTI-01/03, FR-AI-09 |
| `phan_hoi` | 10 | FR-FB-01/02/03 (báo lỗi, góp ý, trạng thái xử lý) |

### 3.7. Phân hệ 7 — Gói PRE & Thanh toán

#### `goi_pre` — 10 cột (tài liệu: 3)

| Cột | Nguồn |
|---|---|
| `ma_goi`, `so_ngay`, `gia_vnd` | Từ điển |
| **+** `ten_goi`, `mo_ta`, `thu_tu`, `dang_ban` | Class diagram `GoiPRE.tenGoi`, FR-PAY-14 |
| **+** `legacy_plan_id` FK → `vip_plans` | **Cầu tương thích**: API `/api/admin/vip/plans` hiện tại vẫn đọc `vip_plans`; cột này đồng bộ 1-1 |
| **+** `created_at`, `updated_at` | Vận hành |

#### `quyen_loi_cap` — **BẢNG MỚI** — 6 cột

Class diagram có `GoiPRE.quyenLoiVaHanMuc: Map<String,Integer>` và Phụ lục C quy định hạn mức **theo 3 cấp** (Khách / Miễn phí / VIP), không phải theo gói. Chuẩn hoá thành bảng `(cap, khoa_quyen) → gia_tri jsonb`. Đã seed đủ **18** hạn mức theo Phụ lục C.

#### `dang_ky_pre` — 11 cột (tài liệu: 4) — **BẢNG QUAN TRỌNG NHẤT BỊ THIẾU**

Trước khi sửa, code **không có** cách nào trả lời câu hỏi "học sinh này còn VIP không?". `vip_transactions` chỉ ghi giao dịch, không ghi **kỳ hạn hiệu lực**. Đã bổ sung:

| Cột | Nguồn |
|---|---|
| `ma_dang_ky`, `ma_tai_khoan`, `ma_goi`, `ngay_het_han` | Từ điển |
| **+** `ngay_bat_dau` | Class diagram `DangKyPRE.ngayBatDau` |
| **+** `trang_thai` (active/expired/revoked/refunded) | Class diagram + BR-VIP-04 |
| **+** `nguon_kich_hoat` (thanh_toan/cap_tay/dung_thu/khuyen_mai) | Mục 7 SRS: "nguồn kích hoạt" |
| **+** `ma_thanh_toan`, `ma_cap_tay`, `huy_luc` | Truy vết nguồn gốc |
| **+** CHECK `ngay_het_han > ngay_bat_dau` | BR-VIP-03 |

#### `thanh_toan` — 18 cột (tài liệu: 5)

| Thay đổi | Cột | Lý do |
|---|---|---|
| Từ điển | `ma_thanh_toan, ma_dang_ky, ma_tai_khoan, so_tien_vnd, trang_thai` | — |
| **!** | `trang_thai` mở rộng **7 trạng thái** đúng BR-VIP-06 | `khoi_tao, cho_thanh_toan, thanh_cong, that_bai, da_huy, het_han, da_hoan_tien` |
| **+** | `phuong_thuc` (vnpay/momo/zalopay/payos/vietqr/chuyen_khoan) | BR-VIP-09 |
| **+** | `ma_giao_dich_cong`, `cong_thanh_toan` + `UNIQUE` | NFR-SEC-11: chống xử lý trùng callback |
| **+** | `ma_goi`, `so_tien_goc_vnd`, `so_tien_giam_vnd`, `ma_giam_gia` | BR-VIP-05/07: giá cố định tại thời điểm mua, lưu vết giảm giá |
| **+** | `tao_luc`, `het_han_luc`, `thanh_toan_luc`, `hoan_tien_luc` | BR-VIP-06: hết hạn thanh toán sau 15 phút |
| **+** | `da_kich_hoat` + unique index | **BR-VIP-06: "chỉ kích hoạt một lần"** — chống cộng dồn VIP 2 lần khi cổng gọi callback trùng |
| **+** | `ghi_chu` | Vận hành |

#### Bảng phụ đã loại bỏ (không còn sử dụng)

Các bảng sau đã được loại bỏ khỏi schema theo yêu cầu đồng bộ dự án:
- `ma_giam_gia` (Lưu mã giảm giá, loại giảm, giá trị, thời gian áp dụng và giới hạn sử dụng)
- `su_dung_ma_giam_gia` (Lưu lịch sử sử dụng mã giảm giá trong từng giao dịch)
- `yeu_cau_hoan_tien` (Lưu yêu cầu hoàn tiền, lý do, số tiền và trạng thái xử lý)
- `vip_promo_codes` (Lưu mã khuyến mãi cho các gói VIP)
- `vip_manual_grants` (Lưu lịch sử cấp quyền VIP thủ công bởi quản trị viên; khóa ngoại `dang_ky_pre_ma_cap_tay_fkey` trên `dang_ky_pre.ma_cap_tay` cũng đã được gỡ bỏ)

---

## 4. View tương thích từ điển dữ liệu

Vì mã nguồn dùng `accounts`/`roles` (uuid, cần cho bảo mật phiên) trong khi tài liệu đặt tên `tai_khoan`/`vai_tro`, đã tạo **5 view** để truy vấn theo tài liệu vẫn chạy được:

| View | Mô tả |
|---|---|
| `tai_khoan` | Ánh xạ `accounts` → `ma_tai_khoan, ma_vai_tro, ho_ten, email_sdt, mat_khau_bam, trang_thai` (vai trò cao nhất: qtv > qtnd > student) |
| `vai_tro` | Ánh xạ `roles` + `quyen_mac_dinh` tổng hợp từ `role_permissions` |
| `de_thi_day_du` | Đề + số phần + số câu thực tế + tổng điểm tối đa |
| `vip_hien_hanh` | Quyền VIP còn hiệu lực tại thời điểm truy vấn (BR-VIP-04) |
| `tien_do_hoc_tap_tong_hop` | Tiến độ theo môn/chủ đề cho dashboard (FR-PROG-02/03) |

---

## 5. Chức năng đã xoá: khoá tài khoản sau 5 lần nhập sai

Theo yêu cầu, đã loại bỏ **toàn bộ** cơ chế này ở cả 6 tầng:

| Tầng | File | Thay đổi |
|---|---|---|
| CSDL | `sql/001_auth.sql` | `DROP COLUMN failed_logins`, `DROP COLUMN locked_until` |
| CSDL | `sql/008_sys_vip_foundation.sql` | Xoá setting `failed_login_threshold` |
| Repository | `auth/repositories/account.repository.ts` | Xoá `registerFailedLogin()`, đơn giản hoá `registerSuccessfulLogin()` |
| Service | `auth/services/auth.service.ts` | Xoá `FAILED_LOGIN_LOCK_INTERVAL`, xoá kiểm tra `locked_until`, xoá `LockedError` |
| Domain | `shared/domain/errors.ts` | Xoá class `LockedError` (HTTP 423) |
| Admin | `admin/accounts/*`, `admin/invitations/*` | Bỏ `locked_until = NULL, failed_logins = 0` khỏi các câu UPDATE |
| Cấu hình | `system/system.service.ts` | Bỏ `failed_login_threshold` khỏi `SETTING_RULES` |
| Frontend | `SYSVipReal.tsx`, `AppContext.tsx` | Bỏ nhãn + field `failedLoginThreshold` |
| Tài liệu | `README.md` | Đổi "khoá 5 lần sai" → rate-limit theo IP |

**Trạng thái `locked` vẫn tồn tại** — nhưng theo đúng BR-ACC-03: chỉ QTV **chủ động** khoá, bắt buộc nhập lý do (`lock_reason`), và ghi audit log.

**Chống dò mật khẩu thay thế:** `express-rate-limit` trên router `/api/auth` (60 request / 15 phút mỗi IP ở production). Đây là biện pháp phòng thủ ở tầng HTTP, không ảnh hưởng người dùng hợp lệ gõ sai vài lần.

---

## 6. File CSDL đã tạo lại

| File | Nội dung |
|---|---|
| **`database/scholyx_database.sql`** | **Script cài đặt hoàn chỉnh — 1 lần chạy, 53 bảng + 5 view + dữ liệu mẫu/kiểm thử** |
| `database/DATABASE.md` | Tài liệu này |
| `backend/sql/000–020_*.sql` | Các migration/seed riêng lẻ (giữ nguyên để chạy từng bước) |

### Cài đặt

Trên database mới, chạy duy nhất file tổng hợp:

```bash
createdb scholyx
psql -d scholyx -v ON_ERROR_STOP=1 -f database/scholyx_database.sql
```

File tổng hợp đã bao gồm dữ liệu nền cần thiết từ 017, migration nâng cấp đề thi 019 và dữ liệu seed 020. Không cần chạy lại các file này sau khi cài.

### Kiểm chứng đã chạy

```sql
SELECT count(*) FROM information_schema.tables
 WHERE table_schema='public' AND table_type='BASE TABLE';   -- 53
SELECT count(*) FROM information_schema.views
 WHERE table_schema='public';                               -- 5
SELECT count(*) FROM mon_hoc;                               -- 8
SELECT count(*) FROM de_thi;                                -- 10
SELECT count(*) FROM bai_lam
 WHERE ma_de IN ('DE_TOAN_MINH_HOA_2026', 'DE_VAT_LI_THPT_2026', 'DE_HOA_HOC_THPT_2026')
   AND trang_thai = 'da_cham';                              -- 90
SELECT count(*) FROM goi_pre;                               -- 3
SELECT count(*) FROM quyen_loi_cap;                         -- 18
```

Seed dữ liệu giữ nguyên tài khoản không thuộc bộ test; chạy lại sẽ cập nhật/tạo lại dữ liệu kiểm thử có mã định danh riêng.

---

## 7. Hạn chế còn lại (trung thực)

| Hạn chế | Ghi chú |
|---|---|
| Chưa có **tầng API** cho 21 bảng nghiệp vụ mới | Yêu cầu của bạn là *database*, không phải API. Đây là bước tiếp theo tự nhiên. |
| Chưa có **pgvector** | Sandbox không cài extension. Đã thiết kế `embedding jsonb` để nâng cấp không phá schema. |
| Chấm điểm tự động (BR-SCORE) | Đã có **cấu trúc dữ liệu** (`de_thi_phan.quy_tac_diem_dung_sai`) nhưng chưa có **thuật toán** trong code |
| Tài liệu ghi `decimal(4,2)` cho tỉ lệ 0..1 | Đã dùng `numeric(4,2)` + CHECK `BETWEEN 0 AND 1`; riêng `diem_dat`/`tong_diem` giữ thang 10 |
| `vip_plans` và `goi_pre` song song | Cố ý, để không phá API hiện có; `goi_pre.legacy_plan_id` giữ đồng bộ |
