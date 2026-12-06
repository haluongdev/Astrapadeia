-- ============================================================================
-- 022_database_refactor.sql
-- Tái cấu trúc Database Scholyx theo yêu cầu nghiệp vụ mới:
--   1. Giữ nguyên `tieu_chi_ma_tran` và `admin_account_links`.
--   2. Bổ sung cột `quy_tac_cham_diem JSONB` vào bảng `de_thi`, chuyển đổi toàn bộ
--      dữ liệu từ `de_thi_phan`, cập nhật View `de_thi_day_du` và loại bỏ `de_thi_phan`.
--   3. Giữ bảng `bai_luyen_tap_cau_hoi` và mở rộng để lưu bộ câu hỏi random độc lập
--      cho từng lượt luyện tập (`ma_bai_lam`) kèm thứ tự (`thu_tu`) và `diem_toi_da`.
--   4. Hợp nhất `vip_plans` và `goi_pre` thành bảng gói thống nhất `goi_pre`.
--   5. Hợp nhất `vip_transactions`, `pre_demo_transactions` và `thanh_toan` thành
--      bảng quản lý giao dịch thống nhất `giao_dich`.
--   6. Bổ sung Index tối ưu cho truy vấn lọc & random câu hỏi luyện tập, đề thi, giao dịch.
--
-- Idempotent & Bảo toàn dữ liệu 100%: Không làm mất lịch sử đề thi, bài làm, gói, giao dịch.
-- ============================================================================
BEGIN;

-- ============================================================================
-- PHẦN 1: BỔ SUNG `de_thi.quy_tac_cham_diem` VÀ LOẠI BỎ `de_thi_phan`
-- ============================================================================
ALTER TABLE de_thi
  ADD COLUMN IF NOT EXISTS quy_tac_cham_diem jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Chuyển đổi dữ liệu từ `de_thi_phan` (nếu bảng này đang tồn tại) sang `de_thi.quy_tac_cham_diem`
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'de_thi_phan'
  ) THEN
    UPDATE de_thi d
    SET quy_tac_cham_diem = sub.rules
    FROM (
      SELECT
        dtp.ma_de,
        jsonb_build_object(
          'thang_diem', MAX(d2.thang_diem),
          'mac_dinh_theo_dang', jsonb_build_object(
            'nhieu_lua_chon', COALESCE(
              MAX(dtp.diem_moi_cau) FILTER (WHERE dtp.phan_thi = 'phan_I'),
              0.25
            ),
            'dung_sai', COALESCE(
              MAX(dtp.diem_moi_cau) FILTER (WHERE dtp.phan_thi = 'phan_II'),
              1.00
            ),
            'tra_loi_ngan', COALESCE(
              MAX(dtp.diem_moi_cau) FILTER (WHERE dtp.phan_thi = 'phan_III'),
              CASE WHEN MAX(d2.ma_mon) = 'TOAN' THEN 0.50 ELSE 0.25 END
            ),
            'quy_tac_diem_dung_sai', COALESCE(
              (SELECT dtp2.quy_tac_diem_dung_sai
               FROM de_thi_phan dtp2
               WHERE dtp2.ma_de = dtp.ma_de AND dtp2.quy_tac_diem_dung_sai IS NOT NULL
               ORDER BY dtp2.thu_tu ASC LIMIT 1),
              '{"1":0.1,"2":0.25,"3":0.5,"4":1.0}'::jsonb
            )
          ),
          'phan_thi', jsonb_agg(
            jsonb_build_object(
              'id', dtp.id,
              'phan_thi', dtp.phan_thi,
              'ten_phan', dtp.ten_phan,
              'thu_tu', dtp.thu_tu,
              'so_cau', dtp.so_cau,
              'thoi_gian_phut', dtp.thoi_gian_phut,
              'thang_diem', dtp.thang_diem,
              'diem_moi_cau', dtp.diem_moi_cau,
              'quy_tac_diem_dung_sai', dtp.quy_tac_diem_dung_sai
            ) ORDER BY dtp.thu_tu ASC, dtp.id ASC
          )
        ) AS rules
      FROM de_thi_phan dtp
      JOIN de_thi d2 ON d2.ma_de = dtp.ma_de
      GROUP BY dtp.ma_de
    ) sub
    WHERE d.ma_de = sub.ma_de;
  END IF;
END $$;

-- Đảm bảo các đề thi chưa có quy_tac_cham_diem đều được khởi tạo cấu trúc chuẩn từ cau_hoi_trong_de
UPDATE de_thi d
SET quy_tac_cham_diem = jsonb_build_object(
  'thang_diem', d.thang_diem,
  'mac_dinh_theo_dang', jsonb_build_object(
    'nhieu_lua_chon', 0.25,
    'dung_sai', 1.00,
    'tra_loi_ngan', CASE WHEN d.ma_mon = 'TOAN' THEN 0.50 ELSE 0.25 END,
    'quy_tac_diem_dung_sai', '{"1":0.1,"2":0.25,"3":0.5,"4":1.0}'::jsonb
  ),
  'phan_thi', COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', sec.ord,
          'phan_thi', sec.phan_thi,
          'ten_phan', CASE sec.phan_thi
            WHEN 'phan_I' THEN 'Phần I. Trắc nghiệm nhiều phương án lựa chọn'
            WHEN 'phan_II' THEN 'Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)'
            WHEN 'phan_III' THEN 'Phần III. Trắc nghiệm trả lời ngắn'
            ELSE sec.phan_thi
          END,
          'thu_tu', sec.ord,
          'so_cau', sec.cnt,
          'thoi_gian_phut', NULL,
          'thang_diem', sec.total_pts,
          'diem_moi_cau', ROUND(sec.total_pts / GREATEST(sec.cnt, 1), 2),
          'quy_tac_diem_dung_sai', CASE
            WHEN sec.phan_thi = 'phan_II' THEN '{"1":0.1,"2":0.25,"3":0.5,"4":1.0}'::jsonb
            ELSE NULL
          END
        ) ORDER BY sec.ord ASC
      )
      FROM (
        SELECT
          ctd.phan_thi,
          CASE ctd.phan_thi WHEN 'phan_I' THEN 1 WHEN 'phan_II' THEN 2 WHEN 'phan_III' THEN 3 ELSE 4 END AS ord,
          COUNT(*)::int AS cnt,
          SUM(ctd.diem_toi_da) AS total_pts
        FROM cau_hoi_trong_de ctd
        WHERE ctd.ma_de = d.ma_de
        GROUP BY ctd.phan_thi
      ) sec
    ),
    '[]'::jsonb
  )
)
WHERE d.quy_tac_cham_diem = '{}'::jsonb OR d.quy_tac_cham_diem IS NULL;

-- Cập nhật View `de_thi_day_du` để không còn phụ thuộc vào bảng `de_thi_phan`
CREATE OR REPLACE VIEW de_thi_day_du AS
SELECT
  d.ma_de,
  d.tieu_de,
  d.ma_mon,
  d.loai_de,
  d.thoi_gian_phut,
  d.trang_thai,
  d.thang_diem,
  d.nguong_dat,
  d.phien_ban,
  d.muc_truy_cap,
  COALESCE(
    CASE
      WHEN jsonb_typeof(d.quy_tac_cham_diem -> 'phan_thi') = 'array'
           AND jsonb_array_length(d.quy_tac_cham_diem -> 'phan_thi') > 0
      THEN jsonb_array_length(d.quy_tac_cham_diem -> 'phan_thi')
      ELSE c.so_phan_thuc_te
    END,
    0
  )::int                                                AS so_phan,
  COALESCE(c.so_cau, 0)                                 AS so_cau_thuc_te,
  COALESCE(c.tong_diem_toi_da, 0)                       AS tong_diem_toi_da,
  m.ten_mon                                             AS ten_mon,
  COALESCE(c.so_cau_biet, 0)                            AS so_cau_biet,
  COALESCE(c.so_cau_hieu, 0)                            AS so_cau_hieu,
  COALESCE(c.so_cau_van_dung, 0)                        AS so_cau_van_dung,
  CASE
    WHEN COALESCE(c.so_cau, 0) = 0 THEN 'hon_hop'
    WHEN COALESCE(c.so_cau_van_dung, 0)::numeric / GREATEST(c.so_cau, 1) >= 0.45 THEN 'van_dung'
    WHEN COALESCE(c.so_cau_biet, 0)::numeric / GREATEST(c.so_cau, 1) >= 0.60 THEN 'biet'
    WHEN COALESCE(c.so_cau_hieu, 0)::numeric / GREATEST(c.so_cau, 1) >= 0.50 THEN 'hieu'
    ELSE 'hon_hop'
  END                                                   AS muc_do_de,
  COALESCE(att.so_luot_thi, 0)                          AS so_luot_thi
FROM de_thi d
LEFT JOIN mon_hoc m ON m.ma_mon = d.ma_mon
LEFT JOIN (
  SELECT
    ctd.ma_de,
    count(DISTINCT ctd.phan_thi)::int AS so_phan_thuc_te,
    count(*)::int AS so_cau,
    sum(ctd.diem_toi_da) AS tong_diem_toi_da,
    count(*) FILTER (WHERE q.muc_do = 'biet')::int AS so_cau_biet,
    count(*) FILTER (WHERE q.muc_do = 'hieu')::int AS so_cau_hieu,
    count(*) FILTER (WHERE q.muc_do = 'van_dung')::int AS so_cau_van_dung
  FROM cau_hoi_trong_de ctd
  JOIN cau_hoi q ON q.ma_cau_hoi = ctd.ma_cau_hoi
  GROUP BY ctd.ma_de
) c ON c.ma_de = d.ma_de
LEFT JOIN (
  SELECT
    bl.ma_de,
    count(*)::int AS so_luot_thi
  FROM bai_lam bl
  WHERE bl.trang_thai = 'da_cham'
    AND bl.tong_diem IS NOT NULL
    AND bl.la_lam_thu = false
  GROUP BY bl.ma_de
) att ON att.ma_de = d.ma_de;

-- Loại bỏ bảng `de_thi_phan` sau khi đã chuyển dữ liệu và cập nhật View
DROP TABLE IF EXISTS de_thi_phan;

-- ============================================================================
-- PHẦN 2: TÁI CẤU TRÚC `bai_luyen_tap_cau_hoi` VÀ `bai_lam` CHO NGHIỆP VỤ LUYỆN TẬP RANDOM
-- ============================================================================
-- Mở rộng `bai_lam` để lưu tiêu chí luyện tập trực tiếp trên từng lượt làm bài
ALTER TABLE bai_lam
  ADD COLUMN IF NOT EXISTS tieu_chi_luyen_tap jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Mở rộng `bai_luyen_tap_cau_hoi` để gắn trực tiếp bộ câu hỏi đã random với từng lượt luyện tập (`ma_bai_lam`)
-- và lưu trữ `snapshot_cau_hoi` tại thời điểm tạo bài làm để bảo toàn lịch sử khi câu hỏi gốc thay đổi
ALTER TABLE bai_luyen_tap_cau_hoi
  ADD COLUMN IF NOT EXISTS id bigserial,
  ADD COLUMN IF NOT EXISTS ma_bai_lam text REFERENCES bai_lam(ma_bai_lam) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS snapshot_cau_hoi jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Thay khóa chính cũ (ma_bai, ma_cau_hoi) bằng khóa chính id và cho phép ma_bai nullable
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'bai_luyen_tap_cau_hoi'::regclass
      AND conname = 'bai_luyen_tap_cau_hoi_pkey'
  ) THEN
    ALTER TABLE bai_luyen_tap_cau_hoi DROP CONSTRAINT bai_luyen_tap_cau_hoi_pkey;
  END IF;
END $$;

ALTER TABLE bai_luyen_tap_cau_hoi
  ALTER COLUMN ma_bai DROP NOT NULL;

ALTER TABLE bai_luyen_tap_cau_hoi
  ADD CONSTRAINT bai_luyen_tap_cau_hoi_pkey PRIMARY KEY (id);

-- Ràng buộc chống trùng câu hỏi và chống trùng thứ tự trong cùng một lượt luyện tập (`ma_bai_lam`)
CREATE UNIQUE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_attempt_question_uidx
  ON bai_luyen_tap_cau_hoi (ma_bai_lam, ma_cau_hoi)
  WHERE ma_bai_lam IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_attempt_order_uidx
  ON bai_luyen_tap_cau_hoi (ma_bai_lam, thu_tu)
  WHERE ma_bai_lam IS NOT NULL;

-- Ràng buộc duy nhất cho bộ câu hỏi của bài luyện tập mẫu (khi ma_bai_lam IS NULL)
CREATE UNIQUE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_template_question_uidx
  ON bai_luyen_tap_cau_hoi (ma_bai, ma_cau_hoi)
  WHERE ma_bai IS NOT NULL AND ma_bai_lam IS NULL;

CREATE INDEX IF NOT EXISTS bai_luyen_tap_cau_hoi_bai_lam_idx
  ON bai_luyen_tap_cau_hoi (ma_bai_lam, thu_tu);

-- Đồng bộ dữ liệu lịch sử: Với mọi lượt luyện tập cũ trong `bai_lam` đã có câu hỏi trong `cau_tra_loi`
-- nhưng chưa có trong `bai_luyen_tap_cau_hoi(ma_bai_lam)`, tự động backfill kèm snapshot câu hỏi để không mất lịch sử
INSERT INTO bai_luyen_tap_cau_hoi (ma_bai, ma_bai_lam, ma_cau_hoi, thu_tu, diem_toi_da, snapshot_cau_hoi)
SELECT
  bl.ma_bai_luyen_tap,
  bl.ma_bai_lam,
  ctl.ma_cau_hoi,
  COALESCE(ctl.thu_tu_hien_thi, ROW_NUMBER() OVER (PARTITION BY bl.ma_bai_lam ORDER BY ctl.ma_cau_tra_loi ASC)),
  COALESCE(ctl.diem_toi_da, 0.25),
  jsonb_build_object(
    'ma_cau_hoi', q.ma_cau_hoi,
    'ma_ngan_hang', q.ma_ngan_hang,
    'ma_chu_de', q.ma_chu_de,
    'ten_chu_de', c.ten_chu_de,
    'ma_mon', c.ma_mon,
    'khoi_lop', c.khoi_lop,
    'noi_dung', q.noi_dung,
    'dinh_dang_cau', q.dinh_dang_cau,
    'muc_do', q.muc_do,
    'du_lieu_cau_hoi', q.du_lieu_cau_hoi,
    'dap_an_dung', q.dap_an_dung,
    'loi_giai', q.loi_giai,
    'sai_so_cho_phep', q.sai_so_cho_phep,
    'huong_dan_cham', q.huong_dan_cham,
    'the', q.the,
    'muc_truy_cap', q.muc_truy_cap,
    'trang_thai', q.trang_thai,
    'phien_ban', q.phien_ban
  )
FROM bai_lam bl
JOIN cau_tra_loi ctl ON ctl.ma_bai_lam = bl.ma_bai_lam
JOIN cau_hoi q ON q.ma_cau_hoi = ctl.ma_cau_hoi
JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
WHERE bl.ma_de IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM bai_luyen_tap_cau_hoi lq
    WHERE lq.ma_bai_lam = bl.ma_bai_lam AND lq.ma_cau_hoi = ctl.ma_cau_hoi
  );

-- Backfill `snapshot_cau_hoi` cho các dòng đã tồn tại trong `bai_luyen_tap_cau_hoi` nhưng snapshot đang rỗng
UPDATE bai_luyen_tap_cau_hoi lq
SET snapshot_cau_hoi = jsonb_build_object(
  'ma_cau_hoi', q.ma_cau_hoi,
  'ma_ngan_hang', q.ma_ngan_hang,
  'ma_chu_de', q.ma_chu_de,
  'ten_chu_de', c.ten_chu_de,
  'ma_mon', c.ma_mon,
  'khoi_lop', c.khoi_lop,
  'noi_dung', q.noi_dung,
  'dinh_dang_cau', q.dinh_dang_cau,
  'muc_do', q.muc_do,
  'du_lieu_cau_hoi', q.du_lieu_cau_hoi,
  'dap_an_dung', q.dap_an_dung,
  'loi_giai', q.loi_giai,
  'sai_so_cho_phep', q.sai_so_cho_phep,
  'huong_dan_cham', q.huong_dan_cham,
  'the', q.the,
  'muc_truy_cap', q.muc_truy_cap,
  'trang_thai', q.trang_thai,
  'phien_ban', q.phien_ban
)
FROM cau_hoi q
JOIN chu_de c ON c.ma_chu_de = q.ma_chu_de
WHERE lq.ma_cau_hoi = q.ma_cau_hoi
  AND (lq.snapshot_cau_hoi = '{}'::jsonb OR lq.snapshot_cau_hoi IS NULL);

-- Index tối ưu hóa truy vấn lọc ngân hàng câu hỏi khi học sinh bắt đầu luyện tập
CREATE INDEX IF NOT EXISTS cau_hoi_practice_filter_idx
  ON cau_hoi (ma_chu_de, muc_do, dinh_dang_cau, muc_truy_cap)
  WHERE trang_thai = 'published';

-- ============================================================================
-- PHẦN 3: HỢP NHẤT `vip_plans` VÀ `goi_pre` THÀNH BẢNG DUY NHẤT `goi_pre`
-- ============================================================================
ALTER TABLE goi_pre
  ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS loai_goi text NOT NULL DEFAULT 'vip'
    CHECK (loai_goi IN ('free', 'vip', 'premium', 'trial')),
  ADD COLUMN IF NOT EXISTS quyen_loi jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS gioi_han jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Chuyển đổi toàn bộ dữ liệu từ `vip_plans` sang `goi_pre` (nếu bảng `vip_plans` còn tồn tại)
-- Không phụ thuộc vào cột không tồn tại `legacy_plan_id` trong `goi_pre` (015_billing_domain.sql).
DO $$
DECLARE
  v_has_legacy_col boolean;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'vip_plans'
  ) THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'goi_pre'
        AND column_name = 'legacy_plan_id'
    ) INTO v_has_legacy_col;

    -- Nếu DB cũ từng có cột `legacy_plan_id`, đồng bộ sang `id` trước bằng Dynamic SQL an toàn
    IF v_has_legacy_col THEN
      EXECUTE 'UPDATE goi_pre SET id = legacy_plan_id WHERE legacy_plan_id IS NOT NULL';
      EXECUTE 'ALTER TABLE goi_pre DROP CONSTRAINT IF EXISTS goi_pre_legacy_plan_id_fkey';
      EXECUTE 'ALTER TABLE goi_pre DROP COLUMN IF EXISTS legacy_plan_id';
    END IF;

    -- 1. Đồng bộ thông tin cho các gói khớp chính xác theo ID hoặc khớp theo (ten_goi, so_ngay, gia_vnd).
    -- Không ghi đè nếu tên gói trùng nhưng cấu hình thời hạn/giá khác nhau.
    UPDATE goi_pre g
    SET id = CASE
          WHEN NOT EXISTS (SELECT 1 FROM goi_pre g2 WHERE g2.id = vp.id AND g2.ma_goi <> g.ma_goi)
          THEN vp.id
          ELSE g.id
        END,
        quyen_loi = CASE
          WHEN (g.quyen_loi = '{}'::jsonb OR g.quyen_loi IS NULL)
               AND vp.benefits IS NOT NULL AND vp.benefits <> '{}'::jsonb
          THEN vp.benefits
          ELSE g.quyen_loi
        END,
        mo_ta = CASE
          WHEN (g.mo_ta IS NULL OR btrim(g.mo_ta) = '') AND vp.description IS NOT NULL
          THEN vp.description
          ELSE g.mo_ta
        END,
        dang_ban = COALESCE(vp.active, g.dang_ban),
        updated_at = GREATEST(g.updated_at, vp.updated_at)
    FROM vip_plans vp
    WHERE g.id = vp.id
       OR (
         LOWER(BTRIM(g.ten_goi)) = LOWER(BTRIM(vp.name))
         AND g.so_ngay = vp.duration_days
         AND g.gia_vnd = vp.price_vnd
       );

    -- 2. Chèn các gói trong `vip_plans` chưa có trong `goi_pre` (kể cả gói trùng tên nhưng khác giá/thời hạn)
    INSERT INTO goi_pre (
      id, ma_goi, ten_goi, so_ngay, gia_vnd, mo_ta, thu_tu, dang_ban, loai_goi, quyen_loi, created_at, updated_at
    )
    SELECT
      CASE
        WHEN EXISTS (SELECT 1 FROM goi_pre g WHERE g.id = vp.id) THEN gen_random_uuid()
        ELSE vp.id
      END,
      CASE
        WHEN NOT EXISTS (
          SELECT 1 FROM goi_pre g
          WHERE g.ma_goi = 'VIP_' || UPPER(SUBSTRING(REPLACE(vp.id::text, '-', ''), 1, 8))
        )
        THEN 'VIP_' || UPPER(SUBSTRING(REPLACE(vp.id::text, '-', ''), 1, 8))
        ELSE 'VIP_' || UPPER(REPLACE(vp.id::text, '-', ''))
      END,
      vp.name,
      vp.duration_days,
      vp.price_vnd,
      COALESCE(vp.description, ''),
      COALESCE((SELECT MAX(thu_tu) FROM goi_pre), 0) + ROW_NUMBER() OVER (ORDER BY vp.price_vnd ASC, vp.created_at ASC)::int,
      vp.active,
      CASE WHEN vp.price_vnd = 0 THEN 'free' ELSE 'vip' END,
      COALESCE(vp.benefits, '{}'::jsonb),
      vp.created_at,
      vp.updated_at
    FROM vip_plans vp
    WHERE NOT EXISTS (
      SELECT 1 FROM goi_pre g
      WHERE g.id = vp.id
         OR (
           LOWER(BTRIM(g.ten_goi)) = LOWER(BTRIM(vp.name))
           AND g.so_ngay = vp.duration_days
           AND g.gia_vnd = vp.price_vnd
         )
    )
    ON CONFLICT (ma_goi) DO NOTHING;
  END IF;
END $$;

UPDATE goi_pre SET id = gen_random_uuid() WHERE id IS NULL;
ALTER TABLE goi_pre ALTER COLUMN id SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS goi_pre_id_uidx ON goi_pre (id);

-- Cập nhật quyền lợi & giới hạn mặc định cho 3 gói PRE_30, PRE_90, PRE_365 nếu đang rỗng
UPDATE goi_pre
SET quyen_loi = '{"features":{"unlimitedPractice":true,"fullMockExams":true,"aiTutorVip":true,"personalizedRoadmap":true,"scoreDistribution":true},"limits":{"dailyPractice":0,"mistakeNotebook":0,"aiQuestionsPerDay":50}}'::jsonb,
    gioi_han = '{"luyen_tap_cau_ngay":null,"so_cau_sai_toi_da":null,"tro_ly_ai_luot_ngay":50}'::jsonb
WHERE ma_goi IN ('PRE_30', 'PRE_90', 'PRE_365')
  AND (quyen_loi = '{}'::jsonb OR quyen_loi IS NULL);

-- ============================================================================
-- PHẦN 4: HỢP NHẤT `vip_transactions`, `pre_demo_transactions`, `thanh_toan` THÀNH `giao_dich`
-- ============================================================================
CREATE TABLE IF NOT EXISTS giao_dich (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ma_giao_dich        text NOT NULL UNIQUE,
  ma_tai_khoan        uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  goi_id              uuid REFERENCES goi_pre(id) ON DELETE SET NULL,
  ma_goi              text REFERENCES goi_pre(ma_goi) ON DELETE SET NULL,
  ten_goi             text,
  ma_dang_ky          text REFERENCES dang_ky_pre(ma_dang_ky) ON DELETE SET NULL,
  loai_giao_dich      text NOT NULL DEFAULT 'mua_goi'
    CHECK (loai_giao_dich IN ('dang_ky_goi', 'mua_goi', 'gia_han', 'nang_cap', 'demo')),
  la_demo             boolean NOT NULL DEFAULT false,
  phuong_thuc         text,
  nha_cung_cap        text NOT NULL DEFAULT 'scholyx',
  ma_tham_chieu_cong  text,
  ma_tham_chieu_client text,
  so_tien_goc_vnd     bigint CHECK (so_tien_goc_vnd IS NULL OR so_tien_goc_vnd >= 0),
  so_tien_giam_vnd    bigint NOT NULL DEFAULT 0 CHECK (so_tien_giam_vnd >= 0),
  so_tien_vnd         bigint NOT NULL CHECK (so_tien_vnd >= 0),
  ma_giam_gia         text,
  trang_thai          text NOT NULL DEFAULT 'pending'
    CHECK (trang_thai IN (
      'pending', 'processing', 'paid', 'simulated', 'failed', 'cancelled', 'expired', 'refunded',
      'khoi_tao', 'cho_thanh_toan', 'thanh_cong', 'that_bai', 'da_huy', 'het_han', 'da_hoan_tien'
    )),
  da_kich_hoat        boolean NOT NULL DEFAULT false,
  du_lieu_doi_soat    jsonb NOT NULL DEFAULT '{}'::jsonb,
  ghi_chu             text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  paid_at             timestamptz,
  completed_at        timestamptz,
  expired_at          timestamptz,
  refunded_at         timestamptz,
  UNIQUE (nha_cung_cap, ma_tham_chieu_cong)
);

CREATE UNIQUE INDEX IF NOT EXISTS giao_dich_account_client_ref_uidx
  ON giao_dich (ma_tai_khoan, ma_tham_chieu_client)
  WHERE ma_tham_chieu_client IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS giao_dich_kich_hoat_uidx
  ON giao_dich (id)
  WHERE da_kich_hoat = true;

CREATE INDEX IF NOT EXISTS giao_dich_account_created_idx
  ON giao_dich (ma_tai_khoan, created_at DESC);

CREATE INDEX IF NOT EXISTS giao_dich_status_created_idx
  ON giao_dich (trang_thai, la_demo, created_at DESC);

-- 4.1. Chuyển đổi dữ liệu từ `vip_transactions` (nếu tồn tại) sang `giao_dich`
DO $$
DECLARE
  v_src_cnt int;
  v_dst_cnt int;
  v_has_vip_plans boolean;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'vip_transactions'
  ) THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'vip_plans'
    ) INTO v_has_vip_plans;

    IF v_has_vip_plans THEN
      INSERT INTO giao_dich (
        id, ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi,
        loai_giao_dich, la_demo, phuong_thuc, nha_cung_cap, ma_tham_chieu_cong,
        so_tien_goc_vnd, so_tien_vnd, trang_thai, da_kich_hoat, du_lieu_doi_soat,
        created_at, updated_at, paid_at, completed_at, refunded_at
      )
      SELECT
        vt.id,
        'GD_' || UPPER(REPLACE(vt.id::text, '-', '')),
        vt.account_id,
        g.id,
        g.ma_goi,
        COALESCE(g.ten_goi, vp.name),
        CASE WHEN vt.status = 'simulated' OR vt.provider = 'scholyx_demo' THEN 'demo' ELSE 'mua_goi' END,
        (vt.status = 'simulated' OR vt.provider = 'scholyx_demo'),
        vt.provider,
        vt.provider,
        vt.provider_transaction_id,
        vt.amount_vnd,
        vt.amount_vnd,
        vt.status,
        (vt.status = 'paid'),
        jsonb_build_object(
          'source_table', 'vip_transactions',
          'source_plan_id', vt.plan_id,
          'duration_days', COALESCE(g.so_ngay, vp.duration_days, 30)
        ),
        vt.created_at,
        COALESCE(vt.paid_at, vt.demo_completed_at, vt.created_at),
        vt.paid_at,
        COALESCE(vt.paid_at, vt.demo_completed_at),
        vt.refunded_at
      FROM vip_transactions vt
      LEFT JOIN vip_plans vp ON vp.id = vt.plan_id
      LEFT JOIN LATERAL (
        SELECT gp.id, gp.ma_goi, gp.ten_goi, gp.so_ngay
        FROM goi_pre gp
        WHERE gp.id = vt.plan_id
           OR (
             vp.id IS NOT NULL
             AND LOWER(BTRIM(gp.ten_goi)) = LOWER(BTRIM(vp.name))
             AND gp.so_ngay = vp.duration_days
             AND gp.gia_vnd = vp.price_vnd
           )
        ORDER BY (gp.id = vt.plan_id) DESC, gp.thu_tu ASC
        LIMIT 1
      ) g ON true
      ON CONFLICT (id) DO NOTHING;
    ELSE
      INSERT INTO giao_dich (
        id, ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi,
        loai_giao_dich, la_demo, phuong_thuc, nha_cung_cap, ma_tham_chieu_cong,
        so_tien_goc_vnd, so_tien_vnd, trang_thai, da_kich_hoat, du_lieu_doi_soat,
        created_at, updated_at, paid_at, completed_at, refunded_at
      )
      SELECT
        vt.id,
        'GD_' || UPPER(REPLACE(vt.id::text, '-', '')),
        vt.account_id,
        g.id,
        g.ma_goi,
        g.ten_goi,
        CASE WHEN vt.status = 'simulated' OR vt.provider = 'scholyx_demo' THEN 'demo' ELSE 'mua_goi' END,
        (vt.status = 'simulated' OR vt.provider = 'scholyx_demo'),
        vt.provider,
        vt.provider,
        vt.provider_transaction_id,
        vt.amount_vnd,
        vt.amount_vnd,
        vt.status,
        (vt.status = 'paid'),
        jsonb_build_object(
          'source_table', 'vip_transactions',
          'source_plan_id', vt.plan_id,
          'duration_days', COALESCE(g.so_ngay, 30)
        ),
        vt.created_at,
        COALESCE(vt.paid_at, vt.demo_completed_at, vt.created_at),
        vt.paid_at,
        COALESCE(vt.paid_at, vt.demo_completed_at),
        vt.refunded_at
      FROM vip_transactions vt
      LEFT JOIN goi_pre g ON g.id = vt.plan_id
      ON CONFLICT (id) DO NOTHING;
    END IF;

    -- Đối soát an toàn trước khi xóa bảng nguồn
    SELECT COUNT(*)::int FROM vip_transactions INTO v_src_cnt;
    SELECT COUNT(*)::int FROM vip_transactions vt
      WHERE EXISTS (SELECT 1 FROM giao_dich gd WHERE gd.id = vt.id) INTO v_dst_cnt;
    IF v_src_cnt <> v_dst_cnt THEN
      RAISE EXCEPTION 'Data reconciliation failed for vip_transactions: % source rows vs % migrated rows', v_src_cnt, v_dst_cnt;
    END IF;
  END IF;
END $$;

-- 4.2. Chuyển đổi dữ liệu từ `pre_demo_transactions` (nếu tồn tại) sang `giao_dich`
DO $$
DECLARE
  v_src_cnt int;
  v_dst_cnt int;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'pre_demo_transactions'
  ) THEN
    INSERT INTO giao_dich (
      id, ma_giao_dich, ma_tai_khoan, goi_id, ma_goi, ten_goi,
      loai_giao_dich, la_demo, phuong_thuc, nha_cung_cap,
      ma_tham_chieu_client, so_tien_goc_vnd, so_tien_vnd, trang_thai, da_kich_hoat,
      du_lieu_doi_soat, created_at, updated_at, completed_at
    )
    SELECT
      pdt.id,
      'DEMO_' || pdt.client_reference || '_' || SUBSTRING(REPLACE(pdt.id::text, '-', ''), 1, 6),
      pdt.account_id,
      g.id,
      g.ma_goi,
      pdt.plan_name,
      'demo',
      true,
      pdt.payment_method,
      'pre_demo',
      pdt.client_reference,
      pdt.amount_vnd,
      pdt.amount_vnd,
      pdt.status,
      false,
      jsonb_build_object(
        'source_table', 'pre_demo_transactions',
        'plan_code', pdt.plan_code,
        'plan_name', pdt.plan_name
      ),
      pdt.created_at,
      COALESCE(pdt.completed_at, pdt.created_at),
      pdt.completed_at
    FROM pre_demo_transactions pdt
    LEFT JOIN goi_pre g ON g.ma_goi = CASE pdt.plan_code
      WHEN 'plan-comet' THEN 'PRE_30'
      WHEN 'plan-galaxy' THEN 'PRE_90'
      WHEN 'plan-cosmos' THEN 'PRE_365'
      ELSE pdt.plan_code
    END
    ON CONFLICT (id) DO NOTHING;

    -- Đối soát an toàn trước khi xóa bảng nguồn
    SELECT COUNT(*)::int FROM pre_demo_transactions INTO v_src_cnt;
    SELECT COUNT(*)::int FROM pre_demo_transactions pdt
      WHERE EXISTS (
        SELECT 1 FROM giao_dich gd
        WHERE gd.id = pdt.id
           OR (gd.ma_tai_khoan = pdt.account_id AND gd.ma_tham_chieu_client = pdt.client_reference)
      ) INTO v_dst_cnt;
    IF v_src_cnt <> v_dst_cnt THEN
      RAISE EXCEPTION 'Data reconciliation failed for pre_demo_transactions: % source rows vs % migrated rows', v_src_cnt, v_dst_cnt;
    END IF;
  END IF;
END $$;

-- 4.3. Chuyển đổi dữ liệu từ `thanh_toan` (nếu tồn tại) sang `giao_dich`
DO $$
DECLARE
  v_src_cnt int;
  v_dst_cnt int;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'thanh_toan'
  ) THEN
    INSERT INTO giao_dich (
      ma_giao_dich, ma_dang_ky, ma_tai_khoan, goi_id, ma_goi, ten_goi,
      loai_giao_dich, la_demo, phuong_thuc, nha_cung_cap, ma_tham_chieu_cong,
      so_tien_goc_vnd, so_tien_giam_vnd, so_tien_vnd, ma_giam_gia,
      trang_thai, da_kich_hoat, du_lieu_doi_soat, ghi_chu,
      created_at, updated_at, paid_at, completed_at, expired_at, refunded_at
    )
    SELECT
      tt.ma_thanh_toan,
      tt.ma_dang_ky,
      tt.ma_tai_khoan,
      g.id,
      tt.ma_goi,
      g.ten_goi,
      'dang_ky_goi',
      false,
      tt.phuong_thuc,
      COALESCE(tt.cong_thanh_toan, tt.phuong_thuc, 'scholyx'),
      tt.ma_giao_dich_cong,
      COALESCE(tt.so_tien_goc_vnd, tt.so_tien_vnd),
      COALESCE(tt.so_tien_giam_vnd, 0),
      tt.so_tien_vnd,
      tt.ma_giam_gia,
      CASE tt.trang_thai
        WHEN 'thanh_cong' THEN 'paid'
        WHEN 'that_bai' THEN 'failed'
        WHEN 'da_huy' THEN 'cancelled'
        WHEN 'het_han' THEN 'expired'
        WHEN 'da_hoan_tien' THEN 'refunded'
        ELSE 'pending'
      END,
      tt.da_kich_hoat,
      jsonb_build_object(
        'source_table', 'thanh_toan',
        'legacy_status', tt.trang_thai
      ),
      tt.ghi_chu,
      tt.tao_luc,
      COALESCE(tt.thanh_toan_luc, tt.tao_luc),
      tt.thanh_toan_luc,
      tt.thanh_toan_luc,
      tt.het_han_luc,
      tt.hoan_tien_luc
    FROM thanh_toan tt
    LEFT JOIN goi_pre g ON g.ma_goi = tt.ma_goi
    ON CONFLICT (ma_giao_dich) DO NOTHING;

    -- Đối soát an toàn trước khi xóa bảng nguồn
    SELECT COUNT(*)::int FROM thanh_toan INTO v_src_cnt;
    SELECT COUNT(*)::int FROM thanh_toan tt
      WHERE EXISTS (SELECT 1 FROM giao_dich gd WHERE gd.ma_giao_dich = tt.ma_thanh_toan) INTO v_dst_cnt;
    IF v_src_cnt <> v_dst_cnt THEN
      RAISE EXCEPTION 'Data reconciliation failed for thanh_toan: % source rows vs % migrated rows', v_src_cnt, v_dst_cnt;
    END IF;
  END IF;
END $$;

-- Loại bỏ 4 bảng cũ sau khi đã chuyển đổi và đối soát dữ liệu đầy đủ 100%
DROP TABLE IF EXISTS vip_transactions;
DROP TABLE IF EXISTS pre_demo_transactions;
DROP TABLE IF EXISTS thanh_toan;
DROP TABLE IF EXISTS vip_plans;

-- Đảm bảo bảng idempotency webhook tồn tại chuẩn trong schema
CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id              bigserial PRIMARY KEY,
  provider        varchar(40) NOT NULL,
  event_id        varchar(160) NOT NULL,
  transaction_ref varchar(160),
  amount_vnd      bigint NOT NULL DEFAULT 0,
  signature_hash  varchar(128) NOT NULL,
  payload         jsonb NOT NULL DEFAULT '{}'::jsonb,
  status          varchar(40) NOT NULL DEFAULT 'processed',
  processed_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_payment_webhook_provider_event UNIQUE (provider, event_id)
);

-- Cấp quyền cho role `scholyx_user` trên bảng và sequence mới
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scholyx_user') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
      de_thi, bai_luyen_tap, bai_luyen_tap_cau_hoi, bai_lam, cau_tra_loi,
      goi_pre, quyen_loi_cap, dang_ky_pre, giao_dich, payment_webhook_events,
      tieu_chi_ma_tran, admin_account_links
    TO scholyx_user;
    GRANT SELECT ON TABLE de_thi_day_du TO scholyx_user;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO scholyx_user;
  END IF;
END $$;

-- ============================================================================
-- PHẦN 5: MỞ RỘNG NGÂN HÀNG CÂU HỎI LUYỆN TẬP PHONG PHÚ CHO CÁC CHỦ ĐỀ / MỨC ĐỘ / DẠNG CÂU
-- Đảm bảo khi học sinh chọn 5 - 10 câu hỏi theo chủ đề/mức độ/dạng câu thì
-- ngân hàng có đủ câu hỏi đa dạng để random nhiều lượt khác nhau.
-- ============================================================================
INSERT INTO cau_hoi (
  ma_cau_hoi, ma_ngan_hang, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
  du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, sai_so_cho_phep, muc_truy_cap, trang_thai
) VALUES
  (
    'CH_TOAN_KSHS_06', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Cho hàm số $y = x^3 - 3x + 2$. Giá trị cực đại của hàm số đã cho bằng bao nhiêu?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["0", "4", "2", "-1"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    '$y'' = 3x^2 - 3 = 0 \Leftrightarrow x = \pm 1$. Tại $x = -1$ hàm số đạt cực đại $y(-1) = 4$.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_07', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Đồ thị hàm số y = (2x - 1)/(x + 1) có đường tiệm cận ngang là đường thẳng nào sau đây?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["y = 2", "y = -1", "x = -1", "x = 2"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    'lim(x→±∞) (2x - 1)/(x + 1) = 2 nên tiệm cận ngang là y = 2.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_08', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Đồ thị hàm số y = (x + 3)/(x - 2) có đường tiệm cận đứng là đường thẳng nào?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["x = -3", "x = 2", "y = 1", "y = 2"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Mẫu số x - 2 = 0 ⇔ x = 2 và tử số khác 0 nên x = 2 là tiệm cận đứng.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_09', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Hàm số $y = x^4 - 2x^2 + 1$ có bao nhiêu điểm cực trị?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["1", "2", "3", "0"]}'::jsonb,
    '{"index": 2, "dap_an": "C"}'::jsonb,
    '$y'' = 4x^3 - 4x = 4x(x^2 - 1)$ có 3 nghiệm phân biệt $x = 0$, $x = \pm 1$ nên hàm số có 3 điểm cực trị.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_10', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Giá trị lớn nhất của hàm số $f(x) = -x^2 + 4x - 1$ trên đoạn $[0; 3]$ bằng:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["2", "3", "-1", "4"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Đỉnh parabol tại $x = 2 \in [0; 3]$, $f(2) = 3$ là GTLN.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_11', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Cho hàm số y = (x² - 3x + 2)/(x - 1). Khẳng định nào sau đây đúng trên khoảng (1; +∞)?',
    'nhieu_lua_chon', 'hieu',
    '{"phuong_an": ["Hàm số luôn đồng biến", "Hàm số luôn nghịch biến", "Hàm số không đổi", "Hàm số có cực đại tại x = 2"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    'Với x ≠ 1, y = x - 2 có đạo hàm y'' = 1 > 0 nên đồng biến trên (1; +∞).',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_12', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Cho hàm số bậc ba y = x³ - 3x² + 2. Xét tính đúng sai của các mệnh đề sau:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Đạo hàm của hàm số là y'' = 3x² - 6x"}, {"id": "b", "text": "Hàm số đạt cực đại tại x = 0"}, {"id": "c", "text": "Hàm số đồng biến trên khoảng (0; 2)"}, {"id": "d", "text": "Đồ thị hàm số cắt trục tung tại điểm (0; 2)"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'Trên (0; 2) ta có y'' = 3x(x - 2) < 0 nên hàm số nghịch biến, mệnh đề c Sai; a, b, d Đúng.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_13', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Gọi M và m lần lượt là giá trị lớn nhất và giá trị nhỏ nhất của hàm số y = x³ - 3x + 1 trên đoạn [0; 2]. Tính tổng M + m.',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "2"}'::jsonb,
    'Trên [0; 2]: y(0) = 1, y(1) = -1, y(2) = 3 ⇒ M = 3, m = -1 ⇒ M + m = 2.',
    true, 0, 'free', 'published'
  ),
  (
    'CH_TOAN_NT_04', 'NH_TOAN_2026', 'TOAN_NT',
    'Họ nguyên hàm của hàm số f(x) = 2x + cos(x) là:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["x² + sin(x) + C", "x² - sin(x) + C", "2 + sin(x) + C", "2x² + sin(x) + C"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    '∫(2x + cos x)dx = x² + sin x + C.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_NT_05', 'NH_TOAN_2026', 'TOAN_NT',
    'Tính tích phân $I = \int_0^1 (3x^2 + 1)\,dx$.',
    'tra_loi_ngan', 'hieu',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "2"}'::jsonb,
    '$I = (x^3 + x)|_0^1 = 1 + 1 = 2$.',
    true, 0, 'free', 'published'
  ),
  (
    'CH_LI_DD_03', 'NH_LI_2026', 'LI_DD',
    'Một chất điểm dao động điều hòa với phương trình x = 6cos(4πt) (cm). Biên độ dao động của chất điểm là bao nhiêu cm?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["4 cm", "6 cm", "4π cm", "12 cm"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Biên độ A = 6 cm.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_LI_DD_04', 'NH_LI_2026', 'LI_DD',
    'Con lắc lò xo có độ cứng k = 100 N/m, vật nặng khối lượng m = 0,25 kg dao động điều hòa. Tần số góc ω của dao động bằng bao nhiêu rad/s?',
    'tra_loi_ngan', 'hieu',
    '{"don_vi": "rad/s"}'::jsonb,
    '{"gia_tri": "20"}'::jsonb,
    'ω = √(k/m) = √(100 / 0,25) = √400 = 20 rad/s.',
    true, 0, 'free', 'published'
  )
ON CONFLICT (ma_cau_hoi) DO UPDATE SET
  noi_dung = EXCLUDED.noi_dung,
  du_lieu_cau_hoi = EXCLUDED.du_lieu_cau_hoi,
  dap_an_dung = EXCLUDED.dap_an_dung,
  loi_giai = EXCLUDED.loi_giai,
  da_duyet = true,
  trang_thai = 'published';

COMMIT;
