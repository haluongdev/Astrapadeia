import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  detectFormulaAtSelection,
  insertLatexMarkdown,
  latexDelimiter,
  stripOuterMathDelimiters,
} from './mathInsertion';

test('inserts inline and block Markdown in the exact saved selection without losing backslashes or braces', () => {
  const inline = insertLatexMarkdown('Tính =.', 5, 5, '\\frac{1}{2}', 'inline');
  assert.equal(inline.text, 'Tính $\\frac{1}{2}$=.');
  const block = insertLatexMarkdown('Đầu', 3, 3, '\\int_0^1 x^2\\,dx', 'block');
  assert.equal(block.text, 'Đầu\n$$\n\\int_0^1 x^2\\,dx\n$$');
});

test('replaces selected text without changing surrounding text', () => {
  const result = insertLatexMarkdown('A x B', 2, 3, 'y^2', 'inline');
  assert.equal(result.text, 'A $y^2$ B');
});

test('strips only outer supported delimiters and preserves literal dollar prose', () => {
  assert.equal(stripOuterMathDelimiters('$x^2$'), 'x^2');
  assert.equal(stripOuterMathDelimiters('$$\nx^2\n$$'), 'x^2');
  assert.equal(stripOuterMathDelimiters('\\(x^2\\)'), 'x^2');
  assert.equal(stripOuterMathDelimiters('\\[\\frac{a}{b}\\]'), '\\frac{a}{b}');
  assert.equal(stripOuterMathDelimiters('giá $5'), 'giá $5');
  assert.equal(latexDelimiter('$\\sqrt{x^2+1}$', 'inline'), '$\\sqrt{x^2+1}$');
});

test('detects inline formula at every internal and boundary cursor position', () => {
  const text = 'Tính $x^2 + 1$ tại 1.';
  const start = text.indexOf('$');
  const end = text.indexOf('$', start + 1) + 1;
  for (const cursor of [start, start + 1, start + 5, end - 1, end]) {
    assert.deepEqual(detectFormulaAtSelection(text, cursor, cursor), {
      latex: 'x^2 + 1',
      mode: 'inline',
      start,
      end,
    });
  }
  assert.equal(detectFormulaAtSelection('A text B', 3, 3), null);
});

test('detects block formulas, multiple formulas, and legacy \\(...\\) / \\[...\\] delimiters', () => {
  const block = 'Trước\n$$\nx^2+y^2\n$$\nSau';
  assert.deepEqual(detectFormulaAtSelection(block, block.indexOf('x^2'), block.indexOf('x^2')), {
    latex: 'x^2+y^2',
    mode: 'block',
    start: block.indexOf('$$'),
    end: block.lastIndexOf('$$') + 2,
  });

  const many = '$a$ rồi $b+c$';
  assert.equal(detectFormulaAtSelection(many, many.indexOf('b'), many.indexOf('b'))?.latex, 'b+c');
  assert.equal(detectFormulaAtSelection(many, many.indexOf('r'), many.indexOf('r')), null);

  const legacyInline = 'Hàm số \\(f(x) = \\frac{1}{x}\\) xác định';
  assert.deepEqual(
    detectFormulaAtSelection(legacyInline, legacyInline.indexOf('frac'), legacyInline.indexOf('frac')),
    {
      latex: 'f(x) = \\frac{1}{x}',
      mode: 'inline',
      start: legacyInline.indexOf('\\('),
      end: legacyInline.indexOf('\\)') + 2,
    },
  );

  const legacyBlock = 'Đầu \\[\\int_0^1 x\\,dx\\] cuối';
  assert.deepEqual(
    detectFormulaAtSelection(legacyBlock, legacyBlock.indexOf('int'), legacyBlock.indexOf('int')),
    {
      latex: '\\int_0^1 x\\,dx',
      mode: 'block',
      start: legacyBlock.indexOf('\\['),
      end: legacyBlock.indexOf('\\]') + 2,
    },
  );
});

test('ignores escaped dollars, inline code, fenced code and unmatched dollars', () => {
  assert.equal(detectFormulaAtSelection('Giá \\$100 và \\$200', 7, 7), null);
  assert.equal(detectFormulaAtSelection('`const p = "$x^2$";`', 15, 15), null);
  const fenced = '```js\nconst p = "$x^2$";\n```';
  assert.equal(detectFormulaAtSelection(fenced, 18, 18), null);
  assert.equal(detectFormulaAtSelection('Giá $x^2', 7, 7), null);
});

test('uses exact formula selection and safely refuses mixed selections', () => {
  const text = 'A $x^2$ B';
  const formulaStart = text.indexOf('$');
  const formulaEnd = text.indexOf('$', formulaStart + 1) + 1;
  assert.deepEqual(detectFormulaAtSelection(text, formulaStart, formulaEnd), {
    latex: 'x^2',
    mode: 'inline',
    start: formulaStart,
    end: formulaEnd,
  });
  assert.deepEqual(detectFormulaAtSelection(text, formulaStart + 1, formulaEnd - 1), {
    latex: 'x^2',
    mode: 'inline',
    start: formulaStart,
    end: formulaEnd,
  });
  assert.equal(detectFormulaAtSelection(text, formulaStart - 1, formulaEnd), null);
  assert.equal(detectFormulaAtSelection(text, formulaStart, formulaEnd + 2), null);
});

test('round-trip serialize -> JSON -> deserialize -> detect -> replace preserves complex LaTeX', () => {
  const rawLatex = String.raw`\begin{cases} f'(x) \ge 0 \\ \int_0^1 \sqrt{x^2+1}\,dx \end{cases}`;
  const inserted = insertLatexMarkdown('Bài toán:', 9, 9, rawLatex, 'block');
  // Simulate JSON storage transport (Frontend -> API -> PostgreSQL -> Frontend)
  const stored = JSON.parse(JSON.stringify({ content: inserted.text })) as { content: string };
  assert.equal(stored.content, inserted.text);

  const pos = stored.content.indexOf('\\int_0^1');
  const detected = detectFormulaAtSelection(stored.content, pos, pos);
  assert.ok(detected);
  assert.equal(detected.mode, 'block');
  assert.equal(detected.latex, rawLatex);

  const edited = insertLatexMarkdown(stored.content, detected.start, detected.end, 'y = x^3 - 3x', 'inline');
  assert.equal(edited.text, 'Bài toán:\n$y = x^3 - 3x$');
});
