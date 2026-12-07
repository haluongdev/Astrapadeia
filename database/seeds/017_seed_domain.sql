-- ============================================================================
-- 017_seed_domain — Dữ liệu nền theo đúng tài liệu thiết kế
--   6 môn học (TOAN, VAT_LI, HOA_HOC, SINH_HOC, LICH_SU, DIA_LI),
--   khóa ôn luyện THPTQG 2026, quyền lợi 3 cấp (Phụ lục C), gói PRE,
--   khung ma trận đề tham chiếu (Phần I/II/III),
--   bài giảng, ngân hàng câu hỏi, đề thi thử và bài luyện tập mẫu.
-- Idempotent: chạy lại nhiều lần không lỗi.
-- ============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- Khóa ôn luyện + 6 môn học
-- ---------------------------------------------------------------------------
INSERT INTO khoa_on_luyen (ma_khoa, ten_khoa, khoi_lop, trang_thai, mo_ta, thu_tu) VALUES
  ('THPTQG2026', 'Chiến dịch ôn thi THPTQG 2026', 12, 'published',
   'Lộ trình thích ứng AI cho kỳ thi tốt nghiệp THPT 2026.', 1)
ON CONFLICT (ma_khoa) DO NOTHING;

INSERT INTO mon_hoc (ma_mon, ma_khoa, ten_mon, thu_tu, he_so_diem, la_mon_bat_buoc) VALUES
  ('TOAN',     'THPTQG2026', 'Toán',     1, 1.00, true),
  ('VAT_LI',   'THPTQG2026', 'Vật lí',   2, 1.00, false),
  ('HOA_HOC',  'THPTQG2026', 'Hóa học',  3, 1.00, false),
  ('SINH_HOC', 'THPTQG2026', 'Sinh học', 4, 1.00, false),
  ('LICH_SU',  'THPTQG2026', 'Lịch sử',  5, 1.00, false),
  ('DIA_LI',   'THPTQG2026', 'Địa lí',   6, 1.00, false)
ON CONFLICT (ma_mon) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Chủ đề mẫu (trọng tâm theo cấu trúc đề 2026) — đủ để chạy luồng adaptive
-- ---------------------------------------------------------------------------
INSERT INTO chu_de (ma_chu_de, ma_mon, ten_chu_de, la_trong_tam, khoi_lop, thu_tu) VALUES
  ('TOAN_KSHS',  'TOAN',     'Khảo sát hàm số và ứng dụng',        true,  12, 1),
  ('TOAN_MULOG', 'TOAN',     'Mũ và lôgarit',                      true,  12, 2),
  ('TOAN_NT',    'TOAN',     'Nguyên hàm – Tích phân',             true,  12, 3),
  ('TOAN_HHKG',  'TOAN',     'Hình học không gian',                false, 12, 4),
  ('LI_DD',      'VAT_LI',   'Dao động điều hoà',                  true,  12, 1),
  ('LI_SD',      'VAT_LI',   'Sóng và sóng điện từ',               true,  12, 2),
  ('LI_DT',      'VAT_LI',   'Điện xoay chiều',                    true,  12, 3),
  ('HOA_HUUCO',  'HOA_HOC',  'Hoá hữu cơ và este – lipit',         true,  12, 1),
  ('HOA_VOCO',   'HOA_HOC',  'Hoá vô cơ và kim loại',              true,  12, 2),
  ('SINH_DT',    'SINH_HOC', 'Di truyền học',                      true,  12, 1),
  ('SINH_TB',    'SINH_HOC', 'Sinh học tế bào và vi sinh vật',     false, 12, 2),
  ('SU_VN',      'LICH_SU',  'Lịch sử Việt Nam hiện đại',          true,  12, 1),
  ('SU_TG',      'LICH_SU',  'Lịch sử thế giới hiện đại',          false, 12, 2),
  ('DI_TN',      'DIA_LI',   'Địa lí tự nhiên Việt Nam',           true,  12, 1),
  ('DI_KT',      'DIA_LI',   'Địa lí kinh tế – xã hội',            true,  12, 2)
ON CONFLICT (ma_chu_de) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Bài giảng mẫu (published) cho các môn
-- ---------------------------------------------------------------------------
INSERT INTO bai_giang (ma_bai_giang, ma_chu_de, tieu_de, noi_dung, trang_thai, muc_truy_cap, thoi_luong_phut, thu_tu) VALUES
  ('BG_TOAN_KSHS_01',  'TOAN_KSHS',  'Tính đơn điệu và cực trị của hàm số', 'Lý thuyết trọng tâm về đạo hàm, bảng biến thiên và điểm cực trị của hàm số bậc 3, hàm phân thức.', 'published', 'free', 35, 1),
  ('BG_TOAN_MULOG_01', 'TOAN_MULOG', 'Phương trình và bất phương trình mũ – lôgarit', 'Các quy tắc biến đổi lôgarit, phương pháp đưa về cùng cơ số và đặt ẩn phụ.', 'published', 'free', 40, 2),
  ('BG_TOAN_NT_01',    'TOAN_NT',    'Nguyên hàm, tích phân và ứng dụng hình học', 'Bảng nguyên hàm cơ bản, tích phân từng phần và công thức tính diện tích hình phẳng, thể tích khối tròn xoay.', 'published', 'vip',  45, 3),
  ('BG_LI_DD_01',      'LI_DD',      'Phương trình dao động điều hoà và năng lượng', 'Các đại lượng đặc trưng li độ, vận tốc, gia tốc và sự bảo toàn cơ năng trong dao động điều hoà.', 'published', 'free', 30, 1),
  ('BG_HOA_HUUCO_01',  'HOA_HUUCO',  'Este – Lipit: Cấu tạo, danh pháp và phản ứng thủy phân', 'Tổng hợp tính chất hóa học của este trong môi trường axit và kiềm (xà phòng hóa).', 'published', 'free', 35, 1)
ON CONFLICT (ma_bai_giang) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Ngân hàng câu hỏi & Câu hỏi mẫu (3 dạng thức chuẩn THPT 2026)
-- ---------------------------------------------------------------------------
INSERT INTO ngan_hang_cau_hoi (ma_ngan_hang, ten_ngan_hang, ma_mon, ma_chu_de, muc_truy_cap, trang_thai) VALUES
  ('NH_TOAN_2026', 'Ngân hàng câu hỏi Toán THPT 2026', 'TOAN', 'TOAN_KSHS', 'free', 'active'),
  ('NH_LI_2026',   'Ngân hàng câu hỏi Vật lí THPT 2026', 'VAT_LI', 'LI_DD', 'free', 'active'),
  ('NH_HOA_2026',  'Ngân hàng câu hỏi Hóa học THPT 2026', 'HOA_HOC', 'HOA_HUUCO', 'free', 'active'),
  ('NH_SINH_2026', 'Ngân hàng câu hỏi Sinh học THPT 2026', 'SINH_HOC', 'SINH_DT', 'free', 'active'),
  ('NH_SU_2026',   'Ngân hàng câu hỏi Lịch sử THPT 2026', 'LICH_SU', 'SU_VN', 'free', 'active'),
  ('NH_DIA_2026',  'Ngân hàng câu hỏi Địa lí THPT 2026', 'DIA_LI', 'DI_TN', 'free', 'active')
ON CONFLICT (ma_ngan_hang) DO NOTHING;

INSERT INTO cau_hoi (
  ma_cau_hoi, ma_ngan_hang, ma_chu_de, noi_dung, dinh_dang_cau, muc_do,
  du_lieu_cau_hoi, dap_an_dung, loi_giai, da_duyet, sai_so_cho_phep, huong_dan_cham, muc_truy_cap, trang_thai
) VALUES
  (
    'CH_TOAN_01', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Cho hàm số y = x^3 - 3x + 2. Hàm số nghịch biến trên khoảng nào dưới đây?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["(-∞; -1)", "(-1; 1)", "(1; +∞)", "(-1; +∞)"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Ta có y'' = 3x^2 - 3. Cho y'' < 0 <=> -1 < x < 1. Vậy hàm số nghịch biến trên khoảng (-1; 1).',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_02', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Cho hàm số y = x^3 - 3x^2 + 4. Xét tính đúng sai của các mệnh đề sau:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Đạo hàm của hàm số là y'' = 3x^2 - 6x"}, {"id": "b", "text": "Hàm số đạt cực đại tại x = 2"}, {"id": "c", "text": "Giá trị cực đại của hàm số bằng 4"}, {"id": "d", "text": "Đồ thị hàm số cắt trục tung tại điểm (0; 4)"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": false, "c": true, "d": true}}'::jsonb,
    'y'' = 3x^2 - 6x = 0 <=> x = 0 (cực đại, y = 4) hoặc x = 2 (cực tiểu, y = 0). Vậy a Đúng, b Sai, c Đúng, d Đúng.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_03', 'NH_TOAN_2026', 'TOAN_NT',
    'Tính tích phân $I = \int_0^2 (2x + 1)\,dx$.',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "6"}'::jsonb,
    'Nguyên hàm của $(2x + 1)$ là $x^2 + x$. Thế cận từ 0 đến 2 ta được $2^2 + 2 - 0 = 6$.',
    true, 0.01, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_04', 'NH_TOAN_2026', 'TOAN_KSHS',
    'Giá trị cực tiểu của hàm số $y = x^3 - 3x + 1$ bằng bao nhiêu?',
    'nhieu_lua_chon', 'hieu',
    '{"phuong_an": ["-1", "3", "1", "-2"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    'Ta có $y'' = 3x^2 - 3 = 0 \Leftrightarrow x = \pm 1$. Bảng biến thiên cho thấy $x = 1$ là điểm cực tiểu. Giá trị cực tiểu $y(1) = 1^3 - 3(1) + 1 = -1$.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_05', 'NH_TOAN_2026', 'TOAN_MULOG',
    'Nghiệm của phương trình $2^{(x - 1)} = 8$ là:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["$x = 2$", "$x = 3$", "$x = 4$", "$x = 5$"]}'::jsonb,
    '{"index": 2, "dap_an": "C"}'::jsonb,
    '$2^{(x - 1)} = 8 = 2^3 \Leftrightarrow x - 1 = 3 \Leftrightarrow x = 4$.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_06', 'NH_TOAN_2026', 'TOAN_MULOG',
    'Cho $a > 0$, $a \ne 1$. Xét tính đúng sai của các mệnh đề sau về lôgarit:',
    'dung_sai', 'biet',
    '{"menh_de": [{"id": "a", "text": "$\\log_a(1) = 0$"}, {"id": "b", "text": "$\\log_a(a) = 1$"}, {"id": "c", "text": "$\\log_a(a^3) = 1/3$"}, {"id": "d", "text": "$a^{(\\log_a(5))} = 5$"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'Theo tính chất lôgarit cơ bản: $\log_a(1) = 0$ (Đúng), $\log_a(a) = 1$ (Đúng), $\log_a(a^3) = 3 \ne 1/3$ (Sai), $a^{(\log_a(5))} = 5$ (Đúng).',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_07', 'NH_TOAN_2026', 'TOAN_MULOG',
    'Tìm tổng các nghiệm của phương trình $\log_2(x^2 - 3x + 4) = 1$.',
    'tra_loi_ngan', 'hieu',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "3"}'::jsonb,
    '$\log_2(x^2 - 3x + 4) = 1 \Leftrightarrow x^2 - 3x + 4 = 2 \Leftrightarrow x^2 - 3x + 2 = 0 \Leftrightarrow x = 1$ hoặc $x = 2$. Tổng hai nghiệm là $1 + 2 = 3$.',
    true, 0.01, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_08', 'NH_TOAN_2026', 'TOAN_NT',
    'Họ tất cả các nguyên hàm của hàm số f(x) = 2x + cos(x) là:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["x^2 + sin(x) + C", "x^2 - sin(x) + C", "2 + sin(x) + C", "2 - sin(x) + C"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    'Nguyên hàm của 2x là x^2, nguyên hàm của cos(x) là sin(x). Vậy ∫(2x + cos x)dx = x^2 + sin(x) + C.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_TOAN_09', 'NH_TOAN_2026', 'TOAN_HHKG',
    'Trong không gian Oxyz, cho mặt phẳng (P): 2x - y + 2z - 6 = 0. Khoảng cách từ điểm M(1; -2; 3) đến (P) bằng bao nhiêu? (Làm tròn đến 2 chữ số thập phân)',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": ""}'::jsonb,
    '{"gia_tri": "1.33"}'::jsonb,
    'd(M, (P)) = |2(1) - (-2) + 2(3) - 6| / √(2^2 + (-1)^2 + 2^2) = 4 / 3 ≈ 1.33.',
    true, 0.02, NULL, 'free', 'published'
  ),
  (
    'CH_LI_01', 'NH_LI_2026', 'LI_DD',
    'Một vật dao động điều hoà theo phương trình x = 4cos(2πt) (cm). Biên độ dao động của vật là:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["2 cm", "4 cm", "2π cm", "4π cm"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'So sánh với phương trình tổng quát x = Acos(ωt + φ), biên độ A = 4 cm.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_LI_02', 'NH_LI_2026', 'LI_DD',
    'Một chất điểm dao động điều hòa với phương trình x = 5cos(4πt) (cm). Xét tính đúng sai của các mệnh đề sau:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Biên độ dao động của chất điểm là 5 cm"}, {"id": "b", "text": "Tần số góc ω = 4π rad/s"}, {"id": "c", "text": "Chu kỳ dao động T = 2 s"}, {"id": "d", "text": "Tốc độ cực đại của chất điểm là 20π cm/s"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'A = 5 cm (a Đúng); ω = 4π rad/s (b Đúng); T = 2π/ω = 0.5 s ≠ 2 s (c Sai); v_max = ωA = 20π cm/s (d Đúng).',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_LI_03', 'NH_LI_2026', 'LI_SD',
    'Một sóng cơ truyền với tần số f = 20 Hz và bước sóng λ = 1,5 m. Tốc độ truyền sóng bằng bao nhiêu m/s?',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": "m/s"}'::jsonb,
    '{"gia_tri": "30"}'::jsonb,
    'Áp dụng công thức v = λ.f = 1,5 × 20 = 30 (m/s).',
    true, 0.01, NULL, 'free', 'published'
  ),
  (
    'CH_LI_04', 'NH_LI_2026', 'LI_DT',
    'Dòng điện xoay chiều i = 2√2 cos(100πt) (A) có cường độ dòng điện hiệu dụng bằng:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["2 A", "2√2 A", "√2 A", "100π A"]}'::jsonb,
    '{"index": 0, "dap_an": "A"}'::jsonb,
    'Cường độ dòng điện hiệu dụng I = I_0 / √2 = 2√2 / √2 = 2 A.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_HOA_01', 'NH_HOA_2026', 'HOA_HUUCO',
    'Chất nào sau đây thuộc loại este?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["CH3COOH", "CH3COOC2H5", "C2H5OH", "CH3CHO"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'CH3COOC2H5 (etyl axetat) có nhóm chức -COO- của este.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_HOA_02', 'NH_HOA_2026', 'HOA_HUUCO',
    'Cho phản ứng xà phòng hóa etyl axetat (CH3COOC2H5) trong dung dịch NaOH đun nóng. Xét các mệnh đề:',
    'dung_sai', 'hieu',
    '{"menh_de": [{"id": "a", "text": "Phản ứng này là phản ứng một chiều"}, {"id": "b", "text": "Sản phẩm thu được gồm CH3COONa và C2H5OH"}, {"id": "c", "text": "Phản ứng cần xúc tác H2SO4 đặc"}, {"id": "d", "text": "Số nguyên tử cacbon trong etyl axetat là 4"}]}'::jsonb,
    '{"menh_de": {"a": true, "b": true, "c": false, "d": true}}'::jsonb,
    'Thủy phân este trong môi trường kiềm là phản ứng 1 chiều (a Đúng), tạo muối CH3COONa và ancol C2H5OH (b Đúng), không dùng H2SO4 đặc (c Sai), công thức phân tử C4H8O2 có 4 C (d Đúng).',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_HOA_03', 'NH_HOA_2026', 'HOA_VOCO',
    'Cho 5,6 gam sắt (Fe, M = 56) tác dụng hoàn toàn với dung dịch HCl dư. Số mol khí H2 thoát ra (ở đktc) là bao nhiêu mol?',
    'tra_loi_ngan', 'van_dung',
    '{"don_vi": "mol"}'::jsonb,
    '{"gia_tri": "0.1"}'::jsonb,
    'Ta có n_Fe = 5,6 / 56 = 0,1 mol. Phương trình: Fe + 2HCl -> FeCl2 + H2. Vậy n_H2 = n_Fe = 0,1 mol.',
    true, 0.005, NULL, 'free', 'published'
  ),
  (
    'CH_SINH_01', 'NH_SINH_2026', 'SINH_DT',
    'Trong phân tử ADN mạch kép, nuclêôtit loại Ađênin (A) luôn liên kết bổ sung với loại nào?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["Guanin (G)", "Xitôzin (X)", "Timin (T)", "Uraxin (U)"]}'::jsonb,
    '{"index": 2, "dap_an": "C"}'::jsonb,
    'Theo nguyên tắc bổ sung trong phân tử ADN: A liên kết với T bằng 2 liên kết hiđrô, G liên kết với X bằng 3 liên kết hiđrô.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_SINH_02', 'NH_SINH_2026', 'SINH_DT',
    'Một gen có 300 nuclêôtit loại A và 600 nuclêôtit loại G. Tổng số nuclêôtit của gen là bao nhiêu?',
    'tra_loi_ngan', 'hieu',
    '{"don_vi": "nu"}'::jsonb,
    '{"gia_tri": "1800"}'::jsonb,
    'Tổng số nuclêôtit của gen N = 2(A + G) = 2 × (300 + 600) = 1800.',
    true, 0, NULL, 'free', 'published'
  ),
  (
    'CH_SU_01', 'NH_SU_2026', 'SU_VN',
    'Chiến thắng Điện Biên Phủ năm 1954 của quân và dân Việt Nam đã dẫn đến việc ký kết hiệp định nào?',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["Hiệp định Sơ bộ 1946", "Hiệp định Giơ-ne-vơ 1954", "Hiệp định Pa-ri 1973", "Hiệp ước Nhâm Tuất"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Chiến thắng Điện Biên Phủ (7/5/1954) buộc thực dân Pháp ký Hiệp định Giơ-ne-vơ (21/7/1954) về chấm dứt chiến tranh, lập lại hòa bình ở Đông Dương.',
    true, NULL, NULL, 'free', 'published'
  ),
  (
    'CH_DIA_01', 'NH_DIA_2026', 'DI_TN',
    'Tính chất cơ bản của khí hậu Việt Nam là:',
    'nhieu_lua_chon', 'biet',
    '{"phuong_an": ["Ôn đới hải dương", "Nhiệt đới ẩm gió mùa", "Cận nhiệt đới địa trung hải", "Hàn đới lục địa"]}'::jsonb,
    '{"index": 1, "dap_an": "B"}'::jsonb,
    'Việt Nam nằm trong vùng nội chí tuyến bán cầu Bắc, chịu ảnh hưởng của biển Đông và gió mùa châu Á nên có khí hậu nhiệt đới ẩm gió mùa.',
    true, NULL, NULL, 'free', 'published'
  )
ON CONFLICT (ma_cau_hoi) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Bài luyện tập & Đề thi thử mẫu
-- ---------------------------------------------------------------------------
INSERT INTO bai_luyen_tap (ma_bai, ma_chu_de, ten_bai, so_cau, muc_do, dinh_dang_cau, ma_mon, che_do_hoc, muc_truy_cap, trang_thai) VALUES
  ('BLT_TOAN_KSHS_01', 'TOAN_KSHS', 'Luyện tập Khảo sát hàm số & Tích phân chuẩn 2026', 3, 'hon_hop', 'hon_hop', 'TOAN', true, 'free', 'published')
ON CONFLICT (ma_bai) DO NOTHING;

INSERT INTO bai_luyen_tap_cau_hoi (ma_bai, ma_cau_hoi, thu_tu, diem_toi_da) VALUES
  ('BLT_TOAN_KSHS_01', 'CH_TOAN_01', 1, 0.25),
  ('BLT_TOAN_KSHS_01', 'CH_TOAN_02', 2, 1.00),
  ('BLT_TOAN_KSHS_01', 'CH_TOAN_03', 3, 0.50)
ON CONFLICT (ma_bai, ma_cau_hoi) WHERE ma_bai IS NOT NULL AND ma_bai_lam IS NULL DO NOTHING;

INSERT INTO de_thi (
  ma_de, ma_mon, tieu_de, loai_de, thoi_gian_phut, trang_thai,
  thang_diem, nguong_dat, nam, muc_truy_cap, ma_khoa, quy_tac_cham_diem
) VALUES
  (
    'DE_TOAN_MINH_HOA_2026', 'TOAN', 'Đề thi thử THPT Quốc gia 2026 — Môn Toán (Đề chuẩn 3 phần)',
    'thi_thu', 90, 'published', 10.00, 5.00, 2026, 'free', 'THPTQG2026',
    '{"thang_diem":10.0,"mac_dinh_theo_dang":{"nhieu_lua_chon":0.25,"dung_sai":1.0,"tra_loi_ngan":0.5,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},"phan_thi":[{"id":1,"phan_thi":"phan_I","ten_phan":"Phần I. Trắc nghiệm nhiều phương án lựa chọn","thu_tu":1,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":0.25,"quy_tac_diem_dung_sai":null},{"id":2,"phan_thi":"phan_II","ten_phan":"Phần II. Trắc nghiệm Đúng/Sai (4 mệnh đề)","thu_tu":2,"so_cau":1,"thoi_gian_phut":null,"thang_diem":4.0,"diem_moi_cau":1.0,"quy_tac_diem_dung_sai":{"1":0.1,"2":0.25,"3":0.5,"4":1.0}},{"id":3,"phan_thi":"phan_III","ten_phan":"Phần III. Trắc nghiệm trả lời ngắn","thu_tu":3,"so_cau":1,"thoi_gian_phut":null,"thang_diem":3.0,"diem_moi_cau":0.5,"quy_tac_diem_dung_sai":null}]}'::jsonb
  )
ON CONFLICT (ma_de) DO UPDATE SET
  quy_tac_cham_diem = EXCLUDED.quy_tac_cham_diem;

INSERT INTO cau_hoi_trong_de (ma_de, ma_cau_hoi, phan_thi, thu_tu, diem_toi_da) VALUES
  ('DE_TOAN_MINH_HOA_2026', 'CH_TOAN_01', 'phan_I',   1, 0.25),
  ('DE_TOAN_MINH_HOA_2026', 'CH_TOAN_02', 'phan_II',  2, 1.00),
  ('DE_TOAN_MINH_HOA_2026', 'CH_TOAN_03', 'phan_III', 3, 0.50)
ON CONFLICT (ma_de, ma_cau_hoi) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Phụ lục C — quyền lợi & hạn mức mặc định theo cấp
-- ---------------------------------------------------------------------------
INSERT INTO quyen_loi_cap (cap, khoa_quyen, gia_tri, mo_ta) VALUES
  ('khach',    'lam_thu_so_cau',           '10'::jsonb,  'Số câu làm thử, không lưu kết quả'),
  ('khach',    'xem_loi_giai',             'false'::jsonb, 'Không có lời giải'),
  ('khach',    'tro_ly_ai_luot_ngay',      '0'::jsonb,   'Không dùng Trợ lý AI'),
  ('mien_phi', 'luyen_tap_cau_ngay',       '30'::jsonb,  'Tối đa 30 câu luyện tập/ngày'),
  ('mien_phi', 'so_cau_sai_toi_da',        '50'::jsonb,  'Sổ câu sai tối đa 50 câu'),
  ('mien_phi', 'de_thi_thu_thang',         '2'::jsonb,   'Tối đa 2 đề thi thử/tháng'),
  ('mien_phi', 'xem_loi_giai',             'true'::jsonb, 'Đáp án và lời giải rút gọn'),
  ('mien_phi', 'tro_ly_ai_luot_ngay',      '10'::jsonb,  '10 lượt hỏi AI/ngày'),
  ('mien_phi', 'lo_trinh_ca_nhan_hoa',     'false'::jsonb, 'Chưa có lộ trình theo tuần'),
  ('mien_phi', 'pho_diem_xep_hang',        'false'::jsonb, 'Không xem phổ điểm'),
  ('vip',      'luyen_tap_cau_ngay',       'null'::jsonb, 'Không giới hạn'),
  ('vip',      'so_cau_sai_toi_da',        'null'::jsonb, 'Không giới hạn'),
  ('vip',      'de_thi_thu_thang',         'null'::jsonb, 'Toàn bộ đề và kỳ thi mô phỏng'),
  ('vip',      'xem_loi_giai',             'true'::jsonb, 'Lời giải chi tiết đầy đủ'),
  ('vip',      'tro_ly_ai_luot_ngay',      '50'::jsonb,  '50 lượt hỏi AI/ngày'),
  ('vip',      'lo_trinh_ca_nhan_hoa',     'true'::jsonb, 'Kiểm tra đầu vào + lộ trình theo tuần'),
  ('vip',      'pho_diem_xep_hang',        'true'::jsonb, 'Xem phổ điểm và xếp hạng'),
  ('vip',      'xuat_bao_cao_pdf',         'true'::jsonb, 'Xuất báo cáo tiến độ PDF')
ON CONFLICT (cap, khoa_quyen) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Gói PRE thống nhất (bảng `goi_pre` duy nhất)
-- ---------------------------------------------------------------------------
INSERT INTO goi_pre (ma_goi, ten_goi, loai_goi, so_ngay, gia_vnd, mo_ta, thu_tu, dang_ban, quyen_loi, gioi_han) VALUES
  (
    'PRE_30', 'PRE 30 ngày', 'vip', 30, 79000, 'Gói trải nghiệm 1 tháng', 1, true,
    '{"features":{"unlimitedPractice":true,"fullMockExams":true,"aiTutorVip":true,"personalizedRoadmap":true,"scoreDistribution":true},"limits":{"dailyPractice":0,"mistakeNotebook":0,"aiQuestionsPerDay":50}}'::jsonb,
    '{"luyen_tap_cau_ngay":null,"so_cau_sai_toi_da":null,"tro_ly_ai_luot_ngay":50}'::jsonb
  ),
  (
    'PRE_90', 'PRE 90 ngày', 'vip', 90, 199000, 'Gói 3 tháng, tiết kiệm 16%', 2, true,
    '{"features":{"unlimitedPractice":true,"fullMockExams":true,"aiTutorVip":true,"personalizedRoadmap":true,"scoreDistribution":true},"limits":{"dailyPractice":0,"mistakeNotebook":0,"aiQuestionsPerDay":50}}'::jsonb,
    '{"luyen_tap_cau_ngay":null,"so_cau_sai_toi_da":null,"tro_ly_ai_luot_ngay":50}'::jsonb
  ),
  (
    'PRE_365', 'PRE 365 ngày', 'vip', 365, 499000, 'Gói năm học, tiết kiệm 47%', 3, true,
    '{"features":{"unlimitedPractice":true,"fullMockExams":true,"aiTutorVip":true,"personalizedRoadmap":true,"scoreDistribution":true},"limits":{"dailyPractice":0,"mistakeNotebook":0,"aiQuestionsPerDay":50}}'::jsonb,
    '{"luyen_tap_cau_ngay":null,"so_cau_sai_toi_da":null,"tro_ly_ai_luot_ngay":50}'::jsonb
  )
ON CONFLICT (ma_goi) DO UPDATE SET
  quyen_loi = EXCLUDED.quyen_loi,
  gioi_han = EXCLUDED.gioi_han;

-- ---------------------------------------------------------------------------
-- Khung ma trận đề tham chiếu THPT 2026 (BR-UNI-02: tỷ lệ 4:3:3)
--   Phần I  : 12 câu TN nhiều lựa chọn, 0,25 đ/câu  = 3,0 đ
--   Phần II : 4 câu Đúng/Sai, 1,0 đ/câu            = 4,0 đ
--   Phần III: 6 câu trả lời ngắn, 0,5 đ/câu (Toán) = 3,0 đ
-- ---------------------------------------------------------------------------
INSERT INTO khuon_mau_de (ma_khuon, ten_khuon, muc_dich, ma_mon, loai_de, thoi_luong_phut, thang_diem, nguong_dat, khong_lap_cau) VALUES
  ('KHUNG_TOAN_2026', 'Khung đề Toán 2026 (90 phút)', 'Ma trận chuẩn Bộ GD&ĐT cho môn Toán', 'TOAN', 'thi_thu', 90, 10.00, 5.00, true),
  ('KHUNG_KHTN_2026', 'Khung đề KHTN 2026 (50 phút)', 'Ma trận chuẩn cho Lý/Hóa/Sinh/Sử/Địa', 'VAT_LI', 'thi_thu', 50, 10.00, 5.00, true)
ON CONFLICT (ma_khuon) DO NOTHING;

INSERT INTO tieu_chi_ma_tran (ma_khuon, dinh_dang_cau, muc_do, so_cau, diem_moi_cau, ma_mon, phan_thi) VALUES
  -- Toán
  ('KHUNG_TOAN_2026', 'nhieu_lua_chon', 'biet',     4, 0.25, 'TOAN', 'phan_I'),
  ('KHUNG_TOAN_2026', 'nhieu_lua_chon', 'hieu',     5, 0.25, 'TOAN', 'phan_I'),
  ('KHUNG_TOAN_2026', 'nhieu_lua_chon', 'van_dung', 3, 0.25, 'TOAN', 'phan_I'),
  ('KHUNG_TOAN_2026', 'dung_sai',       'biet',     1, 1.00, 'TOAN', 'phan_II'),
  ('KHUNG_TOAN_2026', 'dung_sai',       'hieu',     1, 1.00, 'TOAN', 'phan_II'),
  ('KHUNG_TOAN_2026', 'dung_sai',       'van_dung', 2, 1.00, 'TOAN', 'phan_II'),
  ('KHUNG_TOAN_2026', 'tra_loi_ngan',   'biet',     2, 0.50, 'TOAN', 'phan_III'),
  ('KHUNG_TOAN_2026', 'tra_loi_ngan',   'hieu',     2, 0.50, 'TOAN', 'phan_III'),
  ('KHUNG_TOAN_2026', 'tra_loi_ngan',   'van_dung', 2, 0.50, 'TOAN', 'phan_III'),
  -- KHTN (0,25 đ/câu phần III theo quy chế)
  ('KHUNG_KHTN_2026', 'nhieu_lua_chon', 'biet',     4, 0.25, 'VAT_LI', 'phan_I'),
  ('KHUNG_KHTN_2026', 'nhieu_lua_chon', 'hieu',     5, 0.25, 'VAT_LI', 'phan_I'),
  ('KHUNG_KHTN_2026', 'nhieu_lua_chon', 'van_dung', 3, 0.25, 'VAT_LI', 'phan_I'),
  ('KHUNG_KHTN_2026', 'dung_sai',       'biet',     1, 1.00, 'VAT_LI', 'phan_II'),
  ('KHUNG_KHTN_2026', 'dung_sai',       'hieu',     1, 1.00, 'VAT_LI', 'phan_II'),
  ('KHUNG_KHTN_2026', 'dung_sai',       'van_dung', 2, 1.00, 'VAT_LI', 'phan_II'),
  ('KHUNG_KHTN_2026', 'tra_loi_ngan',   'biet',     2, 0.25, 'VAT_LI', 'phan_III'),
  ('KHUNG_KHTN_2026', 'tra_loi_ngan',   'hieu',     2, 0.25, 'VAT_LI', 'phan_III'),
  ('KHUNG_KHTN_2026', 'tra_loi_ngan',   'van_dung', 2, 0.25, 'VAT_LI', 'phan_III')
ON CONFLICT (ma_khuon, dinh_dang_cau, muc_do, phan_thi, ma_chu_de) DO NOTHING;

COMMIT;
