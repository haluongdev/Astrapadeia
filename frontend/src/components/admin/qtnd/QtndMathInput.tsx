import React, { useRef } from 'react';
import { RichLessonContent } from '../../common/RichLessonContent';
import type { TextEditableElement } from '../../../utils/math/mathInsertion';
import { inputCls } from './qtndTypes';

interface QtndMathInputProps {
  value: string;
  onChange: (next: string) => void;
  onOpenMath: (el: TextEditableElement | null, onApply: (next: string) => void) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  label?: string;
  compact?: boolean;
  showPreview?: boolean;
  previewLabel?: string;
  ariaLabel?: string;
}

/**
 * Reusable text/textarea field wired to the shared MathLive dialog + live KaTeX preview.
 * Works for question stems, explanations, MCQ options (A-D), and True/False statements (a-d).
 */
export const QtndMathInput: React.FC<QtndMathInputProps> = ({
  value,
  onChange,
  onOpenMath,
  placeholder,
  multiline = false,
  rows = 3,
  label,
  compact = false,
  showPreview = true,
  previewLabel = 'Xem trước KaTeX:',
  ariaLabel,
}) => {
  const fieldRef = useRef<TextEditableElement | null>(null);
  const hasFormula = /\$|\\\(|\\\[/.test(value);

  return (
    <div className={compact ? 'flex-1 min-w-0 space-y-1.5' : 'space-y-1.5'}>
      {label && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-300">{label}</span>
          <button
            type="button"
            onClick={() => onOpenMath(fieldRef.current, onChange)}
            className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-xs font-bold text-emerald-300 cursor-pointer shrink-0"
          >
            ∑ Chèn công thức (MathLive)
          </button>
        </div>
      )}

      <div className={compact ? 'flex items-center gap-1.5' : ''}>
        {multiline ? (
          <textarea
            ref={(el) => {
              fieldRef.current = el;
            }}
            rows={rows}
            aria-label={ariaLabel || label}
            className={inputCls}
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
          <input
            ref={(el) => {
              fieldRef.current = el;
            }}
            type="text"
            aria-label={ariaLabel || label}
            className={`${inputCls} flex-1 min-w-0`}
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        )}

        {!label && (
          <button
            type="button"
            title="Chèn công thức toán học (MathLive)"
            onClick={() => onOpenMath(fieldRef.current, onChange)}
            className="px-2 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-xs font-bold text-emerald-300 cursor-pointer shrink-0"
          >
            ∑
          </button>
        )}
      </div>

      {showPreview && value.trim() && (!compact || hasFormula) && (
        <div
          className={
            compact
              ? 'px-2.5 py-1.5 rounded-md bg-[#080e1d] border border-slate-800/90 text-xs text-slate-200'
              : 'p-3 rounded-lg bg-[#0b1120] border border-slate-800 text-sm'
          }
        >
          {!compact && <div className="text-xs text-slate-400 mb-1">{previewLabel}</div>}
          <RichLessonContent content={value} mode={compact ? 'inline' : 'block'} />
        </div>
      )}
    </div>
  );
};
