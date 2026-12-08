import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RichLessonContent } from "./RichLessonContent";

const render = (content?: string | null, mode?: "inline" | "block") =>
  renderToStaticMarkup(<RichLessonContent content={content} mode={mode} />);

const formulae = [
  "a+b=c",
  "x^2+2x+1",
  "3x-5=10",
  String.raw`\frac{a+b}{c+d}`,
  String.raw`\frac{1}{2}+\frac{1}{3}=\frac{5}{6}`,
  String.raw`\sqrt{x}`,
  String.raw`\sqrt{x^2+1}`,
  String.raw`\sqrt[3]{8}=2`,
  "a_n",
  "x_{n+1}",
  "a^{m+n}",
  String.raw`\int_0^1 x^2\,dx`,
  String.raw`\frac{dy}{dx}=3x^2-3`,
  String.raw`\lim_{x\to 0}\frac{\sin x}{x}=1`,
  String.raw`\sum_{i=1}^{n} i`,
  String.raw`\prod_{i=1}^{n} a_i`,
  String.raw`\begin{bmatrix}1&2\\3&4\end{bmatrix}`,
  String.raw`\begin{cases}x+y=5\\x-y=1\end{cases}`,
];

for (const tex of formulae) {
  test(`renders KaTeX once: ${tex}`, () => {
    const html = render(`$${tex}$`);
    assert.equal((html.match(/class="katex"/g) ?? []).length, 1);
    assert.match(html, /<annotation encoding="application\/x-tex">/);
    assert.doesNotMatch(html, /katex-error|katex-display/);
  });
}

test("both display syntaxes, with Vietnamese prose and mixed inline math", () => {
  const input =
    "Giá trị cực tiểu của hàm số $y = x^3 - 3x + 1$ bằng bao nhiêu?\n\n" +
    "$$x^2 - 3x + 2 = 0$$\n\n$$\n" +
    String.raw`\frac{1}{2}` +
    "\n$$";
  const html = render(input);
  assert.match(html, /Giá trị cực tiểu của hàm số/);
  assert.match(html, /bằng bao nhiêu\?/);
  assert.equal((html.match(/class="katex-display"/g) ?? []).length, 2);
  assert.equal((html.match(/class="katex"/g) ?? []).length, 3);
  assert.doesNotMatch(html, /\$|<pre>/);
});

test("preserves headings, emphasis, lists, GFM tables and math in cells", () => {
  const html = render(
    "# Bài học\n\n**Đậm** và *nghiêng*\n\n- $a_n$\n\n1. Một\n\n| Biểu thức |\n|---|\n| $x^2$ |",
  );
  for (const tag of ["h1", "strong", "em", "ul", "ol", "table", "td"])
    assert.ok(html.includes(`<${tag}>`));
  assert.match(html, /<td><span class="katex">/);
});

test("compact mode keeps valid phrasing markup inside an option or button", () => {
  const html = render(
    "# Phương án\n\n$$x^2$$\n\n- [x] [Nhãn](/path) và **$x$**",
    "inline",
  );
  assert.match(html, /^<span /);
  assert.match(html, /Phương án/);
  assert.match(html, /class="katex-display"/);
  assert.match(html, /<strong><span class="katex"/);
  assert.doesNotMatch(html, /<(p|h1|div|ul|li|pre|table|a|input)(\s|>)/);
});

test("preserves plain text, dollar literals, and Markdown code spans", () => {
  assert.match(
    render("Văn bản tiếng Việt\nDòng hai"),
    /Văn bản tiếng Việt\nDòng hai/,
  );
  assert.match(render("Giá $5."), /Giá \$5\./);
  const html = render("Giá \\$5. Giá khác: \\$10. Mã: `$$x^2$$`.");
  assert.match(html, /Giá \$5\. Giá khác: \$10/);
  assert.match(html, /<code>\$\$x\^2\$\$<\/code>/);
  assert.doesNotMatch(html, /class="katex"/);
});

test("empty input is ignored and malformed formulae do not interrupt rendering", () => {
  for (const input of ["", "  \n", null, undefined])
    assert.equal(render(input), "");
  const html = render(String.raw`Trước $\frac{1}$ sau; công thức khác $y=2$.`);
  assert.match(html, /Trước/);
  assert.match(html, /sau; công thức khác/);
  assert.match(html, /katex-error/);
  assert.match(html, /class="katex"/);
});

test("raw HTML is not mounted and KaTeX trust-gated markup stays disabled", () => {
  const html = render(
    String.raw`Văn bản <b>không phải Markdown</b>. $\htmlClass{marker}{x}$ và $y=2$.`,
  );
  assert.doesNotMatch(html, /<b>|class="marker"/);
  assert.match(html, /không phải Markdown/);
  assert.match(html, /class="katex"/);
});
