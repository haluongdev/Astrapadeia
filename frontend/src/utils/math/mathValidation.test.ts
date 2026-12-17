import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateMathLatex } from './mathValidation';

test('accepts comprehensive THPT math structures in inline and block modes', () => {
  const cases = [
    String.raw`\frac{a+b}{c+d}`,
    String.raw`\sqrt[3]{x^2+1}`,
    String.raw`a^{m+n} + x_{n+1}`,
    String.raw`\int_0^1 x^2\,dx`,
    String.raw`\lim_{x \to 0} \frac{\sin x}{x} = 1`,
    String.raw`\sum_{i=1}^{n} i = \frac{n(n+1)}{2}`,
    String.raw`\prod_{k=1}^{n} a_k`,
    String.raw`\vec{u} \cdot \vec{v} = |\vec{u}||\vec{v}|\cos\varphi`,
    String.raw`\forall x \in (-\infty; 0) \cup (2; +\infty), \; f'(x) \ge 0`,
    String.raw`\begin{cases} x + y = 5 \\ x - y = 1 \end{cases}`,
    String.raw`\begin{bmatrix} 1 & 2 \\ 3 & 4 \end{bmatrix}`,
  ];
  for (const latex of cases) {
    const inline = validateMathLatex(latex, 'inline');
    assert.equal(inline.valid, true, `Expected inline valid: ${latex}`);
    const block = validateMathLatex(latex, 'block');
    assert.equal(block.valid, true, `Expected block valid: ${latex}`);
  }
});

test('rejects malformed LaTeX, empty strings, and neutralizes trust-gated KaTeX commands', () => {
  assert.equal(validateMathLatex('\\frac{1}', 'inline').valid, false);
  assert.equal(validateMathLatex('', 'block').valid, false);
  assert.equal(validateMathLatex('   ', 'inline').valid, false);

  // With trust: false, \htmlClass and \href{javascript:...} never emit raw class/href attributes
  const htmlClassRes = validateMathLatex('\\htmlClass{xss}{x}', 'inline');
  if (htmlClassRes.valid) {
    assert.doesNotMatch(htmlClassRes.html, /class="xss"/);
  }
  const hrefRes = validateMathLatex('\\href{javascript:alert(1)}{click}', 'inline');
  if (hrefRes.valid) {
    assert.doesNotMatch(hrefRes.html, /<a\b|href=/i);
  }
});
