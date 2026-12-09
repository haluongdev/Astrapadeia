/**
 * SubjectVisualShowcase.tsx — Bộ mô hình 3D tương tác xoay 360° nhiều lớp, màu sắc tinh tế theo từng môn.
 * - Tất cả mô hình đều hỗ trợ kéo chuột/touch xoay 360° mượt mà + nút đặt lại góc nhìn.
 * - Gọn gàng cố định chiều cao, overflow-hidden, không chèn lấn khối khác.
 */
import React, { useRef, useState } from 'react';
import { Sparkles, Globe, Atom, Dna, Box, History, Feather, Orbit, RotateCcw, Move3d } from 'lucide-react';

interface SubjectVisualShowcaseProps {
  subjectId: string;
  subjectName?: string;
}

const LITERARY_MASTERS = [
  { name: 'Nguyễn Du', years: '1765 – 1820', title: 'Đại thi hào dân tộc', work: 'Truyện Kiều', quote: '"Chữ tâm kia mới bằng ba chữ tài"' },
  { name: 'Nguyễn Trãi', years: '1380 – 1442', title: 'Danh nhân văn hóa thế giới', work: 'Bình Ngô đại cáo', quote: '"Đem đại nghĩa để thắng hung tàn"' },
  { name: 'Hồ Xuân Hương', years: '1772 – 1822', title: 'Bà chúa thơ Nôm', work: 'Bánh trôi nước', quote: '"Mà em vẫn giữ tấm lòng son"' },
  { name: 'Nam Cao', years: '1915 – 1951', title: 'Nhà văn hiện thực xuất sắc', work: 'Chí Phèo, Lão Hạc', quote: '"Nghệ thuật không cần là ánh trăng lừa dối"' },
];

const HISTORY_MILESTONES = [
  { year: '1789', title: 'Cách mạng Tư sản Pháp', region: 'Cách mạng lớn Thế giới' },
  { year: '1917', title: 'Cách mạng Tháng Mười Nga', region: 'Cách mạng lớn Thế giới' },
  { year: '1945', title: 'Cách mạng Tháng Tám thành công (2/9/1945)', region: 'Mốc trọng đại Việt Nam' },
  { year: '1954', title: 'Chiến thắng lịch sử Điện Biên Phủ', region: 'Mốc trọng đại Việt Nam' },
  { year: '1975', title: 'Đại thắng Mùa Xuân, thống nhất đất nước', region: 'Mốc trọng đại Việt Nam' },
  { year: '1986', title: 'Đại hội VI mở đầu công cuộc Đổi mới', region: 'Mốc trọng đại Việt Nam' },
];

interface ElementSpec {
  symbol: string;
  name: string;
  z: number;
  n: number;
  a: number;
  shells: number[];
  config: string;
}

const CHEM_ELEMENTS: ElementSpec[] = [
  { symbol: 'C', name: 'Carbon', z: 6, n: 6, a: 12, shells: [2, 4], config: '1s² 2s² 2p²' },
  { symbol: 'O', name: 'Oxygen', z: 8, n: 8, a: 16, shells: [2, 6], config: '1s² 2s² 2p⁴' },
  { symbol: 'Na', name: 'Sodium', z: 11, n: 12, a: 23, shells: [2, 8, 1], config: '1s² 2s² 2p⁶ 3s¹' },
];

export const SubjectVisualShowcase: React.FC<SubjectVisualShowcaseProps> = ({
  subjectId,
  subjectName,
}) => {
  const [activeAuthorIdx, setActiveAuthorIdx] = useState(0);
  const [activeMilestoneIdx, setActiveMilestoneIdx] = useState(2);
  const [activeElementIdx, setActiveElementIdx] = useState(0);

  // Góc xoay 360° 3D dùng chung cho tất cả mô hình trong khung trực quan
  const [rot, setRot] = useState({ x: -16, y: 24 });
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; rx: number; ry: number }>({
    active: false,
    sx: 0,
    sy: 0,
    rx: -16,
    ry: 24,
  });

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, rx: rot.x, ry: rot.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.sx;
    const dy = e.clientY - dragRef.current.sy;
    setRot({
      x: Math.max(-75, Math.min(75, dragRef.current.rx - dy * 0.55)),
      y: dragRef.current.ry + dx * 0.85,
    });
  };
  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  const resetView = () => setRot({ x: -16, y: 24 });
  const elem = CHEM_ELEMENTS[activeElementIdx];
  const globeLon = (((106 - rot.y) % 360) + 360) % 360;

  return (
    <div className="rounded-xl cosmic-card border border-indigo-500/25 p-4 overflow-hidden">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        {/* Cột trái: Mô tả & điều khiển gọn */}
        <div className="md:col-span-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-[11px] font-bold text-cyan-300">
              <Sparkles className="w-3 h-3" />
              <span>Mô hình 3D xoay 360° • {subjectName || 'Lớp 12'}</span>
            </div>
            <button
              type="button"
              onClick={resetView}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-cyan-300"
              title="Đặt lại góc nhìn 3D"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Đặt lại</span>
            </button>
          </div>

          {subjectId === 'toan' && (
            <>
              <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                <Box className="w-4 h-4 text-indigo-400" />
                <span>Hình Học Không Gian 3D & Hệ Trục Oxyz</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Kéo chuột xoay 360° để quan sát khối đa diện nhiều lớp kính cùng hệ trục tọa độ trực chuẩn Oxyz nối rõ tọa độ điểm M(x₀; y₀; z₀).
              </p>
            </>
          )}

          {subjectId === 'ly' && (
            <>
              <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                <Orbit className="w-4 h-4 text-cyan-400" />
                <span>Trường Trọng Lực & Quỹ Đạo Hấp Dẫn 3D</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Kéo xoay 360° hệ quỹ đạo không gian minh họa trọng lực P = m·g và lực hấp dẫn F_hd = G·M·m / r² nhiều tầng trường lực.
              </p>
            </>
          )}

          {subjectId === 'hoa' && (
            <>
              <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                <Atom className="w-4 h-4 text-purple-400" />
                <span>Nguyên Tử 3D Điển Hình ({elem.name} — {elem.symbol})</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Z = {elem.z} ({elem.z} p⁺ đỏ, {elem.z} e⁻ xanh dương), {elem.n} n⁰ xám, số khối A = {elem.a}. Cấu hình: <strong className="text-cyan-300 font-mono">{elem.config}</strong>.
              </p>
              <div className="flex items-center gap-1.5">
                {CHEM_ELEMENTS.map((el, i) => (
                  <button
                    key={el.symbol}
                    type="button"
                    onClick={() => setActiveElementIdx(i)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                      activeElementIdx === i
                        ? 'bg-purple-600/35 border-purple-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {el.a}/{el.z} {el.symbol}
                  </button>
                ))}
              </div>
            </>
          )}

          {subjectId === 'sinh' && (
            <>
              <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                <Dna className="w-4 h-4 text-emerald-400" />
                <span>Chuỗi Xoắn Kép ADN & Gene 3D</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Kéo xoay 360° cấu trúc xoắn kép nhiều lớp với hai mạch ngược chiều 3&apos;–5&apos; / 5&apos;–3&apos; và các cặp bazơ bổ sung A=T, G≡C.
              </p>
            </>
          )}

          {subjectId === 'dia' && (
            <>
              <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-sky-400" />
                <span>Quả Địa Cầu 3D Xoay 360° & Bản Đồ Việt Nam</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Kéo xoay quả địa cầu 3D (kinh tuyến <strong className="text-cyan-300">{Math.round(globeLon)}°Đ</strong>). Bản đồ Việt Nam thể hiện toàn vẹn lãnh thổ đất liền hình chữ S cùng hai quần đảo <strong className="text-amber-300">Hoàng Sa</strong> và <strong className="text-amber-300">Trường Sa</strong>.
              </p>
            </>
          )}

          {subjectId === 'su' && (
            <>
              <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                <History className="w-4 h-4 text-amber-400" />
                <span>Mốc Lịch Sử Việt Nam & Cách Mạng Lớn Thế Giới</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Chọn từng mốc lịch sử trọng đại của Việt Nam (1945, 1954, 1975, 1986) và các cuộc cách mạng lớn của thế giới (1789, 1917).
              </p>
            </>
          )}

          {subjectId === 'van' && (
            <>
              <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                <Feather className="w-4 h-4 text-rose-400" />
                <span>Các Đại Thi Hào & Danh Nhân Văn Học Việt Nam</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Gìn giữ tinh hoa văn chương dân tộc qua các tác gia kinh điển — chọn từng tác gia hoặc kéo xoay thẻ 3D.
              </p>
            </>
          )}

          {!['toan', 'ly', 'hoa', 'sinh', 'dia', 'su', 'van'].includes(subjectId) && (
            <>
              <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-cyan-400" />
                <span>Hội Nhập Toàn Cầu — Tiếng Anh THPT</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Kết nối tri thức toàn cầu qua chương trình Tiếng Anh lớp 12 với hệ thống bài giảng video, ngữ pháp, từ vựng và bài tập sát đề thi.
              </p>
            </>
          )}
        </div>

        {/* Cột phải: Sân khấu 3D xoay 360° nhiều lớp kính tinh tế */}
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="md:col-span-7 h-52 rounded-xl border border-indigo-400/25 relative overflow-hidden flex items-center justify-center p-3 select-none cursor-grab active:cursor-grabbing touch-none"
          style={{
            background:
              'radial-gradient(circle at 20% 20%, rgba(56,189,248,0.16), transparent 48%), radial-gradient(circle at 82% 80%, rgba(168,85,247,0.18), transparent 52%), linear-gradient(145deg, #070d22, #0d1636)',
            perspective: '760px',
          }}
        >
          {/* Nhãn tương tác 360° */}
          <div className="absolute top-2 right-2.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/65 border border-white/15 text-[10px] text-cyan-200 pointer-events-none">
            <Move3d className="w-3 h-3 text-cyan-400" />
            <span>Kéo xoay 360°</span>
          </div>

          {/* TOÁN: Khối lập phương đa lớp 3D + Hệ trục Oxyz */}
          {subjectId === 'toan' && (
            <div className="flex items-center justify-around w-full h-full gap-4">
              <div className="astr-cube-scene shrink-0">
                <div
                  className="astr-cube-interactive"
                  style={{ transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg)` }}
                >
                  <div className="astr-cube-face astr-front">ABCD</div>
                  <div className="astr-cube-face astr-back">A&apos;B&apos;C&apos;D&apos;</div>
                  <div className="astr-cube-face astr-right">BCC&apos;B&apos;</div>
                  <div className="astr-cube-face astr-left">ADD&apos;A&apos;</div>
                  <div className="astr-cube-face astr-top">Mặt trên</div>
                  <div className="astr-cube-face astr-bottom">Đáy O</div>
                </div>
              </div>
              <svg viewBox="0 0 210 138" className="w-52 h-36 hidden sm:block">
                <line x1="55" y1="95" x2="188" y2="95" stroke="#38bdf8" strokeWidth="1.6" />
                <line x1="55" y1="95" x2="55" y2="14" stroke="#38bdf8" strokeWidth="1.6" />
                <line x1="55" y1="95" x2="16" y2="124" stroke="#38bdf8" strokeWidth="1.6" />
                <line x1="138" y1="36" x2="138" y2="108" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
                <line x1="138" y1="108" x2="152" y2="95" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
                <line x1="138" y1="108" x2="38" y2="108" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
                <line x1="138" y1="36" x2="55" y2="36" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
                <line x1="55" y1="95" x2="135" y2="38" stroke="#34d399" strokeWidth="2.2" />
                <circle cx="138" cy="36" r="3.8" fill="#fbbf24" />
                <text x="144" y="34" fill="#fde68a" fontSize="9.5" fontWeight="bold">M(x₀; y₀; z₀)</text>
                <text x="191" y="99" fill="#7dd3fc" fontSize="10" fontWeight="bold">y</text>
                <text x="51" y="10" fill="#7dd3fc" fontSize="10" fontWeight="bold">z</text>
                <text x="8" y="128" fill="#7dd3fc" fontSize="10" fontWeight="bold">x</text>
                <text x="43" y="92" fill="#e2e8f0" fontSize="9">O</text>
              </svg>
            </div>
          )}

          {/* VẬT LÍ: Hệ quỹ đạo trường trọng lực 3D xoay 360° nhiều lớp */}
          {subjectId === 'ly' && (
            <div
              className="w-full h-full flex items-center justify-center"
              style={{
                transformStyle: 'preserve-3d',
                transform: `rotateX(${rot.x * 0.7}deg) rotateY(${rot.y * 0.7}deg)`,
                transition: 'transform 0.06s linear',
              }}
            >
              <svg viewBox="0 0 330 150" className="w-full h-full max-w-[330px]">
                <defs>
                  <radialGradient id="planetGrad3D" cx="32%" cy="30%">
                    <stop offset="0%" stopColor="#67e8f9" />
                    <stop offset="55%" stopColor="#2563eb" />
                    <stop offset="100%" stopColor="#1e1b4b" />
                  </radialGradient>
                </defs>
                <ellipse cx="165" cy="76" rx="126" ry="48" fill="none" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="1.4" strokeDasharray="5 4" />
                <ellipse cx="165" cy="76" rx="92" ry="34" fill="none" stroke="#a855f7" strokeOpacity="0.4" strokeWidth="1.2" />
                <circle cx="165" cy="76" r="25" fill="url(#planetGrad3D)" stroke="#bae6fd" strokeWidth="1.5" />
                <text x="159" y="80" fill="#fff" fontSize="10" fontWeight="bold">M</text>
                <g className="astr-orbit-spin" style={{ transformOrigin: '165px 76px' }}>
                  <circle cx="290" cy="76" r="7.5" fill="#fbbf24" stroke="#fef08a" strokeWidth="1.5" />
                  <line x1="281" y1="76" x2="220" y2="76" stroke="#fb7185" strokeWidth="2.2" />
                  <polygon points="214,76 224,71 224,81" fill="#fb7185" />
                  <text x="224" y="64" fill="#fda4af" fontSize="9.5" fontWeight="bold">F_hd</text>
                </g>
                <text x="14" y="140" fill="#cbd5e1" fontSize="9.5">P = m·g  |  F_hd = G·M·m / r²</text>
              </svg>
            </div>
          )}

          {/* HÓA HỌC: Nguyên tử 3D xoay 360° nhiều lớp hạt p+, n0, e- */}
          {subjectId === 'hoa' && (
            <div className="w-full h-full flex items-center justify-around gap-3">
              <div
                style={{
                  transformStyle: 'preserve-3d',
                  transform: `rotateX(${rot.x * 0.75}deg) rotateY(${rot.y * 0.75}deg)`,
                  transition: 'transform 0.06s linear',
                }}
              >
                <svg viewBox="0 0 180 155" className="w-44 h-40 shrink-0" role="img" aria-label={`Mô hình nguyên tử 3D ${elem.name}`}>
                  {elem.shells.map((eCount, sIdx) => {
                    const r = 30 + sIdx * 20;
                    return (
                      <g key={sIdx}>
                        <circle cx="90" cy="76" r={r} fill="none" stroke={sIdx % 2 === 0 ? '#38bdf8' : '#a855f7'} strokeOpacity="0.65" strokeWidth="1.3" strokeDasharray={sIdx === 0 ? 'none' : '3 2'} />
                        {Array.from({ length: eCount }).map((_, eIdx) => {
                          const angle = (2 * Math.PI * eIdx) / eCount - Math.PI / 2;
                          return (
                            <circle
                              key={eIdx}
                              cx={90 + r * Math.cos(angle)}
                              cy={76 + r * Math.sin(angle)}
                              r="3.8"
                              fill="#38bdf8"
                              stroke="#e0f2fe"
                              strokeWidth="1"
                            />
                          );
                        })}
                      </g>
                    );
                  })}
                  <circle cx="90" cy="76" r="16" fill="#1e1b4b" stroke="#fb7185" strokeWidth="1.4" />
                  {Array.from({ length: Math.min(12, elem.z + elem.n) }).map((_, i) => {
                    const ang = (i * 137.5 * Math.PI) / 180;
                    const rad = 3 + (i % 4) * 2.6;
                    return (
                      <circle
                        key={i}
                        cx={90 + rad * Math.cos(ang)}
                        cy={76 + rad * Math.sin(ang)}
                        r="3"
                        fill={i % 2 === 0 ? '#ef4444' : '#94a3b8'}
                      />
                    );
                  })}
                  <text x="80" y="79" fill="#ffffff" fontSize="8.5" fontWeight="bold">+{elem.z}</text>
                </svg>
              </div>

              <div className="space-y-1.5 text-[11px] text-slate-200 pr-2">
                <div className="font-bold text-white text-xs">
                  {elem.name} (<sup>{elem.a}</sup><sub>{elem.z}</sub>{elem.symbol})
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
                  <span>Proton (p⁺): <strong className="text-rose-300">{elem.z}</strong></span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-400 inline-block" />
                  <span>Neutron (n⁰): <strong className="text-slate-200">{elem.n}</strong></span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" />
                  <span>Electron (e⁻): <strong className="text-cyan-300">{elem.z}</strong> ({elem.shells.join('/')})</span>
                </div>
              </div>
            </div>
          )}

          {/* SINH HỌC: Chuỗi xoắn kép ADN 3D xoay 360° */}
          {subjectId === 'sinh' && (
            <div
              className="w-full h-full flex items-center justify-center gap-2.5 px-2"
              style={{
                transformStyle: 'preserve-3d',
                transform: `rotateX(${rot.x * 0.6}deg) rotateY(${rot.y * 0.6}deg)`,
                transition: 'transform 0.06s linear',
              }}
            >
              {['A=T', 'G≡C', 'T=A', 'C≡G', 'A=T', 'G≡C', 'T=A', 'C≡G'].map((pair, i) => (
                <div
                  key={i}
                  className="astr-dna-col flex flex-col items-center justify-between h-32"
                  style={{ animationDelay: `${i * 0.18}s` }}
                >
                  <span className="w-3.5 h-3.5 rounded-full bg-emerald-400 shadow shadow-emerald-400/60" />
                  <span className="w-0.5 flex-1 bg-gradient-to-b from-emerald-400 via-amber-300 to-cyan-400 my-0.5" />
                  <span className="text-[9px] font-mono font-bold text-amber-200">{pair}</span>
                  <span className="w-0.5 flex-1 bg-gradient-to-b from-amber-300 to-cyan-400 my-0.5" />
                  <span className="w-3.5 h-3.5 rounded-full bg-cyan-400 shadow shadow-cyan-400/60" />
                </div>
              ))}
            </div>
          )}

          {/* ĐỊA LÍ: Quả địa cầu 3D xoay 360° thực tế + Bản đồ Việt Nam chuẩn chủ quyền */}
          {subjectId === 'dia' && (
            <div className="flex items-center justify-around w-full h-full gap-3">
              <div
                className="relative w-32 h-32 rounded-full border border-sky-300/60 shadow-2xl shadow-sky-500/30 overflow-hidden shrink-0"
                style={{
                  background: 'radial-gradient(circle at 30% 28%, #7dd3fc 0%, #0284c7 42%, #0c1d4a 100%)',
                }}
              >
                <svg viewBox="0 0 120 120" className="w-full h-full">
                  <ellipse cx="60" cy="60" rx="58" ry="18" fill="none" stroke="#bae6fd" strokeOpacity="0.32" strokeWidth="0.9" />
                  <ellipse cx="60" cy="36" rx="48" ry="12" fill="none" stroke="#bae6fd" strokeOpacity="0.24" strokeWidth="0.8" />
                  <ellipse cx="60" cy="84" rx="48" ry="12" fill="none" stroke="#bae6fd" strokeOpacity="0.24" strokeWidth="0.8" />
                  {[-60, -30, 0, 30, 60].map((offset) => {
                    const rad = (((globeLon + offset) % 180) - 90) * (Math.PI / 180);
                    const rx = Math.max(4, Math.abs(Math.sin(rad)) * 56);
                    return (
                      <ellipse key={offset} cx="60" cy="60" rx={rx} ry="58" fill="none" stroke="#bae6fd" strokeOpacity="0.28" strokeWidth="0.8" />
                    );
                  })}
                  <g transform={`translate(${((106 - globeLon) * 0.45) % 90}, ${Math.max(-14, Math.min(14, rot.x * 0.25))})`}>
                    <path d="M 38 26 Q 58 18 76 34 Q 84 52 70 64 Q 52 60 44 46 Z" fill="#10b981" fillOpacity="0.78" />
                    <path d="M 74 72 Q 92 74 96 90 Q 82 98 72 88 Z" fill="#10b981" fillOpacity="0.65" />
                    <circle cx="66" cy="54" r="3.2" fill="#fde047" stroke="#ef4444" strokeWidth="1" />
                  </g>
                </svg>
              </div>

              <svg viewBox="0 0 250 155" className="h-40 w-64" role="img" aria-label="Bản đồ Việt Nam toàn vẹn chủ quyền Hoàng Sa và Trường Sa">
                <defs>
                  <linearGradient id="vnSeaGrad3" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#082f49" />
                    <stop offset="100%" stopColor="#0c1938" />
                  </linearGradient>
                  <linearGradient id="vnLandGrad3" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#34d399" />
                    <stop offset="55%" stopColor="#10b981" />
                    <stop offset="100%" stopColor="#059669" />
                  </linearGradient>
                </defs>
                <rect x="1" y="1" width="248" height="153" rx="10" fill="url(#vnSeaGrad3)" stroke="#38bdf8" strokeOpacity="0.35" />
                <path
                  d="M 76 12 C 88 10, 102 16, 104 24 C 102 32, 92 36, 90 44 C 94 54, 106 62, 112 76 C 117 88, 115 104, 104 116 C 95 126, 84 138, 76 142 C 70 138, 71 128, 79 120 C 88 112, 96 100, 96 86 C 95 72, 84 62, 76 50 C 70 40, 62 32, 62 22 C 64 16, 70 13, 76 12 Z"
                  fill="url(#vnLandGrad3)"
                  stroke="#a7f3d0"
                  strokeWidth="1.5"
                />
                <circle cx="84" cy="27" r="3.4" fill="#dc2626" stroke="#fde047" strokeWidth="1.1" />
                <text x="12" y="29" fill="#f8fafc" fontSize="8.5" fontWeight="bold">★ Hà Nội</text>
                <circle cx="96" cy="116" r="2.5" fill="#fde047" />
                <text x="12" y="114" fill="#e2e8f0" fontSize="7.5">TP.HCM</text>
                <circle cx="107" cy="34" r="1.8" fill="#6ee7b7" />
                <circle cx="67" cy="128" r="2.6" fill="#34d399" stroke="#a7f3d0" strokeWidth="0.7" />
                <text x="16" y="133" fill="#a7f3d0" fontSize="7.5">Phú Quốc</text>
                <circle cx="98" cy="136" r="2.1" fill="#34d399" />
                <text x="103" y="140" fill="#a7f3d0" fontSize="7">Côn Đảo</text>
                <g>
                  <circle cx="166" cy="66" r="14" fill="rgba(251,191,36,0.12)" stroke="#fbbf24" strokeOpacity="0.45" strokeDasharray="3 2" />
                  <circle cx="164" cy="64" r="2.8" fill="#fbbf24" />
                  <circle cx="172" cy="68" r="2.2" fill="#fbbf24" />
                  <circle cx="160" cy="71" r="2" fill="#fbbf24" />
                  <text x="137" y="48" fill="#fde047" fontSize="8.5" fontWeight="bold">★ QĐ. Hoàng Sa</text>
                  <text x="145" y="88" fill="#cbd5e1" fontSize="7">(TP. Đà Nẵng)</text>
                </g>
                <g>
                  <circle cx="192" cy="118" r="16" fill="rgba(251,191,36,0.12)" stroke="#fbbf24" strokeOpacity="0.45" strokeDasharray="3 2" />
                  <circle cx="190" cy="114" r="2.8" fill="#fbbf24" />
                  <circle cx="199" cy="120" r="2.3" fill="#fbbf24" />
                  <circle cx="184" cy="124" r="2.2" fill="#fbbf24" />
                  <text x="158" y="99" fill="#fde047" fontSize="8.5" fontWeight="bold">★ QĐ. Trường Sa</text>
                  <text x="164" y="142" fill="#cbd5e1" fontSize="7">(Tỉnh Khánh Hòa)</text>
                </g>
                <text x="14" y="14" fill="#7dd3fc" fontSize="8" fontWeight="bold">VIỆT NAM</text>
              </svg>
            </div>
          )}

          {/* LỊCH SỬ: Dòng thời gian 3D */}
          {subjectId === 'su' && (
            <div
              className="w-full h-full flex flex-col justify-between py-1"
              style={{
                transform: `rotateX(${rot.x * 0.22}deg) rotateY(${rot.y * 0.22}deg)`,
                transition: 'transform 0.08s linear',
              }}
            >
              <div className="flex items-center justify-between gap-1 overflow-x-auto pb-1 pr-20">
                {HISTORY_MILESTONES.map((m, idx) => (
                  <button
                    key={m.year}
                    type="button"
                    onClick={() => setActiveMilestoneIdx(idx)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition shrink-0 ${
                      activeMilestoneIdx === idx
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.year}
                  </button>
                ))}
              </div>
              <div className="p-3 rounded-lg bg-[#0d1530]/90 border border-amber-500/35 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-amber-300">Năm {HISTORY_MILESTONES[activeMilestoneIdx].year}</span>
                  <span className="text-cyan-300 font-semibold">{HISTORY_MILESTONES[activeMilestoneIdx].region}</span>
                </div>
                <div className="text-xs sm:text-sm font-bold text-white">
                  {HISTORY_MILESTONES[activeMilestoneIdx].title}
                </div>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-cyan-400 transition-all duration-300"
                  style={{ width: `${((activeMilestoneIdx + 1) / HISTORY_MILESTONES.length) * 100}%` }}
                />
              </div>
            </div>
          )}

          {/* NGỮ VĂN: Các Đại thi hào Việt Nam với thẻ 3D */}
          {subjectId === 'van' && (
            <div
              className="w-full h-full flex flex-col justify-between py-1"
              style={{
                transform: `rotateX(${rot.x * 0.22}deg) rotateY(${rot.y * 0.22}deg)`,
                transition: 'transform 0.08s linear',
              }}
            >
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pr-20">
                {LITERARY_MASTERS.map((a, idx) => (
                  <button
                    key={a.name}
                    type="button"
                    onClick={() => setActiveAuthorIdx(idx)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition shrink-0 ${
                      activeAuthorIdx === idx
                        ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {a.name}
                  </button>
                ))}
              </div>
              <div className="p-3 rounded-lg bg-[#0d1530]/90 border border-rose-500/30 flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-rose-500/30 to-amber-500/30 border border-rose-400/40 flex items-center justify-center text-base font-extrabold text-rose-200 shrink-0">
                  {LITERARY_MASTERS[activeAuthorIdx].name.split(' ').slice(-1)[0].charAt(0)}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-bold text-white truncate">
                    {LITERARY_MASTERS[activeAuthorIdx].name}{' '}
                    <span className="text-[11px] font-normal text-slate-400">({LITERARY_MASTERS[activeAuthorIdx].years})</span>
                  </div>
                  <div className="text-[11px] text-amber-300 font-semibold truncate">
                    {LITERARY_MASTERS[activeAuthorIdx].title} • {LITERARY_MASTERS[activeAuthorIdx].work}
                  </div>
                  <div className="text-[11px] text-slate-300 italic truncate">
                    {LITERARY_MASTERS[activeAuthorIdx].quote}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TIẾNG ANH: Hội nhập toàn cầu 3D xoay 360° */}
          {!['toan', 'ly', 'hoa', 'sinh', 'dia', 'su', 'van'].includes(subjectId) && (
            <div
              className="w-full h-full flex items-center justify-center"
              style={{
                transformStyle: 'preserve-3d',
                transform: `rotateX(${rot.x * 0.65}deg) rotateY(${rot.y * 0.65}deg)`,
                transition: 'transform 0.06s linear',
              }}
            >
              <svg viewBox="0 0 320 145" className="w-full h-full max-w-[320px]" role="img" aria-label="Hội nhập toàn cầu Tiếng Anh">
                <circle cx="160" cy="70" r="46" fill="rgba(56,189,248,0.14)" stroke="#38bdf8" strokeWidth="1.6" />
                <ellipse cx="160" cy="70" rx="46" ry="18" fill="none" stroke="#818cf8" strokeWidth="1.2" />
                <ellipse cx="160" cy="70" rx="18" ry="46" fill="none" stroke="#818cf8" strokeWidth="1.2" />
                <path d="M 42 96 Q 160 12 278 96" fill="none" stroke="#34d399" strokeWidth="1.5" strokeDasharray="4 3" />
                <circle cx="52" cy="90" r="4.2" fill="#fbbf24" />
                <circle cx="160" cy="24" r="4.2" fill="#38bdf8" />
                <circle cx="268" cy="90" r="4.2" fill="#34d399" />
                <text x="115" y="74" fill="#f8fafc" fontSize="11" fontWeight="bold">GLOBAL ENGLISH</text>
                <text x="88" y="136" fill="#cbd5e1" fontSize="9.5">Hội nhập tri thức & Ngôn ngữ quốc tế</text>
              </svg>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
