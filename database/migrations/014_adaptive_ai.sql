-- ============================================================================
-- 014_adaptive_ai — Phân hệ 6: Học tập cá nhân hóa, AI Adaptive, Trợ lý AI, RAG
--   ho_so_hoc_tap · muc_tieu_mon_hoc · lo_trinh_hoc_tap · chang_hoc_tap
--   nhiem_vu_hoc_tap · tien_do_chu_de · phien_hoi_thoai · tin_nhan_ai
--   tai_lieu_tri_thuc (+ tai_lieu_tri_thuc_doan cho RAG)
--
-- Cột "-- +" = bổ sung so với từ điển, kèm mã yêu cầu SRS.
-- ============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- Hồ sơ, mục tiêu, mức thành thạo
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ho_so_hoc_tap (
  ma_ho_so            text PRIMARY KEY,
  -- Từ điển ghi "FK ho_so_hoc_tap (Unique)" — hiểu là 1-1 với tai_khoan.
  ma_tai_khoan        uuid NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
  ma_bai_lam_dau_vao  text REFERENCES bai_lam(ma_bai_lam) ON DELETE SET NULL,
  lop_dang_hoc        smallint NOT NULL DEFAULT 12 CHECK (lop_dang_hoc IN (10, 11, 12)),
  ngay_thi_muc_tieu   date,
  so_phut_hoc_moi_ngay integer NOT NULL DEFAULT 60 CHECK (so_phut_hoc_moi_ngay > 0),
  -- + Class diagram HoSoHocTap.ngayNghi (Set<Date>) — FR-PERS-06
  ngay_nghi           date[] NOT NULL DEFAULT '{}',
  -- + FR-PRO-08: tắt dùng dữ liệu học tập để cá nhân hóa AI
  cho_phep_ca_nhan_hoa_ai boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS muc_tieu_mon_hoc (
  ma_muc_tieu        text PRIMARY KEY,
  ma_ho_so           text NOT NULL REFERENCES ho_so_hoc_tap(ma_ho_so) ON DELETE CASCADE,
  ma_mon             text NOT NULL REFERENCES mon_hoc(ma_mon) ON DELETE CASCADE,
  diem_muc_tieu      numeric(4,2) NOT NULL CHECK (diem_muc_tieu >= 0 AND diem_muc_tieu <= 10),
  du_thi_tot_nghiep  boolean NOT NULL DEFAULT false,
  muc_uu_tien        smallint NOT NULL DEFAULT 2 CHECK (muc_uu_tien BETWEEN 1 AND 3),
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ma_ho_so, ma_mon)
);

CREATE TABLE IF NOT EXISTS lo_trinh_hoc_tap (
  ma_lo_trinh        text PRIMARY KEY,
  ma_ho_so           text NOT NULL REFERENCES ho_so_hoc_tap(ma_ho_so) ON DELETE CASCADE,
  phien_ban          integer NOT NULL DEFAULT 1 CHECK (phien_ban >= 1),
  danh_gia_diem_yeu  jsonb NOT NULL DEFAULT '{}'::jsonb,
  dang_ap_dung       boolean NOT NULL DEFAULT true,
  -- + Class diagram LoTrinhHocTap (ngayBatDau, ngayKetThuc) — FR-PERS-04
  ngay_bat_dau       date NOT NULL DEFAULT CURRENT_DATE,
  ngay_ket_thuc      date,
  -- + BR-PERS-04: cảnh báo khi thời gian không đủ cho toàn bộ chủ đề ưu tiên
  canh_bao_thieu_thoi_gian boolean NOT NULL DEFAULT false,
  ghi_chu            text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lo_trinh_window CHECK (ngay_ket_thuc IS NULL OR ngay_ket_thuc >= ngay_bat_dau)
);
-- Chỉ một lộ trình đang áp dụng trên mỗi hồ sơ (từ điển: dang_ap_dung).
CREATE UNIQUE INDEX IF NOT EXISTS lo_trinh_dang_ap_dung_uidx
  ON lo_trinh_hoc_tap (ma_ho_so) WHERE dang_ap_dung;
CREATE UNIQUE INDEX IF NOT EXISTS lo_trinh_phien_ban_uidx ON lo_trinh_hoc_tap (ma_ho_so, phien_ban);

CREATE TABLE IF NOT EXISTS chang_hoc_tap (
  ma_chang           text PRIMARY KEY,
  ma_lo_trinh        text NOT NULL REFERENCES lo_trinh_hoc_tap(ma_lo_trinh) ON DELETE CASCADE,
  thu_tu             integer NOT NULL CHECK (thu_tu > 0),
  loai_chang         text NOT NULL
    CHECK (loai_chang IN ('lay_goc_nhan_biet', 'ren_thong_hieu', 'luyen_van_dung')),
  muc_tieu_can_dat   text NOT NULL DEFAULT '',
  trang_thai         text NOT NULL DEFAULT 'chua_hoc'
    CHECK (trang_thai IN ('chua_hoc', 'dang_hoc', 'hoan_thanh', 'tre_han')),
  -- + Class diagram ChangHocTap.nguongDat + ngày kế hoạch — FR-PERS-04
  nguong_dat         numeric(4,2) CHECK (nguong_dat IS NULL OR (nguong_dat >= 0 AND nguong_dat <= 1)),
  ngay_bat_dau       date,
  ngay_ket_thuc      date,
  UNIQUE (ma_lo_trinh, thu_tu)
);
CREATE INDEX IF NOT EXISTS chang_hoc_tap_lo_trinh_idx ON chang_hoc_tap (ma_lo_trinh, thu_tu);

CREATE TABLE IF NOT EXISTS nhiem_vu_hoc_tap (
  ma_nhiem_vu        text PRIMARY KEY,
  ma_chang           text NOT NULL REFERENCES chang_hoc_tap(ma_chang) ON DELETE CASCADE,
  ma_chu_de          text NOT NULL REFERENCES chu_de(ma_chu_de) ON DELETE CASCADE,
  tuan               integer NOT NULL CHECK (tuan > 0),
  ngay_hoc           date NOT NULL,
  ly_do_de_xuat      text,
  -- + Class diagram NhiemVuHocTap (thuTuTrongNgay, soPhutDuKien, trangThai) — FR-PERS-07
  thu_tu_trong_ngay  integer NOT NULL DEFAULT 1 CHECK (thu_tu_trong_ngay > 0),
  so_phut_du_kien    integer CHECK (so_phut_du_kien IS NULL OR so_phut_du_kien > 0),
  trang_thai         text NOT NULL DEFAULT 'chua_lam'
    CHECK (trang_thai IN ('chua_lam', 'hoan_thanh', 'tre_han', 'bo_qua')),
  -- + liên kết tới nội dung cụ thể được đề xuất (bài giảng / bài luyện tập / đề)
  ma_bai_giang       text REFERENCES bai_giang(ma_bai_giang) ON DELETE SET NULL,
  ma_bai_luyen_tap   text REFERENCES bai_luyen_tap(ma_bai) ON DELETE SET NULL,
  ma_de              text REFERENCES de_thi(ma_de) ON DELETE SET NULL,
  hoan_thanh_luc     timestamptz,
  UNIQUE (ma_chang, ngay_hoc, thu_tu_trong_ngay)
);
CREATE INDEX IF NOT EXISTS nhiem_vu_hoc_tap_ngay_idx ON nhiem_vu_hoc_tap (ngay_hoc, trang_thai);
CREATE INDEX IF NOT EXISTS nhiem_vu_hoc_tap_chang_idx ON nhiem_vu_hoc_tap (ma_chang, tuan);

CREATE TABLE IF NOT EXISTS tien_do_chu_de (
  id                 bigserial PRIMARY KEY,
  ma_ho_so           text NOT NULL REFERENCES ho_so_hoc_tap(ma_ho_so) ON DELETE CASCADE,
  ma_chu_de          text NOT NULL REFERENCES chu_de(ma_chu_de) ON DELETE CASCADE,
  ti_le_dung_biet    numeric(4,2) NOT NULL DEFAULT 0 CHECK (ti_le_dung_biet BETWEEN 0 AND 1),
  ti_le_dung_hieu    numeric(4,2) NOT NULL DEFAULT 0 CHECK (ti_le_dung_hieu BETWEEN 0 AND 1),
  ti_le_dung_van_dung numeric(4,2) NOT NULL DEFAULT 0 CHECK (ti_le_dung_van_dung BETWEEN 0 AND 1),
  muc_thanh_thao     numeric(4,2) NOT NULL DEFAULT 0 CHECK (muc_thanh_thao BETWEEN 0 AND 1),
  cap_do             text NOT NULL DEFAULT 'chua_du_du_lieu'
    CHECK (cap_do IN ('yeu', 'trung_binh', 'kha', 'tot', 'chua_du_du_lieu')),
  -- + Class diagram TienDoChuDe (soCauGanNhat, tyLeBaiDaHoc, capNhatLuc)
  --   — BR-PERS-01: chỉ kết luận khi có tối thiểu 10 câu trong 30 câu gần nhất
  so_cau_gan_nhat    integer NOT NULL DEFAULT 0 CHECK (so_cau_gan_nhat >= 0),
  ty_le_bai_da_hoc   numeric(4,2) NOT NULL DEFAULT 0 CHECK (ty_le_bai_da_hoc BETWEEN 0 AND 1),
  cap_nhat_luc       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ma_ho_so, ma_chu_de)
);
CREATE INDEX IF NOT EXISTS tien_do_chu_de_yeu_idx ON tien_do_chu_de (ma_ho_so, muc_thanh_thao) WHERE cap_do = 'yeu';

-- ---------------------------------------------------------------------------
-- Trợ lý AI (RAG) — Phân hệ 6 phần hội thoại
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS phien_hoi_thoai (
  ma_phien           text PRIMARY KEY,
  ma_tai_khoan       uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  tieu_de            text NOT NULL DEFAULT 'Hội thoại mới',
  tao_luc            timestamptz NOT NULL DEFAULT now(),
  -- + BR-AI-05: lưu 12 tháng kể từ tin nhắn cuối; xoá mềm khi học sinh xoá
  tin_nhan_cuoi_luc  timestamptz,
  xoa_luc            timestamptz,
  -- + FR-AI-07: hội thoại gắn ngữ cảnh một câu hỏi cụ thể
  ma_cau_hoi_ngu_canh text REFERENCES cau_hoi(ma_cau_hoi) ON DELETE SET NULL,
  so_tin_nhan        integer NOT NULL DEFAULT 0 CHECK (so_tin_nhan >= 0)
);
CREATE INDEX IF NOT EXISTS phien_hoi_thoai_account_idx ON phien_hoi_thoai (ma_tai_khoan, tao_luc DESC);

CREATE TABLE IF NOT EXISTS tin_nhan_ai (
  ma_tin_nhan        bigserial PRIMARY KEY,
  ma_phien           text NOT NULL REFERENCES phien_hoi_thoai(ma_phien) ON DELETE CASCADE,
  ben_gui            text NOT NULL CHECK (ben_gui IN ('hoc_sinh', 'ai')),
  noi_dung           text NOT NULL,
  nguon_trich_dan    jsonb NOT NULL DEFAULT '[]'::jsonb,
  tao_luc            timestamptz NOT NULL DEFAULT now(),
  -- + Class diagram TinNhanAI (huuIch, baoCaoSai) — FR-AI-09
  huu_ich            boolean,
  bao_cao_sai        text,
  bao_cao_luc        timestamptz,
  -- + FR-AI-06: cho phép huỷ yêu cầu đang chờ
  da_huy             boolean NOT NULL DEFAULT false,
  -- + chi phí/độ trễ để giám sát chất lượng AI
  do_tre_ms          integer CHECK (do_tre_ms IS NULL OR do_tre_ms >= 0),
  so_token           integer CHECK (so_token IS NULL OR so_token >= 0)
);
CREATE INDEX IF NOT EXISTS tin_nhan_ai_phien_idx ON tin_nhan_ai (ma_phien, ma_tin_nhan);
CREATE INDEX IF NOT EXISTS tin_nhan_ai_bao_cao_idx ON tin_nhan_ai (bao_cao_luc DESC) WHERE bao_cao_sai IS NOT NULL;

-- + BR-AI-04: hạn mức lượt hỏi theo ngày (Miễn phí 10 / VIP 50).
CREATE TABLE IF NOT EXISTS han_muc_ai_ngay (
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ngay          date NOT NULL,
  so_luot       integer NOT NULL DEFAULT 0 CHECK (so_luot >= 0),
  PRIMARY KEY (ma_tai_khoan, ngay)
);

CREATE TABLE IF NOT EXISTS tai_lieu_tri_thuc (
  ma_tai_lieu        text PRIMARY KEY,
  ten_tai_lieu       text NOT NULL,
  noi_dung           text NOT NULL DEFAULT '',
  -- + FR-CMS-16: siêu dữ liệu bắt buộc (môn, lớp, chủ đề, nguồn, giấy phép)
  ma_chu_de          text REFERENCES chu_de(ma_chu_de) ON DELETE SET NULL,
  ma_mon             text REFERENCES mon_hoc(ma_mon) ON DELETE SET NULL,
  khoi_lop           smallint CHECK (khoi_lop IN (10, 11, 12)),
  nguon              text,
  giay_phep          text,
  loai_tep           text NOT NULL DEFAULT 'txt' CHECK (loai_tep IN ('pdf', 'docx', 'txt', 'html', 'md')),
  duong_dan_tep      text,
  -- + FR-CMS-17: chỉ tài liệu Đã duyệt mới dùng cho AI; thu hồi phải ngừng ngay
  trang_thai         text NOT NULL DEFAULT 'draft'
    CHECK (trang_thai IN ('draft', 'processing', 'approved', 'revoked', 'archived')),
  da_duyet           boolean NOT NULL DEFAULT false,
  nguoi_duyet        uuid REFERENCES accounts(id),
  duyet_luc          timestamptz,
  thu_hoi_luc        timestamptz,
  -- + FR-CMS-18: trạng thái xử lý / lập chỉ mục lại
  so_doan            integer NOT NULL DEFAULT 0 CHECK (so_doan >= 0),
  lan_lap_chi_muc_cuoi timestamptz,
  created_by         uuid REFERENCES accounts(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_duyet_idx ON tai_lieu_tri_thuc (da_duyet, trang_thai);
CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_ten_trgm ON tai_lieu_tri_thuc USING gin (ten_tai_lieu gin_trgm_ops);

-- + Đoạn đã lập chỉ mục cho RAG. Vector embedding lưu dạng jsonb để chạy được
--   trên PostgreSQL không có pgvector; khi bật pgvector chỉ cần đổi kiểu cột
--   sang vector(1536) và thêm index ivfflat/hnsw.
CREATE TABLE IF NOT EXISTS tai_lieu_tri_thuc_doan (
  id             bigserial PRIMARY KEY,
  ma_tai_lieu    text NOT NULL REFERENCES tai_lieu_tri_thuc(ma_tai_lieu) ON DELETE CASCADE,
  thu_tu_doan    integer NOT NULL CHECK (thu_tu_doan >= 0),
  noi_dung_doan  text NOT NULL,
  so_ky_tu       integer NOT NULL DEFAULT 0 CHECK (so_ky_tu >= 0),
  embedding      jsonb,
  embedding_model text,
  -- + tìm kiếm từ khoá dự phòng khi không có vector store
  ts_vector      tsvector,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ma_tai_lieu, thu_tu_doan)
);
CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_doan_ts_idx ON tai_lieu_tri_thuc_doan USING gin (ts_vector);
CREATE INDEX IF NOT EXISTS tai_lieu_tri_thuc_doan_lieu_idx ON tai_lieu_tri_thuc_doan (ma_tai_lieu);

-- ---------------------------------------------------------------------------
-- Nhật ký hoạt động học tập (FR-PROG-01) — "module duy nhất ghi nhận lịch sử"
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hoat_dong_hoc_tap (
  id            bigserial PRIMARY KEY,
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  loai_hoat_dong text NOT NULL
    CHECK (loai_hoat_dong IN ('xem_bai_giang', 'luyen_tap', 'thi_thu', 'hoi_ai', 'kiem_tra_dau_vao')),
  ma_bai_giang  text REFERENCES bai_giang(ma_bai_giang) ON DELETE SET NULL,
  ma_bai_lam    text REFERENCES bai_lam(ma_bai_lam) ON DELETE SET NULL,
  ma_phien      text REFERENCES phien_hoi_thoai(ma_phien) ON DELETE SET NULL,
  thoi_luong_giay integer CHECK (thoi_luong_giay IS NULL OR thoi_luong_giay >= 0),
  diem_dat      numeric(4,2),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hoat_dong_hoc_tap_account_idx ON hoat_dong_hoc_tap (ma_tai_khoan, created_at DESC);
CREATE INDEX IF NOT EXISTS hoat_dong_hoc_tap_loai_idx ON hoat_dong_hoc_tap (loai_hoat_dong, created_at DESC);

-- ---------------------------------------------------------------------------
-- Thông báo & phản hồi (FR-NOTI / FR-FB)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS thong_bao (
  ma_thong_bao  bigserial PRIMARY KEY,
  ma_tai_khoan  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  loai          text NOT NULL
    CHECK (loai IN ('ket_qua_cham', 'nhac_nhiem_vu', 'de_thi_moi', 'moc_thoi_gian', 'he_thong')),
  tieu_de       text NOT NULL,
  noi_dung      text NOT NULL DEFAULT '',
  lien_ket      text,
  da_doc        boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS thong_bao_account_idx ON thong_bao (ma_tai_khoan, da_doc, created_at DESC);

CREATE TABLE IF NOT EXISTS phan_hoi (
  ma_phan_hoi   bigserial PRIMARY KEY,
  ma_tai_khoan  uuid REFERENCES accounts(id) ON DELETE SET NULL,
  loai          text NOT NULL CHECK (loai IN ('loi_bai_giang', 'loi_cau_hoi', 'loi_dap_an', 'gop_y', 'ho_tro')),
  doi_tuong     text,
  mo_ta         text NOT NULL,
  trang_thai    text NOT NULL DEFAULT 'moi' CHECK (trang_thai IN ('moi', 'dang_xu_ly', 'da_xu_ly', 'tu_choi')),
  phan_hoi_lai  text,
  xu_ly_boi     uuid REFERENCES accounts(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  xu_ly_luc     timestamptz
);
CREATE INDEX IF NOT EXISTS phan_hoi_trang_thai_idx ON phan_hoi (trang_thai, created_at DESC);

COMMIT;
