import React, { useEffect, useRef, useState } from 'react';
import { MathField } from './MathField';
import { MathPreview } from './MathPreview';
import type { MathEditorConfirm, MathMode } from './math-editor.types';
import { validateMathLatex } from '../../utils/math/mathValidation';

const QUICK_TEMPLATES: ReadonlyArray<{ label: string; latex: string }> = [
  { label: 'Phân số', latex: '\\frac{a}{b}' },
  { label: 'Căn bậc 2', latex: '\\sqrt{x}' },
  { label: 'Lũy thừa', latex: 'x^{n}' },
  { label: 'Tích phân', latex: '\\int_{a}^{b} f(x)\\,dx' },
  { label: 'Giới hạn', latex: '\\lim_{x \\to 0} f(x)' },
  { label: 'Đạo hàm', latex: "f'(x) = \\frac{dy}{dx}" },
  { label: 'Hệ PT', latex: '\\begin{cases} x + y = 1 \\\\ x - y = 0 \\end{cases}' },
  { label: 'Ma trận', latex: '\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}' },
  { label: 'Vectơ', latex: '\\vec{u} = (x; y; z)' },
];

type Props = {
  open: boolean;
  initialLatex: string;
  initialMode: MathMode;
  replaceRange?: { start: number; end: number };
  onCancel: () => void;
  onConfirm: (result: MathEditorConfirm) => void;
};

export const MathEditorDialog: React.FC<Props> = ({
  open,
  initialLatex,
  initialMode,
  replaceRange,
  onCancel,
  onConfirm,
}) => {
  const [mode, setMode] = useState<MathMode>(initialMode);
  const [inputMode, setInputMode] = useState<'visual' | 'latex'>('visual');
  const [latex, setLatex] = useState(initialLatex);
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const confirmedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    openerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setMode(initialMode);
    setLatex(initialLatex);
    setInputMode('visual');
    confirmedRef.current = false;

    const frame = window.requestAnimationFrame(() => {
      const first = dialogRef.current?.querySelector<HTMLElement>(
        "math-field, textarea, button:not([disabled]), [tabindex]:not([tabindex='-1'])",
      );
      first?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          "button:not([disabled]), textarea:not([disabled]), math-field, [tabindex]:not([tabindex='-1'])",
        ) ?? [],
      ).filter((element) => !element.hasAttribute('hidden'));
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (!dialogRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKeyDown);
      const opener = openerRef.current;
      window.requestAnimationFrame(() => {
        if (opener?.isConnected) opener.focus();
      });
    };
  }, [open, initialLatex, initialMode, onCancel]);

  if (!open) return null;
  const validation = validateMathLatex(latex, mode);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3"
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Chèn hoặc chỉnh sửa công thức toán học"
        className="scholyx-math-dialog"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="font-bold text-sm sm:text-base">
            {replaceRange ? 'Chỉnh sửa công thức toán học' : 'Chèn công thức toán học (MathLive)'}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-white px-2 py-1 cursor-pointer"
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={inputMode === 'visual' ? 'scholyx-math-tab active' : 'scholyx-math-tab'}
            onClick={() => setInputMode('visual')}
          >
            Trực quan (MathLive)
          </button>
          <button
            type="button"
            className={inputMode === 'latex' ? 'scholyx-math-tab active' : 'scholyx-math-tab'}
            onClick={() => setInputMode('latex')}
          >
            Mã LaTeX
          </button>
          <span className="mx-1 h-4 border-l border-white/15" />
          <button
            type="button"
            className={mode === 'inline' ? 'scholyx-math-tab active' : 'scholyx-math-tab'}
            onClick={() => setMode('inline')}
          >
            Inline ($...$)
          </button>
          <button
            type="button"
            className={mode === 'block' ? 'scholyx-math-tab active' : 'scholyx-math-tab'}
            onClick={() => setMode('block')}
          >
            Block ($$...$$)
          </button>
          {latex.trim() && (
            <button
              type="button"
              className="scholyx-math-tab ml-auto"
              onClick={() => setLatex('')}
            >
              Xóa công thức
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5" aria-label="Mẫu công thức nhanh">
          {QUICK_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              className="scholyx-math-chip"
              onClick={() => setLatex((prev) => (prev.trim() ? `${prev} ${tpl.latex}` : tpl.latex))}
            >
              {tpl.label}
            </button>
          ))}
        </div>

        {inputMode === 'visual' ? (
          <MathField value={latex} onChange={setLatex} />
        ) : (
          <textarea
            value={latex}
            onChange={(event) => setLatex(event.target.value)}
            rows={4}
            aria-label="Mã LaTeX"
            placeholder="Ví dụ: \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}"
            className="scholyx-math-latex"
            spellCheck={false}
          />
        )}

        <div>
          <div className="mb-1.5 text-xs text-slate-400">Xem trước KaTeX</div>
          <MathPreview latex={latex} mode={mode} />
        </div>

        <div className="flex justify-end gap-2 border-t border-white/10 pt-3">
          <button type="button" onClick={onCancel} className="scholyx-math-button">
            Hủy
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => {
              if (confirmedRef.current) return;
              confirmedRef.current = true;
              onConfirm({ latex: latex.trim(), mode, replaceRange });
            }}
            className="scholyx-math-button confirm"
          >
            Xác nhận chèn
          </button>
        </div>
      </div>
    </div>
  );
};
