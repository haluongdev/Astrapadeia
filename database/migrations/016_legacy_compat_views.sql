-- ============================================================================
-- 016_legacy_compat_views — Cầu nối tên bảng theo tài liệu
--
-- Tài liệu "Cơ sở dữ liệu.pdf" đặt tên bảng là `tai_khoan` / `vai_tro` với khoá
-- chính varchar. Mã nguồn dùng `accounts` / `roles` với uuid (cần thiết cho bảo
-- mật phiên và toàn vẹn tham chiếu). Các VIEW dưới đây ánh xạ đúng từ điển dữ
-- liệu sang mô hình đã chuẩn hoá, để mọi truy vấn/ báo cáo viết theo tài liệu
-- vẫn chạy được mà không cần sửa mã.
--
-- View là chỉ-đọc trên mô hình chuẩn hoá; muốn ghi thì dùng bảng gốc.
-- ============================================================================
BEGIN;

-- tai_khoan ⇄ accounts  (ma_vai_tro: vai trò cao nhất theo thứ tự qtv > qtnd > student)
CREATE OR REPLACE VIEW tai_khoan AS
SELECT
  a.id::text                                            AS ma_tai_khoan,
  COALESCE(
    (SELECT ar.role_id FROM account_roles ar
      WHERE ar.account_id = a.id AND ar.role_id IN ('qtv', 'qtnd', 'student')
      ORDER BY CASE ar.role_id WHEN 'qtv' THEN 1 WHEN 'qtnd' THEN 2 ELSE 3 END
      LIMIT 1),
    'student'
  )                                                     AS ma_vai_tro,
  a.full_name                                           AS ho_ten,
  COALESCE(a.email, a.phone)                            AS email_sdt,
  a.password_hash                                       AS mat_khau_bam,
  a.status                                              AS trang_thai,
  a.grade                                               AS khoi_lop,
  a.consent_at                                          AS dong_y_dieu_khoan_luc,
  a.created_at,
  a.last_login_at
FROM accounts a;

-- vai_tro ⇄ roles (+ quyen_mac_dinh tổng hợp từ role_permissions)
CREATE OR REPLACE VIEW vai_tro AS
SELECT
  r.id                                                  AS ma_vai_tro,
  r.description                                         AS ten_vai_tro,
  COALESCE(
    (SELECT json_agg(rp.permission_id ORDER BY rp.permission_id)
       FROM role_permissions rp WHERE rp.role_id = r.id),
    '[]'::json
  )                                                     AS quyen_mac_dinh,
  r.is_system
FROM roles r;

-- de_thi_day_du: đề + cấu trúc phần từ quy_tac_cham_diem + số câu thực tế (tiện cho CMS & báo cáo)
CREATE OR REPLACE VIEW de_thi_day_du AS
SELECT
  d.ma_de, d.tieu_de, d.ma_mon, d.loai_de, d.thoi_gian_phut, d.trang_thai,
  d.thang_diem, d.nguong_dat, d.phien_ban, d.muc_truy_cap,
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
  COALESCE(c.tong_diem_toi_da, 0)                       AS tong_diem_toi_da
FROM de_thi d
LEFT JOIN (
  SELECT
    ma_de,
    count(DISTINCT phan_thi)::int AS so_phan_thuc_te,
    count(*)::int AS so_cau,
    sum(diem_toi_da) AS tong_diem_toi_da
  FROM cau_hoi_trong_de GROUP BY ma_de
) c ON c.ma_de = d.ma_de;

-- vip_hien_hanh: quyền VIP còn hiệu lực tại thời điểm truy vấn (BR-VIP-04)
CREATE OR REPLACE VIEW vip_hien_hanh AS
SELECT DISTINCT ON (dk.ma_tai_khoan)
  dk.ma_tai_khoan, dk.ma_dang_ky, dk.ma_goi, dk.ngay_bat_dau, dk.ngay_het_han,
  (dk.ngay_het_han > now()) AS con_hieu_luc
FROM dang_ky_pre dk
WHERE dk.trang_thai = 'active'
ORDER BY dk.ma_tai_khoan, dk.ngay_het_han DESC;

-- tien_do_hoc_tap_tong_hop: tiến độ theo môn/chủ đề cho dashboard (FR-PROG-02/03)
CREATE OR REPLACE VIEW tien_do_hoc_tap_tong_hop AS
SELECT
  h.ma_tai_khoan,
  m.ma_mon,
  m.ten_mon,
  cd.ma_chu_de,
  cd.ten_chu_de,
  cd.la_trong_tam,
  td.muc_thanh_thao,
  td.cap_do,
  td.so_cau_gan_nhat,
  td.ty_le_bai_da_hoc
FROM ho_so_hoc_tap h
JOIN chu_de cd ON true
JOIN mon_hoc m ON m.ma_mon = cd.ma_mon
LEFT JOIN tien_do_chu_de td
  ON td.ma_ho_so = h.ma_ho_so AND td.ma_chu_de = cd.ma_chu_de;

COMMIT;
