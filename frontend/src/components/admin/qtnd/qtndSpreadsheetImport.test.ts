import test from 'node:test';
import assert from 'node:assert/strict';
import readXlsxFile from 'read-excel-file/universal-single-thread';
import writeXlsxFile from 'write-excel-file/universal-single-thread';
import type { CmsCatalog } from '../../../services/lessonCmsApi';
import type { QtndBankRow } from '../../../services/qtndApi';
import {
  detectCsvDelimiter,
  generateCsvTemplate,
  generateXlsxTemplateBuffer,
  parseCsvRecords,
  parseFormatValue,
  parseLevelValue,
  parseMcqAnswer,
  parseSpreadsheetRows,
  parseTierValue,
  parseToleranceValue,
  parseTrueFalseAnswer,
  readRawSpreadsheetFromCsvText,
  readRawSpreadsheetFromXlsx,
  type SpreadsheetLookupContext,
} from './qtndSpreadsheetImport';

const mockBanks: QtndBankRow[] = [
  {
    ma_ngan_hang: 'NH_TOAN_2026',
    ten_ngan_hang: 'Ngân hàng Toán 12 — 2026',
    ma_mon: 'TOAN',
    ma_chu_de: null,
    muc_truy_cap: 'free',
    trang_thai: 'active',
    phien_ban: 1,
  },
  {
    ma_ngan_hang: 'NH_TOAN_VIP',
    ten_ngan_hang: 'Ngân hàng Toán VIP Chuyên đề Hàm số',
    ma_mon: 'TOAN',
    ma_chu_de: 'TOAN_KSHS',
    muc_truy_cap: 'vip',
    trang_thai: 'active',
    phien_ban: 2,
  },
  {
    ma_ngan_hang: 'NH_HOA_2026',
    ten_ngan_hang: 'Ngân hàng Hóa học 12',
    ma_mon: 'HOA',
    ma_chu_de: null,
    muc_truy_cap: 'public',
    trang_thai: 'active',
    phien_ban: 1,
  },
  {
    ma_ngan_hang: 'NH_OLD_ARCHIVED',
    ten_ngan_hang: 'Ngân hàng cũ đã lưu trữ',
    ma_mon: 'TOAN',
    ma_chu_de: null,
    muc_truy_cap: 'free',
    trang_thai: 'archived',
    phien_ban: 1,
  },
];

const mockCatalog: CmsCatalog = {
  subjects: [
    { ma_mon: 'TOAN', ten_mon: 'Toán học' },
    { ma_mon: 'HOA', ten_mon: 'Hóa học' },
  ],
  topics: [
    {
      ma_chu_de: 'TOAN_KSHS',
      ma_mon: 'TOAN',
      ten_chu_de: 'Khảo sát hàm số',
      trang_thai: 'active',
      khoi_lop: 12,
    },
    {
      ma_chu_de: 'TOAN_NT',
      ma_mon: 'TOAN',
      ten_chu_de: 'Nguyên hàm và Tích phân',
      trang_thai: 'active',
      khoi_lop: 12,
    },
    {
      ma_chu_de: 'HOA_ESTE',
      ma_mon: 'HOA',
      ten_chu_de: 'Este - Lipit',
      trang_thai: 'active',
      khoi_lop: 12,
    },
  ],
  lessons: [],
  uploaders: [],
};

const baseCtx: SpreadsheetLookupContext = {
  allBanks: mockBanks,
  catalog: mockCatalog,
};

test('generates 2-sheet Excel template with Danh_Muc_Tra_Cuu and round-trips 3 QĐ 764 questions', async () => {
  const buffer = await generateXlsxTemplateBuffer(baseCtx);
  assert.ok(buffer.byteLength > 500, 'Generated xlsx should be non-empty');

  // Verify workbook has exactly 2 expected sheets and catalog lookup data
  const sheets = await readXlsxFile(buffer);
  assert.deepEqual(
    sheets.map((s) => s.sheet),
    ['Nhap_Cau_Hoi', 'Danh_Muc_Tra_Cuu'],
  );

  const refText = sheets[1].data
    .flat()
    .map((v) => String(v ?? ''))
    .join('\n');
  assert.ok(refText.includes('NH_TOAN_2026'));
  assert.ok(refText.includes('Ngân hàng Toán 12 — 2026'));
  assert.ok(refText.includes('TOAN_KSHS'));
  assert.ok(refText.includes('Nguyên hàm và Tích phân'));
  assert.ok(refText.includes('HOA_ESTE'));

  // Round-trip parse through our Excel reader and converter
  const raw = await readRawSpreadsheetFromXlsx(buffer);
  assert.equal(raw.fileType, 'xlsx');
  assert.equal(raw.sheetName, 'Nhap_Cau_Hoi');
  assert.equal(raw.rows.length, 3);

  const res = parseSpreadsheetRows(raw, baseCtx);
  assert.equal(res.headerError, undefined);
  assert.equal(res.validCount, 3);
  assert.equal(res.errorCount, 0);

  // Row 2: Part I MCQ
  const r1 = res.rows[0];
  assert.equal(r1.excelRowNumber, 2);
  assert.equal(r1.status, 'valid');
  assert.equal(r1.payload?.format, 'nhieu_lua_chon');
  assert.equal(r1.payload?.level, 'biet');
  assert.equal(r1.payload?.answer, 0);
  assert.equal(r1.payload?.content, 'Đạo hàm của hàm số $y = x^3 - 3x$ là:');
  assert.deepEqual(r1.payload?.options, ['$3x^2 - 3$', '$x^2 - 3$', '$3x^2$', '$3x - 3$']);
  assert.deepEqual(r1.payload?.tags, ['dao-ham', 'qd764']);

  // Row 3: Part II True/False (preserves LaTeX backslash \Leftrightarrow)
  const r2 = res.rows[1];
  assert.equal(r2.excelRowNumber, 3);
  assert.equal(r2.status, 'valid');
  assert.equal(r2.payload?.format, 'dung_sai');
  assert.equal(r2.payload?.level, 'hieu');
  assert.deepEqual(r2.payload?.answer, [true, true, false, true]);
  assert.ok(r2.payload?.explanation?.includes('\\Leftrightarrow'));

  // Row 4: Part III Short Answer with unit & tolerance
  const r3 = res.rows[2];
  assert.equal(r3.excelRowNumber, 4);
  assert.equal(r3.status, 'valid');
  assert.equal(r3.payload?.format, 'tra_loi_ngan');
  assert.equal(r3.payload?.level, 'van_dung');
  assert.equal(r3.payload?.answer, '6');
  assert.equal(r3.payload?.unit, 'cm^2');
  assert.equal(r3.payload?.tolerance, 0.01);
  assert.equal(r3.payload?.options, undefined);
  assert.ok(r3.payload?.explanation?.includes('\\int_0^2'));
});

test('generates UTF-8 BOM CSV template and round-trips all 3 QĐ 764 questions', () => {
  const csv = generateCsvTemplate(baseCtx);
  assert.equal(csv.startsWith('\uFEFF'), true, 'CSV template must start with UTF-8 BOM');

  const raw = readRawSpreadsheetFromCsvText(csv);
  assert.equal(raw.fileType, 'csv');
  assert.equal(raw.delimiter, ',');
  assert.equal(raw.rows.length, 3);

  const res = parseSpreadsheetRows(raw, baseCtx);
  assert.equal(res.validCount, 3);
  assert.equal(res.errorCount, 0);
  assert.equal(res.rows[0].payload?.format, 'nhieu_lua_chon');
  assert.equal(res.rows[0].payload?.answer, 0);
  assert.equal(res.rows[1].payload?.format, 'dung_sai');
  assert.deepEqual(res.rows[1].payload?.answer, [true, true, false, true]);
  assert.equal(res.rows[2].payload?.format, 'tra_loi_ngan');
  assert.equal(res.rows[2].payload?.unit, 'cm^2');
  assert.equal(res.rows[2].payload?.tolerance, 0.01);
});

test('normalizes Vietnamese and slug aliases for formats, levels, tiers, MCQ, TF, and tolerance', () => {
  // Formats
  assert.equal(parseFormatValue('Trắc nghiệm'), 'nhieu_lua_chon');
  assert.equal(parseFormatValue('Nhiều lựa chọn'), 'nhieu_lua_chon');
  assert.equal(parseFormatValue('Phần I'), 'nhieu_lua_chon');
  assert.equal(parseFormatValue('nhieu_lua_chon'), 'nhieu_lua_chon');
  assert.equal(parseFormatValue('Đúng/Sai'), 'dung_sai');
  assert.equal(parseFormatValue('Phần II'), 'dung_sai');
  assert.equal(parseFormatValue('dung_sai'), 'dung_sai');
  assert.equal(parseFormatValue('Trả lời ngắn'), 'tra_loi_ngan');
  assert.equal(parseFormatValue('Phần III'), 'tra_loi_ngan');
  assert.equal(parseFormatValue('tra_loi_ngan'), 'tra_loi_ngan');
  assert.equal(parseFormatValue('Tự luận'), null);

  // Levels
  assert.equal(parseLevelValue('Biết'), 'biet');
  assert.equal(parseLevelValue('biet'), 'biet');
  assert.equal(parseLevelValue('Hiểu'), 'hieu');
  assert.equal(parseLevelValue('hieu'), 'hieu');
  assert.equal(parseLevelValue('Vận dụng'), 'van_dung');
  assert.equal(parseLevelValue('van_dung'), 'van_dung');

  // Access tiers
  assert.equal(parseTierValue('Công khai'), 'public');
  assert.equal(parseTierValue('public'), 'public');
  assert.equal(parseTierValue('Miễn phí'), 'free');
  assert.equal(parseTierValue('free'), 'free');
  assert.equal(parseTierValue('VIP'), 'vip');
  assert.equal(parseTierValue('vip'), 'vip');

  // Part I answers
  assert.equal(parseMcqAnswer('a'), 0);
  assert.equal(parseMcqAnswer('B.'), 1);
  assert.equal(parseMcqAnswer('(C)'), 2);
  assert.equal(parseMcqAnswer('D'), 3);
  assert.equal(parseMcqAnswer('1'), 0);
  assert.equal(parseMcqAnswer(2), 1);
  assert.equal(parseMcqAnswer('3'), 2);
  assert.equal(parseMcqAnswer(4), 3);
  assert.equal(parseMcqAnswer(0), 0);
  assert.equal(parseMcqAnswer('E'), null);
  assert.equal(parseMcqAnswer(5), null);

  // Part II answers
  assert.deepEqual(parseTrueFalseAnswer('Đ,S,Đ,S'), [true, false, true, false]);
  assert.deepEqual(parseTrueFalseAnswer('D, S, D, S'), [true, false, true, false]);
  assert.deepEqual(parseTrueFalseAnswer('ĐSĐS'), [true, false, true, false]);
  assert.deepEqual(parseTrueFalseAnswer('T,F,T,F'), [true, false, true, false]);
  assert.deepEqual(parseTrueFalseAnswer('true,false,true,false'), [true, false, true, false]);
  assert.deepEqual(parseTrueFalseAnswer('a:Đ, b:S, c:Đ, d:Đ'), [true, false, true, true]);
  assert.equal(parseTrueFalseAnswer('Đ,S,Đ'), null);
  assert.equal(parseTrueFalseAnswer('Đ,X,S,Đ'), null);

  // Tolerance (comma and dot)
  assert.deepEqual(parseToleranceValue('0,05'), { ok: true, value: 0.05 });
  assert.deepEqual(parseToleranceValue('0.01'), { ok: true, value: 0.01 });
  assert.deepEqual(parseToleranceValue(0.02), { ok: true, value: 0.02 });
  assert.deepEqual(parseToleranceValue(''), { ok: true, value: null });
  assert.deepEqual(parseToleranceValue('-0.1'), { ok: false });
  assert.deepEqual(parseToleranceValue('abc'), { ok: false });
});

test('parses RFC 4180 CSV with BOM, multiline quoted LaTeX, escaped quotes, and semicolon delimiter', () => {
  const semiCsv = [
    '\uFEFFma_ngan_hang;ma_chu_de;dang_thuc;muc_do;goi_truy_cap;noi_dung;phuong_an_a;phuong_an_b;phuong_an_c;phuong_an_d;dap_an_dung;don_vi;sai_so;loi_giai;link_anh;the',
    'NH_TOAN_2026;Khảo sát hàm số;Phần I;Biết;;"Cho điểm $A(1; 2)$ và hàm ""bậc hai""\nTính $f(1)$:";"$1$";"$2$";"$3$";"$4$";B;;;"Giải: $f(1) = \\frac{4}{2} = 2$.";https://cdn.example.com/hinh.png;"ham-so, bac-hai"',
    ';;;;;;;;;;;;;;;',
    'NH_HOA_2026;Este - Lipit;Trả lời ngắn;Vận dụng;Công khai;"Tính khối lượng este tạo thành:";;;;;5.28;gam;"0,02";"Áp dụng bảo toàn khối lượng.";;este',
    '',
    '   ',
  ].join('\r\n');

  assert.equal(detectCsvDelimiter(semiCsv), ';');
  const parsedCsv = parseCsvRecords(semiCsv);
  assert.equal(parsedCsv.delimiter, ';');

  const raw = readRawSpreadsheetFromCsvText(semiCsv);
  // Blank rows at line 3 and trailing lines 5-6 must be ignored while keeping exact row numbers!
  assert.equal(raw.rows.length, 2);
  assert.equal(raw.rows[0].excelRowNumber, 2);
  assert.equal(raw.rows[1].excelRowNumber, 4);

  const res = parseSpreadsheetRows(raw, baseCtx);
  assert.equal(res.validCount, 2);
  assert.equal(res.errorCount, 0);

  // Row 2: resolved topic by Vietnamese name, preserved quotes, newline, semicolon, LaTeX backslash
  const q1 = res.rows[0].payload!;
  assert.equal(q1.bankId, 'NH_TOAN_2026');
  assert.equal(q1.topicId, 'TOAN_KSHS');
  assert.equal(q1.content, 'Cho điểm $A(1; 2)$ và hàm "bậc hai"\nTính $f(1)$:');
  assert.equal(q1.answer, 1);
  assert.equal(q1.tier, 'free'); // inherited from NH_TOAN_2026
  assert.equal(q1.explanation, 'Giải: $f(1) = \\frac{4}{2} = 2$.');
  assert.equal(q1.imageUrl, 'https://cdn.example.com/hinh.png');
  assert.deepEqual(q1.tags, ['ham-so', 'bac-hai']);

  // Row 4: resolved topic by name, comma tolerance -> 0.02, public tier
  const q2 = res.rows[1].payload!;
  assert.equal(q2.bankId, 'NH_HOA_2026');
  assert.equal(q2.topicId, 'HOA_ESTE');
  assert.equal(q2.format, 'tra_loi_ngan');
  assert.equal(q2.answer, '5.28');
  assert.equal(q2.unit, 'gam');
  assert.equal(q2.tolerance, 0.02);
  assert.equal(q2.tier, 'public');
});

test('applies default bank/topic fallback when columns are blank and handles Excel numeric cells cleanly', async () => {
  const xlsxBuf = await writeXlsxFile(
    [
      [
        { value: 'ma_ngan_hang', type: String },
        { value: 'ma_chu_de', type: String },
        { value: 'dang_thuc', type: String },
        { value: 'muc_do', type: String },
        { value: 'noi_dung', type: String },
        { value: 'dap_an_dung', type: String },
        { value: 'don_vi', type: String },
        { value: 'sai_so', type: String },
      ],
      [
        null,
        null,
        { value: 'Phần III', type: String },
        { value: 'Vận dụng', type: String },
        { value: 'Khối lượng kết tủa thu được là bao nhiêu?', type: String },
        { value: 5.28, type: Number },
        { value: 'gam', type: String },
        { value: 0.01, type: Number },
      ],
      // Empty trailing row
      [null, null, null, null, null, null, null, null],
    ],
    { sheet: 'Sheet1' },
  ).toArrayBuffer();

  const raw = await readRawSpreadsheetFromXlsx(xlsxBuf);
  assert.equal(raw.rows.length, 1);

  // Without defaults -> errors on ma_ngan_hang and ma_chu_de
  const withoutDefaults = parseSpreadsheetRows(raw, baseCtx);
  assert.equal(withoutDefaults.validCount, 0);
  assert.equal(withoutDefaults.errorCount, 1);
  assert.ok(withoutDefaults.rows[0].errors.some((e) => e.column === 'ma_ngan_hang'));
  assert.ok(withoutDefaults.rows[0].errors.some((e) => e.column === 'ma_chu_de'));

  // With default VIP bank (which fixes topicId to TOAN_KSHS) -> succeeds and inherits VIP tier & fixed topic!
  const withDefaults = parseSpreadsheetRows(raw, {
    ...baseCtx,
    defaults: { bankId: 'NH_TOAN_VIP' },
  });
  assert.equal(withDefaults.validCount, 1);
  assert.equal(withDefaults.errorCount, 0);
  assert.equal(withDefaults.rows[0].payload?.bankId, 'NH_TOAN_VIP');
  assert.equal(withDefaults.rows[0].payload?.topicId, 'TOAN_KSHS');
  assert.equal(withDefaults.rows[0].payload?.tier, 'vip');
  assert.equal(withDefaults.rows[0].payload?.answer, '5.28');
  assert.equal(withDefaults.rows[0].payload?.tolerance, 0.01);
});

test('reports clear Vietnamese row-level & column-level errors without throwing raw technical errors', () => {
  const badCsv = [
    'Mã ngân hàng,Mã chủ đề,Dạng thức,Mức độ,Gói truy cập,Nội dung câu hỏi,Phương án A,Phương án B,Phương án C,Phương án D,Đáp án đúng,Đơn vị,Sai số,Lời giải chi tiết,Link ảnh minh họa',
    // Row 2: Invalid format + invalid level + non-https image
    'NH_TOAN_2026,TOAN_KSHS,Tự luận,Siêu khó,,Câu hỏi sai dạng thức,,,,,A,,,,http://insecure.example.com/a.jpg',
    // Row 3: MCQ with invalid answer 'E' and duplicate options A/B
    'NH_TOAN_2026,TOAN_KSHS,Nhiều lựa chọn,Biết,,Tính $1+1$,2, 2 ,3,4,E,,,,',
    // Row 4: True/False with only 3 items + archived bank
    'NH_OLD_ARCHIVED,TOAN_KSHS,Đúng/Sai,Hiểu,,Xét mệnh đề,Ý a,Ý b,Ý c,Ý d,"Đ,S,Đ",,,,',
    // Row 5: Short answer with negative tolerance + tier lower than VIP bank + QĐ 764 >4-char warning
    'NH_TOAN_VIP,TOAN_KSHS,Trả lời ngắn,Vận dụng,Miễn phí,Nhập kết quả,,,,,12345,m,-0.5,,',
  ].join('\n');

  const raw = readRawSpreadsheetFromCsvText(badCsv);
  const res = parseSpreadsheetRows(raw, baseCtx);

  assert.equal(res.validCount, 0);
  assert.equal(res.errorCount, 4);

  // Row 2
  assert.equal(res.rows[0].excelRowNumber, 2);
  assert.ok(res.rows[0].errors.some((e) => e.column === 'dang_thuc'));
  assert.ok(res.rows[0].errors.some((e) => e.column === 'muc_do'));
  assert.ok(res.rows[0].errors.some((e) => e.column === 'link_anh'));

  // Row 3
  assert.equal(res.rows[1].excelRowNumber, 3);
  assert.ok(res.rows[1].errors.some((e) => e.column === 'dap_an_dung'));
  assert.ok(res.rows[1].errors.some((e) => e.column === 'phuong_an_b' && e.message.includes('trùng')));

  // Row 4
  assert.equal(res.rows[2].excelRowNumber, 4);
  assert.ok(res.rows[2].errors.some((e) => e.column === 'ma_ngan_hang' && e.message.includes('Lưu trữ')));
  assert.ok(res.rows[2].errors.some((e) => e.column === 'dap_an_dung' && e.message.includes('4 ý')));

  // Row 5
  assert.equal(res.rows[3].excelRowNumber, 5);
  assert.ok(res.rows[3].errors.some((e) => e.column === 'goi_truy_cap' && e.message.includes('thấp hơn')));
  assert.ok(res.rows[3].errors.some((e) => e.column === 'sai_so'));
  assert.ok(res.rows[3].warnings.length > 0, 'Should emit non-blocking QĐ 764 warning for >4-char answer');
});

test('returns friendly headerError when file does not match spreadsheet column conventions', () => {
  const randomCsv = 'Ho ten,Email,So dien thoai\nNguyen Van A,a@example.com,0901234567';
  const raw = readRawSpreadsheetFromCsvText(randomCsv);
  const res = parseSpreadsheetRows(raw, baseCtx);
  assert.ok(res.headerError && res.headerError.includes('tiêu đề cột chuẩn'));
  assert.equal(res.rows.length, 0);
});
