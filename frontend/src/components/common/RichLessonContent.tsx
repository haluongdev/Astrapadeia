import React, { memo, useState } from 'react';
import Markdown, { defaultUrlTransform, type Options } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import type { Element, Root } from 'hast';
import type { VFile } from 'vfile';

export interface RichLessonContentProps {
  content?: string | null;
  mode?: 'inline' | 'block';
  className?: string;
  resolveAssetImage?: (assetId: string) => string | undefined;
}

/**
 * Chuẩn hóa chuỗi LaTeX tương thích ngược với dữ liệu cũ (Toán 12, AI output)
 * trong khi vẫn BẢO VỆ nguyên vẹn fenced code blocks (``` / ~~~) và inline code spans (`...`):
 * - Chuyển `\(...\)` -> `$...$` và `\[...\]` -> `$$\n...\n$$`
 * - Dọn khoảng trắng thừa sát dấu `$` trong inline math (`$ x + 1 $` -> `$x + 1$`)
 */
export function normalizeMathMarkdown(raw: string): string {
  if (!raw) return '';
  const source = String(raw);
  // Tách các đoạn code block / inline code để không biến đổi nội dung mã nguồn
  const tokenPattern = /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`)/g;
  const parts = source.split(tokenPattern);
  return parts
    .map((segment, idx) => {
      if (idx % 2 === 1) return segment;
      let text = segment;
      text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner) => `\n$$\n${String(inner).trim()}\n$$\n`);
      text = text.replace(/\\\(([^\n]*?)\\\)/g, (_m, inner) => `$${String(inner).trim()}$`);
      text = text.replace(/(?<![\\$])\$[ \t]+([^$\r\n]+?)[ \t]+\$(?!\$)/g, '$$$1$$');
      text = text.replace(/([^\r\n])\r?\n(\$\$\r?\n[\s\S]*?\r?\n\$\$)(?=\r?\n|$)/g, '$1\n\n$2');
      text = text.replace(/(^|\r?\n)(\$\$\r?\n[\s\S]*?\r?\n\$\$)\r?\n([^\r\n])/g, '$1$2\n\n$3');
      return text;
    })
    .join('');
}

// remark-math parses standalone $$formula$$ on one line as inline math.
// Promote only those already-parsed nodes to display math cleanly.
function rehypeStandaloneDisplayMath() {
  return (tree: Root, file: VFile) => {
    const source = String(file);
    function visit(parent: Root | Element) {
      for (const node of parent.children) {
        if (node.type !== 'element') continue;
        const [code] = node.children;
        if (
          node.tagName === 'p' &&
          node.children.length === 1 &&
          code?.type === 'element' &&
          code.tagName === 'code' &&
          Array.isArray(code.properties?.className) &&
          code.properties.className.includes('math-inline')
        ) {
          const { start, end } = code.position ?? {};
          if (
            start?.offset !== undefined &&
            end?.offset !== undefined &&
            start.line === end.line
          ) {
            const raw = source.slice(start.offset, end.offset);
            if (raw.startsWith('$$') && raw.endsWith('$$')) {
              node.tagName = 'pre';
              code.properties.className = ['language-math', 'math-display'];
            }
          }
        }
        visit(node);
      }
    }
    visit(tree);
  };
}

const FLOW_TAGS = new Set([
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'pre',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'section',
  'div',
  'hr',
]);

// Compact inline mode keeps valid phrasing-only HTML inside buttons/options.
function rehypeInlineContent() {
  return (tree: Root) => {
    function visit(parent: Root | Element) {
      for (const node of parent.children) {
        if (node.type !== 'element') continue;
        if (node.tagName === 'input') {
          node.children = [
            { type: 'text', value: node.properties?.checked ? '☑ ' : '☐ ' },
          ];
        }
        if (FLOW_TAGS.has(node.tagName) || node.tagName === 'a' || node.tagName === 'input') {
          node.tagName = 'span';
          node.properties = {};
        }
        visit(node);
      }
    }
    visit(tree);
  };
}

// Extend Markdown with ++underline++ while keeping raw HTML disabled (`skipHtml`).
function rehypeUnderline() {
  return (tree: Root) => {
    function visit(parent: Root | Element) {
      if (parent.type === 'element' && ['pre', 'code', 'math'].includes(parent.tagName)) return;
      const next: typeof parent.children = [];
      for (const node of parent.children) {
        if (node.type === 'element') visit(node);
        if (node.type !== 'text' || !node.value.includes('++')) {
          next.push(node as never);
          continue;
        }
        const parts = node.value.split(/\+\+([^+\n]+)\+\+/g);
        parts.forEach((value, i) => {
          if (!value) return;
          const text = { type: 'text' as const, value };
          next.push(
            i % 2 === 0
              ? text
              : {
                  type: 'element',
                  tagName: 'u',
                  properties: {},
                  children: [text],
                },
          );
        });
      }
      parent.children = next;
    }
    visit(tree);
  };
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

const remarkPlugins: Options['remarkPlugins'] = [remarkGfm, remarkMath];
const blockPlugins: NonNullable<Options['rehypePlugins']> = [
  rehypeStandaloneDisplayMath,
  [
    rehypeKatex,
    {
      throwOnError: false,
      strict: false,
      trust: false,
      maxExpand: 1000,
      maxSize: 50,
    },
  ],
];
const inlinePlugins: Options['rehypePlugins'] = [...blockPlugins, rehypeInlineContent];

/**
 * RichLessonContent — Trình hiển thị thống nhất Markdown + KaTeX an toàn
 * cho bài giảng, trọng tâm, câu hỏi, phương án, lời giải và AI output.
 */
export const RichLessonContent = memo(function RichLessonContent({
  content,
  mode = 'block',
  className = '',
  resolveAssetImage,
}: RichLessonContentProps) {
  if (!content?.trim()) return null;

  const normalized = normalizeMathMarkdown(content);
  const inline = mode === 'inline';
  const Wrapper = inline ? 'span' : 'div';
  const plugins = inline
    ? inlinePlugins
    : resolveAssetImage
      ? [rehypeUnderline, ...blockPlugins]
      : blockPlugins;

  return (
    <Wrapper
      className={`scholyx-rich-content min-w-0 break-words text-slate-200 leading-relaxed${
        inline ? ' scholyx-rich-inline' : ''
      }${className ? ` ${className}` : ''}`}
    >
      <Markdown
        skipHtml
        urlTransform={(url, key, node) => {
          const id = /^scholyx-asset:([0-9a-f-]{36})$/i.exec(url)?.[1];
          if (id && key === 'src' && node.tagName === 'img') {
            return resolveAssetImage?.(id) ?? '';
          }
          return defaultUrlTransform(url);
        }}
        remarkPlugins={remarkPlugins}
        rehypePlugins={plugins}
        components={{
          img: SafeMarkdownImage,
        }}
      >
        {normalized}
      </Markdown>
    </Wrapper>
  );
});
