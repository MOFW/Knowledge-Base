import type { Nodes } from "mdast";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath).freeze();
const protectedNodes = new Set(["code", "inlineCode", "math", "inlineMath", "html",
  "definition", "link", "linkReference", "image", "imageReference"]);
const displayLine = /^((?: {0,3}>[ \t]?)* {0,3})\\([\[\]])(?:[ \t]*)\r?$/gm;
const shortDisplay = /^((?: {0,3}>[ \t]?)* {0,3})\\\[([^$\r\n]+?)(?<!\\)\\\][ \t]*(?=\r?$)/gm;
const inlineMath = /(?<![\\$])\\\(([^$\r\n]+?)(?<!\\)\\\)(?!\$)/g;

// Only adapt the reader's input. Stored Markdown and the editor retain the original text.
export function noteMathMarkdown(source: string) {
  if (!source.includes("\\(") && !source.includes("\\[")) return source;
  const protectedRanges: { start: number; end: number }[] = [];
  function visit(node: Nodes) {
    if (protectedNodes.has(node.type)) {
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (start !== undefined && end !== undefined) protectedRanges.push({ start, end });
    } else if ("children" in node) {
      node.children.forEach(visit);
    }
  }
  visit(parser.parse(source));

  const candidate = (start: number, end: number) =>
    !protectedRanges.some((range) => range.start < end && start < range.end);
  const changes: { start: number; end: number; value: string }[] = [];
  const display = (prefix: string, math: string, newline: string) =>
    [prefix.trimEnd(), prefix + "$$", math, prefix + "$$", prefix.trimEnd()].join(newline);
  let opening: RegExpMatchArray | undefined;
  for (const delimiter of source.matchAll(displayLine)) {
    if (delimiter[2] === "[") {
      opening = delimiter;
      continue;
    }
    if (!opening || opening[1].trimEnd() !== delimiter[1].trimEnd()) continue;
    const start = opening.index!;
    const end = delimiter.index! + delimiter[0].length;
    const prefix = opening[1];
    const newline = opening[0].endsWith("\r") ? "\r\n" : "\n";
    const math = source.slice(start + opening[0].length + 1, delimiter.index! - newline.length);
    if (math.trim() && !math.includes("$") && candidate(start, end) &&
        (!prefix.includes(">") || math.split(/\r?\n/).every((line) => line.startsWith(prefix.trimEnd())))) {
      changes.push({ start, end, value: display(prefix, math, newline) });
    }
    opening = undefined;
  }
  for (const match of source.matchAll(shortDisplay)) {
    const start = match.index!;
    const end = start + match[0].length;
    if (match[2].trim() && candidate(start, end) && !changes.some((change) => change.start < end && start < change.end)) {
      const newline = source[end] === "\r" ? "\r\n" : "\n";
      changes.push({ start, end, value: display(match[1], match[1] + match[2], newline) });
    }
  }
  for (const match of source.matchAll(inlineMath)) {
    const start = match.index!;
    const end = start + match[0].length;
    if (match[1].trim() && !match[1].includes("\\(") && candidate(start, end) &&
        !changes.some((change) => change.start <= start && end <= change.end)) {
      changes.push({ start, end, value: "$" + match[1] + "$" });
    }
  }
  let offset = 0;
  let rendered = "";
  for (const change of changes.sort((a, b) => a.start - b.start)) {
    rendered += source.slice(offset, change.start) + change.value;
    offset = change.end;
  }
  return rendered + source.slice(offset);
}
