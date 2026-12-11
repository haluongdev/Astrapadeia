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
  { year: '5-6-1911', title: 'Nguyễn Tất Thành ra đi tìm đường cứu nước', region: 'Mở đầu hành trình cứu nước' },
  { year: '6-1919', title: 'Gửi bản yêu sách đến Hội nghị Véc-xai', region: 'Phong trào dân tộc dân chủ (1919–1930)' },
  { year: '1919', title: 'Chấn hưng nội hóa, bài trừ ngoại hóa (phong trào của giai cấp tư sản)', region: 'Phong trào tư sản dân tộc' },
  { year: '1920', title: 'Công hội đỏ', region: 'Phong trào công nhân' },
  { year: '7-1920', title: 'Đọc "Sơ thảo lần thứ nhất..." của V.I. Lê-nin', region: 'Bước ngoặt tư tưởng cứu nước' },
  { year: '12-1920', title: 'Nguyễn Ái Quốc gia nhập Quốc tế Cộng sản & sáng lập Đảng Cộng sản Pháp', region: 'Đại hội Tua (Pháp)' },
  { year: '1921', title: 'Hội Liên hiệp thuộc địa ở Pa-ri (cơ quan ngôn luận: báo "Người cùng khổ")', region: 'Hoạt động tại Pháp' },
  { year: '1921–1923', title: 'Báo "Nhân đạo", "Đời sống công nhân"...', region: 'Báo chí cách mạng tại Pháp' },
  { year: '1923', title: 'Chống độc quyền cảng Sài Gòn và xuất khẩu lúa gạo Nam Kì (giai cấp tư sản)', region: 'Phong trào tư sản Nam Kì' },
  { year: '1923–1924', title: 'Báo "Sự thật", "Tạp chí Thư tín Quốc tế"', region: 'Hoạt động tại Liên Xô' },
  { year: '11-11-1924', title: 'Nguyễn Ái Quốc đến Quảng Châu đào tạo cán bộ, xây dựng tổ chức và truyền bá lí luận cách mạng vào Việt Nam', region: 'Hoạt động tại Quảng Châu' },
  { year: '2-1925', title: 'Cộng sản đoàn', region: 'Tổ chức tiền thân' },
  { year: '6-1925', title: 'Hội Việt Nam Cách mạng Thanh niên', region: 'Chuẩn bị tổ chức & cán bộ' },
  { year: '21-6-1925', title: 'Báo "Thanh niên"', region: 'Báo chí cách mạng Việt Nam' },
  { year: '8-1925', title: 'Công nhân Ba Son đấu tranh → bước tiến mới của phong trào công nhân', region: 'Chuyển sang đấu tranh tự giác' },
  { year: '1925', title: '"Bản án chế độ thực dân Pháp"', region: 'Tác phẩm tố cáo thực dân' },
  { year: '1926–1927', title: 'Các cuộc bãi công của công nhân', region: 'Phong trào công nhân phát triển' },
  { year: '1927', title: '"Đường Kách mệnh"', region: 'Chuẩn bị về tư tưởng, chính trị' },
  { year: '25-12-1927', title: 'Việt Nam Quốc dân Đảng', region: 'Khuynh hướng dân chủ tư sản' },
  { year: 'Cuối 1928', title: 'Phong trào "Vô sản hóa"', region: 'Đưa lí luận vào phong trào công nhân' },
  { year: '2-1929', title: 'Ám sát trùm mộ phu Ba-danh (Hà Nội)', region: 'Hoạt động Việt Nam Quốc dân Đảng' },
  { year: '3-1929', title: 'Chi bộ Cộng sản đầu tiên ở Bắc Kì', region: 'Số 5D Hàm Long (Hà Nội)' },
  { year: '17-6-1929', title: 'Đông Dương Cộng sản Đảng', region: 'Tổ chức cộng sản đầu tiên' },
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
  const [activeMilestoneIdx, setActiveMilestoneIdx] = useState(0);
  const [activeElementIdx, setActiveElementIdx] = useState(0);

  // Góc xoay 360° 3D + 6 bậc tự do (6D: X, Y, Roll Z, Zoom chiều sâu, Parallax X/Y)
  const [rot, setRot] = useState({ x: -16, y: 24 });
  const [rollZ, setRollZ] = useState(0);
  const [zoom6D, setZoom6D] = useState(1);
  const [parallax, setParallax] = useState({ px: 0, py: 0 });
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
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 14;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 10;
    setParallax({ px: nx, py: ny });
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
  const onWheel6D = (e: React.WheelEvent) => {
    if (subjectId !== 'dia') return;
    e.preventDefault();
    setZoom6D(prev => Math.max(0.75, Math.min(1.45, Number((prev - e.deltaY * 0.001).toFixed(2)))));
  };

  const resetView = () => {
    setRot({ x: -16, y: 24 });
    setRollZ(0);
    setZoom6D(1);
    setParallax({ px: 0, py: 0 });
  };
  const elem = CHEM_ELEMENTS[activeElementIdx];
  const globeLon = (((106 - rot.y) % 360) + 360) % 360;

  if (!['toan', 'ly', 'hoa', 'sinh', 'dia', 'su', 'van', 'anh'].includes(subjectId)) {
    return null;
  }

  const isFlatVisual = subjectId === 'dia' || subjectId === 'anh' || subjectId === 'su';

  return (
    <div className="rounded-xl cosmic-card border border-indigo-500/25 p-4 overflow-hidden">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        {/* Cột trái: Mô tả & điều khiển gọn */}
        <div className="md:col-span-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-[11px] font-bold text-cyan-300">
              <Sparkles className="w-3 h-3" />
              <span>{isFlatVisual ? `Hình ảnh trực quan • ${subjectName || 'THPT'}` : `Mô hình 3D xoay 360° • ${subjectName || 'THPT'}`}</span>
            </div>
            {!isFlatVisual && (
              <button
                type="button"
                onClick={resetView}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-cyan-300"
                title="Đặt lại góc nhìn 3D"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Đặt lại</span>
              </button>
            )}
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
                <span>Quả Địa Cầu & Bản Đồ Việt Nam</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Minh họa trực quan Trái Đất cùng bản đồ Việt Nam toàn vẹn lãnh thổ đất liền hình chữ S và hai quần đảo <strong className="text-amber-300">Hoàng Sa</strong>, <strong className="text-amber-300">Trường Sa</strong>.
              </p>
            </>
          )}

          {subjectId === 'su' && (
            <>
              <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                <History className="w-4 h-4 text-amber-400" />
                <span>Hệ Thống Mốc Lịch Sử Việt Nam (1911 – 1929)</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Phong trào dân tộc dân chủ ở Việt Nam (1919–1930) với đầy đủ 23 mốc thời gian & từ khóa trọng tâm từ sự kiện 5-6-1911 đến 17-6-1929.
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
                Kết nối tri thức toàn cầu qua chương trình Tiếng Anh THPT với hệ thống bài giảng video, ngữ pháp, từ vựng và bài tập sát đề thi.
              </p>
            </>
          )}
        </div>

        {/* Cột phải: Sân khấu 3D xoay 360° (riêng Địa Lí & Tiếng Anh hiển thị ảnh phẳng trực quan) */}
        <div
          onPointerDown={isFlatVisual ? undefined : onPointerDown}
          onPointerMove={isFlatVisual ? undefined : onPointerMove}
          onPointerUp={isFlatVisual ? undefined : onPointerUp}
          onPointerCancel={isFlatVisual ? undefined : onPointerUp}
          className={`astr-3d-stage md:col-span-7 h-52 rounded-xl border border-indigo-400/25 relative overflow-hidden flex items-center justify-center p-3 select-none ${
            isFlatVisual ? '' : 'cursor-grab active:cursor-grabbing touch-none'
          }`}
          style={{
            perspective: isFlatVisual ? undefined : '760px',
          }}
        >
          {/* Nhãn tương tác 360° (ẩn ở chế độ phẳng của Địa Lí & Tiếng Anh) */}
          {!isFlatVisual && (
            <div className="astr-3d-badge absolute top-2 right-2.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/65 border border-white/15 text-[10px] text-cyan-200 pointer-events-none">
              <Move3d className="w-3 h-3 text-cyan-400" />
              <span>Kéo xoay 360°</span>
            </div>
          )}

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

          {/* TIẾNG ANH: Hiển thị ảnh trực quan sắc nét (không chế độ 3D) */}
          {subjectId === 'anh' && (
            <div className="w-full h-full flex items-center justify-center">
              <div className="w-full h-44 rounded-xl overflow-hidden border border-cyan-300/45 shadow-lg bg-white">
                <img
                  src="/english-showcase.jpg"
                  alt="Minh họa Tiếng Anh THPT"
                  draggable={false}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          )}

          {/* ĐỊA LÍ: Hiển thị phẳng sắc nét Quả địa cầu (tròn to, không viền) & Bản đồ Việt Nam */}
          {subjectId === 'dia' && (
            <div className="flex items-center justify-around w-full h-full gap-4 px-2">
              <div className="w-44 h-44 rounded-full overflow-hidden shrink-0">
                <img
                  src="/geo-earth-globe.png"
                  alt="Quả địa cầu Trái Đất"
                  draggable={false}
                  className="w-full h-full object-cover scale-[1.48]"
                />
              </div>
              <div className="h-44 w-44 sm:w-48 rounded-xl overflow-hidden border border-amber-300/45 shadow-lg bg-white shrink-0">
                <img
                  src="/geo-vietnam-map.jpg"
                  alt="Bản đồ Việt Nam toàn vẹn chủ quyền Hoàng Sa và Trường Sa"
                  draggable={false}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          )}

          {/* LỊCH SỬ: Dòng thời gian phẳng đầy đủ 23 mốc 1911–1929 (không xoay 3D) */}
          {subjectId === 'su' && (
            <div className="w-full h-full flex flex-col justify-between py-1 gap-1.5">
              <div className="flex items-center gap-1 overflow-x-auto pb-1">
                {HISTORY_MILESTONES.map((m, idx) => (
                  <button
                    key={`${m.year}-${idx}`}
                    type="button"
                    onClick={() => setActiveMilestoneIdx(idx)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold border transition shrink-0 ${
                      activeMilestoneIdx === idx
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.year}
                  </button>
                ))}
              </div>
              <div className="p-2.5 rounded-lg bg-[#0d1530]/90 border border-amber-500/35 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-amber-300">Mốc {HISTORY_MILESTONES[activeMilestoneIdx].year}</span>
                  <span className="text-cyan-300 font-semibold truncate">{HISTORY_MILESTONES[activeMilestoneIdx].region}</span>
                </div>
                <div className="text-xs font-bold text-white leading-snug line-clamp-2">
                  {HISTORY_MILESTONES[activeMilestoneIdx].title}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveMilestoneIdx(i => (i > 0 ? i - 1 : HISTORY_MILESTONES.length - 1))}
                  className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-bold text-slate-200 hover:bg-white/10 shrink-0"
                >
                  ‹ Trước
                </button>
                <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-cyan-400 transition-all duration-300"
                    style={{ width: `${((activeMilestoneIdx + 1) / HISTORY_MILESTONES.length) * 100}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono font-bold text-slate-300 shrink-0">
                  {activeMilestoneIdx + 1}/{HISTORY_MILESTONES.length}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveMilestoneIdx(i => (i < HISTORY_MILESTONES.length - 1 ? i + 1 : 0))}
                  className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-bold text-slate-200 hover:bg-white/10 shrink-0"
                >
                  Sau ›
                </button>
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
        </div>
      </div>
    </div>
  );
};
