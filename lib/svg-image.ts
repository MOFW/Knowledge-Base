import { SaxesParser } from "saxes";
import { Problem } from "@/domain/problem";
import { maxSvgBytes } from "@/lib/inline-svg";

const namespace = "http://www.w3.org/2000/svg";
const elements = new Set(`svg g defs title desc rect circle ellipse line polyline polygon path text tspan
  marker clipPath mask pattern linearGradient radialGradient stop symbol use`.split(/\s+/));
const attributes = new Set(`id version viewBox preserveAspectRatio width height x y x1 x2 y1 y2 dx dy cx cy r rx ry fx fy fr
  d points pathLength transform rotate opacity fill fill-opacity fill-rule paint-order stroke stroke-width stroke-opacity
  stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit color vector-effect
  font-family font-size font-weight font-style text-anchor dominant-baseline alignment-baseline baseline-shift
  letter-spacing textLength lengthAdjust marker-start marker-mid marker-end markerWidth markerHeight
  markerUnits refX refY orient clip-path clip-rule clipPathUnits mask maskUnits maskContentUnits
  patternUnits patternContentUnits patternTransform gradientUnits gradientTransform spreadMethod offset stop-color
  stop-opacity role aria-label aria-labelledby aria-describedby xml:space xml:lang`.split(/\s+/));
const localReference = /^#[a-zA-Z_][\w.-]*$/;
const localPaint = /^url\(#[a-zA-Z_][\w.-]*\)$/;
const paintAttributes = new Set(["fill", "stroke", "color", "marker-start", "marker-mid", "marker-end", "clip-path", "mask", "stop-color"]);
const themeStyle = /^\s*@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)\s*\{([\s\S]+)\}\s*$/;
const themeRule = /\s*#[a-zA-Z_][\w-]*\s*\{\s*(?:(?:fill|stroke|color|stop-color)\s*:\s*#[0-9a-fA-F]{6}\s*;\s*)+\}/y;

function validThemeStyle(style: string) {
  if (new TextEncoder().encode(style).byteLength > 4096) return false;
  const rules = themeStyle.exec(style)?.[1].trim();
  if (!rules) return false;
  themeRule.lastIndex = 0;
  while (themeRule.exec(rules)) {
    if (themeRule.lastIndex === rules.length) return true;
  }
  return false;
}

export function validateSvg(bytes: Uint8Array) {
  if (bytes.byteLength > maxSvgBytes) throw new Problem(413, "TOO_LARGE", "SVG 大小不能超过 128 KiB。");
  const invalid = () => { throw new Problem(422, "INVALID_SVG", "请使用 UTF-8 静态 SVG 和基本绘图元素。主题规则仅允许在深色媒体查询中为单个 ID 设置十六进制颜色。"); };
  let source: string;
  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return invalid();
  }
  const parser = new SaxesParser({ xmlns: true });
  let depth = 0;
  let style: string | undefined;
  let inStyle = false;
  parser.on("error", invalid);
  parser.on("doctype", invalid);
  parser.on("processinginstruction", invalid);
  parser.on("comment", () => { if (inStyle) invalid(); });
  function appendStyle(text: string) {
    if (inStyle) style += text;
  }
  parser.on("text", appendStyle);
  parser.on("cdata", appendStyle);
  parser.on("xmldecl", ({ encoding, version }) => {
    if ((encoding && encoding.toLowerCase() !== "utf-8") || version !== "1.0") invalid();
  });
  parser.on("opentag", ({ uri, local, attributes: tagAttributes }) => {
    depth++;
    if (uri !== namespace || inStyle || (depth === 1 && local !== "svg") || depth > 64) invalid();
    if (local === "style") {
      if (depth !== 2 || style !== undefined || Object.keys(tagAttributes).length) invalid();
      style = "";
      inStyle = true;
      return;
    }
    if (!elements.has(local)) invalid();
    for (const { name, value, uri } of Object.values(tagAttributes)) {
      if (uri === "http://www.w3.org/2000/xmlns/") continue;
      if (name === "href" || name === "xlink:href") {
        if (!localReference.test(value)) invalid();
        continue;
      }
      if (!attributes.has(name)) invalid();
      if (paintAttributes.has(name) && !/^[\w#%.,+() -]+$/.test(value)) invalid();
      if (paintAttributes.has(name) && /url\s*\(/i.test(value) && !localPaint.test(value)) invalid();
    }
  });
  parser.on("closetag", () => {
    if (inStyle) inStyle = false;
    depth--;
  });
  parser.write(source).close();
  if (style !== undefined && !validThemeStyle(style)) invalid();
  return style;
}
