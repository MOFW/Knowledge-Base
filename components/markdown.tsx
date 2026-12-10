import cpp from "highlight.js/lib/languages/cpp";
import type { Element, ElementContent, Root } from "hast";
import ReactMarkdown, { type Options } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { isInlineSvgPath } from "@/lib/inline-svg";
import { isMathModelPath } from "@/lib/math-model-reference";
import { katexOptions } from "@/lib/math-rendering";
import { noteMathMarkdown } from "@/lib/note-math";
import { AppLink } from "./app-link";
import { InlineMathModel } from "./math-model";
import { pairSvgProse } from "./svg-prose-markdown";
import { SvgProsePair } from "./svg-prose-pair";

const studyBlocks = {
  DEFINITION: { label: "定义", kind: "definition" }, 定义: { label: "定义", kind: "definition" },
  THEOREM: { label: "定理", kind: "theorem" }, 定理: { label: "定理", kind: "theorem" },
  PROOF: { label: "证明", kind: "proof" }, 证明: { label: "证明", kind: "proof" },
  EXAMPLE: { label: "例题", kind: "example" }, 例题: { label: "例题", kind: "example" },
  NOTE: { label: "注意", kind: "note" }, 注意: { label: "注意", kind: "note" },
  DETAILS: { label: "补充解释", kind: "details" }, 补充: { label: "补充解释", kind: "details" },
} as const;

const noteFolds = {
  定理证明: { label: "定理证明", kind: "proof" },
  公式推导: { label: "公式推导", kind: "derivation" },
  原理解释: { label: "原理解释", kind: "principle" },
  方法与技巧: { label: "方法与技巧", kind: "technique" },
  补充说明: { label: "补充说明", kind: "details" },
} as const;

// Only these authored blockquote markers produce containers. Raw HTML remains disabled.
function studyCallouts({ noteBody = false }: { noteBody?: boolean } = {}) {
  return (tree: Root) => {
    let foldCount = 0;
    function visit(parent: Root | Element) {
      for (const node of parent.children) {
        if (node.type !== "element") continue;
        if (node.tagName === "blockquote") {
          const paragraph = node.children.find((child) => child.type === "element" && child.tagName === "p");
          const first = paragraph?.type === "element" ? paragraph.children[0] : undefined;
          const match = first?.type === "text" ? /^\[!([A-Z]+|[\p{Script=Han}]+)\](?:[ \t]+([^\n]*))?(?:\n|$)/u.exec(first.value) : null;
          if (match && paragraph?.type === "element" && first?.type === "text") {
            const fold = noteBody && Object.hasOwn(noteFolds, match[1]) ? noteFolds[match[1] as keyof typeof noteFolds] : undefined;
            const legacy = Object.hasOwn(studyBlocks, match[1]) ? studyBlocks[match[1] as keyof typeof studyBlocks] : undefined;
            const block = fold ?? legacy;
            if (block) {
              const collapsible = Boolean(fold) || block.kind === "proof" || block.kind === "details";
              const classes = ["study-callout", `study-${block.kind}`];
              if (noteBody && collapsible) classes.push("note-fold");
              const suffix = match[2]?.trim();
              const body = first.value.slice(match[0].length);
              first.value = fold && suffix ? [suffix, body].filter(Boolean).join("\n") : body;
              if (!first.value) paragraph.children.shift();
              if (!paragraph.children.length) node.children = node.children.filter((child) => child !== paragraph);
              node.tagName = collapsible ? "details" : "section";
              node.properties = { className: classes, ...(noteBody && collapsible && { id: `study-fold-${++foldCount}` }) };
              node.children.unshift({
                type: "element", tagName: collapsible ? "summary" : "div",
                properties: { className: ["study-callout-title"] },
                children: [{ type: "text", value: !fold && suffix ? `${block.label} · ${suffix}` : block.label }],
              });
            }
          }
        }
        visit(node);
      }
    }
    visit(tree);
  };
}

function safeLink(url: string) {
  if (/^(https?:\/\/|mailto:|#)/i.test(url)) return url;
  if (url.startsWith("/") && !url.startsWith("//") && !url.includes("\\")) return url;
  return undefined;
}

function modelCaption(node: ElementContent): string {
  if (node.type === "text") return node.value;
  return node.type === "element" ? node.children.map(modelCaption).join("") : "";
}

function formatMath() {
  function visit(parent: Root | Element) {
    for (const node of parent.children) {
      if (node.type !== "element") continue;
      const classes = node.properties.className;
      if (Array.isArray(classes) && classes.includes("katex-display")) {
        Object.assign(node.properties, { tabIndex: 0, role: "region", ariaLabel: "可滚动公式" });
      } else if (Array.isArray(classes) && classes.includes("katex")) {
        const math: Element = { ...node, properties: { ...node.properties } };
        node.properties = { className: ["inline-math"] };
        node.children = [math];
      } else {
        visit(node);
      }
    }
  }
  return visit;
}

export const markdownOptions = {
  skipHtml: true,
  remarkPlugins: [remarkGfm, remarkMath],
  rehypePlugins: [
    studyCallouts,
    [rehypeKatex, katexOptions],
    [rehypeHighlight, { languages: { cpp }, aliases: { cpp: ["c++", "cxx"] } }],
    formatMath,
  ],
  urlTransform: (url, key) => key === "href" ? safeLink(url) : key === "src" && isInlineSvgPath(url) ? url : undefined,
  components: {
    // ReactMarkdown supplies the source node alongside the native anchor attributes.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    a: ({ node, href, children, ...props }) => href ? <AppLink href={href} {...props}>{children}</AppLink> : <span>{children}</span>,
    p: ({ node, ...props }) => {
      const child = node?.children.length === 1 ? node.children[0] : undefined;
      const path = child?.type === "element" && child.tagName === "a" ? child.properties.href : undefined;
      return child && typeof path === "string" && isMathModelPath(path)
        ? <InlineMathModel path={path} caption={modelCaption(child)} id={props.id} tabIndex={props.tabIndex} />
        : <p {...props} />;
    },
    div: ({ node, ...props }) => node?.properties.dataSvgProse
      ? <SvgProsePair>{props.children}</SvgProsePair> : <div {...props} />,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    details: ({ node, ...props }) => <details {...props} suppressHydrationWarning />,
    img: ({ src, alt }) => typeof src === "string" && isInlineSvgPath(src)
      // eslint-disable-next-line @next/next/no-img-element -- owner-authenticated local SVG
      ? <img src={src} alt={alt ?? ""} loading="lazy" decoding="async" />
      : <span>{alt ? `[图片：${alt}]` : "[图片]"}</span>,
    pre: ({ children }) => <pre tabIndex={0} role="region" aria-label="可滚动代码块">{children}</pre>,
    table: ({ children }) => <div className="table-scroll" tabIndex={0} role="region" aria-label="可滚动表格"><table>{children}</table></div>,
  },
} satisfies Options;

export const noteRehypePlugins: NonNullable<Options["rehypePlugins"]> = [
  [studyCallouts, { noteBody: true }], ...markdownOptions.rehypePlugins.slice(1),
];

export function Markdown({ source, noteBody, svgProse }: { source: string; noteBody?: boolean; svgProse?: boolean }) {
  const plugins = noteBody ? noteRehypePlugins : markdownOptions.rehypePlugins;
  return <div className="markdown"><ReactMarkdown {...markdownOptions}
    rehypePlugins={svgProse && source.includes("?inline=svg") ? [...plugins, pairSvgProse] : plugins}>{noteBody ? noteMathMarkdown(source) : source}</ReactMarkdown></div>;
}
