import React from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoTooltipProps {
  text: string;
  label?: string;
  position?: 'top' | 'bottom';
  className?: string;
}

/**
 * InfoTooltip — Chuyển các ghi chú hướng dẫn dài trên màn hình thành thông báo nhỏ
 * chỉ xuất hiện khi người dùng rê chuột (hover) hoặc focus vào biểu tượng.
 */
export const InfoTooltip: React.FC<InfoTooltipProps> = ({
  text,
  label,
  position = 'top',
  className = ''
}) => {
  const posClass =
    position === 'bottom'
      ? 'top-full mt-2 left-1/2 -translate-x-1/2'
      : 'bottom-full mb-2 left-1/2 -translate-x-1/2';

  return (
    <span className={`relative inline-flex items-center group ${className}`}>
      <button
        type="button"
        aria-label={label || 'Xem hướng dẫn'}
        className="inline-flex items-center gap-1 text-slate-400 hover:text-cyan-300 transition focus:outline-none cursor-help"
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
        {label && <span className="text-xs underline decoration-dotted">{label}</span>}
      </button>
      <span
        role="tooltip"
        className={`pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute z-50 w-64 sm:w-72 p-2.5 rounded-lg bg-[#0d142c] border border-cyan-500/35 text-xs leading-relaxed text-slate-100 shadow-xl ${posClass}`}
      >
        {text}
      </span>
    </span>
  );
};
