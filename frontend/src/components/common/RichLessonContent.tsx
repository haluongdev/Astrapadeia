import React, { memo } from "react";
import Markdown, { type Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import type { Element, Root } from "hast";
import type { VFile } from "vfile";

interface RichLessonContentProps {
  content?: string | null;
  mode?: "inline" | "block";
  className?: string;
}

// remark-math parses a standalone $$formula$$ on one line as text math.
// Promote only those already-parsed nodes; never rewrite source or inspect code spans.
function rehypeStandaloneDisplayMath() {
  return (tree: Root, file: VFile) => {
    const source = String(file);
    function visit(parent: Root | Element) {
      for (const node of parent.children) {
        if (node.type !== "element") continue;
        const [code] = node.children;
        if (
          node.tagName === "p" &&
          node.children.length === 1 &&
          code.type === "element" &&
          code.tagName === "code" &&
          Array.isArray(code.properties.className) &&
          code.properties.className.includes("math-inline")
        ) {
          const { start, end } = code.position ?? {};
          if (
            start?.offset !== undefined &&
            end?.offset !== undefined &&
            start.line === end.line
          ) {
            const raw = source.slice(start.offset, end.offset);
            if (raw.startsWith("$$") && raw.endsWith("$$")) {
              node.tagName = "pre";
              code.properties.className = ["language-math", "math-display"];
            }
          }
        }
        visit(node);
      }
    }
    visit(tree);
  };
}

const flowTags = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "pre",
  "ul",
  "ol",
  "li",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "section",
  "div",
  "hr",
]);

// Compact slots can be inside a <p>, <span> or button. Keep phrasing-only
// markup (including KaTeX's spans/MathML) and don't nest interactive controls.
function rehypeInlineContent() {
  return (tree: Root) => {
    function visit(parent: Root | Element) {
      for (const node of parent.children) {
        if (node.type !== "element") continue;
        if (node.tagName === "input") {
          node.children = [
            { type: "text", value: node.properties.checked ? "☑ " : "☐ " },
          ];
        }
        if (
          flowTags.has(node.tagName) ||
          node.tagName === "a" ||
          node.tagName === "input"
        ) {
          node.tagName = "span";
          node.properties = {};
        }
        visit(node);
      }
    }
    visit(tree);
  };
}

const remarkPlugins: Options["remarkPlugins"] = [remarkGfm, remarkMath];
const blockPlugins: NonNullable<Options["rehypePlugins"]> = [
  rehypeStandaloneDisplayMath,
  [rehypeKatex, { trust: false, maxExpand: 1000, maxSize: 50 }],
];
const inlinePlugins: Options["rehypePlugins"] = [
  ...blockPlugins,
  rehypeInlineContent,
];

/** One Markdown → KaTeX pipeline for lessons, assessments, and AI output. */
export const RichLessonContent = memo(function RichLessonContent({
  content,
  mode = "block",
  className = "",
}: RichLessonContentProps) {
  if (!content?.trim()) return null;

  const inline = mode === "inline";
  const Wrapper = inline ? "span" : "div";
  return (
    <Wrapper
      className={`scholyx-rich-content min-w-0 break-words${inline ? " scholyx-rich-inline" : ""} ${className}`}
    >
      <Markdown
        skipHtml
        remarkPlugins={remarkPlugins}
        rehypePlugins={inline ? inlinePlugins : blockPlugins}
      >
        {content}
      </Markdown>
    </Wrapper>
  );
});
