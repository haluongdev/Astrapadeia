import readXlsxFile from 'read-excel-file/universal-single-thread';
import writeXlsxFile, {
  type Cell,
  type FileContent,
  type Row as XlsxRow,
  type Sheet as XlsxSheet,
} from 'write-excel-file/universal-single-thread';
import type { CmsCatalog } from '../../../services/lessonCmsApi';
import type {
  AccessTier,
  QtndBankRow,
  QtndQuestionFormat,
  QtndQuestionLevel,
  QtndQuestionPayload,
} from '../../../services/qtndApi';
import {
  FORMAT_LABELS,
  getShortAnswerQd764Warning,
  isValidQuestionImageUrl,
  normalizeCompare,
  TIER_LABELS,
  TIER_RANK,
} from './qtndTypes';

export const MAX_IMPORT_QUESTIONS = 100;

export type SpreadsheetColumnKey =
  | 'ma_ngan_hang'
  | 'ma_chu_de'
  | 'dang_thuc'
  | 'muc_do'
  | 'goi_truy_cap'
  | 'noi_dung'
  | 'phuong_an_a'
  | 'phuong_an_b'
  | 'phuong_an_c'
  | 'phuong_an_d'
  | 'dap_an_dung'
  | 'don_vi'
  | 'sai_so'
  | 'loi_giai'
  | 'link_anh'
  | 'the';

export interface SpreadsheetColumnDef {
  key: SpreadsheetColumnKey;
  label: string;
  width: number;
  aliases: string[];
}

export const SPREADSHEET_COLUMNS: readonly SpreadsheetColumnDef[] = [
  {
    key: 'ma_ngan_hang',
    label: 'Mã ngân hàng',
    width: 24,
    aliases: ['ma_ngan_hang', 'manganhang', 'ngan_hang', 'ma_nh', 'bank_id', 'bankid', 'bank', 'ma_ngan_hang_cau_hoi'],
  },
  {
    key: 'ma_chu_de',
    label: 'Mã chủ đề',
    width: 24,
    aliases: ['ma_chu_de', 'machude', 'chu_de', 'ten_chu_de', 'ma_cd', 'topic_id', 'topicid', 'topic'],
  },
  {
    key: 'dang_thuc',
    label: 'Dạng thức',
    width: 20,
    aliases: ['dang_thuc', 'dangthuc', 'dinh_dang', 'dinh_dang_cau', 'loai_cau', 'loai_cau_hoi', 'format', 'phan', 'phan_thi'],
  },
  {
    key: 'muc_do',
    label: 'Mức độ',
    width: 15,
    aliases: ['muc_do', 'mucdo', 'do_kho', 'dokho', 'level', 'cap_do'],
  },
  {
    key: 'goi_truy_cap',
    label: 'Gói truy cập',
    width: 16,
    aliases: ['goi_truy_cap', 'goitruycap', 'muc_truy_cap', 'muctruycap', 'goi', 'tier', 'access_tier', 'quyen_truy_cap'],
  },
  {
    key: 'noi_dung',
    label: 'Nội dung câu hỏi',
    width: 48,
    aliases: ['noi_dung', 'noidung', 'noi_dung_cau_hoi', 'de_bai', 'debai', 'cau_hoi', 'cauhoi', 'content', 'question'],
  },
  {
    key: 'phuong_an_a',
    label: 'Phương án A',
    width: 26,
    aliases: ['phuong_an_a', 'phuongana', 'dap_an_a', 'lua_chon_a', 'menh_de_a', 'y_a', 'option_a', 'a'],
  },
  {
    key: 'phuong_an_b',
    label: 'Phương án B',
    width: 26,
    aliases: ['phuong_an_b', 'phuonganb', 'dap_an_b', 'lua_chon_b', 'menh_de_b', 'y_b', 'option_b', 'b'],
  },
  {
    key: 'phuong_an_c',
    label: 'Phương án C',
    width: 26,
    aliases: ['phuong_an_c', 'phuonganc', 'dap_an_c', 'lua_chon_c', 'menh_de_c', 'y_c', 'option_c', 'c'],
  },
  {
    key: 'phuong_an_d',
    label: 'Phương án D',
    width: 26,
    aliases: ['phuong_an_d', 'phuongand', 'dap_an_d', 'lua_chon_d', 'menh_de_d', 'y_d', 'option_d', 'd'],
  },
  {
    key: 'dap_an_dung',
    label: 'Đáp án đúng',
    width: 18,
    aliases: ['dap_an_dung', 'dapandung', 'dap_an', 'dapan', 'answer', 'ket_qua', 'ketqua', 'key'],
  },
  {
    key: 'don_vi',
    label: 'Đơn vị',
    width: 14,
    aliases: ['don_vi', 'donvi', 'don_vi_do', 'unit'],
  },
  {
    key: 'sai_so',
    label: 'Sai số',
    width: 12,
    aliases: ['sai_so', 'saiso', 'sai_so_cho_phep', 'tolerance'],
  },
  {
    key: 'loi_giai',
    label: 'Lời giải chi tiết',
    width: 44,
    aliases: ['loi_giai', 'loigiai', 'loi_giai_chi_tiet', 'giai_thich', 'huong_dan_giai', 'explanation'],
  },
  {
    key: 'link_anh',
    label: 'Link ảnh minh họa',
    width: 30,
    aliases: ['link_anh', 'linkanh', 'link_anh_minh_hoa', 'anh_minh_hoa', 'anh', 'hinh_anh', 'image_url', 'imageurl', 'image'],
  },
  {
    key: 'the',
    label: 'Thẻ (Tags)',
    width: 22,
    aliases: ['the', 'tags', 'tag', 'the_tags', 'tu_khoa', 'nhan'],
  },
];

const COLUMN_LABEL_MAP = new Map<SpreadsheetColumnKey, string>(
  SPREADSHEET_COLUMNS.map((c) => [c.key, c.label]),
);

const HEADER_ALIAS_MAP = new Map<string, SpreadsheetColumnKey>();
for (const col of SPREADSHEET_COLUMNS) {
  HEADER_ALIAS_MAP.set(normalizeHeaderToken(col.key), col.key);
  HEADER_ALIAS_MAP.set(normalizeHeaderToken(col.label), col.key);
  for (const alias of col.aliases) {
    HEADER_ALIAS_MAP.set(normalizeHeaderToken(alias), col.key);
  }
}

export interface SpreadsheetImportDefaults {
  bankId?: string;
  topicId?: string;
}

export interface SpreadsheetLookupContext {
  allBanks: QtndBankRow[];
  catalog: CmsCatalog | null;
  defaults?: SpreadsheetImportDefaults;
}

export interface RawSpreadsheetRow {
  excelRowNumber: number;
  cells: unknown[];
}

export interface RawSpreadsheetData {
  fileType: 'xlsx' | 'csv';
  sheetName?: string;
  delimiter?: ',' | ';';
  headerRowNumber: number;
  headers: string[];
  rows: RawSpreadsheetRow[];
}

export interface ParsedQuestionRowError {
  column?: SpreadsheetColumnKey;
  columnLabel?: string;
  message: string;
}

export interface ParsedSpreadsheetQuestionRow {
  excelRowNumber: number;
  status: 'valid' | 'error';
  payload?: QtndQuestionPayload;
  errors: ParsedQuestionRowError[];
  warnings: string[];
  preview: {
    format: QtndQuestionFormat | null;
    formatLabel: string;
    content: string;
    contentShort: string;
    answerDisplay: string;
    bankId: string;
    topicId: string;
  };
}

export interface SpreadsheetParseResult {
  fileType: 'xlsx' | 'csv';
  sheetName?: string;
  delimiter?: ',' | ';';
  totalDataRows: number;
  validCount: number;
  errorCount: number;
  headerError?: string;
  recognizedColumns: SpreadsheetColumnKey[];
  rows: ParsedSpreadsheetQuestionRow[];
}

/** Remove Vietnamese diacritics (including đ/Đ), lowercase, and collapse spaces. */
export function stripVietnameseAccents(text: string): string {
  return text
    .replace(/[đĐ]/g, (ch) => (ch === 'Đ' ? 'D' : 'd'))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Normalize spreadsheet column header into a canonical snake_case lookup key. */
export function normalizeHeaderToken(raw: string): string {
  const withoutBom = raw.replace(/^\uFEFF/, '');
  const withoutParens = withoutBom.replace(/\([^)]*\)/g, ' ');
  return stripVietnameseAccents(withoutParens)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** Format a cell value from Excel/CSV to string while preserving LaTeX and clean decimals. */
export function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    if (Number.isInteger(value)) return String(value);
    return String(Number(value.toPrecision(12)));
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }
  return String(value).trim();
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function truncateQuestionContent(content: string, maxLen = 96): string {
  const compact = content.replace(/\s+/g, ' ').trim();
  if (compact.length <= maxLen) return compact;
  return `${compact.slice(0, maxLen - 1).trimEnd()}…`;
}

function isRowEmpty(cells: unknown[]): boolean {
  return cells.every((c) => cellToString(c) === '');
}

function matchHeaderColumn(header: string): SpreadsheetColumnKey | undefined {
  const primary = normalizeHeaderToken(header);
  if (primary && HEADER_ALIAS_MAP.has(primary)) {
    return HEADER_ALIAS_MAP.get(primary);
  }
  const full = stripVietnameseAccents(header.replace(/^\uFEFF/, ''))
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (full && HEADER_ALIAS_MAP.has(full)) {
    return HEADER_ALIAS_MAP.get(full);
  }
  return undefined;
}

function splitFirstLogicalLine(text: string, delimiter: ',' | ';'): string[] {
  const cells: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(field);
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      break;
    } else {
      field += ch;
    }
  }
  cells.push(field);
  return cells;
}

/**
 * Auto-detect CSV delimiter (`,` vs `;`) by comparing recognized standard headers
 * and unquoted delimiter counts on the first non-empty header line.
 */
export function detectCsvDelimiter(rawText: string): ',' | ';' {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const trimmedStart = cleaned.replace(/^(?:[ \t]*\r?\n)+/, '');
  if (!trimmedStart) return ',';

  const commaCols = splitFirstLogicalLine(trimmedStart, ',');
  const semiCols = splitFirstLogicalLine(trimmedStart, ';');

  const commaMatches = commaCols.filter((h) => matchHeaderColumn(h) !== undefined).length;
  const semiMatches = semiCols.filter((h) => matchHeaderColumn(h) !== undefined).length;

  if (semiMatches > commaMatches) return ';';
  if (commaMatches > semiMatches) return ',';

  if (semiCols.length > commaCols.length && semiCols.length >= 2) return ';';
  return ',';
}

/**
 * RFC 4180 compliant CSV parser:
 * - Strips UTF-8 BOM (`\uFEFF`)
 * - Supports quoted fields (`"..."`), escaped double quotes (`""`), embedded newlines, embedded delimiters
 * - Auto-detects `,` or `;` delimiter (for Vietnamese-locale Excel CSV exports)
 * - Preserves exact 1-based Excel row numbers for each logical record
 */
export function parseCsvRecords(
  rawText: string,
  explicitDelimiter?: ',' | ';',
): { delimiter: ',' | ';'; records: Array<{ excelRowNumber: number; cells: string[] }> } {
  const text = rawText.replace(/^\uFEFF/, '');
  const delimiter = explicitDelimiter ?? detectCsvDelimiter(text);

  if (text.length === 0) {
    return { delimiter, records: [] };
  }

  const records: Array<{ excelRowNumber: number; cells: string[] }> = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let fieldStarted = false;
  let excelRowNumber = 1;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && !fieldStarted && field === '') {
      inQuotes = true;
      fieldStarted = true;
      continue;
    }

    if (ch === delimiter) {
      row.push(field);
      field = '';
      fieldStarted = false;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i++;
      }
      row.push(field);
      records.push({ excelRowNumber, cells: row });
      excelRowNumber++;
      row = [];
      field = '';
      fieldStarted = false;
      continue;
    }

    field += ch;
    fieldStarted = true;
  }

  // Push final record if the file does not end with a trailing newline (or has pending data)
  if (fieldStarted || field !== '' || row.length > 0) {
    row.push(field);
    records.push({ excelRowNumber, cells: row });
  }

  return { delimiter, records };
}

export function readRawSpreadsheetFromCsvText(rawText: string): RawSpreadsheetData {
  const { delimiter, records } = parseCsvRecords(rawText);
  const headerIdx = records.findIndex((r) => !isRowEmpty(r.cells));
  if (headerIdx === -1) {
    return {
      fileType: 'csv',
      delimiter,
      headerRowNumber: 1,
      headers: [],
      rows: [],
    };
  }

  const headerRecord = records[headerIdx];
  const dataRows: RawSpreadsheetRow[] = [];
  for (let i = headerIdx + 1; i < records.length; i++) {
    if (!isRowEmpty(records[i].cells)) {
      dataRows.push({
        excelRowNumber: records[i].excelRowNumber,
        cells: records[i].cells,
      });
    }
  }

  return {
    fileType: 'csv',
    delimiter,
    headerRowNumber: headerRecord.excelRowNumber,
    headers: headerRecord.cells.map((c) => cellToString(c)),
    rows: dataRows,
  };
}

export async function readRawSpreadsheetFromXlsx(
  input: Blob | ArrayBuffer | ArrayBufferView,
): Promise<RawSpreadsheetData> {
  const sheets = await readXlsxFile(input, { trim: false });
  if (!sheets || sheets.length === 0) {
    return {
      fileType: 'xlsx',
      headerRowNumber: 1,
      headers: [],
      rows: [],
    };
  }

  const targetSheet =
    sheets.find((s) => normalizeHeaderToken(s.sheet) === 'nhap_cau_hoi') ?? sheets[0];
  const sheetRows = targetSheet.data ?? [];

  const headerIdx = sheetRows.findIndex((r) => !isRowEmpty(r));
  if (headerIdx === -1) {
    return {
      fileType: 'xlsx',
      sheetName: targetSheet.sheet,
      headerRowNumber: 1,
      headers: [],
      rows: [],
    };
  }

  const headers = sheetRows[headerIdx].map((c) => cellToString(c));
  const dataRows: RawSpreadsheetRow[] = [];
  for (let i = headerIdx + 1; i < sheetRows.length; i++) {
    const cells = sheetRows[i];
    if (!isRowEmpty(cells)) {
      dataRows.push({
        excelRowNumber: i + 1,
        cells,
      });
    }
  }

  return {
    fileType: 'xlsx',
    sheetName: targetSheet.sheet,
    headerRowNumber: headerIdx + 1,
    headers,
    rows: dataRows,
  };
}

export async function readRawSpreadsheetFile(file: File): Promise<RawSpreadsheetData> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.csv')) {
    const text = await file.text();
    return readRawSpreadsheetFromCsvText(text);
  }
  if (lowerName.endsWith('.xlsx')) {
    try {
      const buffer = await file.arrayBuffer();
      return await readRawSpreadsheetFromXlsx(buffer);
    } catch {
      throw new Error(
        'Không thể đọc tệp Excel (.xlsx). Tệp có thể bị hỏng, đang đặt mật khẩu hoặc không đúng định dạng .xlsx chuẩn.',
      );
    }
  }
  throw new Error('Định dạng tệp không được hỗ trợ. Vui lòng chọn tệp Excel (.xlsx) hoặc CSV (.csv).');
}

export function parseFormatValue(raw: string): QtndQuestionFormat | null {
  const norm = stripVietnameseAccents(raw)
    .replace(/[_/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return null;

  if (
    norm === 'nhieu lua chon' ||
    norm === 'trac nghiem' ||
    norm === 'trac nghiem nhieu lua chon' ||
    norm === 'phan i' ||
    norm === 'phan 1' ||
    norm === 'p1' ||
    norm === 'tn' ||
    norm === 'mcq' ||
    norm === 'multiple choice' ||
    norm === 'i' ||
    norm === '1'
  ) {
    return 'nhieu_lua_chon';
  }

  if (
    norm === 'dung sai' ||
    norm === 'dung sai 4 y' ||
    norm === 'trac nghiem dung sai' ||
    norm === 'phan ii' ||
    norm === 'phan 2' ||
    norm === 'p2' ||
    norm === 'ds' ||
    norm === 'tf' ||
    norm === 'true false' ||
    norm === 'ii' ||
    norm === '2'
  ) {
    return 'dung_sai';
  }

  if (
    norm === 'tra loi ngan' ||
    norm === 'phan iii' ||
    norm === 'phan 3' ||
    norm === 'p3' ||
    norm === 'tln' ||
    norm === 'short answer' ||
    norm === 'dien dap an' ||
    norm === 'dien so' ||
    norm === 'iii' ||
    norm === '3'
  ) {
    return 'tra_loi_ngan';
  }

  return null;
}

export function parseLevelValue(raw: string): QtndQuestionLevel | null {
  const norm = stripVietnameseAccents(raw)
    .replace(/[_/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return null;

  if (norm === 'biet' || norm === 'nhan biet' || norm === 'nb' || norm === 'de' || norm === 'easy') {
    return 'biet';
  }
  if (norm === 'hieu' || norm === 'thong hieu' || norm === 'th' || norm === 'trung binh' || norm === 'medium') {
    return 'hieu';
  }
  if (
    norm === 'van dung' ||
    norm === 'vd' ||
    norm === 'van dung cao' ||
    norm === 'vdc' ||
    norm === 'kho' ||
    norm === 'hard'
  ) {
    return 'van_dung';
  }
  return null;
}

export function parseTierValue(raw: string): AccessTier | null {
  const norm = stripVietnameseAccents(raw)
    .replace(/[_/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return null;

  if (norm === 'public' || norm === 'cong khai' || norm === 'khach') return 'public';
  if (norm === 'free' || norm === 'mien phi' || norm === 'co ban') return 'free';
  if (norm === 'vip' || norm === 'pre' || norm === 'hoi vien vip' || norm === 'premium' || norm === 'tra phi') {
    return 'vip';
  }
  return null;
}

/**
 * Normalize Part I (MCQ) answer into 0..3 index:
 * - Accepts A/B/C/D (case-insensitive, optional punctuation like `A.` or `(B)`)
 * - Accepts 1/2/3/4 -> 0..3 (teacher 1-based numbering)
 * - Accepts 0 -> 0 (0-based index fallback)
 */
export function parseMcqAnswer(raw: unknown): number | null {
  const str = cellToString(raw);
  if (!str) return null;

  const cleaned = str.replace(/^[(\[]+|[)\].:\s]+$/g, '').trim().toUpperCase();
  if (cleaned === 'A') return 0;
  if (cleaned === 'B') return 1;
  if (cleaned === 'C') return 2;
  if (cleaned === 'D') return 3;

  if (/^\d+$/.test(cleaned)) {
    const n = Number(cleaned);
    if (n === 0) return 0;
    if (n >= 1 && n <= 4) return n - 1;
  }
  return null;
}

function parseSingleTfToken(token: string): boolean | null {
  // Strip optional leading statement label like "a:", "b)", "c.", "d-"
  const withoutPrefix = token.trim().replace(/^[a-dA-D]\s*[:.)\-]\s*/, '');
  const norm = stripVietnameseAccents(withoutPrefix);
  if (norm === 'd' || norm === 'dung' || norm === 't' || norm === 'true' || norm === '1') {
    return true;
  }
  if (norm === 's' || norm === 'sai' || norm === 'f' || norm === 'false' || norm === '0') {
    return false;
  }
  return null;
}

/**
 * Normalize Part II (True/False 4 items) answer into `[boolean, boolean, boolean, boolean]`:
 * - Accepts `Đ,S,Đ,S`, `D,S,D,S`, `ĐSĐS`, `DSDS`, `T,F,T,F`, `true,false,true,false`,
 *   `Đúng, Sai, Đúng, Sai`, `a:Đ, b:S, c:Đ, d:S`, `1,0,1,0`, etc.
 */
export function parseTrueFalseAnswer(raw: unknown): [boolean, boolean, boolean, boolean] | null {
  const str = cellToString(raw);
  if (!str) return null;

  const compact = str.replace(/\s+/g, '');
  // Compact 4-char form: ĐSĐS, DSDS, TFTF, 1010
  if ([...compact].length === 4 && !/[,;|/]/.test(compact)) {
    const chars = [...compact];
    const parsed = chars.map((ch) => parseSingleTfToken(ch));
    if (parsed.every((v): v is boolean => v !== null)) {
      return [parsed[0], parsed[1], parsed[2], parsed[3]];
    }
  }

  const tokens = str
    .split(/[,;|/\n]+|\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length !== 4) return null;

  const parsed = tokens.map((t) => parseSingleTfToken(t));
  if (parsed.every((v): v is boolean => v !== null)) {
    return [parsed[0], parsed[1], parsed[2], parsed[3]];
  }
  return null;
}

/** Parse tolerance number accepting both comma `,` and dot `.` decimal separators. */
export function parseToleranceValue(raw: unknown): { ok: true; value: number | null } | { ok: false } {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0 || raw > 9999.999999) return { ok: false };
    return { ok: true, value: Number(raw.toPrecision(12)) };
  }
  const str = cellToString(raw);
  if (!str) return { ok: true, value: null };
  if (!/^[+-]?\d+(?:[.,]\d+)?$/.test(str)) return { ok: false };
  const n = Number(str.replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || n > 9999.999999) return { ok: false };
  return { ok: true, value: n };
}

function parseTagsValue(raw: unknown): string[] {
  const str = cellToString(raw);
  if (!str) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of str.split(',')) {
    const t = part.trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      tags.push(t);
    }
  }
  return tags;
}

function resolveBank(
  rawBankValue: string,
  allBanks: QtndBankRow[],
): { bankId: string; bank?: QtndBankRow; notFound?: boolean } {
  const trimmed = rawBankValue.trim();
  if (!trimmed) return { bankId: '' };

  if (allBanks.length === 0) {
    return { bankId: trimmed };
  }

  const lower = trimmed.toLowerCase();
  const byCode = allBanks.find((b) => b.ma_ngan_hang.toLowerCase() === lower);
  if (byCode) {
    return { bankId: byCode.ma_ngan_hang, bank: byCode };
  }

  const norm = stripVietnameseAccents(trimmed).replace(/\s+/g, ' ');
  const byTitle = allBanks.find((b) => stripVietnameseAccents(b.ten_ngan_hang).replace(/\s+/g, ' ') === norm);
  if (byTitle) {
    return { bankId: byTitle.ma_ngan_hang, bank: byTitle };
  }

  return { bankId: trimmed, notFound: true };
}

function resolveTopic(
  rawTopicValue: string,
  catalog: CmsCatalog | null,
  preferredSubjectId?: string,
): { topicId: string; topic?: CmsCatalog['topics'][number]; notFound?: boolean } {
  const trimmed = rawTopicValue.trim();
  if (!trimmed) return { topicId: '' };

  const topics = catalog?.topics ?? [];
  if (topics.length === 0) {
    return { topicId: trimmed };
  }

  const lower = trimmed.toLowerCase();
  const byCode = topics.find((t) => t.ma_chu_de.toLowerCase() === lower);
  if (byCode) {
    return { topicId: byCode.ma_chu_de, topic: byCode };
  }

  const norm = stripVietnameseAccents(trimmed).replace(/\s+/g, ' ');
  const matchesByName = topics.filter(
    (t) => stripVietnameseAccents(t.ten_chu_de).replace(/\s+/g, ' ') === norm,
  );
  if (matchesByName.length > 0) {
    const picked =
      (preferredSubjectId
        ? matchesByName.find((t) => t.ma_mon.toLowerCase() === preferredSubjectId.toLowerCase())
        : undefined) ?? matchesByName[0];
    return { topicId: picked.ma_chu_de, topic: picked };
  }

  return { topicId: trimmed, notFound: true };
}

function formatAnswerPreview(
  format: QtndQuestionFormat | null,
  rawAnswer: string,
  mcqIdx: number | null,
  tfAnswers: [boolean, boolean, boolean, boolean] | null,
  shortAnswer: string,
  unit: string,
  tolerance: number | null,
): string {
  if (format === 'nhieu_lua_chon' && mcqIdx !== null) {
    return ['A', 'B', 'C', 'D'][mcqIdx] ?? rawAnswer;
  }
  if (format === 'dung_sai' && tfAnswers) {
    const letters = ['a', 'b', 'c', 'd'];
    return tfAnswers.map((v, i) => `${letters[i]}:${v ? 'Đ' : 'S'}`).join(' · ');
  }
  if (format === 'tra_loi_ngan' && shortAnswer) {
    const parts = [shortAnswer];
    if (unit) parts.push(unit);
    if (tolerance !== null) parts.push(`(±${tolerance})`);
    return parts.join(' ');
  }
  return rawAnswer || '—';
}

export function parseSpreadsheetRows(
  raw: RawSpreadsheetData,
  ctx: SpreadsheetLookupContext,
): SpreadsheetParseResult {
  const colIndexMap = new Map<SpreadsheetColumnKey, number>();
  raw.headers.forEach((h, idx) => {
    const matched = matchHeaderColumn(h);
    if (matched && !colIndexMap.has(matched)) {
      colIndexMap.set(matched, idx);
    }
  });

  const recognizedColumns = Array.from(colIndexMap.keys());
  const essentialCols: SpreadsheetColumnKey[] = ['dang_thuc', 'noi_dung', 'dap_an_dung'];
  const missingEssential = essentialCols.filter((k) => !colIndexMap.has(k));

  if (raw.headers.length === 0 || missingEssential.length === essentialCols.length) {
    return {
      fileType: raw.fileType,
      sheetName: raw.sheetName,
      delimiter: raw.delimiter,
      totalDataRows: 0,
      validCount: 0,
      errorCount: 0,
      headerError:
        'Không nhận diện được dòng tiêu đề cột chuẩn (cần tối thiểu các cột: Dạng thức, Mức độ, Nội dung câu hỏi, Đáp án đúng). Vui lòng tải tệp mẫu Excel/CSV để nhập đúng quy ước.',
      recognizedColumns,
      rows: [],
    };
  }

  if (missingEssential.length > 0) {
    const missingNames = missingEssential.map((k) => `"${COLUMN_LABEL_MAP.get(k) ?? k}"`).join(', ');
    return {
      fileType: raw.fileType,
      sheetName: raw.sheetName,
      delimiter: raw.delimiter,
      totalDataRows: 0,
      validCount: 0,
      errorCount: 0,
      headerError: `Tệp đang thiếu cột bắt buộc ở dòng tiêu đề (Dòng ${raw.headerRowNumber}): ${missingNames}. Vui lòng kiểm tra lại hoặc dùng tệp mẫu.`,
      recognizedColumns,
      rows: [],
    };
  }

  const getCell = (cells: unknown[], key: SpreadsheetColumnKey): unknown => {
    const idx = colIndexMap.get(key);
    return idx === undefined ? '' : cells[idx];
  };

  const rows: ParsedSpreadsheetQuestionRow[] = [];
  let validCount = 0;
  let errorCount = 0;

  for (const rawRow of raw.rows) {
    const errors: ParsedQuestionRowError[] = [];
    const warnings: string[] = [];

    const pushErr = (column: SpreadsheetColumnKey, message: string) => {
      errors.push({
        column,
        columnLabel: COLUMN_LABEL_MAP.get(column) ?? column,
        message,
      });
    };

    const rawBankCell = cellToString(getCell(rawRow.cells, 'ma_ngan_hang'));
    const effectiveBankInput = rawBankCell || (ctx.defaults?.bankId ?? '').trim();
    const bankRes = resolveBank(effectiveBankInput, ctx.allBanks);
    if (!bankRes.bankId) {
      pushErr(
        'ma_ngan_hang',
        'Thiếu mã ngân hàng. Hãy điền cột "Mã ngân hàng" hoặc chọn "Ngân hàng mặc định" phía trên.',
      );
    } else if (bankRes.notFound) {
      pushErr(
        'ma_ngan_hang',
        `Không tìm thấy ngân hàng "${rawBankCell || effectiveBankInput}" trong hệ thống. Vui lòng tra cứu mã tại sheet Danh_Muc_Tra_Cuu.`,
      );
    } else if (bankRes.bank && bankRes.bank.trang_thai === 'archived') {
      pushErr(
        'ma_ngan_hang',
        `Ngân hàng "${bankRes.bank.ten_ngan_hang}" đang ở trạng thái Lưu trữ; không thể nhập câu hỏi mới.`,
      );
    }

    const rawTopicCell = cellToString(getCell(rawRow.cells, 'ma_chu_de'));
    const effectiveTopicInput =
      rawTopicCell || (ctx.defaults?.topicId ?? '').trim() || (bankRes.bank?.ma_chu_de ?? '');
    const topicRes = resolveTopic(effectiveTopicInput, ctx.catalog, bankRes.bank?.ma_mon);
    if (!topicRes.topicId) {
      pushErr(
        'ma_chu_de',
        'Thiếu mã chủ đề. Hãy điền cột "Mã chủ đề" hoặc chọn "Chủ đề mặc định" phía trên.',
      );
    } else if (topicRes.notFound) {
      pushErr(
        'ma_chu_de',
        `Không tìm thấy chủ đề "${rawTopicCell || effectiveTopicInput}" trong danh mục. Vui lòng nhập đúng mã hoặc tên chủ đề tại sheet Danh_Muc_Tra_Cuu.`,
      );
    } else if (bankRes.bank && topicRes.topic) {
      if (bankRes.bank.ma_mon && bankRes.bank.ma_mon !== topicRes.topic.ma_mon) {
        pushErr(
          'ma_chu_de',
          `Chủ đề "${topicRes.topic.ten_chu_de}" thuộc môn ${topicRes.topic.ma_mon}, không khớp môn ${bankRes.bank.ma_mon} của ngân hàng.`,
        );
      } else if (bankRes.bank.ma_chu_de && bankRes.bank.ma_chu_de !== topicRes.topic.ma_chu_de) {
        pushErr(
          'ma_chu_de',
          `Ngân hàng chỉ nhận chủ đề cố định ${bankRes.bank.ma_chu_de}, không khớp chủ đề ${topicRes.topic.ma_chu_de}.`,
        );
      }
    }

    const rawFormat = cellToString(getCell(rawRow.cells, 'dang_thuc'));
    const format = parseFormatValue(rawFormat);
    if (!format) {
      pushErr(
        'dang_thuc',
        rawFormat
          ? `Dạng thức "${rawFormat}" không hợp lệ. Chỉ chấp nhận: Nhiều lựa chọn (Phần I), Đúng/Sai (Phần II), Trả lời ngắn (Phần III).`
          : 'Thiếu dạng thức câu hỏi (Nhiều lựa chọn / Đúng/Sai / Trả lời ngắn).',
      );
    }

    const rawLevel = cellToString(getCell(rawRow.cells, 'muc_do'));
    const level = parseLevelValue(rawLevel);
    if (!level) {
      pushErr(
        'muc_do',
        rawLevel
          ? `Mức độ "${rawLevel}" không hợp lệ. Chỉ chấp nhận: Biết (biet), Hiểu (hieu), Vận dụng (van_dung).`
          : 'Thiếu mức độ câu hỏi (Biết / Hiểu / Vận dụng).',
      );
    }

    const rawTier = cellToString(getCell(rawRow.cells, 'goi_truy_cap'));
    let tier: AccessTier = bankRes.bank?.muc_truy_cap ?? 'free';
    if (rawTier) {
      const parsedTier = parseTierValue(rawTier);
      if (!parsedTier) {
        pushErr(
          'goi_truy_cap',
          `Gói truy cập "${rawTier}" không hợp lệ. Chỉ chấp nhận: Công khai (public), Miễn phí (free), VIP (vip).`,
        );
      } else {
        tier = parsedTier;
      }
    }
    if (bankRes.bank && TIER_RANK[tier] < TIER_RANK[bankRes.bank.muc_truy_cap]) {
      pushErr(
        'goi_truy_cap',
        `Gói truy cập câu hỏi (${TIER_LABELS[tier]}) không được thấp hơn gói của ngân hàng (${TIER_LABELS[bankRes.bank.muc_truy_cap]}).`,
      );
    }

    const content = cellToString(getCell(rawRow.cells, 'noi_dung'));
    if (!content) {
      pushErr('noi_dung', 'Nội dung câu hỏi không được để trống.');
    }

    const optA = cellToString(getCell(rawRow.cells, 'phuong_an_a'));
    const optB = cellToString(getCell(rawRow.cells, 'phuong_an_b'));
    const optC = cellToString(getCell(rawRow.cells, 'phuong_an_c'));
    const optD = cellToString(getCell(rawRow.cells, 'phuong_an_d'));
    const options = [optA, optB, optC, optD];

    const rawAnswerCell = getCell(rawRow.cells, 'dap_an_dung');
    const rawAnswerStr = cellToString(rawAnswerCell);
    const unit = cellToString(getCell(rawRow.cells, 'don_vi'));
    const tolRes = parseToleranceValue(getCell(rawRow.cells, 'sai_so'));

    let mcqIdx: number | null = null;
    let tfAnswers: [boolean, boolean, boolean, boolean] | null = null;
    let shortAnswer = '';

    if (format === 'nhieu_lua_chon') {
      const optionCols: Array<{ key: SpreadsheetColumnKey; letter: string; text: string }> = [
        { key: 'phuong_an_a', letter: 'A', text: optA },
        { key: 'phuong_an_b', letter: 'B', text: optB },
        { key: 'phuong_an_c', letter: 'C', text: optC },
        { key: 'phuong_an_d', letter: 'D', text: optD },
      ];
      const missingOpts = optionCols.filter((o) => !o.text);
      if (missingOpts.length > 0) {
        pushErr(
          missingOpts[0].key,
          `Phần I yêu cầu nhập đủ 4 phương án A, B, C, D (đang trống: ${missingOpts.map((o) => o.letter).join(', ')}).`,
        );
      } else {
        const seen = new Map<string, string>();
        for (const o of optionCols) {
          const cmp = normalizeCompare(o.text);
          const prev = seen.get(cmp);
          if (prev) {
            pushErr(o.key, `Phương án ${prev} và ${o.letter} đang bị trùng nội dung.`);
          } else {
            seen.set(cmp, o.letter);
          }
        }
      }

      mcqIdx = parseMcqAnswer(rawAnswerCell);
      if (mcqIdx === null) {
        pushErr(
          'dap_an_dung',
          rawAnswerStr
            ? `Đáp án Phần I "${rawAnswerStr}" không hợp lệ. Vui lòng nhập A, B, C, D (hoặc 1–4).`
            : 'Thiếu đáp án đúng cho Phần I (nhập A, B, C hoặc D).',
        );
      }
    } else if (format === 'dung_sai') {
      const stmtCols: Array<{ key: SpreadsheetColumnKey; letter: string; text: string }> = [
        { key: 'phuong_an_a', letter: 'a', text: optA },
        { key: 'phuong_an_b', letter: 'b', text: optB },
        { key: 'phuong_an_c', letter: 'c', text: optC },
        { key: 'phuong_an_d', letter: 'd', text: optD },
      ];
      const missingStmts = stmtCols.filter((o) => !o.text);
      if (missingStmts.length > 0) {
        pushErr(
          missingStmts[0].key,
          `Phần II yêu cầu nhập đủ 4 mệnh đề a, b, c, d (đang trống: ${missingStmts.map((o) => o.letter).join(', ')}).`,
        );
      } else {
        const seen = new Map<string, string>();
        for (const o of stmtCols) {
          const cmp = normalizeCompare(o.text);
          const prev = seen.get(cmp);
          if (prev) {
            pushErr(o.key, `Mệnh đề ${prev}) và ${o.letter}) đang bị trùng nội dung.`);
          } else {
            seen.set(cmp, o.letter);
          }
        }
      }

      tfAnswers = parseTrueFalseAnswer(rawAnswerCell);
      if (!tfAnswers) {
        pushErr(
          'dap_an_dung',
          rawAnswerStr
            ? `Đáp án Phần II "${rawAnswerStr}" không đủ 4 ý Đúng/Sai hợp lệ (ví dụ: Đ,S,Đ,S hoặc ĐSĐS hoặc T,F,T,F).`
            : 'Thiếu đáp án đúng Phần II (nhập đủ 4 ý, ví dụ: Đ,S,Đ,S).',
        );
      }
    } else if (format === 'tra_loi_ngan') {
      shortAnswer = rawAnswerStr;
      if (!shortAnswer) {
        pushErr('dap_an_dung', 'Thiếu đáp án chuẩn cho câu hỏi Phần III (Trả lời ngắn).');
      } else if (shortAnswer.length > 200) {
        pushErr('dap_an_dung', 'Đáp án Phần III không được vượt quá 200 ký tự.');
      } else {
        const qdWarning = getShortAnswerQd764Warning(shortAnswer);
        if (qdWarning) warnings.push(qdWarning);
      }

      if (!tolRes.ok) {
        pushErr('sai_so', 'Sai số cho phép phải là số thực không âm (ví dụ: 0.01 hoặc 0,01).');
      }
    }

    const explanation = cellToString(getCell(rawRow.cells, 'loi_giai'));
    const imageUrl = cellToString(getCell(rawRow.cells, 'link_anh'));
    if (imageUrl && !isValidQuestionImageUrl(imageUrl)) {
      pushErr(
        'link_anh',
        'Ảnh minh họa không hợp lệ (chỉ chấp nhận đường dẫn ảnh hệ thống /api/media/questions/... hoặc https://...)',
      );
    }

    const tags = parseTagsValue(getCell(rawRow.cells, 'the'));

    const toleranceVal = tolRes.ok ? tolRes.value : null;
    const preview = {
      format,
      formatLabel: format ? FORMAT_LABELS[format] : rawFormat || 'Chưa xác định',
      content,
      contentShort: content ? truncateQuestionContent(content) : '(Trống nội dung)',
      answerDisplay: formatAnswerPreview(
        format,
        rawAnswerStr,
        mcqIdx,
        tfAnswers,
        shortAnswer,
        unit,
        toleranceVal,
      ),
      bankId: bankRes.bankId,
      topicId: topicRes.topicId,
    };

    if (errors.length === 0 && format && level) {
      const payload: QtndQuestionPayload = {
        bankId: bankRes.bankId,
        topicId: topicRes.topicId,
        content,
        format,
        level,
        answer:
          format === 'nhieu_lua_chon'
            ? (mcqIdx as number)
            : format === 'dung_sai'
              ? [...(tfAnswers as [boolean, boolean, boolean, boolean])]
              : shortAnswer,
        tier,
        status: 'draft',
      };

      if (format === 'nhieu_lua_chon' || format === 'dung_sai') {
        payload.options = options;
      }
      if (format === 'tra_loi_ngan') {
        if (unit) payload.unit = unit;
        if (toleranceVal !== null) payload.tolerance = toleranceVal;
      }
      if (explanation) {
        payload.explanation = explanation;
      }
      if (imageUrl) {
        payload.imageUrl = imageUrl;
      }
      if (tags.length > 0) {
        payload.tags = tags;
      }

      validCount++;
      rows.push({
        excelRowNumber: rawRow.excelRowNumber,
        status: 'valid',
        payload,
        errors: [],
        warnings,
        preview,
      });
    } else {
      errorCount++;
      rows.push({
        excelRowNumber: rawRow.excelRowNumber,
        status: 'error',
        errors,
        warnings,
        preview,
      });
    }
  }

  return {
    fileType: raw.fileType,
    sheetName: raw.sheetName,
    delimiter: raw.delimiter,
    totalDataRows: rows.length,
    validCount,
    errorCount,
    recognizedColumns,
    rows,
  };
}

function resolveTemplateDefaults(ctx: SpreadsheetLookupContext): {
  bankId: string;
  topicId: string;
  tierLabel: string;
} {
  const preferredBank =
    (ctx.defaults?.bankId
      ? ctx.allBanks.find((b) => b.ma_ngan_hang === ctx.defaults?.bankId)
      : undefined) ||
    ctx.allBanks.find((b) => b.trang_thai === 'active') ||
    ctx.allBanks[0];

  const bankId = preferredBank?.ma_ngan_hang || 'NH_TOAN_2026';

  const topicId =
    ctx.defaults?.topicId ||
    preferredBank?.ma_chu_de ||
    (ctx.catalog?.topics ?? []).find(
      (t) => !preferredBank?.ma_mon || t.ma_mon === preferredBank.ma_mon,
    )?.ma_chu_de ||
    ctx.catalog?.topics[0]?.ma_chu_de ||
    'TOAN_KSHS';

  const tierMap: Record<AccessTier, string> = {
    public: 'Công khai',
    free: 'Miễn phí',
    vip: 'VIP',
  };
  const tierLabel = preferredBank ? tierMap[preferredBank.muc_truy_cap] : 'Miễn phí';

  return { bankId, topicId, tierLabel };
}

/** Build 3 standard QĐ 764 example rows (Part I, Part II, Part III with unit & tolerance). */
export function buildTemplateSampleRows(
  ctx: SpreadsheetLookupContext,
): Array<Record<SpreadsheetColumnKey, string>> {
  const { bankId, topicId, tierLabel } = resolveTemplateDefaults(ctx);

  return [
    {
      ma_ngan_hang: bankId,
      ma_chu_de: topicId,
      dang_thuc: 'Nhiều lựa chọn',
      muc_do: 'Biết',
      goi_truy_cap: tierLabel,
      noi_dung: 'Đạo hàm của hàm số $y = x^3 - 3x$ là:',
      phuong_an_a: '$3x^2 - 3$',
      phuong_an_b: '$x^2 - 3$',
      phuong_an_c: '$3x^2$',
      phuong_an_d: '$3x - 3$',
      dap_an_dung: 'A',
      don_vi: '',
      sai_so: '',
      loi_giai: 'Áp dụng công thức $(x^n)\' = n x^{n-1}$ ta được $y\' = 3x^2 - 3$.',
      link_anh: '',
      the: 'dao-ham, qd764',
    },
    {
      ma_ngan_hang: bankId,
      ma_chu_de: topicId,
      dang_thuc: 'Đúng/Sai',
      muc_do: 'Hiểu',
      goi_truy_cap: tierLabel,
      noi_dung: 'Cho hàm số $f(x) = x^2 - 4x + 3$. Xét tính đúng sai của các mệnh đề sau:',
      phuong_an_a: 'Đạo hàm của hàm số là $f\'(x) = 2x - 4$.',
      phuong_an_b: 'Hàm số đạt cực tiểu tại $x = 2$.',
      phuong_an_c: 'Giá trị cực tiểu bằng $1$.',
      phuong_an_d: 'Đồ thị cắt trục tung tại điểm $(0; 3)$.',
      dap_an_dung: 'Đ,Đ,S,Đ',
      don_vi: '',
      sai_so: '',
      loi_giai: '$f\'(x) = 2x - 4 = 0 \\Leftrightarrow x = 2$; giá trị cực tiểu $f(2) = -1 \\neq 1$.',
      link_anh: '',
      the: 'ham-so, dung-sai, qd764',
    },
    {
      ma_ngan_hang: bankId,
      ma_chu_de: topicId,
      dang_thuc: 'Trả lời ngắn',
      muc_do: 'Vận dụng',
      goi_truy_cap: tierLabel,
      noi_dung: 'Tính diện tích hình phẳng giới hạn bởi đồ thị $y = 2x + 1$, trục hoành và hai đường thẳng $x = 0$, $x = 2$ (đơn vị $\\text{cm}^2$).',
      phuong_an_a: '',
      phuong_an_b: '',
      phuong_an_c: '',
      phuong_an_d: '',
      dap_an_dung: '6',
      don_vi: 'cm^2',
      sai_so: '0.01',
      loi_giai: '$S = \\int_0^2 (2x + 1)\\,dx = [x^2 + x]_0^2 = 4 + 2 = 6\\ (\\text{cm}^2)$.',
      link_anh: '',
      the: 'tich-phan, tra-loi-ngan, qd764',
    },
  ];
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n;]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Generate a UTF-8 with BOM CSV template ready for Microsoft Excel on Windows. */
export function generateCsvTemplate(ctx: SpreadsheetLookupContext): string {
  const headerLine = SPREADSHEET_COLUMNS.map((c) => escapeCsvCell(c.label)).join(',');
  const samples = buildTemplateSampleRows(ctx);
  const dataLines = samples.map((sample) =>
    SPREADSHEET_COLUMNS.map((c) => escapeCsvCell(sample[c.key] ?? '')).join(','),
  );
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}\r\n`;
}

function buildXlsxTemplateSheets(ctx: SpreadsheetLookupContext): XlsxSheet<FileContent>[] {
  const samples = buildTemplateSampleRows(ctx);

  // Sheet 1: Nhap_Cau_Hoi
  const sheet1Header: XlsxRow = SPREADSHEET_COLUMNS.map((c) => ({
    value: c.label,
    type: String,
    fontWeight: 'bold',
    backgroundColor: '#065f46',
    textColor: '#ffffff',
    align: 'center',
    alignVertical: 'center',
    wrap: true,
    height: 28,
  }));

  const sheet1Rows: XlsxRow[] = samples.map((sample) =>
    SPREADSHEET_COLUMNS.map((c): Cell => ({
      value: sample[c.key] ?? '',
      type: String,
      wrap: true,
      alignVertical: 'top',
    })),
  );

  // Sheet 2: Danh_Muc_Tra_Cuu
  const sectionTitleStyle = {
    fontWeight: 'bold' as const,
    backgroundColor: '#1e3a5f',
    textColor: '#ffffff',
    height: 24,
  };
  const subHeaderStyle = {
    fontWeight: 'bold' as const,
    backgroundColor: '#dbeafe',
    textColor: '#0f172a',
    height: 22,
  };

  const refRows: XlsxRow[] = [
    [
      { value: 'DANH SÁCH NGÂN HÀNG CÂU HỎI', type: String, ...sectionTitleStyle },
      { value: '', type: String, ...sectionTitleStyle },
      { value: '', type: String, ...sectionTitleStyle },
      { value: '', type: String, ...sectionTitleStyle },
      { value: '', type: String, ...sectionTitleStyle },
    ],
    [
      { value: 'ma_ngan_hang', type: String, ...subHeaderStyle },
      { value: 'ten_ngan_hang', type: String, ...subHeaderStyle },
      { value: 'ma_mon', type: String, ...subHeaderStyle },
      { value: 'muc_truy_cap', type: String, ...subHeaderStyle },
      { value: 'trang_thai', type: String, ...subHeaderStyle },
    ],
  ];

  if (ctx.allBanks.length > 0) {
    for (const b of ctx.allBanks) {
      refRows.push([
        { value: b.ma_ngan_hang, type: String },
        { value: b.ten_ngan_hang, type: String, wrap: true },
        { value: b.ma_mon, type: String },
        { value: b.muc_truy_cap, type: String },
        { value: b.trang_thai, type: String },
      ]);
    }
  } else {
    refRows.push([
      { value: '(Chưa có ngân hàng nào)', type: String, fontStyle: 'italic' },
      null,
      null,
      null,
      null,
    ]);
  }

  refRows.push([]);
  refRows.push([
    { value: 'DANH SÁCH CHỦ ĐỀ KIẾN THỨC', type: String, ...sectionTitleStyle },
    { value: '', type: String, ...sectionTitleStyle },
    { value: '', type: String, ...sectionTitleStyle },
    { value: '', type: String, ...sectionTitleStyle },
    { value: '', type: String, ...sectionTitleStyle },
  ]);
  refRows.push([
    { value: 'ma_chu_de', type: String, ...subHeaderStyle },
    { value: 'ten_chu_de', type: String, ...subHeaderStyle },
    { value: 'ma_mon', type: String, ...subHeaderStyle },
    null,
    null,
  ]);

  const topics = ctx.catalog?.topics ?? [];
  if (topics.length > 0) {
    for (const t of topics) {
      refRows.push([
        { value: t.ma_chu_de, type: String },
        { value: t.ten_chu_de, type: String, wrap: true },
        { value: t.ma_mon, type: String },
      ]);
    }
  } else {
    refRows.push([
      { value: '(Chưa có chủ đề nào)', type: String, fontStyle: 'italic' },
    ]);
  }

  refRows.push([]);
  refRows.push([
    { value: 'HƯỚNG DẪN GIÁ TRỊ HỢP LỆ', type: String, ...sectionTitleStyle },
    { value: '', type: String, ...sectionTitleStyle },
    { value: '', type: String, ...sectionTitleStyle },
  ]);
  refRows.push([
    { value: 'Cột', type: String, ...subHeaderStyle },
    { value: 'Giá trị chấp nhận', type: String, ...subHeaderStyle },
    { value: 'Ghi chú', type: String, ...subHeaderStyle },
  ]);
  refRows.push([
    { value: 'Dạng thức', type: String },
    { value: 'Nhiều lựa chọn | Đúng/Sai | Trả lời ngắn', type: String, wrap: true },
    { value: 'Cũng nhận: Phần I / Phần II / Phần III / Trắc nghiệm', type: String, wrap: true },
  ]);
  refRows.push([
    { value: 'Mức độ', type: String },
    { value: 'Biết | Hiểu | Vận dụng', type: String },
    { value: 'Cũng nhận: biet / hieu / van_dung', type: String },
  ]);
  refRows.push([
    { value: 'Gói truy cập', type: String },
    { value: 'Công khai | Miễn phí | VIP', type: String },
    { value: 'Để trống sẽ lấy mặc định theo ngân hàng (hoặc Miễn phí)', type: String, wrap: true },
  ]);
  refRows.push([
    { value: 'Đáp án đúng', type: String },
    { value: 'Phần I: A/B/C/D (hoặc 1-4) · Phần II: Đ,S,Đ,S hoặc ĐSĐS · Phần III: số/chuỗi', type: String, wrap: true },
    { value: 'Phần III hỗ trợ cột Đơn vị và Sai số (vd: 0.01 hoặc 0,01)', type: String, wrap: true },
  ]);

  return [
    {
      sheet: 'Nhap_Cau_Hoi',
      data: [sheet1Header, ...sheet1Rows],
      columns: SPREADSHEET_COLUMNS.map((c) => ({ width: c.width })),
      stickyRowsCount: 1,
    },
    {
      sheet: 'Danh_Muc_Tra_Cuu',
      data: refRows,
      columns: [
        { width: 28 },
        { width: 44 },
        { width: 16 },
        { width: 16 },
        { width: 16 },
      ],
    },
  ];
}

/** Generate an `.xlsx` template workbook as an ArrayBuffer (usable in both Browser and Node tests). */
export async function generateXlsxTemplateBuffer(
  ctx: SpreadsheetLookupContext,
): Promise<ArrayBuffer> {
  const sheets = buildXlsxTemplateSheets(ctx);
  return writeXlsxFile(sheets, {
    fontFamily: 'Arial',
    fontSize: 11,
  }).toArrayBuffer();
}

/** Generate an `.xlsx` template workbook as a Blob for browser download. */
export async function generateXlsxTemplateBlob(ctx: SpreadsheetLookupContext): Promise<Blob> {
  const sheets = buildXlsxTemplateSheets(ctx);
  return writeXlsxFile(sheets, {
    fontFamily: 'Arial',
    fontSize: 11,
  }).toBlob();
}
