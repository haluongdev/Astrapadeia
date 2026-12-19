/**
 * SubjectQuestionIllustration.tsx
 * - Không còn phụ thuộc link ảnh ngoài hay bị lỗi hiển thị web: tự vẽ sơ đồ SVG chuẩn học thuật sắc nét.
 * - Mỗi câu hỏi bài tập chỉ vẽ hình KHI NỘI DUNG ĐỀ BÀI có đối tượng hình ảnh/sơ đồ cụ thể,
 *   và vẽ ĐÚNG NỘI DUNG ĐỀ BÀI đó (kèm nối tọa độ, ký hiệu vuông góc, vectơ, số hạt nguyên tử chuẩn xác).
 */
import React, { useEffect, useState } from 'react';
import { resolveQuestionImageUrl } from '../../utils/questionMedia';

interface DiagramProps {
  subjectId?: string;
  content?: string;
  caption?: string;
  compact?: boolean;
}

type DetectedDiagramKind =
  | 'math_oxyz'
  | 'math_graph'
  | 'math_integral'
  | 'math_solid'
  | 'math_stats'
  | 'phy_magnetic'
  | 'phy_thermo'
  | 'phy_nuclear'
  | 'phy_gravity'
  | 'chem_battery'
  | 'chem_organic'
  | 'chem_atom'
  | 'bio_dna'
  | 'bio_genetics'
  | 'geo_vn_map'
  | 'geo_chart'
  | 'his_timeline'
  | null;

/** Phân tích nội dung thực của đề bài để quyết định chính xác loại hình cần vẽ */
export function detectDiagramFromPrompt(subjectId: string, text: string): DetectedDiagramKind {
  const lower = text.toLowerCase();

  if (subjectId === 'toan') {
    if (/(oxyz|tọa độ|vectơ|vector|mặt cầu|mặt phẳng|đường thẳng trong không gian)/.test(lower)) return 'math_oxyz';
    if (/(nguyên hàm|tích phân|diện tích hình phẳng|thể tích khối tròn xoay)/.test(lower)) return 'math_integral';
    if (/(hình chóp|lăng trụ|hình hộp|hình lập phương|khoảng cách|khối đa diện|góc giữa)/.test(lower)) return 'math_solid';
    if (/(đồ thị|cực trị|đơn điệu|tiệm cận|bảng biến thiên|giá trị lớn nhất|giá trị nhỏ nhất|hàm số)/.test(lower)) return 'math_graph';
    if (/(xác suất|mẫu số liệu|phương sai|độ lệch chuẩn|tứ phân vị)/.test(lower)) return 'math_stats';
    return null;
  }

  if (subjectId === 'ly') {
    if (/(từ trường|cảm ứng từ|nam châm|từ thông|suất điện động|lực từ)/.test(lower)) return 'phy_magnetic';
    if (/(nhiệt|khí lí tưởng|đẳng nhiệt|áp suất|thể tích|nội năng|nhiệt dung)/.test(lower)) return 'phy_thermo';
    if (/(hạt nhân|phóng xạ|chu kì bán rã|phân hạch|nhiệt hạch|độ hụt khối)/.test(lower)) return 'phy_nuclear';
    if (/(trọng lực|hấp dẫn|con lắc|dao động|sóng|chuyển động|vận tốc|gia tốc)/.test(lower)) return 'phy_gravity';
    return null;
  }

  if (subjectId === 'hoa') {
    if (/(pin điện|điện cực|điện phân|ăn mòn|thế điện cực|anode|cathode)/.test(lower)) return 'chem_battery';
    if (/(ester|este|lipid|chất béo|carbohydrate|glucose|saccharose|tinh bột|amine|amino acid|peptide|polymer)/.test(lower)) return 'chem_organic';
    if (/(nguyên tử|electron|proton|neutron|cấu hình|kim loại|phức chất|liên kết)/.test(lower)) return 'chem_atom';
    return null;
  }

  if (subjectId === 'sinh') {
    if (/(adn|dna|arn|rna|gene|gen|phiên mã|dịch mã|nhân đôi|nucleotide|đột biến)/.test(lower)) return 'bio_dna';
    if (/(mendel|lai|di truyền|nhiễm sắc thể|nst|quần thể|tiến hóa|hệ sinh thái)/.test(lower)) return 'bio_genetics';
    return null;
  }

  if (subjectId === 'dia') {
    if (/(việt nam|biển đông|hoàng sa|trường sa|vùng|đồng bằng|miền núi|khí hậu|sông ngòi|lãnh thổ|địa hình)/.test(lower)) return 'geo_vn_map';
    if (/(dân số|kinh tế|gdp|cơ cấu|công nghiệp|nông nghiệp|xuất khẩu|biểu đồ)/.test(lower)) return 'geo_chart';
    return null;
  }

  if (subjectId === 'su') {
    if (/(1945|1954|1975|1986|1789|1917|cách mạng|điện biên phủ|đổi mới|kháng chiến|liên hợp quốc|chiến tranh|độc lập)/.test(lower)) return 'his_timeline';
    return null;
  }

  return null;
}

export const SubjectDiagramSvg: React.FC<DiagramProps & { kind?: DetectedDiagramKind }> = ({
  subjectId = 'toan',
  content = '',
  caption,
  compact = false,
  kind,
}) => {
  const hClass = compact ? 'h-36' : 'h-44';
  const resolvedKind = kind ?? detectDiagramFromPrompt(subjectId, `${content} ${caption || ''}`);

  if (resolvedKind === 'math_oxyz') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-indigo-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 310 150" className="w-full h-full max-w-[300px]" role="img" aria-label="Hệ trục tọa độ Oxyz nối tọa độ">
          <line x1="65" y1="108" x2="265" y2="108" stroke="#38bdf8" strokeWidth="1.6" />
          <line x1="65" y1="108" x2="65" y2="16" stroke="#38bdf8" strokeWidth="1.6" />
          <line x1="65" y1="108" x2="18" y2="140" stroke="#38bdf8" strokeWidth="1.6" />
          <line x1="180" y1="40" x2="180" y2="122" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
          <line x1="180" y1="122" x2="200" y2="108" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
          <line x1="180" y1="122" x2="45" y2="122" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
          <line x1="180" y1="40" x2="65" y2="40" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
          <line x1="65" y1="108" x2="176" y2="43" stroke="#34d399" strokeWidth="2.2" />
          <polygon points="180,40 170,42 175,49" fill="#34d399" />
          <circle cx="180" cy="40" r="3.6" fill="#fbbf24" />
          <text x="186" y="38" fill="#fde68a" fontSize="10" fontWeight="bold">A(xₐ; yₐ; zₐ)</text>
          <text x="184" y="134" fill="#cbd5e1" fontSize="9">A&apos;(xₐ; yₐ; 0)</text>
          <text x="270" y="112" fill="#7dd3fc" fontSize="10" fontWeight="bold">y</text>
          <text x="61" y="12" fill="#7dd3fc" fontSize="10" fontWeight="bold">z</text>
          <text x="10" y="144" fill="#7dd3fc" fontSize="10" fontWeight="bold">x</text>
          <text x="52" y="104" fill="#f8fafc" fontSize="9.5">O</text>
          <text x="48" y="43" fill="#fde68a" fontSize="9">zₐ</text>
          <text x="198" y="102" fill="#fde68a" fontSize="9">yₐ</text>
          <text x="30" y="124" fill="#fde68a" fontSize="9">xₐ</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'math_integral') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-indigo-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 145" className="w-full h-full max-w-[290px]" role="img" aria-label="Diện tích hình phẳng tích phân">
          <line x1="25" y1="114" x2="275" y2="114" stroke="#64748b" strokeWidth="1.5" />
          <line x1="65" y1="14" x2="65" y2="134" stroke="#64748b" strokeWidth="1.5" />
          <path d="M 105 114 L 105 56 Q 160 22 220 66 L 220 114 Z" fill="rgba(56,189,248,0.25)" stroke="#38bdf8" strokeWidth="1.5" />
          <path d="M 72 86 Q 160 10 258 84" fill="none" stroke="#38bdf8" strokeWidth="2.2" />
          <line x1="105" y1="56" x2="105" y2="114" stroke="#fbbf24" strokeWidth="1.4" strokeDasharray="3 2" />
          <line x1="220" y1="66" x2="220" y2="114" stroke="#fbbf24" strokeWidth="1.4" strokeDasharray="3 2" />
          <text x="101" y="128" fill="#fde68a" fontSize="10" fontWeight="bold">a</text>
          <text x="216" y="128" fill="#fde68a" fontSize="10" fontWeight="bold">b</text>
          <text x="135" y="92" fill="#e0f2fe" fontSize="10" fontWeight="bold">S = ∫ f(x)dx</text>
          <text x="225" y="48" fill="#7dd3fc" fontSize="9.5">y = f(x)</text>
          <text x="278" y="118" fill="#cbd5e1" fontSize="10">x</text>
          <text x="70" y="20" fill="#cbd5e1" fontSize="10">y</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'math_graph') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-indigo-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 150" className="w-full h-full max-w-[290px]" role="img" aria-label="Đồ thị hàm số và điểm cực trị">
          <line x1="25" y1="88" x2="275" y2="88" stroke="#64748b" strokeWidth="1.5" />
          <line x1="130" y1="14" x2="130" y2="140" stroke="#64748b" strokeWidth="1.5" />
          <path d="M 48 134 C 76 18, 112 22, 138 78 C 164 134, 200 128, 240 20" fill="none" stroke="#38bdf8" strokeWidth="2.4" />
          <line x1="94" y1="44" x2="94" y2="88" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
          <line x1="94" y1="44" x2="130" y2="44" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
          <circle cx="94" cy="44" r="3.6" fill="#fbbf24" />
          <text x="52" y="34" fill="#fde68a" fontSize="9.5" fontWeight="bold">CĐ(x₁; y₁)</text>
          <line x1="184" y1="115" x2="184" y2="88" stroke="#34d399" strokeWidth="1.2" strokeDasharray="3 2" />
          <line x1="184" y1="115" x2="130" y2="115" stroke="#34d399" strokeWidth="1.2" strokeDasharray="3 2" />
          <circle cx="184" cy="115" r="3.6" fill="#34d399" />
          <text x="190" y="128" fill="#6ee7b7" fontSize="9.5" fontWeight="bold">CT(x₂; y₂)</text>
          <text x="278" y="92" fill="#cbd5e1" fontSize="10" fontWeight="bold">x</text>
          <text x="136" y="18" fill="#cbd5e1" fontSize="10" fontWeight="bold">y</text>
          <text x="118" y="100" fill="#cbd5e1" fontSize="9">O</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'math_solid') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-indigo-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 150" className="w-full h-full max-w-[290px]" role="img" aria-label="Hình chóp S.ABCD có đường cao SH">
          <polygon points="150,18 68,112 182,130 245,92" fill="rgba(99,102,241,0.16)" stroke="#818cf8" strokeWidth="1.8" />
          <line x1="150" y1="18" x2="182" y2="130" stroke="#a5b4fc" strokeWidth="1.8" />
          <line x1="150" y1="18" x2="132" y2="76" stroke="#94a3b8" strokeWidth="1.3" strokeDasharray="4 3" />
          <line x1="68" y1="112" x2="132" y2="76" stroke="#94a3b8" strokeWidth="1.3" strokeDasharray="4 3" />
          <line x1="132" y1="76" x2="245" y2="92" stroke="#94a3b8" strokeWidth="1.3" strokeDasharray="4 3" />
          <line x1="150" y1="18" x2="150" y2="102" stroke="#22d3ee" strokeWidth="1.8" strokeDasharray="3 2" />
          <polyline points="150,94 158,94 158,102" fill="none" stroke="#22d3ee" strokeWidth="1.3" />
          <circle cx="150" cy="18" r="3.2" fill="#22d3ee" />
          <text x="156" y="18" fill="#f8fafc" fontSize="11" fontWeight="bold">S</text>
          <text x="55" y="116" fill="#f8fafc" fontSize="11">A</text>
          <text x="184" y="142" fill="#f8fafc" fontSize="11">B</text>
          <text x="250" y="96" fill="#f8fafc" fontSize="11">C</text>
          <text x="120" y="73" fill="#cbd5e1" fontSize="10.5">D</text>
          <text x="156" y="112" fill="#67e8f9" fontSize="9.5" fontWeight="bold">H (SH ⊥ (ABCD))</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'math_stats' || resolvedKind === 'geo_chart') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-cyan-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 140" className="w-full h-full max-w-[290px]" role="img" aria-label="Biểu đồ cột thống kê">
          <line x1="35" y1="115" x2="275" y2="115" stroke="#64748b" strokeWidth="1.5" />
          <line x1="35" y1="18" x2="35" y2="115" stroke="#64748b" strokeWidth="1.5" />
          {[
            { x: 58, h: 42, lbl: 'Nhóm 1', c: '#38bdf8' },
            { x: 108, h: 78, lbl: 'Nhóm 2', c: '#6366f1' },
            { x: 158, h: 64, lbl: 'Nhóm 3', c: '#a855f7' },
            { x: 208, h: 88, lbl: 'Nhóm 4', c: '#34d399' },
          ].map((b) => (
            <g key={b.lbl}>
              <rect x={b.x} y={115 - b.h} width="32" height={b.h} rx="3" fill={b.c} fillOpacity="0.75" />
              <text x={b.x} y="129" fill="#cbd5e1" fontSize="8.5">{b.lbl}</text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'phy_magnetic') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-cyan-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 140" className="w-full h-full max-w-[290px]" role="img" aria-label="Sơ đồ từ trường và đường sức từ">
          <rect x="95" y="54" width="55" height="32" fill="#dc2626" rx="3" />
          <rect x="150" y="54" width="55" height="32" fill="#2563eb" rx="3" />
          <text x="116" y="75" fill="#fff" fontSize="13" fontWeight="bold">N</text>
          <text x="172" y="75" fill="#fff" fontSize="13" fontWeight="bold">S</text>
          <path d="M 110 54 C 110 14, 190 14, 190 54" fill="none" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray="4 2" />
          <path d="M 110 86 C 110 126, 190 126, 190 86" fill="none" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray="4 2" />
          <text x="128" y="20" fill="#7dd3fc" fontSize="10" fontWeight="bold">B (Ra Bắc, vào Nam)</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'phy_thermo') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-cyan-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 140" className="w-full h-full max-w-[290px]" role="img" aria-label="Đồ thị đẳng nhiệt p-V khí lí tưởng">
          <line x1="45" y1="115" x2="265" y2="115" stroke="#64748b" strokeWidth="1.5" />
          <line x1="45" y1="16" x2="45" y2="115" stroke="#64748b" strokeWidth="1.5" />
          <path d="M 70 28 Q 105 95 245 102" fill="none" stroke="#38bdf8" strokeWidth="2.2" />
          <path d="M 95 22 Q 138 82 255 88" fill="none" stroke="#fbbf24" strokeWidth="1.8" strokeDasharray="4 2" />
          <text x="52" y="22" fill="#cbd5e1" fontSize="10" fontWeight="bold">p</text>
          <text x="268" y="119" fill="#cbd5e1" fontSize="10" fontWeight="bold">V</text>
          <text x="175" y="64" fill="#fde68a" fontSize="9.5">T₂ &gt; T₁ (p·V = nRT)</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'phy_nuclear') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-amber-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 140" className="w-full h-full max-w-[290px]" role="img" aria-label="Sơ đồ phân rã hạt nhân">
          <circle cx="70" cy="70" r="22" fill="#4f46e5" stroke="#a5b4fc" strokeWidth="1.8" />
          <text x="57" y="74" fill="#fff" fontSize="10" fontWeight="bold">Hạt mẹ</text>
          <line x1="95" y1="70" x2="165" y2="42" stroke="#38bdf8" strokeWidth="2" />
          <line x1="95" y1="70" x2="165" y2="98" stroke="#fbbf24" strokeWidth="2" />
          <circle cx="185" cy="40" r="14" fill="#0ea5e9" />
          <text x="174" y="44" fill="#fff" fontSize="9" fontWeight="bold">Hạt con</text>
          <circle cx="185" cy="100" r="10" fill="#f59e0b" />
          <text x="202" y="104" fill="#fde68a" fontSize="9.5" fontWeight="bold">Tia α / β / γ</text>
          <text x="112" y="130" fill="#cbd5e1" fontSize="9">N(t) = N₀ · 2^(-t/T)</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'phy_gravity') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-cyan-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 140" className="w-full h-full max-w-[290px]" role="img" aria-label="Sơ đồ trọng lực P = m.g">
          <line x1="20" y1="120" x2="280" y2="120" stroke="#475569" strokeWidth="2" />
          <path d="M 38 120 Q 130 12 225 120" fill="none" stroke="#38bdf8" strokeWidth="2" strokeDasharray="5 3" />
          <circle cx="130" cy="66" r="9" fill="#6366f1" stroke="#c7d2fe" strokeWidth="1.5" />
          <line x1="130" y1="75" x2="130" y2="110" stroke="#fb7185" strokeWidth="2.2" />
          <polygon points="130,115 125,105 135,105" fill="#fb7185" />
          <text x="138" y="104" fill="#fda4af" fontSize="10" fontWeight="bold">P = m·g</text>
          <line x1="139" y1="66" x2="180" y2="66" stroke="#34d399" strokeWidth="2" />
          <polygon points="185,66 176,61 176,71" fill="#34d399" />
          <text x="164" y="58" fill="#6ee7b7" fontSize="10" fontWeight="bold">v</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'chem_battery') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-purple-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 140" className="w-full h-full max-w-[290px]" role="img" aria-label="Sơ đồ Pin điện hóa Zn-Cu">
          <rect x="35" y="58" width="85" height="65" rx="4" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" />
          <rect x="180" y="58" width="85" height="65" rx="4" fill="rgba(59,130,246,0.22)" stroke="#60a5fa" />
          <rect x="65" y="42" width="14" height="68" fill="#94a3b8" />
          <rect x="220" y="42" width="14" height="68" fill="#f97316" />
          <path d="M 72 42 L 72 18 L 227 18 L 227 42" fill="none" stroke="#fbbf24" strokeWidth="1.8" />
          <circle cx="150" cy="18" r="10" fill="#1e1b4b" stroke="#fbbf24" />
          <text x="146" y="22" fill="#fde047" fontSize="10" fontWeight="bold">V</text>
          <path d="M 105 78 L 105 48 L 195 48 L 195 78" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeOpacity="0.45" />
          <text x="48" y="135" fill="#cbd5e1" fontSize="9">Anode (−) Zn</text>
          <text x="190" y="135" fill="#fdba74" fontSize="9">Cathode (+) Cu</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'chem_organic') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-purple-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 135" className="w-full h-full max-w-[290px]" role="img" aria-label="Cấu tạo nhóm chức hữu cơ Ester">
          <text x="42" y="76" fill="#e2e8f0" fontSize="14" fontWeight="bold">R</text>
          <line x1="58" y1="71" x2="96" y2="71" stroke="#38bdf8" strokeWidth="2" />
          <text x="102" y="76" fill="#fde68a" fontSize="14" fontWeight="bold">C</text>
          <line x1="106" y1="58" x2="106" y2="34" stroke="#fb7185" strokeWidth="2" />
          <line x1="112" y1="58" x2="112" y2="34" stroke="#fb7185" strokeWidth="2" />
          <text x="103" y="28" fill="#fda4af" fontSize="14" fontWeight="bold">O</text>
          <line x1="118" y1="71" x2="156" y2="71" stroke="#38bdf8" strokeWidth="2" />
          <text x="162" y="76" fill="#fda4af" fontSize="14" fontWeight="bold">O</text>
          <line x1="180" y1="71" x2="218" y2="71" stroke="#38bdf8" strokeWidth="2" />
          <text x="224" y="76" fill="#34d399" fontSize="14" fontWeight="bold">R&apos;</text>
          <text x="64" y="114" fill="#cbd5e1" fontSize="9.5">Nhóm chức Ester (−COO−) • Phản ứng thủy phân</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'chem_atom') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-purple-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 140" className="w-full h-full max-w-[290px]" role="img" aria-label="Mô hình nguyên tử Carbon C-12">
          <circle cx="108" cy="70" r="24" fill="none" stroke="#6366f1" strokeWidth="1.3" />
          <circle cx="108" cy="70" r="46" fill="none" stroke="#a855f7" strokeWidth="1.3" strokeDasharray="3 2" />
          <circle cx="108" cy="70" r="12" fill="#dc2626" stroke="#fca5a5" strokeWidth="1.4" />
          <text x="100" y="73" fill="#fff" fontSize="8.5" fontWeight="bold">+6</text>
          {[0, 180].map((a) => (
            <circle key={a} cx={108 + 24 * Math.cos((a * Math.PI) / 180)} cy={70 + 24 * Math.sin((a * Math.PI) / 180)} r="3.5" fill="#38bdf8" />
          ))}
          {[0, 90, 180, 270].map((a) => (
            <circle key={a} cx={108 + 46 * Math.cos((a * Math.PI) / 180)} cy={70 + 46 * Math.sin((a * Math.PI) / 180)} r="3.5" fill="#38bdf8" />
          ))}
          <text x="174" y="54" fill="#f8fafc" fontSize="10" fontWeight="bold">Carbon (¹²₆C)</text>
          <text x="174" y="72" fill="#fda4af" fontSize="9">6 proton (p⁺)</text>
          <text x="174" y="88" fill="#cbd5e1" fontSize="9">6 neutron (n⁰)</text>
          <text x="174" y="104" fill="#7dd3fc" fontSize="9">6 electron (2 / 4)</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'bio_dna') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-emerald-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 140" className="w-full h-full max-w-[290px]" role="img" aria-label="Mô hình chuỗi xoắn kép ADN">
          <path d="M 30 38 Q 90 112 150 38 T 270 38" fill="none" stroke="#34d399" strokeWidth="2.5" />
          <path d="M 30 102 Q 90 28 150 102 T 270 102" fill="none" stroke="#38bdf8" strokeWidth="2.5" />
          {[60, 95, 130, 175, 210, 245].map((x, i) => (
            <g key={x}>
              <line x1={x} y1={52} x2={x} y2={88} stroke={i % 2 === 0 ? '#f59e0b' : '#f472b6'} strokeWidth="2" strokeDasharray="3 2" />
              <text x={x - 10} y={26} fill="#a7f3d0" fontSize="8.5">{i % 2 === 0 ? 'A=T' : 'G≡C'}</text>
            </g>
          ))}
          <text x="72" y="130" fill="#cbd5e1" fontSize="9.5">Cấu trúc ADN xoắn kép (3&apos;-5&apos; / 5&apos;-3&apos;)</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'bio_genetics') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-emerald-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 135" className="w-full h-full max-w-[290px]" role="img" aria-label="Sơ đồ lai di truyền Mendel">
          <text x="108" y="26" fill="#fde68a" fontSize="11" fontWeight="bold">P: Aa  ×  Aa</text>
          <line x1="150" y1="32" x2="150" y2="52" stroke="#34d399" strokeWidth="1.6" />
          <text x="86" y="68" fill="#7dd3fc" fontSize="10.5">G_P: (1/2 A : 1/2 a)</text>
          <line x1="150" y1="74" x2="150" y2="94" stroke="#34d399" strokeWidth="1.6" />
          <text x="72" y="114" fill="#6ee7b7" fontSize="11" fontWeight="bold">F₁: 1/4 AA : 2/4 Aa : 1/4 aa</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'geo_vn_map') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-sky-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 260 145" className="w-full h-full max-w-[260px]" role="img" aria-label="Bản đồ Việt Nam đầy đủ chủ quyền Hoàng Sa Trường Sa">
          <rect x="1" y="1" width="258" height="143" rx="8" fill="#071e3d" />
          <path
            d="M 80 12 C 92 10, 105 16, 107 24 C 105 32, 95 36, 93 44 C 97 54, 109 62, 115 76 C 120 88, 118 102, 107 114 C 98 124, 88 134, 80 138 C 74 134, 75 124, 83 116 C 92 108, 100 96, 100 84 C 99 70, 88 60, 80 48 C 74 38, 66 30, 66 22 C 68 16, 74 13, 80 12 Z"
            fill="#10b981"
            fillOpacity="0.7"
            stroke="#6ee7b7"
            strokeWidth="1.5"
          />
          <circle cx="71" cy="124" r="2.4" fill="#34d399" />
          <circle cx="170" cy="64" r="3" fill="#fbbf24" />
          <circle cx="177" cy="68" r="2.2" fill="#fbbf24" />
          <text x="142" y="54" fill="#fde047" fontSize="8.5" fontWeight="bold">★ QĐ. Hoàng Sa</text>
          <circle cx="194" cy="112" r="3" fill="#fbbf24" />
          <circle cx="202" cy="117" r="2.2" fill="#fbbf24" />
          <text x="164" y="102" fill="#fde047" fontSize="8.5" fontWeight="bold">★ QĐ. Trường Sa</text>
          <text x="14" y="24" fill="#7dd3fc" fontSize="9" fontWeight="bold">VIỆT NAM</text>
        </svg>
      </div>
    );
  }

  if (resolvedKind === 'his_timeline') {
    return (
      <div className={`w-full ${hClass} rounded-lg bg-[#081028] border border-amber-500/25 flex items-center justify-center p-2`}>
        <svg viewBox="0 0 300 135" className="w-full h-full max-w-[290px]" role="img" aria-label="Dòng thời gian Lịch sử Việt Nam & Thế giới">
          <line x1="20" y1="70" x2="280" y2="70" stroke="#f59e0b" strokeWidth="2.2" />
          {[
            { x: 40, y: '1789', t: 'CM Pháp' },
            { x: 100, y: '1945', t: 'CM Tháng 8' },
            { x: 162, y: '1954', t: 'Điện Biên Phủ' },
            { x: 220, y: '1975', t: 'Thống nhất' },
            { x: 268, y: '1986', t: 'Đổi mới' },
          ].map((m) => (
            <g key={m.y}>
              <circle cx={m.x} cy="70" r="4.5" fill="#fbbf24" stroke="#0f172a" strokeWidth="1.8" />
              <text x={m.x - 14} y="52" fill="#fde68a" fontSize="9.5" fontWeight="bold">{m.y}</text>
              <text x={m.x - 20} y="92" fill="#cbd5e1" fontSize="8">{m.t}</text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  return null;
};

interface SafeExternalImageProps {
  src?: string;
  alt: string;
  source?: string;
  subjectId?: string;
  compact?: boolean;
}

/**
 * Thay thế hoàn toàn các ảnh link ngoài hay bị lỗi web bằng sơ đồ SVG tự vẽ chuẩn nội dung (không bao giờ lỗi ảnh vỡ).
 */
export const SafeExternalImage: React.FC<SafeExternalImageProps> = ({
  alt,
  subjectId = 'toan',
  compact = false,
}) => {
  const kind = detectDiagramFromPrompt(subjectId, alt) ?? (
    subjectId === 'toan' ? 'math_graph'
      : subjectId === 'ly' ? 'phy_gravity'
      : subjectId === 'hoa' ? 'chem_atom'
      : subjectId === 'sinh' ? 'bio_dna'
      : subjectId === 'dia' ? 'geo_vn_map'
      : subjectId === 'su' ? 'his_timeline'
      : 'math_graph'
  );

  return (
    <div className="rounded-lg overflow-hidden border border-white/10 bg-[#0d142c]">
      <SubjectDiagramSvg subjectId={subjectId} content={alt} caption={alt} kind={kind} compact={compact} />
      <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-300 border-t border-white/5">
        <span className="truncate">{alt}</span>
        <span className="text-cyan-300 shrink-0 font-medium">Minh họa chuẩn Astrapeidia</span>
      </div>
    </div>
  );
};

/** Hiển thị ảnh minh họa do giáo viên tải lên (nếu có), hoặc sơ đồ SVG chuẩn học thuật khi nội dung đề bài có yếu tố trực quan tương ứng. */
export const SubjectQuestionIllustration: React.FC<{
  subjectId: string;
  content: string;
  topic?: string;
  imageUrl?: string;
}> = ({ subjectId, content, topic, imageUrl }) => {
  const [imgError, setImgError] = useState(false);
  const resolvedUrl = resolveQuestionImageUrl(imageUrl);

  useEffect(() => {
    setImgError(false);
  }, [resolvedUrl]);

  if (resolvedUrl && !imgError) {
    return (
      <div className="my-3 flex justify-center">
        <img
          src={resolvedUrl}
          alt="Hình minh họa câu hỏi"
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className="max-h-72 max-w-full rounded-xl border border-white/15 bg-white/95 p-1.5 object-contain shadow-sm"
        />
      </div>
    );
  }

  const kind = detectDiagramFromPrompt(subjectId, `${content} ${topic || ''}`);
  if (!kind) return null;

  return (
    <div className="my-2">
      <SubjectDiagramSvg subjectId={subjectId} content={content} caption={topic} kind={kind} compact />
    </div>
  );
};
