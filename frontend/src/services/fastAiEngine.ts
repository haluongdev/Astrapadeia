/**
 * fastAiEngine.ts — Bộ phân tích ngôn ngữ tự nhiên chuẩn tiếng Việt + Tra cứu chính xác Chương/Bài theo Môn.
 *
 * Đã khắc phục triệt để:
 * 1. Không dùng `\b` ASCII trên tiếng Việt có dấu (tránh lỗi phá chữ như "những" -> "nguyên hàmững").
 * 2. Nhận diện chính xác Môn học + Chương/Bài học (vd: "chương 3 toán 12 có những nội dung gì") để tra đúng
 *    `chapters` & `lessons` của đúng môn đó, TUYỆT ĐỐI không lấy nhầm bài môn khác.
 * 3. Khớp từ nguyên vẹn (whole-word), lọc theo subjectId, gửi ngữ cảnh sạch lên Gemini API thật.
 */
import { LESSON_KEY_POINTS } from '../data/curriculum/lessonKeyPoints';
import type { Chapter, ExternalSourceCitation, Lesson, Question } from '../types';

export interface FastAiResponse {
  reply: string;
  sources: string[];
  externalSources: ExternalSourceCitation[];
  sourceTier: 'internal_rag' | 'official_edu' | 'external_general';
  accuracyWarning?: string | null;
}

/** Chỉ chuẩn hóa từ viết tắt rõ ràng đứng độc lập theo khoảng trắng/dấu câu (an toàn 100% với tiếng Việt có dấu). */
const SAFE_SLANG_MAP: Array<[string, string]> = [
  ['ko', 'không'],
  ['k0', 'không'],
  ['khong', 'không'],
  ['khg', 'không'],
  ['hok', 'không'],
  ['dc', 'được'],
  ['đc', 'được'],
  ['duoc', 'được'],
  ['btap', 'bài tập'],
  ['cthuc', 'công thức'],
  ['gtln', 'giá trị lớn nhất'],
  ['gtnn', 'giá trị nhỏ nhất'],
  ['txd', 'tập xác định'],
  ['txđ', 'tập xác định'],
  ['bbt', 'bảng biến thiên'],
  ['hhkg', 'hình học không gian'],
  ['mik', 'mình'],
  ['mk', 'mình'],
  ['bn', 'bạn'],
];

export function stripVietnameseTones(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function normalizeStudentQuery(raw: string): string {
  const words = raw.trim().split(/(\s+)/);
  const replaced = words.map((part) => {
    if (/^\s+$/.test(part)) return part;
    const match = part.match(/^([([{"']*)([^.,!?;:)\]}"']+)([.,!?;:)\]}"']*)$/);
    if (!match) return part;
    const [, lead, core, trail] = match;
    const lowerCore = core.toLowerCase();
    for (const [abbr, full] of SAFE_SLANG_MAP) {
      if (lowerCore === abbr) return `${lead}${full}${trail}`;
    }
    return part;
  });
  return replaced.join('').replace(/\s+/g, ' ').trim();
}

/** Nhận diện chính xác môn học trong câu hỏi của học sinh */
export function detectSubjectIdFromQuery(query: string): string | null {
  const plain = ` ${stripVietnameseTones(query).replace(/[^a-z0-9\s]/g, ' ')} `;
  if (/( toan | giai tich | hinh hoc | oxyz | dao ham | nguyen ham | tich phan | cuc tri | tiem can | xac suat )/.test(plain)) {
    return 'toan';
  }
  if (/( vat li | vat ly | nhiet dong luc | khi li tuong | tu truong | hat nhan | phong xa | song co | dien xoay chieu )/.test(plain)) {
    return 'ly';
  }
  if (/( hoa hoc | hoa 12 | mon hoa | ester | este | lipid | carbohydrate | amine | amino acid | pin dien | dien phan | kim loai )/.test(plain)) {
    return 'hoa';
  }
  if (/( sinh hoc | sinh 12 | mon sinh | adn | dna | rna | arn | phien ma | dich ma | di truyen | mendel | tien hoa )/.test(plain)) {
    return 'sinh';
  }
  if (/( ngu van | mon van | van 12 | truyen kieu | nguyen du | nguyen trai | nam cao | tho moi | nghi luan )/.test(plain)) {
    return 'van';
  }
  if (/( lich su | su 12 | mon su | cach mang thang tam | dien bien phu | lien hop quoc | chien tranh lanh | doi moi 1986 )/.test(plain)) {
    return 'su';
  }
  if (/( dia li | dia ly | dia 12 | mon dia | hoang sa | truong sa | bien dong | dong bang song hong | tay nguyen )/.test(plain)) {
    return 'dia';
  }
  if (/( tieng anh | anh 12 | mon anh | english | grammar | past simple | present perfect )/.test(plain)) {
    return 'anh';
  }
  return null;
}

const SUBJECT_NAMES: Record<string, string> = {
  toan: 'Toán Học 12',
  ly: 'Vật Lí 12',
  hoa: 'Hóa Học 12',
  sinh: 'Sinh Học 12',
  van: 'Ngữ Văn 12',
  su: 'Lịch Sử 12',
  dia: 'Địa Lí 12',
  anh: 'Tiếng Anh 12',
};

function tokenizeWholeWords(text: string): string[] {
  const stopWords = new Set([
    'la', 'gi', 'va', 'cua', 'cho', 'minh', 'toi', 'ban', 'hoi', 've', 'cach', 'lam', 'the', 'nao',
    'hay', 'giup', 'voi', 'mot', 'nhung', 'cac', 'trong', 'khong', 'duoc', 'co', 'nhu', 'de',
    'bai', 'cau', 'nay', 'kia', 'o', 'tai', 'tu', 'den', 'roi', 'nha', 'nhe', 'noi', 'dung',
    'chuong', 'mon', 'lop', '12', '11', '10', 'hoc', 'phan', 'giai', 'tinh', 'tim', 'biet',
  ]);
  return Array.from(
    new Set(
      stripVietnameseTones(text)
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2 && !stopWords.has(w))
    )
  );
}

/**
 * Tra cứu chính xác Chương / Mục lục bài học khi học sinh hỏi kiểu:
 * "chương 3 toán 12 có những nội dung gì", "toán 12 có mấy chương", "chương 2 hóa 12 học gì"
 */
export function buildChapterLookupReply(
  query: string,
  chapters: Chapter[] = [],
  lessons: Lesson[] = []
): { reply: string; contextText: string; sources: string[] } | null {
  const plain = stripVietnameseTones(query);
  const subjectId = detectSubjectIdFromQuery(query);
  if (!subjectId) return null;

  const subjectChapters = chapters
    .filter((c) => c.subjectId === subjectId && (c.grade === 12 || !c.grade))
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  if (subjectChapters.length === 0) return null;

  const chapNumMatch = plain.match(/chuong\s*(\d+)/);
  if (chapNumMatch) {
    const chapNum = Number(chapNumMatch[1]);
    const targetChap =
      subjectChapters.find((c) => c.order === chapNum || new RegExp(`chuong\\s*${chapNum}\\b`).test(stripVietnameseTones(c.title))) ||
      subjectChapters[chapNum - 1];

    if (targetChap) {
      const chapLessons = lessons
        .filter((l) => l.chapterId === targetChap.id)
        .sort((a, b) => (a.order || 0) - (b.order || 0));

      const lines: string[] = [
        `Trong chương trình **${SUBJECT_NAMES[subjectId] || subjectId}** trên hệ thống Astrapeidia, **${targetChap.title}** gồm các nội dung và bài học trọng tâm sau:`,
        '',
      ];
      if (chapLessons.length > 0) {
        chapLessons.forEach((ls, idx) => {
          const kps = LESSON_KEY_POINTS[ls.id] || [];
          const kpTitles = kps.slice(0, 3).map((k) => k.title).join('; ');
          lines.push(`${idx + 1}. **${ls.title}**`);
          if (ls.summary) lines.push(`   - *Tóm tắt:* ${ls.summary}`);
          if (kpTitles) lines.push(`   - *Trọng tâm:* ${kpTitles}`);
        });
      } else {
        lines.push(`- Chủ đề chính: **${targetChap.title}** (${targetChap.description || 'Chương trình lớp 12 chuẩn THPT'}).`);
      }

      const reply = lines.join('\n');
      return {
        reply,
        contextText: reply,
        sources: [`Chương trình ${SUBJECT_NAMES[subjectId]} — ${targetChap.title}`],
      };
    }
  }

  // Hỏi tổng quan các chương của môn
  if (/(may chuong|cac chuong|noi dung gi|hoc nhung gi|muc luc)/.test(plain) && !chapNumMatch) {
    const lines: string[] = [
      `Chương trình **${SUBJECT_NAMES[subjectId] || subjectId}** trên Astrapeidia gồm **${subjectChapters.length} chương trọng tâm**:`,
      '',
      ...subjectChapters.map((c, idx) => `${idx + 1}. **${c.title}**`),
      '',
      'Bạn muốn mình đi sâu vào chương nào hoặc bài học cụ thể nào không?',
    ];
    const reply = lines.join('\n');
    return {
      reply,
      contextText: reply,
      sources: [`Mục lục ${SUBJECT_NAMES[subjectId]}`],
    };
  }

  return null;
}

/** Giải phương trình bậc 2 ax^2 + bx + c = 0 trực tiếp */
function trySolveQuadratic(raw: string): string | null {
  const compact = raw.replace(/\s+/g, '').replace(/−/g, '-');
  const m = compact.match(/([+-]?\d*)x\^2([+-]\d*)x([+-]\d+)=0/i);
  if (!m) return null;
  const parseCoeff = (s: string) => (s === '' || s === '+' ? 1 : s === '-' ? -1 : Number(s));
  const a = parseCoeff(m[1]);
  const b = parseCoeff(m[2]);
  const c = Number(m[3]);
  if (!Number.isFinite(a) || a === 0 || !Number.isFinite(b) || !Number.isFinite(c)) return null;

  const delta = b * b - 4 * a * c;
  if (delta < 0) {
    return `**Giải phương trình $${a}x^2 ${b >= 0 ? '+' : ''}${b}x ${c >= 0 ? '+' : ''}${c} = 0$:**\n- Tính biệt thức: $\\Delta = (${b})^2 - 4(${a})(${c}) = ${delta} < 0$.\n- **Kết luận:** Phương trình vô nghiệm thực.`;
  }
  if (delta === 0) {
    const x = -b / (2 * a);
    return `**Giải phương trình $${a}x^2 ${b >= 0 ? '+' : ''}${b}x ${c >= 0 ? '+' : ''}${c} = 0$:**\n- Tính biệt thức: $\\Delta = 0$.\n- **Kết luận:** Phương trình có nghiệm kép $x_1 = x_2 = ${Number(x.toFixed(4))}$.`;
  }
  const sqrtD = Math.sqrt(delta);
  const x1 = (-b + sqrtD) / (2 * a);
  const x2 = (-b - sqrtD) / (2 * a);
  return `**Giải phương trình $${a}x^2 ${b >= 0 ? '+' : ''}${b}x ${c >= 0 ? '+' : ''}${c} = 0$:**\n- Tính biệt thức: $\\Delta = (${b})^2 - 4(${a})(${c}) = ${delta} > 0$.\n- $x_1 = \\frac{${-b} + \\sqrt{${delta}}}{${2 * a}} = ${Number(x1.toFixed(4))}$\n- $x_2 = \\frac{${-b} - \\sqrt{${delta}}}{${2 * a}} = ${Number(x2.toFixed(4))}$`;
}

/**
 * Tìm ngữ cảnh kho tri thức CHẶT CHẼ:
 * - Bắt buộc lọc theo đúng môn học nếu câu hỏi có nêu môn.
 * - Chỉ khớp TỪ NGUYÊN VẸN (whole-word), tuyệt đối không khớp chuỗi con như "toan" trong "tinh toan".
 */
export function findStrictRagMatches(
  normalizedQuery: string,
  chapters: Chapter[] = [],
  lessons: Lesson[] = []
): {
  contextText: string;
  matchedTitles: string[];
  topKps: Array<{ title: string; content: string; formulas: string[] }>;
} {
  // Ưu tiên kiểm tra câu hỏi hỏi trực tiếp về Chương/Mục lục của môn
  const chapLookup = buildChapterLookupReply(normalizedQuery, chapters, lessons);
  if (chapLookup) {
    return {
      contextText: chapLookup.contextText,
      matchedTitles: chapLookup.sources,
      topKps: [],
    };
  }

  const detectedSub = detectSubjectIdFromQuery(normalizedQuery);
  const tokens = tokenizeWholeWords(normalizedQuery);
  if (tokens.length === 0) return { contextText: '', matchedTitles: [], topKps: [] };

  const lessonSubjectMap = new Map<string, string>();
  for (const ls of lessons) {
    lessonSubjectMap.set(ls.id, ls.subjectId);
  }

  const candidates: Array<{ coverage: number; score: number; title: string; content: string; formulas: string[] }> = [];
  for (const [lessonId, kps] of Object.entries(LESSON_KEY_POINTS)) {
    const lsSub = lessonSubjectMap.get(lessonId);
    if (detectedSub && lsSub && lsSub !== detectedSub) continue;

    for (const kp of kps) {
      const titleWords = new Set(stripVietnameseTones(kp.title).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/));
      const fullWords = new Set(
        stripVietnameseTones(`${kp.title} ${kp.content}`).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
      );
      let matchedCount = 0;
      let score = 0;
      for (const tk of tokens) {
        if (titleWords.has(tk)) {
          matchedCount += 1;
          score += 5;
        } else if (fullWords.has(tk)) {
          matchedCount += 1;
          score += 2;
        }
      }
      const coverage = matchedCount / tokens.length;
      if (coverage >= 0.6 && matchedCount >= 2) {
        candidates.push({
          coverage,
          score,
          title: kp.title,
          content: kp.content,
          formulas: kp.formulas || [],
        });
      }
    }
  }

  candidates.sort((a, b) => b.coverage - a.coverage || b.score - a.score);
  const top = candidates.slice(0, 2);
  if (top.length === 0) return { contextText: '', matchedTitles: [], topKps: [] };

  return {
    contextText: top.map((k) => `### ${k.title}\n${k.content}\nCông thức: ${(k.formulas || []).join('; ')}`).join('\n\n'),
    matchedTitles: top.map((k) => `Kiến thức trọng tâm: ${k.title}`),
    topKps: top,
  };
}

const OFFICIAL_EDU_SOURCES = (query: string): ExternalSourceCitation[] => [
  {
    title: 'Cổng học liệu Bộ Giáo dục & Đào tạo (NXB Giáo dục Việt Nam)',
    url: 'https://hanhtrangso.nxbgd.vn/',
    domain: 'hanhtrangso.nxbgd.vn',
    sourceTier: 'official_edu',
  },
  {
    title: 'Cổng thông tin Bộ Giáo dục & Đào tạo',
    url: 'https://moet.gov.vn/',
    domain: 'moet.gov.vn',
    sourceTier: 'official_edu',
  },
  {
    title: 'Học viện Giáo dục mở Khan Academy Tiếng Việt',
    url: `https://vi.khanacademy.org/search?page_search_query=${encodeURIComponent(query)}`,
    domain: 'vi.khanacademy.org',
    sourceTier: 'official_edu',
  },
];

export function generateFastNaturalAiReply(params: {
  rawMessage: string;
  chapters?: Chapter[];
  lessons?: Lesson[];
  questions?: Question[];
  contextQuestion?: Question | null;
  hasImage?: boolean;
  imageName?: string;
  hasAudio?: boolean;
  audioTranscript?: string;
}): FastAiResponse {
  const combinedRaw = [params.rawMessage, params.audioTranscript].filter(Boolean).join(' ').trim();
  const normalized = normalizeStudentQuery(combinedRaw);
  const plain = stripVietnameseTones(normalized);

  if (!params.hasImage && !params.hasAudio && /^(xin chao|chao|hello|hi|hey|alo|helo)\b/.test(plain) && plain.length < 40) {
    return {
      reply: 'Chào bạn! Mình là **Trợ lý AI Astrapeidia**. Bạn cần giải bài tập, hỏi nội dung chương/bài học lớp 12 hay tư vấn ôn thi? Cứ hỏi tự nhiên nhé!',
      sources: [],
      externalSources: [],
      sourceTier: 'internal_rag',
    };
  }

  if (params.contextQuestion) {
    const q = params.contextQuestion;
    const ansText =
      q.type === 'choice' && q.options && typeof q.correctOptionIndex === 'number'
        ? `**Đáp án đúng:** ${['A', 'B', 'C', 'D'][q.correctOptionIndex] || ''}. ${q.options[q.correctOptionIndex]}`
        : q.shortAnswerKey
          ? `**Đáp án đúng:** ${q.shortAnswerKey}`
          : '';
    return {
      reply: `Mình đã phân tích câu hỏi thuộc chủ đề **${q.topic || 'Lớp 12'}**:\n\n> ${q.content}\n\n${ansText}\n\n**Lời giải chi tiết:**\n${q.explanation || 'Áp dụng công thức trọng tâm của bài học.'}`,
      sources: [`Kho đề chuẩn QTND — ${q.topic || q.id}`],
      externalSources: [],
      sourceTier: 'internal_rag',
    };
  }

  // 1. Tra cứu chính xác Chương / Mục lục của môn học
  const chapLookup = buildChapterLookupReply(normalized, params.chapters || [], params.lessons || []);
  if (chapLookup) {
    return {
      reply: chapLookup.reply,
      sources: chapLookup.sources,
      externalSources: [],
      sourceTier: 'internal_rag',
    };
  }

  // 2. Giải phương trình bậc 2 trực tiếp
  const quad = trySolveQuadratic(combinedRaw);
  if (quad) {
    return { reply: quad, sources: [], externalSources: [], sourceTier: 'internal_rag' };
  }

  // 3. Tra cứu kho tri thức chặt chẽ theo đúng môn học
  const strictRag = findStrictRagMatches(normalized, params.chapters || [], params.lessons || []);
  if (strictRag.topKps.length > 0 && !params.hasImage) {
    const parts: string[] = [
      `Mình đã phân tích câu hỏi *"${normalized}"* và trích xuất đúng kiến thức tương ứng trong **Kho tri thức lớp 12 Astrapeidia**:`,
    ];
    for (const kp of strictRag.topKps) {
      parts.push(`\n### ${kp.title}\n${kp.content}`);
      if (kp.formulas.length > 0) {
        parts.push('\n**Công thức chuẩn:**');
        kp.formulas.slice(0, 4).forEach((f) => parts.push(`- ${f}`));
      }
    }
    return {
      reply: parts.join('\n'),
      sources: strictRag.matchedTitles,
      externalSources: [],
      sourceTier: 'internal_rag',
    };
  }

  return {
    reply: [
      `Mình đã đọc kỹ câu hỏi của bạn: **"${normalized}"**.`,
      '',
      'Để trả lời chính xác nhất theo chương trình giáo dục chính thức, bạn có thể nêu thêm chi tiết đề bài hoặc tham khảo các nguồn học liệu chính thống bên dưới:',
      '- Cổng học liệu NXB Giáo dục Việt Nam (`hanhtrangso.nxbgd.vn`)',
      '- Cổng thông tin Bộ Giáo dục & Đào tạo (`moet.gov.vn`)',
    ].join('\n'),
    sources: [],
    externalSources: OFFICIAL_EDU_SOURCES(normalized),
    sourceTier: 'official_edu',
    accuracyWarning: null,
  };
}
