import katex from 'katex';
import type { MathMode } from './mathInsertion';

export type MathValidation =
  | { valid: true; error: ''; html: string }
  | { valid: false; error: string };

/**
 * Validates raw LaTeX using KaTeX with strict security guards (`trust: false`,
 * bounded `maxExpand` and `maxSize`) before allowing insertion into Markdown.
 */
export function validateMathLatex(latex: string, mode: MathMode): MathValidation {
  const clean = latex.trim();
  if (!clean) {
    return { valid: false, error: 'Nhập công thức để xem trước.' };
  }
  try {
    const html = katex.renderToString(clean, {
      displayMode: mode === 'block',
      throwOnError: true,
      trust: false,
      strict: false,
      maxExpand: 1000,
      maxSize: 50,
    });
    return { valid: true, error: '', html };
  } catch (error) {
    return {
      valid: false,
      error: error instanceof Error ? error.message : 'Công thức LaTeX không hợp lệ.',
    };
  }
}
