-- ============================================================================
-- SCHOLYX — CANONICAL DEMO & INTEGRATION TEST SEED (TÁCH KHỎI SQL NỀN)
-- Chạy sau database/scholyx_database.sql (hoặc tự động qua scripts/bootstrap-database.php).
-- Non-destructive & Idempotent: KHÔNG có lệnh DELETE; có thể chạy lại an toàn.
-- ============================================================================
\set ON_ERROR_STOP on

BEGIN;

SET search_path TO public, pg_catalog;

-- ============================================================================
-- 020_seed_mock_exam_and_test_data.sql — Dữ liệu thử nghiệm tích hợp toàn diện
--
-- Bao gồm:
-- 1. Seed 10 tài khoản kiểm thử (1 Admin QTV, 1 QTND, 2 Học sinh VIP, 6 Học sinh Free)
--    với mật khẩu băm chuẩn Argon2id; không xóa tài khoản khác.
-- 2. Mở rộng ngân hàng câu hỏi và bài luyện tập cho 7 môn THPT được hỗ trợ:
--    Chỉ có 3 dạng câu hỏi trắc nghiệm/điền số (nhieu_lua_chon, dung_sai, tra_loi_ngan)
--    và 3 mức độ nhận thức (biet, hieu, van_dung).
-- 3. Hệ thống 10 đề thi thử THPT chuẩn:
--    - DE_TOAN_MINH_HOA_2026 (Toán - chuẩn 3 phần, 10.00 điểm, 31 lượt thi hợp lệ -> Mở phổ điểm)
--    - DE_VAT_LI_THPT_2026 (Vật lí - chuẩn 3 phần, 10.00 điểm, 30 lượt thi hợp lệ -> Mở phổ điểm)
--    - DE_HOA_HOC_THPT_2026 (Hóa học - chuẩn 3 phần, 10.00 điểm, 29 lượt thi hợp lệ -> Chưa mở phổ điểm)
--    - DE_SINH_HOC_THPT_2026 (Sinh học - chuẩn 3 phần, 10.00 điểm)
--    - DE_LICH_SU_THPT_2026 (Lịch sử - chuẩn 3 phần, 10.00 điểm)
--    - DE_DIA_LI_THPT_2026 (Địa lí - chuẩn 3 phần, 10.00 điểm)
--    - DE_TIENG_ANH_THPT_2026 (Tiếng Anh - chuẩn trắc nghiệm, 10.00 điểm)
--    - DE_TOAN_VIP_CHUYEN_SAU_2026 (Toán VIP Vận dụng cao - 10.00 điểm, kiểm thử quyền VIP)
--    - DE_TOAN_CO_BAN_2025 (Toán Nhận biết năm 2025 - 10.00 điểm, kiểm thử lọc theo năm & độ khó)
-- 4. Lịch sử bài làm, câu trả lời chi tiết, sổ câu sai, tiến độ chủ đề và hoạt động học tập
--    nhất quán 100% với quy tắc chấm điểm BR-SCORE.
--
-- Dữ liệu seed demo tách riêng, được scripts/bootstrap-database.php tự động nạp trên DB mới (local/dev/testing).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Khởi tạo 10 tài khoản thử nghiệm chuẩn RBAC (Argon2id hashes)
-- ---------------------------------------------------------------------------
INSERT INTO accounts (
  id, full_name, email, phone, grade, password_hash, status,
  consent_terms_version, consent_privacy_version, last_login_at
) VALUES
  (
    '10000000-0000-4000-8000-000000000001',
    'Nguyễn Quản Trị Hệ Thống (QTV)',
    'admin.qtv@scholyx.edu.vn',
    '0901000001',
    NULL,
    '$argon2id$v=19$m=65536,t=3,p=4$Z1mRxnhtOSL1pCUEsek/mw$VPjdw1bHAnS0wfccfIUAti4+pf5PbwGA2RwCQtUsxk8',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '1 hour'
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    'Trần Quản Trị Nội Dung (QTND)',
    'editor.qtnd@scholyx.edu.vn',
    '0901000002',
    NULL,
    '$argon2id$v=19$m=65536,t=3,p=4$5U0jYHdimoWypuCfAJaiRQ$6GEQY8nLNn+64pdKAKLyhZSGLd+qbEs7/XocITjhVUY',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '2 hours'
  ),
  (
    '10000000-0000-4000-8000-000000000003',
    'Lê Hoàng Minh (Học sinh VIP 1)',
    'vip1.hocsinh@scholyx.edu.vn',
    '0901000003',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$9g1bZNUAbnTrHzFB15Pu9g$FC+7fKlya6R4dhZCDIu2NGB9a5BW7XgLnbj62KjBZhA',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '30 minutes'
  ),
  (
    '10000000-0000-4000-8000-000000000004',
    'Phạm Ngọc Anh (Học sinh VIP 2)',
    'vip2.hocsinh@scholyx.edu.vn',
    '0901000004',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$GSk+zzOfzRA/H45N1an10A$geENNk7Vhsgf1ZbTglWEkJofbE++a/1dTIXn1thmGCg',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '45 minutes'
  ),
  (
    '10000000-0000-4000-8000-000000000005',
    'Vũ Đức Thắng (Học sinh Free 1)',
    'free1.hocsinh@scholyx.edu.vn',
    '0901000005',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$d8HusriQsyNxnpvY0+/Tuw$61DtVoZcFp1+4fb1WIJcBkQrofVabF5CkxOlmdIqlCc',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '3 hours'
  ),
  (
    '10000000-0000-4000-8000-000000000006',
    'Đặng Thu Thảo (Học sinh Free 2)',
    'free2.hocsinh@scholyx.edu.vn',
    '0901000006',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$oGt09wnlyLzKuiTV1yEDcQ$TtQy9HlHSleV2KM3JvEgPt8tFKx4ScYJdo9/fkxaQ1w',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '4 hours'
  ),
  (
    '10000000-0000-4000-8000-000000000007',
    'Bùi Quang Huy (Học sinh Free 3)',
    'free3.hocsinh@scholyx.edu.vn',
    '0901000007',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$oVT/u8Xmi24MYSA2qexFRA$8b7v/U5PomgOFX3RjCnQG1uLzYYGzgV8jU3lOZhts0g',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '5 hours'
  ),
  (
    '10000000-0000-4000-8000-000000000008',
    'Hoàng Khánh Linh (Học sinh Free 4)',
    'free4.hocsinh@scholyx.edu.vn',
    '0901000008',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$wB7arJiWvGBL10V0O3Mocg$fPPOFAh9LcW+D5RRjfqLDyvo/qEu/3tgy5MWxbEVwQs',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '6 hours'
  ),
  (
    '10000000-0000-4000-8000-000000000009',
    'Đỗ Tuấn Kiệt (Học sinh Free 5)',
    'free5.hocsinh@scholyx.edu.vn',
    '0901000009',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$6bwQlCoh3ZLXL/YZXpoAOw$ZpcZqtjLPKMoAZ3H1Cd8hhUMlwAlRR/wCwEYamKKqbc',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '7 hours'
  ),
  (
    '10000000-0000-4000-8000-000000000010',
    'Ngô Bảo Châu Anh (Học sinh Free 6)',
    'free6.hocsinh@scholyx.edu.vn',
    '0901000010',
    12,
    '$argon2id$v=19$m=65536,t=3,p=4$VJ6IloVbzRE/Xuf9Zg1WzA$hxkBvb53UfNlIN2q/yWUyuqalKEzEp5g+8jRXyDWZqo',
    'active',
    'v1.0', 'v1.0', NOW() - INTERVAL '8 hours'
  )
ON CONFLICT (email) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  status = 'active',
  grade = EXCLUDED.grade;

-- Phân quyền RBAC cho 10 tài khoản
INSERT INTO account_roles (account_id, role_id) VALUES
  ('10000000-0000-4000-8000-000000000001', 'qtv'),
  ('10000000-0000-4000-8000-000000000002', 'qtnd'),
  ('10000000-0000-4000-8000-000000000003', 'student'),
  ('10000000-0000-4000-8000-000000000004', 'student'),
  ('10000000-0000-4000-8000-000000000005', 'student'),
  ('10000000-0000-4000-8000-000000000006', 'student'),
  ('10000000-0000-4000-8000-000000000007', 'student'),
  ('10000000-0000-4000-8000-000000000008', 'student'),
  ('10000000-0000-4000-8000-000000000009', 'student'),
  ('10000000-0000-4000-8000-000000000010', 'student')
ON CONFLICT (account_id, role_id) DO NOTHING;

-- Hồ sơ học sinh (student_profiles) cho 8 học sinh
INSERT INTO student_profiles (account_id, school, province, selected_subjects, target_scores, target_exam_date, ai_personalization) VALUES
  ('10000000-0000-4000-8000-000000000003', 'THPT Chuyên Hà Nội - Amsterdam', 'Hà Nội', ARRAY['TOAN','VAT_LI','HOA_HOC'], '{"TOAN":9.2,"VAT_LI":9.0,"HOA_HOC":9.0}'::jsonb, '2026-06-25', true),
  ('10000000-0000-4000-8000-000000000004', 'THPT Chuyên Lê Hồng Phong', 'TP. Hồ Chí Minh', ARRAY['TOAN','HOA_HOC','SINH_HOC'], '{"TOAN":9.0,"HOA_HOC":9.2,"SINH_HOC":9.0}'::jsonb, '2026-06-25', true),
  ('10000000-0000-4000-8000-000000000005', 'THPT Chu Văn An', 'Hà Nội', ARRAY['TOAN','VAT_LI','TIENG_ANH'], '{"TOAN":8.5,"VAT_LI":8.0,"TIENG_ANH":8.5}'::jsonb, '2026-06-25', true),
  ('10000000-0000-4000-8000-000000000006', 'THPT Phan Châu Trinh', 'Đà Nẵng', ARRAY['TOAN','TIENG_ANH'], '{"TOAN":8.0,"TIENG_ANH":8.5}'::jsonb, '2026-06-25', true),
  ('10000000-0000-4000-8000-000000000007', 'THPT Quốc Học Huế', 'Thừa Thiên Huế', ARRAY['TOAN','LICH_SU','DIA_LI'], '{"TOAN":8.0,"LICH_SU":8.5,"DIA_LI":8.5}'::jsonb, '2026-06-25', true),
  ('10000000-0000-4000-8000-000000000008', 'THPT Thái Phiên', 'Hải Phòng', ARRAY['TOAN','VAT_LI','HOA_HOC'], '{"TOAN":8.0,"VAT_LI":7.8,"HOA_HOC":8.0}'::jsonb, '2026-06-25', true),
  ('10000000-0000-4000-8000-000000000009', 'THPT Châu Văn Liêm', 'Cần Thơ', ARRAY['TOAN','SINH_HOC','HOA_HOC'], '{"TOAN":7.5,"SINH_HOC":8.0,"HOA_HOC":7.8}'::jsonb, '2026-06-25', false),
  ('10000000-0000-4000-8000-000000000010', 'THPT Lương Thế Vinh', 'Đồng Nai', ARRAY['TOAN','LICH_SU'], '{"TOAN":7.5,"LICH_SU":8.0}'::jsonb, '2026-06-25', true)
ON CONFLICT (account_id) DO UPDATE SET
  school = EXCLUDED.school,
  province = EXCLUDED.province,
  selected_subjects = EXCLUDED.selected_subjects;

-- Cấp gói VIP/PRE còn hạn cho đúng 2 tài khoản VIP (vip1 và vip2)
INSERT INTO dang_ky_pre (
  ma_dang_ky, ma_tai_khoan, ma_goi, ngay_bat_dau, ngay_het_han, trang_thai, nguon_kich_hoat
) VALUES
  (
    'DK_VIP_SEED_01',
    '10000000-0000-4000-8000-000000000003',
    'PRE_365',
    NOW() - INTERVAL '15 days',
    NOW() + INTERVAL '350 days',
    'active',
    'thanh_toan'
  ),
  (
    'DK_VIP_SEED_02',
    '10000000-0000-4000-8000-000000000004',
    'PRE_90',
    NOW() - INTERVAL '5 days',
    NOW() + INTERVAL '85 days',
    'active',
    'thanh_toan'
  )
ON CONFLICT (ma_dang_ky) DO UPDATE SET
  ngay_het_han = EXCLUDED.ngay_het_han,
  trang_thai = 'active';

-- ---------------------------------------------------------------------------
-- 2. Bổ sung Chủ đề, Ngân hàng câu hỏi & Câu hỏi cho 7 môn THPT
-- ---------------------------------------------------------------------------
INSERT INTO chu_de (ma_chu_de, ma_mon, ten_chu_de, la_trong_tam, khoi_lop, thu_tu, trang_thai) VALUES
  ('ANH_GRAMMAR', 'TIENG_ANH', 'Ngữ pháp trọng tâm & Thì động từ',      true, 12, 1, 'published'),
  ('ANH_READING', 'TIENG_ANH', 'Đọc hiểu học thuật & Từ vựng theo chủ đề', true, 12, 2, 'published')
ON CONFLICT (ma_chu_de) DO NOTHING;

INSERT INTO ngan_hang_cau_hoi (ma_ngan_hang, ten_ngan_hang, ma_mon, ma_chu_de, muc_truy_cap, trang_thai) VALUES
  ('NH_ANH_2026', 'Ngân hàng câu hỏi Tiếng Anh THPT 2026', 'TIENG_ANH', 'ANH_GRAMMAR', 'free', 'active')
ON CONFLICT (ma_ngan_hang) DO NOTHING;

-- Bổ sung câu hỏi đầy đủ các môn, dạng thức và mức độ nhận thức
INSERT INTO cau_hoi (
  ma_cau_hoi, ma_ngan_hang, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
  du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, sai_so_cho_phep, huong_dan_cham, muc_truy_cap, trang_thai
) VALUES
  -- Toán bổ sung (để có đề chuẩn 10 điểm và đề VIP)
  (
    'CH_TOAN_11', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Đồ thị hàm số y = (2x + 1)/(x - 1) có đường tiệm cận ngang là:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["x = 1", "y = 2", "y = -1", "x = 2"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Ta có lim(x->±∞) (2x + 1)/(x - 1) = 2 nên đường thẳng y = 2 là tiệm cận ngang của đồ thị hàm số.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_12', 'NH_TOAN_2026', 'TOAN_HHKG',
    'Cho hình chóp S.ABC có đáy ABC là tam giác vuông tại B, AB = 3, BC = 4, SA vuông góc với đáy và SA = 5. Thể tích khối chóp S.ABC bằng bao nhiêu?',
    'tra_loi_ngan', 'hieu',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "10"}'::jsonb,
    'Diện tích đáy S_ABC = 1/2 × AB × BC = 1/2 × 3 × 4 = 6. Thể tích V = 1/3 × SA × S_ABC = 1/3 × 5 × 6 = 10.',
    true, 0.01, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_13', 'NH_TOAN_2026', 'TOAN_NT',
    'Cho hàm số f(x) = 3x^2 - 2x + 1. Xét tính đúng sai của các mệnh đề sau:',
    'dung_sai', 'van_dung',
    '{"menh_de": [{"id": "a", "text": "Hàm số F(x) = x^3 - x^2 + x là một nguyên hàm của f(x)"}, {"id": "b", "text": "Tích phân từ 0 đến 1 của f(x)dx bằng 1"}, {"id": "c", "text": "f(0) = 0"}, {"id": "d", "text": "Đạo hàm f''(1) = 4"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'F''(x) = 3x^2 - 2x + 1 = f(x) (a Đúng); ∫(0->1) f(x)dx = [x^3 - x^2 + x](0->1) = 1 (b Đúng); f(0) = 1 ≠ 0 (c Sai); f''(x) = 6x - 2 => f''(1) = 4 (d Đúng).',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_VIP_01', 'NH_TOAN_2026', 'TOAN_KSHS',
    '[VIP Vận dụng cao] Tìm số giá trị nguyên của tham số m thuộc [-10; 10] để hàm số y = x^3 - 3mx^2 + 3(m^2 - 1)x + 1 đồng biến trên khoảng (2; +∞).',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": "giá trị"}'::jsonb,
    '{"gia_tri": "12"}'::jsonb,
    'Ta có y'' = 3(x - m - 1)(x - m + 1). Để hàm số đồng biến trên (2; +∞) thì nghiệm lớn hơn m + 1 ≤ 2 <=> m ≤ 1. Với m nguyên thuộc [-10; 10], m thuộc {-10, -9, ..., 1} nên có 12 giá trị.',
    true, 0, NULL, 'vip', 'published'
  ),

  -- Vật lí bổ sung
  (
    'CH_LI_05', 'NH_LI_2026', 'LI_SD',
    'Trong chân không, sóng điện từ có bước sóng nào sau đây thuộc vùng ánh sáng nhìn thấy?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["0,55 μm", "10 nm", "2 mm", "15 m"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    'Ánh sáng nhìn thấy có bước sóng nằm trong khoảng từ 0,38 μm đến 0,76 μm. Vậy 0,55 μm thuộc vùng ánh sáng nhìn thấy.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_LI_06', 'NH_LI_2026', 'LI_DT',
    'Đặt điện áp xoay chiều u = 200√2 cos(100πt) (V) vào hai đầu đoạn mạch chỉ có điện trở thuần R = 100 Ω. Xét tính đúng sai của các mệnh đề sau:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Điện áp hiệu dụng hai đầu đoạn mạch là 200 V"}, {"id": "b", "text": "Cường độ dòng điện hiệu dụng trong mạch là 2 A"}, {"id": "c", "text": "Dòng điện lệch pha π/2 so với điện áp"}, {"id": "d", "text": "Công suất tiêu thụ của đoạn mạch là 400 W"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'U = 200 V (a Đúng); I = U/R = 200/100 = 2 A (b Đúng); mạch chỉ có R nên u và i cùng pha (c Sai); P = U.I = 200 × 2 = 400 W (d Đúng).',
    true, NULL, NULL, 'free', 'published'
  ),

  -- Hóa học bổ sung
  (
    'CH_HOA_04', 'NH_HOA_2026', 'HOA_VOCO',
    'Kim loại nào sau đây có tính dẫn điện tốt nhất trong tất cả các kim loại?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["Đồng (Cu)", "Bạc (Ag)", "Vàng (Au)", "Nhôm (Al)"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Thứ tự dẫn điện giảm dần của các kim loại là: Ag > Cu > Au > Al > Fe. Do đó Bạc (Ag) dẫn điện tốt nhất.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_HOA_05', 'NH_HOA_2026', 'HOA_HUUCO',
    'Đun nóng 6,0 gam CH3COOH với 6,0 gam C2H5OH (có H2SO4 đặc làm xúc tác) với hiệu suất phản ứng este hóa đạt 60%. Khối lượng este etyl axetat thu được bằng bao nhiêu gam? (Làm tròn 2 chữ số thập phân)',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": "gam"}'::jsonb,
    '{"gia_tri": "5.28"}'::jsonb,
    'n_CH3COOH = 6/60 = 0,1 mol; n_C2H5OH = 6/46 ≈ 0,13 mol. Hiệu suất tính theo CH3COOH: n_este = 0,1 × 60% = 0,06 mol. Khối lượng este = 0,06 × 88 = 5,28 gam.',
    true, 0.02, NULL, 'free', 'published'
  ),

  -- Sinh học bổ sung
  (
    'CH_SINH_03', 'NH_SINH_2026', 'SINH_DT',
    'Ở đậu Hà Lan, alen A quy định hạt vàng trội hoàn toàn so với alen a quy định hạt xanh. Phép lai Aa × Aa cho đời con F1. Xét tính đúng sai của các mệnh đề sau:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Tỉ lệ kiểu gen ở F1 là 1AA : 2Aa : 1aa"}, {"id": "b", "text": "Tỉ lệ kiểu hình ở F1 là 3 hạt vàng : 1 hạt xanh"}, {"id": "c", "text": "Tất cả các hạt vàng ở F1 đều có kiểu gen đồng hợp AA"}, {"id": "d", "text": "Xác suất thu được hạt xanh ở F1 là 25%"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'Aa × Aa -> 1/4 AA : 2/4 Aa : 1/4 aa (a Đúng), kiểu hình 3 vàng : 1 xanh (b Đúng, d Đúng). Hạt vàng gồm cả AA và Aa nên c Sai.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_SINH_04', 'NH_SINH_2026', 'SINH_TB',
    'Bào quan nào sau đây được mệnh danh là "nhà máy điện" cung cấp năng lượng ATP cho tế bào nhân thực?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["Ribôxôm", "Ti thể", "Bộ máy Gôngi", "Lưới nội chất"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Ti thể là nơi diễn ra quá trình hô hấp tế bào tạo phần lớn ATP cung cấp cho các hoạt động sống.',
    true, NULL, NULL, 'free', 'published'
  ),

  -- Lịch sử bổ sung
  (
    'CH_SU_02', 'NH_SU_2026', 'SU_VN',
    'Xét tính đúng sai của các mệnh đề lịch sử về Cách mạng tháng Tám năm 1945 ở Việt Nam:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Ngày 2/9/1945, Chủ tịch Hồ Chí Minh đọc Bản Tuyên ngôn Độc lập tại Quảng trường Ba Đình"}, {"id": "b", "text": "Cách mạng tháng Tám đã lật đổ chế độ phong kiến tồn tại hàng ngàn năm ở Việt Nam"}, {"id": "c", "text": "Tổng khởi nghĩa diễn ra sau khi Chiến tranh thế giới thứ hai vẫn chưa kết thúc ở châu Âu"}, {"id": "d", "text": "Thắng lợi của Cách mạng tháng Tám mở ra kỷ nguyên độc lập, tự do cho dân tộc"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'Tổng khởi nghĩa tháng 8/1945 nổ ra khi phát xít Nhật đầu hàng Đồng minh (sau khi chiến tranh ở châu Âu đã kết thúc vào tháng 5/1945), nên mệnh đề c Sai; a, b, d Đúng.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_SU_03', 'NH_SU_2026', 'SU_TG',
    'Tổ chức Liên hợp quốc (UN) chính thức được thành lập vào năm nào?',
    'tra_loi_ngan', 'biet',
    '{"don_vi": "năm"}'::jsonb,
    '{"gia_tri": "1945"}'::jsonb,
    'Ngày 24/10/1945, bản Hiến chương Liên hợp quốc chính thức có hiệu lực, đánh dấu sự thành lập Liên hợp quốc.',
    true, 0, NULL, 'free', 'published'
  ),

  -- Địa lí bổ sung
  (
    'CH_DIA_02', 'NH_DIA_2026', 'DI_TN',
    'Xét tính đúng sai của các mệnh đề về đặc điểm địa hình và thiên nhiên Việt Nam:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Địa hình đồi núi chiếm khoảng 3/4 diện tích phần đất liền nhưng chủ yếu là đồi núi thấp"}, {"id": "b", "text": "Hướng núi chính ở vùng Tây Bắc là hướng vòng cung"}, {"id": "c", "text": "Thiên nhiên Việt Nam phân hóa đa dạng theo chiều Bắc - Nam và Đông - Tây"}, {"id": "d", "text": "Biển Đông góp phần làm tăng độ ẩm tương đối của không khí nước ta"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": false, "c": true, "d": true}}'::jsonb,
    'Vùng núi Tây Bắc có hướng chính là Tây Bắc - Đông Nam (không phải vòng cung, hướng vòng cung là của vùng Đông Bắc). Vậy a Đúng, b Sai, c Đúng, d Đúng.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_DIA_03', 'NH_DIA_2026', 'DI_KT',
    'Giả sử tổng sản phẩm trong nước (GDP) của một quốc gia là 420 tỉ USD và quy mô dân số là 100 triệu người. GDP bình quân đầu người của quốc gia đó bằng bao nhiêu nghìn USD/người?',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": "nghìn USD"}'::jsonb,
    '{"gia_tri": "4.2"}'::jsonb,
    'GDP bình quân đầu người = 420 tỉ USD / 100 triệu người = 4200 USD = 4,2 nghìn USD/người.',
    true, 0.01, NULL, 'free', 'published'
  ),

  -- Tiếng Anh bổ sung
  (
    'CH_ANH_01', 'NH_ANH_2026', 'ANH_GRAMMAR',
    'Choose the correct answer: By the time we arrived at the conference hall, the keynote speaker ______ his presentation.',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["has already started", "had already started", "was starting", "will have started"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Cấu trúc "By the time + S + V2/ed, S + had + V3/ed" diễn tả một hành động đã hoàn tất trước một thời điểm hoặc hành động khác trong quá khứ.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_ANH_02', 'NH_ANH_2026', 'ANH_READING',
    'Read the following statements about Artificial Intelligence in Education and decide whether each proposition is True or False:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Adaptive learning platforms can personalize study paths based on student performance."}, {"id": "b", "text": "The word ''autonomous'' is closest in meaning to ''dependent''."}, {"id": "c", "text": "Immediate feedback helps learners identify and correct their mistakes early."}, {"id": "d", "text": "In standard English grammar, ''despite'' is followed by a noun phrase or V-ing."}]}'::jsonb,
    '{"menh_de": {"a": true, "b": false, "c": true, "d": true}}'::jsonb,
    '''Autonomous'' đồng nghĩa với ''independent'' (tự chủ/độc lập), trái nghĩa với ''dependent'' nên b Sai; a, c, d Đúng.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_ANH_03', 'NH_ANH_2026', 'ANH_GRAMMAR',
    'How many syllables are there in the English word "university"? Enter a number:',
    'tra_loi_ngan', 'biet',
    '{"don_vi": "syllables"}'::jsonb,
    '{"gia_tri": "5"}'::jsonb,
    'Từ "u-ni-ver-si-ty" (/ˌjuː.nɪˈvɜː.sə.ti/) có 5 âm tiết.',
    true, 0, NULL, 'free', 'published'
  )
ON CONFLICT (ma_cau_hoi) DO UPDATE SET
  noi_dung = EXCLUDED.noi_dung,
  du_lieu_cau_hoi = EXCLUDED.du_lieu_cau_hoi,
  dap_an_dung = EXCLUDED.dap_an_dung,
  loi_giai = EXCLUDED.loi_giai,
  trang_thai = 'published';

-- ---------------------------------------------------------------------------
-- 3. Hoàn thiện cấu trúc Đề thi thử THPT cho 7 môn (Thang điểm chuẩn)
-- ---------------------------------------------------------------------------
INSERT INTO de_thi (
  ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, trang_thai,
  thang_diem, nguong_dat, nam, so_lan_lam_toi_da, hien_dap_an, muc_truy_cap, ma_khoa, quy_tac_cham_diem
) VALUES
  (
    'DE_TOAN_MINH_HOA_2026', 'TOAN',
    'Đề thi thử THPT Quốc gia 2026 — Môn Toán (Đề chuẩn 3 phần)',
    'thi_thu', 90, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":0.25,"dung_sai":1.0,"tra_loi_ngan":0.5,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":0.25,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":1.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":0.5,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_VAT_LI_THPT_2026', 'VAT_LI',
    'Đề thi thử THPT Quốc gia 2026 — Môn Vật lí (Đề chuẩn QĐ 764)',
    'thi_thu', 50, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":2.0,"dung_sai":4.0,"tra_loi_ngan":2.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":2,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":2.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":2.0,"diem_moi_cau":2.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_HOA_HOC_THPT_2026', 'HOA_HOC',
    'Đề thi thử THPT Quốc gia 2026 — Môn Hóa học (Đề chuẩn 3 phần)',
    'thi_thu', 50, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":2.0,"dung_sai":4.0,"tra_loi_ngan":2.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":2,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":2.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":2.0,"diem_moi_cau":2.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_SINH_HOC_THPT_2026', 'SINH_HOC',
    'Đề thi thử THPT Quốc gia 2026 — Môn Sinh học (Di truyền & Tế bào)',
    'thi_thu', 50, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":3.0,"dung_sai":4.0,"tra_loi_ngan":3.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_LICH_SU_THPT_2026', 'LICH_SU',
    'Đề thi thử THPT Quốc gia 2026 — Môn Lịch sử (Việt Nam & Thế giới)',
    'thi_thu', 50, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":3.0,"dung_sai":4.0,"tra_loi_ngan":3.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai tư liệu lịch sử","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_DIA_LI_THPT_2026', 'DIA_LI',
    'Đề thi thử THPT Quốc gia 2026 — Môn Địa lí (Tự nhiên & Kinh tế)',
    'thi_thu', 50, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":3.0,"dung_sai":4.0,"tra_loi_ngan":3.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn số liệu","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_TIENG_ANH_THPT_2026', 'TIENG_ANH',
    'Đề thi thử THPT Quốc gia 2026 — Môn Tiếng Anh (Chuẩn Đánh Giá Năng Lực)',
    'thi_thu', 50, 'published', 10.00, 5.00, 2026, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":3.0,"dung_sai":4.0,"tra_loi_ngan":3.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Part I. Multiple Choice (Lexico & Grammar)","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Part II. Reading Comprehension True/False","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Part III. Short Answer","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":3.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_TOAN_VIP_CHUYEN_SAU_2026', 'TOAN',
    '[VIP] Đề thi thử Chuyên sâu Toán 2026 — Chinh phục điểm 9+ Vận dụng cao',
    'chuyen_de', 90, 'published', 10.00, 7.00, 2026, 5, 'sau_khi_nop', 'vip', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":0.25,"dung_sai":4.0,"tra_loi_ngan":2.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_II","ten_phan":"Phần I. Đúng/Sai nâng cao","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":2,"phan_thi":"phan_III","ten_phan":"Phần II. Trả lời ngắn vận dụng cao","thu_tu":2,"so_cau":3,"thoi_gian_phut":null,"thang_diem":6.0,"diem_moi_cau":2.0,"quy_tac_diem_dung_sai":null}]}'::jsonb
  ),
  (
    'DE_TOAN_CO_BAN_2025', 'TOAN',
    'Đề luyện nền tảng Toán THPT 2025 — Mức độ Nhận biết cơ bản',
    'luyen_de', 45, 'published', 10.00, 5.00, 2025, NULL, 'sau_khi_nop', 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":2.0,"dung_sai":4.0,"tra_loi_ngan":0.5,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhận biết","thu_tu":1,"so_cau":3,"thoi_gian_phut":null,"thang_diem":6.0,"diem_moi_cau":2.0,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Đúng/Sai nhận biết","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":4.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}}]}'::jsonb
  )
ON CONFLICT (ma_de) DO UPDATE SET
  tieu_de = EXCLUDED.tieu_de,
  loai_de = EXCLUDED.loai_de,
  thoi_gian_phut = EXCLUDED.thoi_gian_phut,
  trang_thai = EXCLUDED.trang_thai,
  thang_diem = EXCLUDED.thang_diem,
  nam = EXCLUDED.nam,
  muc_truy_cap = EXCLUDED.muc_truy_cap,
  quy_tac_cham_diem = EXCLUDED.quy_tac_cham_diem;

-- Liên kết câu hỏi vào các đề thi (`cau_hoi_trong_de`)
-- Lưu ý: Giữ nguyên 3 câu của DE_TOAN_MINH_HOA_2026 như 017_seed_domain.sql để tương thích tuyệt đối với mọi test hiện có.
INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da) VALUES
  -- Vật lí (Tổng 10.00 điểm)
  ('DE_VAT_LI_THPT_2026', 'CH_LI_01', 'phan_I',   1, 2.00),
  ('DE_VAT_LI_THPT_2026', 'CH_LI_04', 'phan_I',   2, 2.00),
  ('DE_VAT_LI_THPT_2026', 'CH_LI_02', 'phan_II',  3, 4.00),
  ('DE_VAT_LI_THPT_2026', 'CH_LI_03', 'phan_III', 4, 2.00),

  -- Hóa học (Tổng 10.00 điểm)
  ('DE_HOA_HOC_THPT_2026', 'CH_HOA_01', 'phan_I',   1, 2.00),
  ('DE_HOA_HOC_THPT_2026', 'CH_HOA_04', 'phan_I',   2, 2.00),
  ('DE_HOA_HOC_THPT_2026', 'CH_HOA_02', 'phan_II',  3, 4.00),
  ('DE_HOA_HOC_THPT_2026', 'CH_HOA_03', 'phan_III', 4, 2.00),

  -- Sinh học (Tổng 10.00 điểm)
  ('DE_SINH_HOC_THPT_2026', 'CH_SINH_01', 'phan_I',   1, 3.00),
  ('DE_SINH_HOC_THPT_2026', 'CH_SINH_03', 'phan_II',  2, 4.00),
  ('DE_SINH_HOC_THPT_2026', 'CH_SINH_02', 'phan_III', 3, 3.00),

  -- Lịch sử (Tổng 10.00 điểm)
  ('DE_LICH_SU_THPT_2026', 'CH_SU_01', 'phan_I',   1, 3.00),
  ('DE_LICH_SU_THPT_2026', 'CH_SU_02', 'phan_II',  2, 4.00),
  ('DE_LICH_SU_THPT_2026', 'CH_SU_03', 'phan_III', 3, 3.00),

  -- Địa lí (Tổng 10.00 điểm)
  ('DE_DIA_LI_THPT_2026', 'CH_DIA_01', 'phan_I',   1, 3.00),
  ('DE_DIA_LI_THPT_2026', 'CH_DIA_02', 'phan_II',  2, 4.00),
  ('DE_DIA_LI_THPT_2026', 'CH_DIA_03', 'phan_III', 3, 3.00),

  -- Tiếng Anh (Tổng 10.00 điểm)
  ('DE_TIENG_ANH_THPT_2026', 'CH_ANH_01', 'phan_I',   1, 3.00),
  ('DE_TIENG_ANH_THPT_2026', 'CH_ANH_02', 'phan_II',  2, 4.00),
  ('DE_TIENG_ANH_THPT_2026', 'CH_ANH_03', 'phan_III', 3, 3.00),

  -- Đề Toán VIP Chuyên sâu (4 câu vận dụng, Tổng 10.00 điểm)
  ('DE_TOAN_VIP_CHUYEN_SAU_2026', 'CH_TOAN_13',     'phan_II',  1, 4.00),
  ('DE_TOAN_VIP_CHUYEN_SAU_2026', 'CH_TOAN_03',     'phan_III', 2, 2.00),
  ('DE_TOAN_VIP_CHUYEN_SAU_2026', 'CH_TOAN_09',     'phan_III', 3, 2.00),
  ('DE_TOAN_VIP_CHUYEN_SAU_2026', 'CH_TOAN_VIP_01', 'phan_III', 4, 2.00),

  -- Đề Toán cơ bản 2025 (4 câu Nhận biết, Tổng 10.00 điểm)
  ('DE_TOAN_CO_BAN_2025', 'CH_TOAN_01', 'phan_I',  1, 2.00),
  ('DE_TOAN_CO_BAN_2025', 'CH_TOAN_05', 'phan_I',  2, 2.00),
  ('DE_TOAN_CO_BAN_2025', 'CH_TOAN_08', 'phan_I',  3, 2.00),
  ('DE_TOAN_CO_BAN_2025', 'CH_TOAN_06', 'phan_II', 4, 4.00)
ON CONFLICT (ma_de, ma_cau_hoi) DO UPDATE SET
  diem_toi_da = EXCLUDED.diem_toi_da;

-- ---------------------------------------------------------------------------
-- 4. Bổ sung bài luyện tập mẫu cho các môn
-- ---------------------------------------------------------------------------
INSERT INTO bai_luyen_tap (ma_bai, ma_chu_de, ten_bai, so_cau, muc_do, dinh_dang_cau, ma_mon, che_do_hoc, muc_truy_cap, trang_thai) VALUES
  ('BLT_LI_DD_01',      'LI_DD',      'Luyện tập Dao động điều hòa & Sóng cơ', 4, 'hon_hop', 'hon_hop', 'VAT_LI',    true, 'free', 'published'),
  ('BLT_HOA_HUUCO_01',  'HOA_HUUCO',  'Luyện tập Este - Lipit & Hóa vô cơ',    4, 'hon_hop', 'hon_hop', 'HOA_HOC',   true, 'free', 'published'),
  ('BLT_SINH_DT_01',    'SINH_DT',    'Luyện tập Quy luật di truyền phân tử',  3, 'hon_hop', 'hon_hop', 'SINH_HOC',  true, 'free', 'published'),
  ('BLT_ANH_GRAM_01',   'ANH_GRAMMAR','Luyện tập Ngữ pháp & Đọc hiểu Tiếng Anh', 3, 'hon_hop', 'hon_hop', 'TIENG_ANH', true, 'free', 'published')
ON CONFLICT (ma_bai) DO NOTHING;

INSERT INTO bai_luyen_tap_cau_hoi (ma_bai, ma_cau_hoi, thu_tu, diem_toi_da) VALUES
  ('BLT_LI_DD_01', 'CH_LI_01', 1, 0.25),
  ('BLT_LI_DD_01', 'CH_LI_02', 2, 1.00),
  ('BLT_LI_DD_01', 'CH_LI_03', 3, 0.50),
  ('BLT_LI_DD_01', 'CH_LI_04', 4, 0.25),
  ('BLT_HOA_HUUCO_01', 'CH_HOA_01', 1, 0.25),
  ('BLT_HOA_HUUCO_01', 'CH_HOA_02', 2, 1.00),
  ('BLT_HOA_HUUCO_01', 'CH_HOA_03', 3, 0.50),
  ('BLT_HOA_HUUCO_01', 'CH_HOA_04', 4, 0.25),
  ('BLT_SINH_DT_01', 'CH_SINH_01', 1, 0.25),
  ('BLT_SINH_DT_01', 'CH_SINH_02', 2, 0.50),
  ('BLT_SINH_DT_01', 'CH_SINH_03', 3, 1.00),
  ('BLT_ANH_GRAM_01', 'CH_ANH_01', 1, 0.25),
  ('BLT_ANH_GRAM_01', 'CH_ANH_02', 2, 1.00),
  ('BLT_ANH_GRAM_01', 'CH_ANH_03', 3, 0.50)
ON CONFLICT (ma_bai, ma_cau_hoi) WHERE ma_bai IS NOT NULL AND ma_bai_lam IS NULL DO NOTHING;

-- ---------------------------------------------------------------------------
-- 5. Sinh dữ liệu Lịch sử Thi thử & Câu trả lời nhất quán tuyệt đối để kiểm thử Phổ điểm:
--    - DE_VAT_LI_THPT_2026: chính xác 30 lượt thi hợp lệ (đạt mốc mở khóa 30 lượt)
--    - DE_HOA_HOC_THPT_2026: chính xác 29 lượt thi hợp lệ (chưa đạt mốc 30 lượt)
--    - DE_TOAN_MINH_HOA_2026: chính xác 31 lượt thi hợp lệ (vượt mốc 30 lượt)
--    Mỗi lượt đều có đầy đủ bản ghi `cau_tra_loi` khớp 100% với `tong_diem` theo BR-SCORE!
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  student_ids uuid[] := ARRAY[
    '10000000-0000-4000-8000-000000000003'::uuid,
    '10000000-0000-4000-8000-000000000004'::uuid,
    '10000000-0000-4000-8000-000000000005'::uuid,
    '10000000-0000-4000-8000-000000000006'::uuid,
    '10000000-0000-4000-8000-000000000007'::uuid,
    '10000000-0000-4000-8000-000000000008'::uuid,
    '10000000-0000-4000-8000-000000000009'::uuid,
    '10000000-0000-4000-8000-000000000010'::uuid
  ];
  i integer;
  acc_id uuid;
  att_id text;
  started_ts timestamptz;
  submitted_ts timestamptz;
  dur_sec integer;
  q1_right boolean;
  q2_right boolean;
  tf_level integer; -- 1, 2, 3, 4 propositions right
  sa_right boolean;
  pts_q1 numeric(4,2);
  pts_q2 numeric(4,2);
  pts_tf numeric(4,2);
  pts_sa numeric(4,2);
  total_pts numeric(4,2);
  c_cnt integer;
  w_cnt integer;
  tf_json jsonb;
  tf_bd jsonb;
BEGIN
  -- =========================================================================
  -- A. Tạo 30 lượt thi hợp lệ cho DE_VAT_LI_THPT_2026 (Thang điểm 10.00)
  --    Câu hỏi: CH_LI_01 (2đ), CH_LI_04 (2đ), CH_LI_02 (Đ/S 4đ), CH_LI_03 (TLN 2đ)
  -- =========================================================================
  FOR i IN 1..30 LOOP
    acc_id := student_ids[((i - 1) % 8) + 1];
    att_id := format('BL_SEED_LI2026_%s', lpad(i::text, 2, '0'));
    CONTINUE WHEN EXISTS (SELECT 1 FROM bai_lam WHERE ma_bai_lam = att_id);
    dur_sec := 1200 + (i * 37) % 1500;
    started_ts := NOW() - (interval '20 days') + (i * interval '8 hours');
    submitted_ts := started_ts + (dur_sec * interval '1 second');

    q1_right := (i % 5 <> 0);
    q2_right := (i % 4 <> 0);
    tf_level := ((i - 1) % 4) + 1; -- 1, 2, 3, 4 ý đúng
    sa_right := (i % 3 <> 0);

    pts_q1 := CASE WHEN q1_right THEN 2.00 ELSE 0.00 END;
    pts_q2 := CASE WHEN q2_right THEN 2.00 ELSE 0.00 END;
    pts_tf := CASE tf_level
      WHEN 4 THEN 4.00
      WHEN 3 THEN 2.00
      WHEN 2 THEN 1.00
      ELSE 0.40
    END;
    pts_sa := CASE WHEN sa_right THEN 2.00 ELSE 0.00 END;
    total_pts := pts_q1 + pts_q2 + pts_tf + pts_sa;

    c_cnt := (CASE WHEN q1_right THEN 1 ELSE 0 END)
           + (CASE WHEN q2_right THEN 1 ELSE 0 END)
           + (CASE WHEN tf_level = 4 THEN 1 ELSE 0 END)
           + (CASE WHEN sa_right THEN 1 ELSE 0 END);
    w_cnt := 4 - c_cnt;

    -- CH_LI_02 đúng là: a:true, b:true, c:false, d:true
    IF tf_level = 4 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":false,"d":true}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":true,"d":true}'::jsonb;
    ELSIF tf_level = 3 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":false,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":true,"d":false}'::jsonb;
    ELSIF tf_level = 2 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":true,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":false,"d":false}'::jsonb;
    ELSE
      tf_json := '{"selectedPropositions":{"a":true,"b":false,"c":true,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":false,"c":false,"d":false}'::jsonb;
    END IF;

    INSERT INTO bai_lam (
      ma_bai_lam, ma_tai_khoan, ma_de, thoi_gian_bat_dau, thoi_gian_nop, han_nop_luc,
      tong_diem, diem_tam_tinh, trang_thai, diem_theo_chu_de,
      so_cau_dung, so_cau_sai, so_cau_bo_trong, thoi_gian_lam_giay, phien_ban_de, che_do
    ) VALUES (
      att_id, acc_id, 'DE_VAT_LI_THPT_2026', started_ts, submitted_ts, started_ts + interval '50 minutes',
      total_pts, total_pts, 'da_cham',
      jsonb_build_object(
        'LI_DD', jsonb_build_object('topicName', 'Dao động điều hoà', 'earned', pts_q1 + pts_tf, 'max', 6.0, 'correct', (CASE WHEN q1_right THEN 1 ELSE 0 END) + (CASE WHEN tf_level = 4 THEN 1 ELSE 0 END), 'total', 2),
        'LI_DT', jsonb_build_object('topicName', 'Điện xoay chiều', 'earned', pts_q2, 'max', 2.0, 'correct', CASE WHEN q2_right THEN 1 ELSE 0 END, 'total', 1),
        'LI_SD', jsonb_build_object('topicName', 'Sóng và sóng điện từ', 'earned', pts_sa, 'max', 2.0, 'correct', CASE WHEN sa_right THEN 1 ELSE 0 END, 'total', 1)
      ),
      c_cnt, w_cnt, 0, dur_sec, 1, 'thi_thu'
    );

    INSERT INTO cau_tra_loi (ma_bai_lam, ma_cau_hoi, dap_an_da_luu, diem_dat, diem_toi_da, thu_tu_hien_thi, dung_sai_tung_y) VALUES
      (att_id, 'CH_LI_01', CASE WHEN q1_right THEN '{"selectedOptionIndex":1}'::jsonb ELSE '{"selectedOptionIndex":0}'::jsonb END, pts_q1, 2.00, 1, '{}'::jsonb),
      (att_id, 'CH_LI_04', CASE WHEN q2_right THEN '{"selectedOptionIndex":0}'::jsonb ELSE '{"selectedOptionIndex":2}'::jsonb END, pts_q2, 2.00, 2, '{}'::jsonb),
      (att_id, 'CH_LI_02', tf_json, pts_tf, 4.00, 3, tf_bd),
      (att_id, 'CH_LI_03', CASE WHEN sa_right THEN '{"shortAnswerText":"30"}'::jsonb ELSE '{"shortAnswerText":"15"}'::jsonb END, pts_sa, 2.00, 4, '{}'::jsonb);

    INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, ma_bai_lam, thoi_luong_giay, diem_dat, created_at)
    VALUES (acc_id, 'thi_thu', att_id, dur_sec, total_pts, submitted_ts);
  END LOOP;

  -- =========================================================================
  -- B. Tạo 29 lượt thi hợp lệ cho DE_HOA_HOC_THPT_2026 (Chưa đủ 30 lượt -> Khóa phổ điểm)
  --    Câu hỏi: CH_HOA_01 (2đ), CH_HOA_04 (2đ), CH_HOA_02 (Đ/S 4đ), CH_HOA_03 (TLN 2đ)
  -- =========================================================================
  FOR i IN 1..29 LOOP
    acc_id := student_ids[((i - 1) % 8) + 1];
    att_id := format('BL_SEED_HOA2026_%s', lpad(i::text, 2, '0'));
    CONTINUE WHEN EXISTS (SELECT 1 FROM bai_lam WHERE ma_bai_lam = att_id);
    dur_sec := 1100 + (i * 41) % 1400;
    started_ts := NOW() - (interval '18 days') + (i * interval '7 hours');
    submitted_ts := started_ts + (dur_sec * interval '1 second');

    q1_right := (i % 4 <> 0);
    q2_right := (i % 3 <> 0);
    tf_level := ((i - 1) % 4) + 1;
    sa_right := (i % 2 = 0);

    pts_q1 := CASE WHEN q1_right THEN 2.00 ELSE 0.00 END;
    pts_q2 := CASE WHEN q2_right THEN 2.00 ELSE 0.00 END;
    pts_tf := CASE tf_level
      WHEN 4 THEN 4.00
      WHEN 3 THEN 2.00
      WHEN 2 THEN 1.00
      ELSE 0.40
    END;
    pts_sa := CASE WHEN sa_right THEN 2.00 ELSE 0.00 END;
    total_pts := pts_q1 + pts_q2 + pts_tf + pts_sa;

    c_cnt := (CASE WHEN q1_right THEN 1 ELSE 0 END)
           + (CASE WHEN q2_right THEN 1 ELSE 0 END)
           + (CASE WHEN tf_level = 4 THEN 1 ELSE 0 END)
           + (CASE WHEN sa_right THEN 1 ELSE 0 END);
    w_cnt := 4 - c_cnt;

    -- CH_HOA_02 đúng là: a:true, b:true, c:false, d:true
    IF tf_level = 4 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":false,"d":true}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":true,"d":true}'::jsonb;
    ELSIF tf_level = 3 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":false,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":true,"d":false}'::jsonb;
    ELSIF tf_level = 2 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":true,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":false,"d":false}'::jsonb;
    ELSE
      tf_json := '{"selectedPropositions":{"a":true,"b":false,"c":true,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":false,"c":false,"d":false}'::jsonb;
    END IF;

    INSERT INTO bai_lam (
      ma_bai_lam, ma_tai_khoan, ma_de, thoi_gian_bat_dau, thoi_gian_nop, han_nop_luc,
      tong_diem, diem_tam_tinh, trang_thai, diem_theo_chu_de,
      so_cau_dung, so_cau_sai, so_cau_bo_trong, thoi_gian_lam_giay, phien_ban_de, che_do
    ) VALUES (
      att_id, acc_id, 'DE_HOA_HOC_THPT_2026', started_ts, submitted_ts, started_ts + interval '50 minutes',
      total_pts, total_pts, 'da_cham',
      jsonb_build_object(
        'HOA_HUUCO', jsonb_build_object('topicName', 'Hoá hữu cơ và este – lipit', 'earned', pts_q1 + pts_tf, 'max', 6.0, 'correct', (CASE WHEN q1_right THEN 1 ELSE 0 END) + (CASE WHEN tf_level = 4 THEN 1 ELSE 0 END), 'total', 2),
        'HOA_VOCO', jsonb_build_object('topicName', 'Hoá vô cơ và kim loại', 'earned', pts_q2 + pts_sa, 'max', 4.0, 'correct', (CASE WHEN q2_right THEN 1 ELSE 0 END) + (CASE WHEN sa_right THEN 1 ELSE 0 END), 'total', 2)
      ),
      c_cnt, w_cnt, 0, dur_sec, 1, 'thi_thu'
    );

    INSERT INTO cau_tra_loi (ma_bai_lam, ma_cau_hoi, dap_an_da_luu, diem_dat, diem_toi_da, thu_tu_hien_thi, dung_sai_tung_y) VALUES
      (att_id, 'CH_HOA_01', CASE WHEN q1_right THEN '{"selectedOptionIndex":1}'::jsonb ELSE '{"selectedOptionIndex":0}'::jsonb END, pts_q1, 2.00, 1, '{}'::jsonb),
      (att_id, 'CH_HOA_04', CASE WHEN q2_right THEN '{"selectedOptionIndex":1}'::jsonb ELSE '{"selectedOptionIndex":2}'::jsonb END, pts_q2, 2.00, 2, '{}'::jsonb),
      (att_id, 'CH_HOA_02', tf_json, pts_tf, 4.00, 3, tf_bd),
      (att_id, 'CH_HOA_03', CASE WHEN sa_right THEN '{"shortAnswerText":"0,1"}'::jsonb ELSE '{"shortAnswerText":"0,2"}'::jsonb END, pts_sa, 2.00, 4, '{}'::jsonb);

    INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, ma_bai_lam, thoi_luong_giay, diem_dat, created_at)
    VALUES (acc_id, 'thi_thu', att_id, dur_sec, total_pts, submitted_ts);
  END LOOP;

  -- =========================================================================
  -- C. Tạo 31 lượt thi hợp lệ cho DE_TOAN_MINH_HOA_2026 (31 lượt -> Mở phổ điểm)
  --    Câu hỏi: CH_TOAN_01 (0.25đ), CH_TOAN_02 (1.00đ), CH_TOAN_03 (0.50đ)
  -- =========================================================================
  FOR i IN 1..31 LOOP
    acc_id := student_ids[((i - 1) % 8) + 1];
    att_id := format('BL_SEED_TOAN2026_%s', lpad(i::text, 2, '0'));
    CONTINUE WHEN EXISTS (SELECT 1 FROM bai_lam WHERE ma_bai_lam = att_id);
    dur_sec := 1800 + (i * 53) % 1800;
    started_ts := NOW() - (interval '25 days') + (i * interval '6 hours');
    submitted_ts := started_ts + (dur_sec * interval '1 second');

    q1_right := (i % 3 <> 0);
    tf_level := ((i - 1) % 4) + 1;
    sa_right := (i % 4 <> 0);

    pts_q1 := CASE WHEN q1_right THEN 0.25 ELSE 0.00 END;
    pts_tf := CASE tf_level
      WHEN 4 THEN 1.00
      WHEN 3 THEN 0.50
      WHEN 2 THEN 0.25
      ELSE 0.10
    END;
    pts_sa := CASE WHEN sa_right THEN 0.50 ELSE 0.00 END;
    total_pts := pts_q1 + pts_tf + pts_sa;

    c_cnt := (CASE WHEN q1_right THEN 1 ELSE 0 END)
           + (CASE WHEN tf_level = 4 THEN 1 ELSE 0 END)
           + (CASE WHEN sa_right THEN 1 ELSE 0 END);
    w_cnt := 3 - c_cnt;

    -- CH_TOAN_02 đúng là: a:true, b:false, c:true, d:true
    IF tf_level = 4 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":false,"c":true,"d":true}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":true,"d":true}'::jsonb;
    ELSIF tf_level = 3 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":false,"c":true,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":true,"d":false}'::jsonb;
    ELSIF tf_level = 2 THEN
      tf_json := '{"selectedPropositions":{"a":true,"b":false,"c":false,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":true,"c":false,"d":false}'::jsonb;
    ELSE
      tf_json := '{"selectedPropositions":{"a":true,"b":true,"c":false,"d":false}}'::jsonb;
      tf_bd   := '{"a":true,"b":false,"c":false,"d":false}'::jsonb;
    END IF;

    INSERT INTO bai_lam (
      ma_bai_lam, ma_tai_khoan, ma_de, thoi_gian_bat_dau, thoi_gian_nop, han_nop_luc,
      tong_diem, diem_tam_tinh, trang_thai, diem_theo_chu_de,
      so_cau_dung, so_cau_sai, so_cau_bo_trong, thoi_gian_lam_giay, phien_ban_de, che_do
    ) VALUES (
      att_id, acc_id, 'DE_TOAN_MINH_HOA_2026', started_ts, submitted_ts, started_ts + interval '90 minutes',
      total_pts, total_pts, 'da_cham',
      jsonb_build_object(
        'TOAN_KSHS', jsonb_build_object('topicName', 'Khảo sát hàm số và ứng dụng', 'earned', pts_q1 + pts_tf, 'max', 1.25, 'correct', (CASE WHEN q1_right THEN 1 ELSE 0 END) + (CASE WHEN tf_level = 4 THEN 1 ELSE 0 END), 'total', 2),
        'TOAN_NT', jsonb_build_object('topicName', 'Nguyên hàm – Tích phân', 'earned', pts_sa, 'max', 0.50, 'correct', CASE WHEN sa_right THEN 1 ELSE 0 END, 'total', 1)
      ),
      c_cnt, w_cnt, 0, dur_sec, 1, 'thi_thu'
    );

    INSERT INTO cau_tra_loi (ma_bai_lam, ma_cau_hoi, dap_an_da_luu, diem_dat, diem_toi_da, thu_tu_hien_thi, dung_sai_tung_y) VALUES
      (att_id, 'CH_TOAN_01', CASE WHEN q1_right THEN '{"selectedOptionIndex":1}'::jsonb ELSE '{"selectedOptionIndex":0}'::jsonb END, pts_q1, 0.25, 1, '{}'::jsonb),
      (att_id, 'CH_TOAN_02', tf_json, pts_tf, 1.00, 2, tf_bd),
      (att_id, 'CH_TOAN_03', CASE WHEN sa_right THEN '{"shortAnswerText":"6"}'::jsonb ELSE '{"shortAnswerText":"4"}'::jsonb END, pts_sa, 0.50, 3, '{}'::jsonb);

    INSERT INTO hoat_dong_hoc_tap (ma_tai_khoan, loai_hoat_dong, ma_bai_lam, thoi_luong_giay, diem_dat, created_at)
    VALUES (acc_id, 'thi_thu', att_id, dur_sec, total_pts, submitted_ts);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 6. Bổ sung Sổ câu sai & Tiến độ chủ đề mẫu cho các tài khoản học sinh
-- ---------------------------------------------------------------------------
INSERT INTO so_cau_sai (ma_tai_khoan, ma_cau_hoi, ma_bai_lam, so_lan_sai, da_khac_phuc, lan_sai_cuoi) VALUES
  ('10000000-0000-4000-8000-000000000003', 'CH_TOAN_02', 'BL_SEED_TOAN2026_01', 2, false, NOW() - INTERVAL '2 days'),
  ('10000000-0000-4000-8000-000000000003', 'CH_LI_02',   'BL_SEED_LI2026_01',   1, false, NOW() - INTERVAL '1 day'),
  ('10000000-0000-4000-8000-000000000005', 'CH_TOAN_01', 'BL_SEED_TOAN2026_03', 2, false, NOW() - INTERVAL '3 days'),
  ('10000000-0000-4000-8000-000000000005', 'CH_HOA_02',  'BL_SEED_HOA2026_03',  1, false, NOW() - INTERVAL '1 day')
ON CONFLICT (ma_tai_khoan, ma_cau_hoi) DO UPDATE SET
  ma_bai_lam = EXCLUDED.ma_bai_lam,
  so_lan_sai = EXCLUDED.so_lan_sai,
  da_khac_phuc = EXCLUDED.da_khac_phuc;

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
    'Cho hàm số y = x³ - 3x + 2. Giá trị cực đại của hàm số đã cho bằng bao nhiêu?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["0", "4", "2", "-1"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'y'' = 3x² - 3 = 0 ⇔ x = ±1. Tại x = -1 hàm số đạt cực đại y(-1) = 4.',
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
    'Hàm số y = x⁴ - 2x² + 1 có bao nhiêu điểm cực trị?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["1", "2", "3", "0"]}'::jsonb,
    '{"index": 2, "dap_an": "C"}'::jsonb,
    'y'' = 4x³ - 4x = 4x(x² - 1) có 3 nghiệm phân biệt x = 0, x = ±1 nên hàm số có 3 điểm cực trị.',
    true, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_KSHS_10', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Giá trị lớn nhất của hàm số f(x) = -x² + 4x - 1 trên đoạn [0; 3] bằng:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["2", "3", "-1", "4"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Đỉnh parabol tại x = 2 ∈ [0; 3], f(2) = 3 là GTLN.',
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
    'Tính tích phân I = ∫(từ 0 đến 1) (3x² + 1)dx.',
    'tra_loi_ngan', 'hieu',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "2"}'::jsonb,
    'I = (x³ + x)|_0^1 = 1 + 1 = 2.',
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
