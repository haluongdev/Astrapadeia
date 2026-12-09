import React, { useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';

/**
 * Chuẩn hóa chuỗi LaTeX trước khi render bằng KaTeX:
 * - Chuyển `\(...\)` -> `$...$` và `\[...\]` -> `$$...$$`
 * - Dọn khoảng trắng dư thừa ngay trong dấu `$` khiến remark-math không nhận diện
 * - Giữ nguyên định dạng ký hiệu Toán, Vật lí, Hóa học sắc nét
 */
function normalizeMathMarkdown(raw: string): string {
  if (!raw) return '';
  let text = String(raw);
  // Chuyển block math \[ ... \] -> $$ ... $$
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner) => `\n$$\n${String(inner).trim()}\n$$\n`);
  // Chuyển inline math \( ... \) -> $...$
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner) => `$${String(inner).trim()}$`);
  // Loại bỏ khoảng trắng ngay sát dấu $ trong inline math (vd: "$ x + 1 $" -> "$x + 1$")
  text = text.replace(/\$\s+([^$\n]+?)\s+\$/g, '$$$1$$');
  return text;
}

const SafeMarkdownImage: React.FC<React.ImgHTMLAttributes<HTMLImageElement>> = ({ src, alt, ...rest }) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-400/30 text-[11px] text-cyan-200 my-1">
        <span>[Minh họa: {alt || 'Tài liệu học tập'}]</span>
      </span>
    );
  }
  return (
    <img
      {...rest}
      src={src}
      alt={alt || 'Hình minh họa bài học'}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="max-w-full max-h-64 rounded-lg border border-white/15 bg-white/95 p-1 my-2 object-contain"
    />
  );
};

/**
 * RichLessonContent — Trình hiển thị chuẩn Markdown + KaTeX cho lý thuyết, câu hỏi, đáp án và lời giải.
 */
export function RichLessonContent({ content }: { content: string }) {
  const normalized = normalizeMathMarkdown(content);
  return (
    <div className="scholyx-rich-content min-w-0 break-words text-slate-200 leading-relaxed">
      <Markdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false, trust: true }]]}
        components={{
          img: SafeMarkdownImage,
        }}
      >
        {normalized}
      </Markdown>
    </div>
  );
}
