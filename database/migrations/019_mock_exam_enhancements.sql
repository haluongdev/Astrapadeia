-- ============================================================================
-- 019_mock_exam_enhancements.sql — Nâng cấp cho Chức năng Thi thử (Mock Exam)
-- ============================================================================
BEGIN;

-- Bổ sung môn Tiếng Anh. Hệ thống không hỗ trợ môn Ngữ văn.
INSERT INTO mon_hoc (ma_mon, ma_khoa, ten_mon, thu_tu, he_so_diem, la_mon_bat_buoc) VALUES
  ('TIENG_ANH', 'THPTQG2026', 'Tiếng Anh', 7, 1.00, false)
ON CONFLICT (ma_mon) DO NOTHING;

-- Index phục vụ tìm nhanh các phiên thi đang làm (`dang_lam`) đã quá hạn nộp (`han_nop_luc`)
CREATE INDEX IF NOT EXISTS bai_lam_expired_open_exam_idx
  ON bai_lam (han_nop_luc)
  WHERE trang_thai = 'dang_lam' AND ma_de IS NOT NULL AND han_nop_luc IS NOT NULL;

-- Index phục vụ thống kê phổ điểm & bảng xếp hạng cho lượt thi hợp lệ (`da_cham`)
CREATE INDEX IF NOT EXISTS bai_lam_valid_exam_stats_idx
  ON bai_lam (ma_de, tong_diem DESC, thoi_gian_lam_giay ASC, thoi_gian_nop ASC)
  WHERE trang_thai = 'da_cham' AND ma_de IS NOT NULL AND tong_diem IS NOT NULL AND la_lam_thu = false;

-- Index phục vụ lọc đề thi theo năm, môn, loại đề, trạng thái
CREATE INDEX IF NOT EXISTS de_thi_filter_idx
  ON de_thi (trang_thai, ma_mon, loai_de, nam, muc_truy_cap);

-- Nâng cấp view `de_thi_day_du`: Đọc cấu trúc phần từ `de_thi.quy_tac_cham_diem` và `cau_hoi_trong_de`.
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

GRANT SELECT ON TABLE de_thi_day_du TO scholyx_user;

COMMIT;
