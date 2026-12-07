-- ============================================================================
-- 013_content_domain — Phân hệ 2, 3, 4, 5 của "Cơ sở dữ liệu.pdf"
--   khoa_on_luyen · mon_hoc · chu_de · dang_ky_khoa_hoc
--   bai_giang · tien_do_bai_giang
--   ngan_hang_cau_hoi · cau_hoi
--   de_thi · cau_hoi_trong_de · bai_luyen_tap · bai_lam · cau_tra_loi
--
-- Mọi bảng/ cột dùng đúng tên trong từ điển dữ liệu. Các cột THÊM MỚI (so với
-- tài liệu) được đánh dấu "-- +" kèm mã yêu cầu SRS đã tham chiếu.
-- ============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- Phân hệ 2 — Khung môn học và Khóa ôn luyện
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS khoa_on_luyen (
  ma_khoa       text PRIMARY KEY,
  ten_khoa      text NOT NULL,
  -- + Class diagram (KhoaOnLuyen.khoiLop / trangThai) — FR-CMS-01
  khoi_lop      smallint CHECK (khoi_lop IN (10, 11, 12)),
  trang_thai    text NOT NULL DEFAULT 'draft' CHECK (trang_thai IN ('draft', 'published', 'archived')),
  mo_ta         text,
  thu_tu        integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mon_hoc (
  ma_mon        text PRIMARY KEY,
  ma_khoa       text REFERENCES khoa_on_luyen(ma_khoa) ON DELETE SET NULL,
  ten_mon       text NOT NULL,
  thu_tu        integer NOT NULL DEFAULT 0,
  -- + BR-UNI-02 / BR-SCORE-03: trọng số & thang điểm mặc định theo môn
  he_so_diem    numeric(4,2) NOT NULL DEFAULT 1.00 CHECK (he_so_diem > 0),
  la_mon_bat_buoc boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mon_hoc_khoa_idx ON mon_hoc (ma_khoa, thu_tu);

CREATE TABLE IF NOT EXISTS chu_de (
  ma_chu_de     text PRIMARY KEY,
  ma_mon        text NOT NULL REFERENCES mon_hoc(ma_mon) ON DELETE CASCADE,
  ten_chu_de    text NOT NULL,
  la_trong_tam  boolean NOT NULL DEFAULT false,
  -- + FR-CMS-01: thứ tự hiển thị, ẩn/hiện, chương cha
  ma_chu_de_cha text REFERENCES chu_de(ma_chu_de) ON DELETE SET NULL,
  khoi_lop      smallint CHECK (khoi_lop IN (10, 11, 12)),
  thu_tu        integer NOT NULL DEFAULT 0,
  trang_thai    text NOT NULL DEFAULT 'published' CHECK (trang_thai IN ('draft', 'published', 'archived')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chu_de_mon_idx ON chu_de (ma_mon, thu_tu);
CREATE INDEX IF NOT EXISTS chu_de_trong_tam_idx ON chu_de (ma_mon) WHERE la_trong_tam;

CREATE TABLE IF NOT EXISTS dang_ky_khoa_hoc (
  ma_dang_ky    text PRIMARY KEY,
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ma_khoa       text NOT NULL REFERENCES khoa_on_luyen(ma_khoa) ON DELETE CASCADE,
  ngay_dang_ky  timestamptz NOT NULL DEFAULT now(),
  trang_thai    text NOT NULL DEFAULT 'active' CHECK (trang_thai IN ('active', 'expired', 'cancelled')),
  -- + hạn dùng khóa; NULL = không giới hạn
  ngay_het_han  timestamptz,
  -- Một học sinh không đăng ký trùng cùng một khóa khi đang active.
  UNIQUE (ma_tai_khoan, ma_khoa, ngay_dang_ky)
);
CREATE INDEX IF NOT EXISTS dang_ky_khoa_hoc_account_idx ON dang_ky_khoa_hoc (ma_tai_khoan, trang_thai);
CREATE UNIQUE INDEX IF NOT EXISTS dang_ky_khoa_hoc_active_uidx
  ON dang_ky_khoa_hoc (ma_tai_khoan, ma_khoa) WHERE trang_thai = 'active';

-- ---------------------------------------------------------------------------
-- Phân hệ 3 — Bài giảng và Tiến độ
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bai_giang (
  ma_bai_giang  text PRIMARY KEY,
  ma_chu_de     text NOT NULL REFERENCES chu_de(ma_chu_de) ON DELETE CASCADE,
  tieu_de       text NOT NULL,
  noi_dung      text NOT NULL DEFAULT '',
  -- + Class diagram (BaiGiang.trangThai / mucTruyCap) — FR-CMS-02, FR-CMS-03, BR-CONT-01
  trang_thai    text NOT NULL DEFAULT 'draft' CHECK (trang_thai IN ('draft', 'published', 'archived')),
  muc_truy_cap  text NOT NULL DEFAULT 'free' CHECK (muc_truy_cap IN ('public', 'free', 'vip')),
  -- + FR-CONT-04: tài nguyên đính kèm (ảnh, video, tệp) dạng mảng json
  tep_dinh_kem  jsonb NOT NULL DEFAULT '[]'::jsonb,
  thoi_luong_phut integer CHECK (thoi_luong_phut IS NULL OR thoi_luong_phut >= 0),
  thu_tu        integer NOT NULL DEFAULT 0,
  phien_ban     integer NOT NULL DEFAULT 1,
  created_by    uuid REFERENCES accounts(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bai_giang_chu_de_idx ON bai_giang (ma_chu_de, thu_tu);
CREATE INDEX IF NOT EXISTS bai_giang_published_idx ON bai_giang (trang_thai, muc_truy_cap);
-- FR-CONT-05: tìm kiếm tiếng Việt không dấu / gần đúng
CREATE INDEX IF NOT EXISTS bai_giang_tieu_de_trgm ON bai_giang USING gin (tieu_de gin_trgm_ops);

CREATE TABLE IF NOT EXISTS tien_do_bai_giang (
  ma_tien_do    text PRIMARY KEY,
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ma_bai_giang  text NOT NULL REFERENCES bai_giang(ma_bai_giang) ON DELETE CASCADE,
  da_hoan_thanh boolean NOT NULL DEFAULT false,
  lan_hoc_cuoi  timestamptz NOT NULL DEFAULT now(),
  -- + FR-CONT-07 / FR-CONT-08: yêu thích, ghi chú, tiến độ đọc
  la_yeu_thich  boolean NOT NULL DEFAULT false,
  ghi_chu       text,
  tien_do_doc   smallint NOT NULL DEFAULT 0 CHECK (tien_do_doc BETWEEN 0 AND 100),
  so_lan_hoc    integer NOT NULL DEFAULT 0 CHECK (so_lan_hoc >= 0),
  UNIQUE (ma_tai_khoan, ma_bai_giang)
);
CREATE INDEX IF NOT EXISTS tien_do_bai_giang_account_idx ON tien_do_bai_giang (ma_tai_khoan, lan_hoc_cuoi DESC);

-- ---------------------------------------------------------------------------
-- Phân hệ 4 — Ngân hàng câu hỏi phân cấp
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ngan_hang_cau_hoi (
  ma_ngan_hang  text PRIMARY KEY,
  ten_ngan_hang text NOT NULL,
  -- + FR-CMS-04: ngân hàng gắn môn/chủ đề, mức truy cập, trạng thái
  ma_mon        text REFERENCES mon_hoc(ma_mon) ON DELETE SET NULL,
  ma_chu_de     text REFERENCES chu_de(ma_chu_de) ON DELETE SET NULL,
  muc_truy_cap  text NOT NULL DEFAULT 'free' CHECK (muc_truy_cap IN ('public', 'free', 'vip')),
  trang_thai    text NOT NULL DEFAULT 'active' CHECK (trang_thai IN ('active', 'archived')),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cau_hoi (
  ma_cau_hoi        text PRIMARY KEY,
  ma_ngan_hang      text REFERENCES ngan_hang_cau_hoi(ma_ngan_hang) ON DELETE SET NULL,
  ma_chu_de         text NOT NULL REFERENCES chu_de(ma_chu_de) ON DELETE RESTRICT,
  noi_dung          text NOT NULL,
  dinh_dang_cau     text NOT NULL CHECK (dinh_dang_cau IN ('nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan')),
  muc_do            text NOT NULL CHECK (muc_do IN ('biet', 'hieu', 'van_dung')),
  du_lieu_cau_hoi   jsonb NOT NULL DEFAULT '{}'::jsonb,
  dap_an_dung       jsonb NOT NULL DEFAULT '{}'::jsonb,
  loi_giai          text,
  da_duyet          boolean NOT NULL DEFAULT false,
  -- + Class diagram (CauHoi.phienBan / taoPhienBanMoi) — BR-CONT-04
  phien_ban         integer NOT NULL DEFAULT 1 CHECK (phien_ban >= 1),
  ma_cau_hoi_goc    text REFERENCES cau_hoi(ma_cau_hoi) ON DELETE SET NULL,
  -- + BR-CONT-03: sai số cho phép với đáp án số của câu trả lời ngắn
  sai_so_cho_phep   numeric(10,6) CHECK (sai_so_cho_phep IS NULL OR sai_so_cho_phep >= 0),
  -- + FR-CMS-14: hướng dẫn chấm cho câu tự luận
  huong_dan_cham    text,
  -- + FR-CMS-04: thẻ phân loại; FR-CMS-03: mức truy cập
  the               text[] NOT NULL DEFAULT '{}',
  muc_truy_cap      text NOT NULL DEFAULT 'free' CHECK (muc_truy_cap IN ('public', 'free', 'vip')),
  -- BR-CONT-01 / FR-CMS-06: Nháp → Đã xuất bản → Lưu trữ
  trang_thai        text NOT NULL DEFAULT 'draft' CHECK (trang_thai IN ('draft', 'published', 'archived')),
  created_by        uuid REFERENCES accounts(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  -- BR-CONT-02: câu đã duyệt phải có đáp án và chủ đề & lời giải/hướng dẫn chấm.
  CONSTRAINT cau_hoi_publish_needs_answer CHECK (
    trang_thai <> 'published'
    OR (dap_an_dung <> '{}'::jsonb AND loi_giai IS NOT NULL)
  ),
  -- BR-CONT-03: nhiều lựa chọn phải đúng 4 phương án.
  CONSTRAINT cau_hoi_mcq_four_options CHECK (
    dinh_dang_cau <> 'nhieu_lua_chon'
    OR jsonb_typeof(du_lieu_cau_hoi -> 'phuong_an') IS DISTINCT FROM 'array'
    OR jsonb_array_length(du_lieu_cau_hoi -> 'phuong_an') = 4
  )
);
CREATE INDEX IF NOT EXISTS cau_hoi_chu_de_idx ON cau_hoi (ma_chu_de, muc_do, dinh_dang_cau);
CREATE INDEX IF NOT EXISTS cau_hoi_published_idx ON cau_hoi (trang_thai, da_duyet) WHERE trang_thai = 'published';
CREATE INDEX IF NOT EXISTS cau_hoi_the_idx ON cau_hoi USING gin (the);
CREATE INDEX IF NOT EXISTS cau_hoi_goc_idx ON cau_hoi (ma_cau_hoi_goc);

-- ---------------------------------------------------------------------------
-- Phân hệ 5 — Đề thi, Đánh giá đầu vào và Bài làm
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS khuon_mau_de (
  ma_khuon      text PRIMARY KEY,
  ten_khuon     text NOT NULL,
  muc_dich      text NOT NULL DEFAULT '',
  -- + Class diagram KhuonMauDe: thuộc tính khung đề — FR-CMS-09/10
  ma_mon        text REFERENCES mon_hoc(ma_mon) ON DELETE SET NULL,
  loai_de       text CHECK (loai_de IN ('kiem_tra_dau_vao', 'luyen_de', 'thi_thu', 'chuyen_de')),
  thoi_luong_phut integer CHECK (thoi_luong_phut IS NULL OR thoi_luong_phut > 0),
  thang_diem    numeric(4,2) NOT NULL DEFAULT 10.00 CHECK (thang_diem > 0),
  nguong_dat    numeric(4,2) NOT NULL DEFAULT 5.00 CHECK (nguong_dat >= 0),
  khong_lap_cau boolean NOT NULL DEFAULT true,
  trang_thai    text NOT NULL DEFAULT 'active' CHECK (trang_thai IN ('active', 'archived')),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tieu_chi_ma_tran (
  id            bigserial PRIMARY KEY,
  ma_khuon      text NOT NULL REFERENCES khuon_mau_de(ma_khuon) ON DELETE CASCADE,
  dinh_dang_cau text NOT NULL CHECK (dinh_dang_cau IN ('nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan')),
  muc_do        text NOT NULL CHECK (muc_do IN ('biet', 'hieu', 'van_dung')),
  so_cau        integer NOT NULL CHECK (so_cau >= 0),
  -- + Class diagram TieuChiMaTran.diemMoiCau + maMon/maChuDe — FR-CMS-09/10
  diem_moi_cau  numeric(4,2) CHECK (diem_moi_cau IS NULL OR diem_moi_cau >= 0),
  ma_mon        text REFERENCES mon_hoc(ma_mon) ON DELETE SET NULL,
  ma_chu_de     text REFERENCES chu_de(ma_chu_de) ON DELETE SET NULL,
  phan_thi      text CHECK (phan_thi IN ('phan_I', 'phan_II', 'phan_III'))
);
-- Ghi chú: KHÔNG dùng UNIQUE(...) ở đây vì ma_chu_de là nullable — trong SQL,
-- NULL không bao giờ "bằng" NULL nên ON CONFLICT sẽ không bao giờ kích hoạt và
-- seed chạy lại sẽ nhân đôi dữ liệu. Dùng UNIQUE NULLS NOT DISTINCT (PG 15+).
DROP INDEX IF EXISTS tieu_chi_ma_tran_dedup_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS tieu_chi_ma_tran_dedup_uidx
  ON tieu_chi_ma_tran (ma_khuon, dinh_dang_cau, muc_do, phan_thi, ma_chu_de)
  NULLS NOT DISTINCT;
CREATE INDEX IF NOT EXISTS tieu_chi_ma_tran_khuon_idx ON tieu_chi_ma_tran (ma_khuon);

CREATE TABLE IF NOT EXISTS de_thi (
  ma_de             text PRIMARY KEY,
  ma_mon            text NOT NULL REFERENCES mon_hoc(ma_mon) ON DELETE RESTRICT,
  tieu_de           text NOT NULL,
  loai_de           text NOT NULL CHECK (loai_de IN ('kiem_tra_dau_vao', 'luyen_de', 'thi_thu', 'chuyen_de')),
  thoi_gian_phut    integer NOT NULL DEFAULT 50 CHECK (thoi_gian_phut > 0),
  trang_thai        text NOT NULL DEFAULT 'draft' CHECK (trang_thai IN ('draft', 'published', 'archived')),
  -- + Class diagram DeThi (thangDiem, nguongDat, phienBan) — BR-SCORE-01/02
  ten_de            text,
  thang_diem        numeric(4,2) NOT NULL DEFAULT 10.00 CHECK (thang_diem > 0),
  nguong_dat        numeric(4,2) NOT NULL DEFAULT 5.00 CHECK (nguong_dat >= 0),
  phien_ban         integer NOT NULL DEFAULT 1 CHECK (phien_ban >= 1),
  -- + FR-CMS-12: thuộc tính đề
  nam               smallint,
  so_lan_lam_toi_da integer CHECK (so_lan_lam_toi_da IS NULL OR so_lan_lam_toi_da > 0),
  mo_luc            timestamptz,
  dong_luc          timestamptz,
  xao_tron_cau      boolean NOT NULL DEFAULT false,
  xao_tron_phuong_an boolean NOT NULL DEFAULT false,
  hien_dap_an       text NOT NULL DEFAULT 'sau_khi_nop' CHECK (hien_dap_an IN ('sau_khi_nop', 'sau_khi_dong', 'khong_hien')),
  muc_truy_cap      text NOT NULL DEFAULT 'free' CHECK (muc_truy_cap IN ('public', 'free', 'vip')),
  ma_khuon          text REFERENCES khuon_mau_de(ma_khuon) ON DELETE SET NULL,
  ma_khoa           text REFERENCES khoa_on_luyen(ma_khoa) ON DELETE SET NULL,
  quy_tac_cham_diem jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by        uuid REFERENCES accounts(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT de_thi_window CHECK (mo_luc IS NULL OR dong_luc IS NULL OR dong_luc > mo_luc)
);
CREATE INDEX IF NOT EXISTS de_thi_mon_loai_idx ON de_thi (ma_mon, loai_de, trang_thai);
CREATE INDEX IF NOT EXISTS de_thi_dau_vao_idx ON de_thi (loai_de) WHERE loai_de = 'kiem_tra_dau_vao';

CREATE TABLE IF NOT EXISTS cau_hoi_trong_de (
  id             bigserial PRIMARY KEY,
  ma_de          text NOT NULL REFERENCES de_thi(ma_de) ON DELETE CASCADE,
  ma_cau_hoi     text NOT NULL REFERENCES cau_hoi(ma_cau_hoi) ON DELETE RESTRICT,
  phan_thi       text NOT NULL CHECK (phan_thi IN ('phan_I', 'phan_II', 'phan_III')),
  thu_tu         integer NOT NULL,
  diem_toi_da    numeric(4,2) NOT NULL CHECK (diem_toi_da >= 0),
  -- + Class diagram CauHoiTrongDe.phienBanCauHoi — BR-EXAM-02 (chốt đề tại thời điểm bắt đầu)
  phien_ban_cau_hoi integer NOT NULL DEFAULT 1,
  UNIQUE (ma_de, ma_cau_hoi),
  UNIQUE (ma_de, thu_tu)
);
CREATE INDEX IF NOT EXISTS cau_hoi_trong_de_de_idx ON cau_hoi_trong_de (ma_de, phan_thi, thu_tu);

CREATE TABLE IF NOT EXISTS bai_luyen_tap (
  ma_bai        text PRIMARY KEY,
  ma_chu_de     text NOT NULL REFERENCES chu_de(ma_chu_de) ON DELETE CASCADE,
  ten_bai       text NOT NULL,
  so_cau        integer NOT NULL DEFAULT 0 CHECK (so_cau >= 0),
  -- + Class diagram BaiLuyenTap.mucDo — FR-PRAC-01
  muc_do        text CHECK (muc_do IN ('biet', 'hieu', 'van_dung', 'hon_hop')),
  dinh_dang_cau text CHECK (dinh_dang_cau IN ('nhieu_lua_chon', 'dung_sai', 'tra_loi_ngan', 'hon_hop')),
  ma_mon        text REFERENCES mon_hoc(ma_mon) ON DELETE SET NULL,
  che_do_hoc    boolean NOT NULL DEFAULT false,
  muc_truy_cap  text NOT NULL DEFAULT 'free' CHECK (muc_truy_cap IN ('public', 'free', 'vip')),
  trang_thai    text NOT NULL DEFAULT 'published' CHECK (trang_thai IN ('draft', 'published', 'archived')),
  created_by    uuid REFERENCES accounts(id),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bai_luyen_tap_chu_de_idx ON bai_luyen_tap (ma_chu_de, trang_thai);

-- + Bảng lưu bộ câu hỏi của bài luyện tập mẫu (`ma_bai`) hoặc bộ câu hỏi đã random cho từng lượt làm bài (`ma_bai_lam`).
CREATE TABLE IF NOT EXISTS bai_lam (
  ma_bai_lam         text PRIMARY KEY,
  ma_tai_khoan       uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ma_de              text REFERENCES de_thi(ma_de) ON DELETE SET NULL,
  ma_bai_luyen_tap   text REFERENCES bai_luyen_tap(ma_bai) ON DELETE SET NULL,
  thoi_gian_bat_dau  timestamptz NOT NULL DEFAULT now(),
  thoi_gian_nop      timestamptz,
  tong_diem          numeric(4,2),
  trang_thai         text NOT NULL DEFAULT 'dang_lam' CHECK (trang_thai IN ('dang_lam', 'da_nop', 'cho_cham', 'da_cham')),
  han_nop_luc        timestamptz,
  diem_theo_chu_de   jsonb NOT NULL DEFAULT '{}'::jsonb,
  diem_tam_tinh      numeric(4,2),
  so_cau_dung        integer NOT NULL DEFAULT 0 CHECK (so_cau_dung >= 0),
  so_cau_sai         integer NOT NULL DEFAULT 0 CHECK (so_cau_sai >= 0),
  so_cau_bo_trong    integer NOT NULL DEFAULT 0 CHECK (so_cau_bo_trong >= 0),
  thoi_gian_lam_giay integer CHECK (thoi_gian_lam_giay IS NULL OR thoi_gian_lam_giay >= 0),
  phien_ban_de       integer NOT NULL DEFAULT 1,
  la_lam_thu         boolean NOT NULL DEFAULT false,
  che_do             text NOT NULL DEFAULT 'luyen_tap' CHECK (che_do IN ('luyen_tap', 'thi_thu', 'kiem_tra_dau_vao', 'lam_thu')),
  tieu_chi_luyen_tap jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT bai_lam_mot_nguon CHECK (ma_de IS NOT NULL OR ma_bai_luyen_tap IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS bai_lam_open_exam_uidx
  ON bai_lam (ma_tai_khoan, ma_de) WHERE trang_thai = 'dang_lam' AND ma_de IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS bai_lam_open_practice_uidx
  ON bai_lam (ma_tai_khoan, ma_bai_luyen_tap) WHERE trang_thai = 'dang_lam' AND ma_bai_luyen_tap IS NOT NULL;
CREATE INDEX IF NOT EXISTS bai_lam_account_idx ON bai_lam (ma_tai_khoan, thoi_gian_bat_dau DESC);
CREATE INDEX IF NOT EXISTS bai_lam_de_idx ON bai_lam (ma_de, tong_diem DESC) WHERE trang_thai IN ('da_nop', 'da_cham');

CREATE TABLE IF NOT EXISTS bai_luyen_tap_cau_hoi (
  id                  bigserial PRIMARY KEY,
  ma_bai              text REFERENCES bai_luyen_tap(ma_bai) ON DELETE CASCADE,
  ma_bai_lam          text REFERENCES bai_lam(ma_bai_lam) ON DELETE CASCADE,
  ma_cau_hoi          text NOT NULL REFERENCES cau_hoi(ma_cau_hoi) ON DELETE CASCADE,
  thu_tu              integer NOT NULL DEFAULT 0,
  diem_toi_da         numeric(4,2) NOT NULL DEFAULT 0.25 CHECK (diem_toi_da >= 0),
  snapshot_cau_hoi    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_attempt_question_uidx
  ON bai_luyen_tap_cau_hoi (ma_bai_lam, ma_cau_hoi)
  WHERE ma_bai_lam IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_attempt_order_uidx
  ON bai_luyen_tap_cau_hoi (ma_bai_lam, thu_tu)
  WHERE ma_bai_lam IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_template_question_uidx
  ON bai_luyen_tap_cau_hoi (ma_bai, ma_cau_hoi)
  WHERE ma_bai IS NOT NULL AND ma_bai_lam IS NULL;
CREATE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_bai_lam_idx
  ON bai_luyen_tap_cau_hoi (ma_bai_lam, thu_tu);
CREATE INDEX IF NOT EXISTS cau_hoi_practice_filter_idx
  ON cau_hoi (ma_chu_de, muc_do, dinh_dang_cau, muc_truy_cap)
  WHERE trang_thai = 'published';

CREATE TABLE IF NOT EXISTS cau_tra_loi (
  ma_cau_tra_loi  bigserial PRIMARY KEY,
  ma_bai_lam      text NOT NULL REFERENCES bai_lam(ma_bai_lam) ON DELETE CASCADE,
  ma_cau_hoi      text NOT NULL REFERENCES cau_hoi(ma_cau_hoi) ON DELETE RESTRICT,
  dap_an_da_luu   jsonb NOT NULL DEFAULT '{}'::jsonb,
  diem_dat        numeric(4,2) NOT NULL DEFAULT 0 CHECK (diem_dat >= 0),
  -- + Class diagram CauTraLoi.thuTuHienThi — FR-EXAM-04 (xáo trộn)
  thu_tu_hien_thi integer,
  -- + BR-SCORE-04: chi tiết đúng/sai từng ý a,b,c,d của câu Đúng/Sai
  dung_sai_tung_y jsonb NOT NULL DEFAULT '{}'::jsonb,
  diem_toi_da     numeric(4,2) NOT NULL DEFAULT 0 CHECK (diem_toi_da >= 0),
  -- + FR-PRAC-04 / FR-PRAC-12: đánh dấu xem lại
  danh_dau_xem_lai boolean NOT NULL DEFAULT false,
  UNIQUE (ma_bai_lam, ma_cau_hoi)
);
CREATE INDEX IF NOT EXISTS cau_tra_loi_bai_lam_idx ON cau_tra_loi (ma_bai_lam);
CREATE INDEX IF NOT EXISTS cau_tra_loi_cau_hoi_idx ON cau_tra_loi (ma_cau_hoi);

-- + Sổ câu sai (FR-PRAC-09) — ngoài từ điển, suy ra từ cau_tra_loi nhưng cần
--   bảng riêng để đánh dấu "đã khắc phục" và giới hạn 50 câu với cấp Miễn phí.
CREATE TABLE IF NOT EXISTS so_cau_sai (
  id            bigserial PRIMARY KEY,
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ma_cau_hoi    text NOT NULL REFERENCES cau_hoi(ma_cau_hoi) ON DELETE CASCADE,
  ma_bai_lam    text REFERENCES bai_lam(ma_bai_lam) ON DELETE SET NULL,
  so_lan_sai    integer NOT NULL DEFAULT 1 CHECK (so_lan_sai > 0),
  da_khac_phuc  boolean NOT NULL DEFAULT false,
  lan_sai_cuoi  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ma_tai_khoan, ma_cau_hoi)
);
CREATE INDEX IF NOT EXISTS so_cau_sai_account_idx ON so_cau_sai (ma_tai_khoan, da_khac_phuc, lan_sai_cuoi DESC);

-- + BR-EXAM-09: nhật ký chấm lại (điểm cũ, điểm mới, lý do, người thực hiện).
CREATE TABLE IF NOT EXISTS lich_su_cham_lai (
  id            bigserial PRIMARY KEY,
  ma_bai_lam    text NOT NULL REFERENCES bai_lam(ma_bai_lam) ON DELETE CASCADE,
  diem_cu       numeric(4,2),
  diem_moi      numeric(4,2),
  ly_do         text NOT NULL,
  nguoi_thuc_hien uuid REFERENCES accounts(id),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lich_su_cham_lai_bai_idx ON lich_su_cham_lai (ma_bai_lam, created_at DESC);

COMMIT;
