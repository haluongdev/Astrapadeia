-- ============================================================================
-- 023_ai_service_integration.sql — Tích hợp AI Service (RAG + Sinh câu hỏi 3 dạng thức + Seed tri thức THPT)
-- Non-destructive migration (idempotent)
-- ============================================================================

ALTER TABLE tai_lieu_tri_thuc_doan
  ADD COLUMN IF NOT EXISTS embedding_model text,
  ADD COLUMN IF NOT EXISTS ts_vector tsvector;

ALTER TABLE cau_hoi
  ADD COLUMN IF NOT EXISTS nguon_tai_lieu text REFERENCES tai_lieu_tri_thuc(ma_tai_lieu) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS nguon_chunk text,
  ADD COLUMN IF NOT EXISTS sinh_boi_ai boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS cau_hoi_ai_draft_idx
  ON cau_hoi (da_duyet, trang_thai, sinh_boi_ai)
  WHERE da_duyet = false;

-- Seed tài liệu tri thức RAG chuẩn GDPT 2018 (đã duyệt) để AI hoạt động ngay khi khởi tạo
INSERT INTO tai_lieu_tri_thuc (
  ma_tai_lieu, ten_tai_lieu, noi_dung, ma_chu_de, ma_mon, khoi_lop,
  nguon, giay_phep, loai_tep, trang_thai, da_duyet, so_doan
) VALUES
(
  'TL_RAG_QD764_2025',
  'Quyết định 764/QĐ-BGDĐT — Cấu trúc đề thi Tốt nghiệp THPT từ 2025',
  'Đề thi tốt nghiệp THPT theo Chương trình GDPT 2018 gồm 3 dạng thức câu hỏi trắc nghiệm: Phần I (Nhiều lựa chọn: 4 phương án A, B, C, D, chọn 1 đáp án đúng, mỗi câu 0,25 điểm). Phần II (Đúng/Sai: mỗi câu có 4 ý a, b, c, d; thí sinh chọn Đúng hoặc Sai cho từng ý; đúng 1 ý được 0,1 điểm, đúng 2 ý được 0,25 điểm, đúng 3 ý được 0,50 điểm, đúng cả 4 ý được 1,00 điểm). Phần III (Trả lời ngắn: điền kết quả số nguyên hoặc số thập phân; môn Toán 0,5 điểm/câu, các môn KHTN 0,25 điểm/câu). Thời gian làm bài: Toán 90 phút; các môn Lí, Hóa, Sinh, Sử, Địa, Tiếng Anh 50 phút.',
  'TOAN_KSHS', 'TOAN', 12,
  'Bộ Giáo dục và Đào tạo (QĐ 764/QĐ-BGDĐT)', 'Công khai GDPT 2018', 'txt', 'approved', true, 1
),
(
  'TL_RAG_TOAN_KSHS',
  'SGK Toán 12 GDPT 2018 — Tính đơn điệu, cực trị và khảo sát hàm số',
  'Cho hàm số y = f(x) có đạo hàm trên khoảng K. Nếu f''(x) >= 0 với mọi x thuộc K và f''(x) = 0 chỉ tại một số hữu hạn điểm thì hàm số đồng biến trên K. Nếu f''(x) <= 0 với mọi x thuộc K và f''(x) = 0 chỉ tại hữu hạn điểm thì hàm số nghịch biến trên K. Với hàm phân thức bậc nhất trên bậc nhất y = (ax + b)/(cx + d) (c khác 0, ad - bc khác 0), đạo hàm y'' = (ad - bc)/(cx + d)^2 luôn cùng dấu trên từng khoảng xác định (-vo cuc; -d/c) và (-d/c; +vo cuc), KHÔNG kết luận đồng biến hay nghịch biến trên hợp hai khoảng. Đường tiệm cận đứng là x = -d/c, tiệm cận ngang là y = a/c.',
  'TOAN_KSHS', 'TOAN', 12,
  'SGK Toán 12 Kết nối tri thức với cuộc sống', 'GDPT 2018', 'txt', 'approved', true, 1
),
(
  'TL_RAG_TOAN_NT',
  'SGK Toán 12 GDPT 2018 — Nguyên hàm và Tích phân xác định',
  'Cho F(x) là một nguyên hàm của hàm số f(x) liên tục trên đoạn [a; b]. Tích phân từ a đến b của f(x) dx bằng F(b) - F(a). Công thức cơ bản: nguyên hàm của x^n là x^(n+1)/(n+1) + C (n khác -1); nguyên hàm của 1/x là ln|x| + C; nguyên hàm của e^x là e^x + C; nguyên hàm của cos(x) là sin(x) + C; nguyên hàm của sin(x) là -cos(x) + C. Phương pháp tính: đổi biến số u = u(x) và tích phân từng phần (u dv = uv - v du). Ứng dụng tính diện tích hình phẳng giới hạn bởi hai đường cong và thể tích khối tròn xoay V = pi * tich phan tu a den b cua f^2(x) dx.',
  'TOAN_NT', 'TOAN', 12,
  'SGK Toán 12 Chân trời sáng tạo', 'GDPT 2018', 'txt', 'approved', true, 1
),
(
  'TL_RAG_LI_DD',
  'SGK Vật lí 12 GDPT 2018 — Dao động điều hòa & Nhiệt động lực học',
  'Phương trình dao động điều hòa x = A cos(omega*t + phi), trong đó A là biên độ (cm hoặc m), omega là tần số góc (rad/s), phi là pha ban đầu. Vận tốc v = x'' = -omega*A sin(omega*t + phi), cực đại v_max = omega*A tại vị trí cân bằng. Gia tốc a = -omega^2 * x, luôn hướng về vị trí cân bằng, cực đại a_max = omega^2 * A tại biên. Con lắc lò xo có omega = sqrt(k/m), chu kỳ T = 2*pi*sqrt(m/k). Định luật I Nhiệt động lực học: Delta U = A + Q, trong đó Delta U là độ biến thiên nội năng, Q > 0 khi hệ nhận nhiệt lượng, Q < 0 khi hệ truyền nhiệt lượng, A > 0 khi hệ nhận công, A < 0 khi hệ thực hiện công.',
  'LI_DD', 'VAT_LI', 12,
  'SGK Vật lí 12 Kết nối tri thức', 'GDPT 2018', 'txt', 'approved', true, 1
),
(
  'TL_RAG_HOA_HUUCO',
  'SGK Hóa học 12 GDPT 2018 — Este, Lipit và Phản ứng xà phòng hóa',
  'Este đơn chức mạch hở tạo từ axit cacboxylic no đơn chức và ancol no đơn chức có công thức chung CnH2nO2 (n >= 2). Phản ứng este hóa giữa RCOOH và R''OH diễn ra thuận nghịch với xúc tác H2SO4 đặc, đun nóng. Phản ứng thủy phân este trong môi trường kiềm (NaOH hoặc KOH đun nóng) là phản ứng một chiều gọi là phản ứng xà phòng hóa: RCOOR'' + NaOH -> RCOONa + R''OH. Chất béo là trieste của glixerol với axit béo (axit panmitic C15H31COOH, axit stearic C17H35COOH, axit oleic C17H33COOH). Thủy phân chất béo trong kiềm thu được muối của axit béo (xà phòng) và glixerol C3H5(OH)3.',
  'HOA_HUUCO', 'HOA_HOC', 12,
  'SGK Hóa học 12 Kết nối tri thức', 'GDPT 2018', 'txt', 'approved', true, 1
),
(
  'TL_RAG_SINH_DT',
  'SGK Sinh học 12 GDPT 2018 — Cơ chế di truyền phân tử (ADN, Phiên mã, Dịch mã)',
  'Quá trình nhân đôi ADN diễn ra ở pha S của chu kỳ tế bào theo nguyên tắc bổ sung (A liên kết T bằng 2 liên kết hidro, G liên kết X bằng 3 liên kết hidro) và nguyên tắc bán bảo toàn. Enzim ADN polimeraza tổng hợp mạch mới theo chiều 5'' -> 3''. Quá trình phiên mã tổng hợp mARN từ mạch khuôn 3'' -> 5'' của gen dưới tác dụng của ARN polimeraza (A khuôn bắt cặp U, T bắt cặp A, G bắt cặp X, X bắt cặp G). Quá trình dịch mã diễn ra tại riboxom, tARN mang axit amin tương ứng có bộ ba đối mã (anticodon) khớp bổ sung với bộ ba mã sao (codon) trên mARN; mã mở đầu là 5''-AUG-3'', ba mã kết thúc là UAA, UAG, UGA.',
  'SINH_DT', 'SINH_HOC', 12,
  'SGK Sinh học 12 Kết nối tri thức', 'GDPT 2018', 'txt', 'approved', true, 1
),
(
  'TL_RAG_ANH_GRAMMAR',
  'Chuyên đề Tiếng Anh 12 — Các thì động từ và Câu điều kiện trọng tâm',
  'Thì Hiện tại hoàn thành (S + have/has + V3/ed) diễn tả hành động xảy ra trong quá khứ kéo dài đến hiện tại hoặc chưa rõ thời điểm (dấu hiệu: since, for, already, yet, so far, recently). Thì Quá khứ hoàn thành (S + had + V3/ed) diễn tả hành động xảy ra trước một hành động hoặc thời điểm khác trong quá khứ. Câu điều kiện loại 1 (có thể xảy ra ở hiện tại/tương lai): If + S + V(s/es), S + will/can + V. Câu điều kiện loại 2 (trái ngược hiện tại): If + S + V2/ed (were), S + would/could + V. Câu điều kiện loại 3 (trái ngược quá khứ): If + S + had + V3/ed, S + would/could + have + V3/ed.',
  'ANH_GRAMMAR', 'TIENG_ANH', 12,
  'Tài liệu ôn thi THPT Tiếng Anh 2018', 'GDPT 2018', 'txt', 'approved', true, 1
)
ON CONFLICT (ma_tai_lieu) DO NOTHING;

INSERT INTO tai_lieu_tri_thuc_doan (
  ma_tai_lieu, thu_tu_doan, noi_dung_doan, so_ky_tu, embedding_model, ts_vector
)
SELECT
  ma_tai_lieu,
  0,
  noi_dung,
  char_length(noi_dung),
  'pg-tsvector-fallback',
  to_tsvector('simple', noi_dung)
FROM tai_lieu_tri_thuc
WHERE ma_tai_lieu LIKE 'TL_RAG_%'
ON CONFLICT (ma_tai_lieu, thu_tu_doan) DO NOTHING;
