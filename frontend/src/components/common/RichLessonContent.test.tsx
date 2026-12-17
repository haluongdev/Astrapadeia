import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RichLessonContent } from './RichLessonContent';
import { LESSON_KEY_POINTS } from '../../data/curriculum/lessonKeyPoints';

const render = (content?: string | null, mode?: 'inline' | 'block') =>
  renderToStaticMarkup(<RichLessonContent content={content} mode={mode} />);

const formulae = [
  'a+b=c',
  'x^2+2x+1',
  '3x-5=10',
  String.raw`\frac{a+b}{c+d}`,
  String.raw`\frac{1}{2}+\frac{1}{3}=\frac{5}{6}`,
  String.raw`\sqrt{x}`,
  String.raw`\sqrt{x^2+1}`,
  String.raw`\sqrt[3]{8}=2`,
  'a_n',
  'x_{n+1}',
  'a^{m+n}',
  String.raw`\int_0^1 x^2\,dx`,
  String.raw`\frac{dy}{dx}=3x^2-3`,
  String.raw`\lim_{x\to 0}\frac{\sin x}{x}=1`,
  String.raw`\sum_{i=1}^{n} i`,
  String.raw`\prod_{i=1}^{n} a_i`,
  String.raw`\vec{u} + \vec{v}`,
  String.raw`\forall x \in (-\infty; 0) \cup (2; +\infty)`,
  String.raw`\begin{bmatrix}1&2\\3&4\end{bmatrix}`,
  String.raw`\begin{cases}x+y=5\\x-y=1\end{cases}`,
];

for (const tex of formulae) {
  test(`renders KaTeX cleanly: ${tex}`, () => {
    const html = render(`$${tex}$`);
    assert.equal((html.match(/class="katex"/g) ?? []).length, 1);
    assert.match(html, /<annotation encoding="application\/x-tex">/);
    assert.doesNotMatch(html, /katex-error|katex-display/);
  });
}

test('renders both display syntaxes, legacy \\(...\\) / \\[...\\], and Vietnamese prose', () => {
  const input =
    'Giá trị cực tiểu của hàm số $y = x^3 - 3x + 1$ và \\(f\'(x) = 3x^2 - 3\\).\n\n' +
    '$$x^2 - 3x + 2 = 0$$\n\n' +
    '\\[\\int_0^1 x^2\\,dx = \\frac{1}{3}\\]';
  const html = render(input);
  assert.match(html, /Giá trị cực tiểu của hàm số/);
  assert.equal((html.match(/class="katex-display"/g) ?? []).length, 2);
  assert.equal((html.match(/class="katex"/g) ?? []).length, 4);
  assert.doesNotMatch(html, /katex-error/);
});

test('preserves real Grade 12 Math (Toán 12) LaTeX and Unicode formulas from LESSON_KEY_POINTS', () => {
  const kshs01 = LESSON_KEY_POINTS['BG_TOAN_KSHS_01'] ?? [];
  const kshs02 = LESSON_KEY_POINTS['BG_TOAN_KSHS_02'] ?? [];
  assert.ok(kshs01.length > 0 && kshs02.length > 0);

  // LaTeX keypoint content renders KaTeX without error
  const html1 = render(kshs01[0].content);
  assert.match(html1, /class="katex"/);
  assert.doesNotMatch(html1, /katex-error/);

  // Cases environment in BG_TOAN_KSHS_02 renders cleanly
  const html2 = render(kshs02[0].content);
  assert.match(html2, /class="katex"/);
  assert.doesNotMatch(html2, /katex-error/);

  // Unicode formula string renders intact without corruption
  const unicodeFormula = kshs01[2]?.formulas?.[1] ?? 'y = ax³ + bx² + cx + d ⟺ b² - 3ac ≤ 0';
  const htmlUnicode = render(unicodeFormula);
  assert.match(htmlUnicode, /ax³/);
  assert.match(htmlUnicode, /⟺/);
});

test('compact inline mode keeps phrasing-only HTML for buttons/options', () => {
  const html = render('# Phương án\n\n$$x^2$$\n\n- [x] [Nhãn](/path) và **$x$**', 'inline');
  assert.match(html, /^<span /);
  assert.match(html, /class="katex-display"/);
  assert.match(html, /<strong><span class="katex"/);
  assert.doesNotMatch(html, /<(p|h1|div|ul|li|pre|table|a|input)(\s|>)/);
});

test('preserves plain text, dollar literals, and Markdown code spans without mangling', () => {
  assert.match(render('Giá $5.'), /Giá \$5\./);
  const html = render('Giá \\$5. Mã: `$$x^2$$` và `\\(a+b\\)`.');
  assert.match(html, /Giá \$5\./);
  assert.match(html, /<code>\$\$x\^2\$\$<\/code>/);
  assert.match(html, /<code>\\\(a\+b\\\)<\/code>/);
  assert.doesNotMatch(html, /class="katex"/);
});

test('empty input returns empty string and malformed formulas never crash rendering', () => {
  for (const input of ['', '  \n', null, undefined]) {
    assert.equal(render(input), '');
  }
  const html = render(String.raw`Trước $\frac{1}$ sau; công thức khác $y=2$.`);
  assert.match(html, /Trước/);
  assert.match(html, /sau; công thức khác/);
  assert.match(html, /katex-error/);
  assert.match(html, /class="katex"/);
});

test('blocks raw HTML (skipHtml) and KaTeX trust-gated markup (trust: false)', () => {
  const html = render(
    String.raw`Văn bản <b>không phải Markdown</b> <script>alert(1)</script>. $\htmlClass{marker}{x}$ và $y=2$.`,
  );
  assert.doesNotMatch(html, /<b>|<script>|class="marker"/i);
  assert.match(html, /không phải Markdown/);
  assert.match(html, /class="katex"/);
});

test('lesson preview adds ++underline++ and resolves only authorized scholyx-asset images', () => {
  const id = '9bb84170-c522-4ed0-931e-c6f1b5a099d2';
  const unknown = '4dd12dd9-cfb5-4d5a-8481-28a6bbeb349a';
  const html = renderToStaticMarkup(
    <RichLessonContent
      content={`++Lưu ý++ $x^2$\n\n![Hình](scholyx-asset:${id})\n\n![Nội bộ](scholyx-asset:${unknown})`}
      resolveAssetImage={(key) =>
        key === id ? '/api/lessons/BG_TOAN_KSHS_01/assets/fixture/file' : undefined
      }
    />,
  );
  assert.match(html, /<u>Lưu ý<\/u>/);
  assert.match(html, /katex/);
  assert.match(html, /src="\/api\/lessons\/BG_TOAN_KSHS_01\/assets\/fixture\/file"/);
  assert.doesNotMatch(html, /scholyx-asset|4dd12dd9/);
});

test('promotes single-newline block math fences from insertLatexMarkdown into katex-display without touching code blocks', () => {
  const input =
    'Đạo hàm $f\'(x) > 0$.\n$$\n\\begin{cases} x + y = 1 \\\\ x - y = 0 \\end{cases}\n$$\nKết luận và mã:\n```md\nĐầu\n$$\nx^2\n$$\n```';
  const html = render(input);
  assert.equal((html.match(/class="katex-display"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /katex-error/);
  assert.match(html, /<pre><code class="language-md">/);
});
