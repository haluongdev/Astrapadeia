import React, { useMemo } from 'react';
import type { MathMode } from './math-editor.types';
import { validateMathLatex } from '../../utils/math/mathValidation';

type Props = { latex: string; mode: MathMode };

export const MathPreview: React.FC<Props> = ({ latex, mode }) => {
  const preview = useMemo(() => {
    const validation = validateMathLatex(latex, mode);
    if (!validation.valid) return { html: '', error: validation.error };
    return { html: validation.html, error: '' };
  }, [latex, mode]);

  if (preview.error) {
    return (
      <div className="text-rose-300 text-xs sm:text-sm p-2" role="alert">
        {preview.error}
      </div>
    );
  }
  return (
    <div
      className="scholyx-math-preview"
      dangerouslySetInnerHTML={{ __html: preview.html }}
    />
  );
};
