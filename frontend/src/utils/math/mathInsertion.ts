export type MathMode = 'inline' | 'block';

export type TextEditableElement = HTMLTextAreaElement | HTMLInputElement;

export type TextSelectionSnapshot = {
  textarea: TextEditableElement;
  text: string;
  start: number;
  end: number;
};

export function captureTextSelection(textarea: TextEditableElement): TextSelectionSnapshot {
  const len = textarea.value.length;
  return {
    textarea,
    text: textarea.value,
    start: textarea.selectionStart ?? len,
    end: textarea.selectionEnd ?? len,
  };
}

export function stripOuterMathDelimiters(value: string): string {
  let text = value.trim();
  if (text.startsWith('$$') && text.endsWith('$$') && text.length >= 4) {
    text = text.slice(2, -2).trim();
  } else if (text.startsWith('$') && text.endsWith('$') && text.length >= 2) {
    text = text.slice(1, -1).trim();
  } else if (text.startsWith('\\(') && text.endsWith('\\)') && text.length >= 4) {
    text = text.slice(2, -2).trim();
  } else if (text.startsWith('\\[') && text.endsWith('\\]') && text.length >= 4) {
    text = text.slice(2, -2).trim();
  }
  return text;
}

export function latexDelimiter(latex: string, mode: MathMode): string {
  const clean = stripOuterMathDelimiters(latex.trim());
  if (!clean) return '';
  return mode === 'block' ? `$$\n${clean}\n$$` : `$${clean}$`;
}

export function insertLatexMarkdown(
  text: string,
  start: number,
  end: number,
  latex: string,
  mode: MathMode,
): { text: string; selectionStart: number; selectionEnd: number } {
  let formula = latexDelimiter(latex, mode);
  if (!formula) return { text, selectionStart: start, selectionEnd: end };

  if (mode === 'block') {
    const prefix = start === 0 || text[start - 1] === '\n' ? '' : '\n';
    const suffix = end >= text.length || text[end] === '\n' ? '' : '\n';
    formula = prefix + formula + suffix;
  }

  const next = text.slice(0, start) + formula + text.slice(end);
  const caret = start + formula.length;
  return { text: next, selectionStart: caret, selectionEnd: caret };
}

/**
 * Detects an existing inline or block LaTeX formula (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`)
 * at the given selection/cursor position while safely ignoring fenced code blocks,
 * inline code spans, and escaped dollar signs (`\$`).
 */
export function detectFormulaAtSelection(
  text: string,
  start: number,
  end: number,
): { latex: string; mode: MathMode; start: number; end: number } | null {
  const a = Math.max(0, Math.min(text.length, start));
  const b = Math.max(a, Math.min(text.length, end));

  const protectedRanges: Array<{ start: number; end: number }> = [];

  // 1. Protect fenced code blocks (``` or ~~~)
  const fencePattern = /^( {0,3})(`{3,}|~{3,})(.*)$/gm;
  let fenceMatch: RegExpExecArray | null;
  let openFence: { start: number; marker: string } | null = null;
  while ((fenceMatch = fencePattern.exec(text)) !== null) {
    if (!openFence) {
      openFence = { start: fenceMatch.index, marker: fenceMatch[2][0] };
    } else if (
      fenceMatch[2][0] === openFence.marker &&
      fenceMatch[2].length >= openFence.marker.length
    ) {
      protectedRanges.push({
        start: openFence.start,
        end: fenceMatch.index + fenceMatch[0].length,
      });
      openFence = null;
    }
  }
  if (openFence) protectedRanges.push({ start: openFence.start, end: text.length });

  // 2. Protect inline code spans (`...`)
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '`') continue;
    let run = 1;
    while (text[i + run] === '`') run++;
    const marker = '`'.repeat(run);
    const close = text.indexOf(marker, i + run);
    if (close >= 0) {
      protectedRanges.push({ start: i, end: close + run });
      i = close + run - 1;
    } else {
      i += run - 1;
    }
  }

  const isProtected = (index: number) =>
    protectedRanges.some((range) => index >= range.start && index < range.end);

  const isEscaped = (index: number) => {
    let slashCount = 0;
    for (let i = index - 1; i >= 0 && text[i] === '\\'; i--) slashCount++;
    return slashCount % 2 === 1;
  };

  type FormulaRange = { latex: string; mode: MathMode; start: number; end: number };
  const formulas: FormulaRange[] = [];

  for (let i = 0; i < text.length - 1; i++) {
    if (isProtected(i)) continue;

    // Legacy display math: \[ ... \]
    if (text.startsWith('\\[', i) && !isEscaped(i)) {
      const close = text.indexOf('\\]', i + 2);
      if (close > i + 2 && !isProtected(close) && !isEscaped(close)) {
        formulas.push({
          latex: text.slice(i + 2, close).trim(),
          mode: 'block',
          start: i,
          end: close + 2,
        });
        i = close + 1;
        continue;
      }
    }

    // Legacy inline math: \( ... \)
    if (text.startsWith('\\(', i) && !isEscaped(i)) {
      const close = text.indexOf('\\)', i + 2);
      if (
        close > i + 2 &&
        !isProtected(close) &&
        !isEscaped(close) &&
        !text.slice(i + 2, close).includes('\n') &&
        !text.slice(i + 2, close).includes('\r')
      ) {
        formulas.push({
          latex: text.slice(i + 2, close).trim(),
          mode: 'inline',
          start: i,
          end: close + 2,
        });
        i = close + 1;
        continue;
      }
    }

    if (isEscaped(i) || text[i] !== '$') continue;

    // Display math: $$ ... $$
    if (text.startsWith('$$', i)) {
      const close = text.indexOf('$$', i + 2);
      if (close < i + 2) continue;
      if (isProtected(close) || isEscaped(close)) {
        i = close + 1;
        continue;
      }
      formulas.push({
        latex: text.slice(i + 2, close).trim(),
        mode: 'block',
        start: i,
        end: close + 2,
      });
      i = close + 1;
      continue;
    }

    // Inline math: $ ... $
    let close = text.indexOf('$', i + 1);
    while (
      close >= 0 &&
      (isEscaped(close) ||
        isProtected(close) ||
        text[close - 1] === '$' ||
        text[close + 1] === '$')
    ) {
      close = text.indexOf('$', close + 1);
    }
    if (close < 0) continue;
    const body = text.slice(i + 1, close);
    if (!body.includes('\n') && !body.includes('\r')) {
      formulas.push({
        latex: body,
        mode: 'inline',
        start: i,
        end: close + 1,
      });
      i = close;
    }
  }

  const overlapsProtected = (rangeStart: number, rangeEnd: number) =>
    rangeStart < rangeEnd &&
    protectedRanges.some((range) => rangeStart < range.end && rangeEnd > range.start);
  if (overlapsProtected(a, b)) return null;

  if (a !== b) {
    const exact = formulas.find((formula) => formula.start === a && formula.end === b);
    if (exact) return exact;
    const containing = formulas.find(
      (formula) => a >= formula.start && b <= formula.end,
    );
    if (containing) return containing;
    return null;
  }

  return formulas.find((formula) => a >= formula.start && a <= formula.end) ?? null;
}
