import type { Element, ElementContent, Root } from "hast";
import { isInlineSvgPath } from "@/lib/inline-svg";
import { isMathModelPath } from "@/lib/math-model-reference";

function hasClass(node: Element | undefined, name: string) {
  return Array.isArray(node?.properties.className) && node.properties.className.includes(name);
}

function standaloneImage(node: Element | undefined) {
  if (node?.tagName !== "p" || node.children.length !== 1) return;
  const [image] = node.children;
  if (image.type === "element" && image.tagName === "img") return image;
}

function isPlainProse(node: ElementContent, allowMath: boolean): boolean {
  if (node.type === "text") return true;
  if (node.type !== "element") return false;
  // KaTeX exposes its own overflow boundaries. Treat each inline formula as a unit.
  if (hasClass(node, "inline-math")) return allowMath;
  if (node.tagName === "a" && typeof node.properties.href === "string" && isMathModelPath(node.properties.href)) return false;
  return /^(p|a|em|strong|del|code|br)$/.test(node.tagName)
    && node.children.every((child) => isPlainProse(child, allowMath));
}

export function pairSvgProse() {
  return (tree: Root) => {
    // Only root siblings participate. Run after assigning anchors and inserting
    // featured examples or explanation panels, so those blocks are hard boundaries.
    const blocks = tree.children.flatMap((node, index) => node.type === "element" ? [{ node, index }] : []);
    let nextStart = blocks.length;
    for (let end = blocks.length - 1; end > 0; end--) {
      const image = standaloneImage(blocks[end].node);
      if (typeof image?.properties.src !== "string" || !isInlineSvgPath(image.properties.src)) continue;
      if (standaloneImage(blocks[end - 1].node) || standaloneImage(blocks[end + 1]?.node)) continue;

      const start = end - (hasClass(blocks[end - 1].node, "katex-display") ? 2 : 1);
      const prose = blocks[start]?.node;
      if (prose?.tagName !== "p" || !isPlainProse(prose, true)) continue;

      // Let adjacent ordinary paragraphs flow along the figure. Stop at the
      // next figure's own lead paragraph or any complex block.
      let tail = end;
      while (tail + 1 < nextStart) {
        const after = blocks[tail + 1].node;
        if (after.tagName !== "p" || !isPlainProse(after, false)) break;
        tail++;
      }
      const first = blocks[start].index;
      const last = blocks[tail].index;
      const figure = blocks[end].node;
      figure.properties.className = ["svg-prose-figure"];
      tree.children.splice(first, last - first + 1, {
        type: "element", tagName: "div", properties: { dataSvgProse: true },
        children: [{
          type: "element", tagName: "div", properties: { className: ["svg-prose-text"] },
          children: blocks.slice(start, end).map(({ node }) => node),
        }, figure, ...blocks.slice(end + 1, tail + 1).map(({ node }) => node)],
      });
      nextStart = start;
      end = start;
    }
  };
}
