import { z } from "zod";
import { compileMathExpression, maxExpressionLength } from "@/lib/math-expression";

const coordinate = z.number().finite().min(-1e6).max(1e6);
const range = z.tuple([coordinate, coordinate]).refine(([a, b]) => a < b, "请按从小到大的顺序填写定义域或轴范围。");
const point = z.union([z.tuple([coordinate, coordinate]), z.tuple([coordinate, coordinate, coordinate])]);
const label = z.string().trim().min(1).max(80).regex(/^[^<>\x00-\x1f\x7f]+$/);
export const modelColors = ["blue", "green", "orange", "purple", "red", "teal"] as const;
const style = {
  name: label.optional(),
  color: z.union([z.enum(modelColors), z.string().regex(/^#[0-9a-fA-F]{6}$/)]).optional(),
  opacity: z.number().finite().min(0.05).max(1).optional(),
};
const expr = (variables: string[]) => z.string().trim().min(1).max(maxExpressionLength)
  .refine((value) => {
    try { compileMathExpression(value, variables); return true; } catch { return false; }
  }, `请输入有效表达式。此处的变量为 ${variables.join("、")}。`);
const xyFunction = { ...style, expression: expr(["x", "y"]), xRange: range, yRange: range };
const parametric = (variables: string[]) => ({ ...style, x: expr(variables), y: expr(variables) });
const modelObject = z.discriminatedUnion("type", [
  z.object({ ...style, type: z.literal("function"), expression: expr(["x"]), xRange: range }).strict(),
  z.object({ type: z.literal("surface"), ...xyFunction }).strict(),
  z.object({ type: z.literal("plane"), ...xyFunction }).strict(),
  z.object({ ...parametric(["t"]), type: z.literal("parametricCurve"), z: expr(["t"]).optional(), tRange: range }).strict(),
  z.object({ ...parametric(["u", "v"]), type: z.literal("parametricSurface"), z: expr(["u", "v"]), uRange: range, vRange: range }).strict(),
  z.object({ ...style, type: z.literal("point"), at: point }).strict(),
  z.object({ ...style, type: z.literal("segment"), from: point, to: point }).strict(),
  z.object({ ...style, type: z.literal("vector"), from: point, to: point }).strict(),
]);

export const mathModelSchema = z.object({
  version: z.literal(1),
  dimension: z.union([z.literal(2), z.literal(3)]),
  axes: z.object({ xRange: range.optional(), yRange: range.optional(), zRange: range.optional(),
    showAxes: z.boolean().optional(), showGrid: z.boolean().optional() }).strict().optional(),
  view: z.object({ azimuth: z.number().finite().min(-360).max(360),
    elevation: z.number().finite().min(-89).max(89),
    distance: z.number().finite().min(1).max(4).optional() }).strict().optional(),
  objects: z.array(modelObject).min(1).max(8),
}).strict().superRefine(({ dimension, axes, view, objects }, ctx) => {
  const mismatch = (path: (number | string)[]) =>
    ctx.addIssue({ code: "custom", path, message: "坐标和视角须与模型维度一致。" });
  if (dimension === 2 && axes?.zRange) mismatch(["axes", "zRange"]);
  if (dimension === 2 && view) mismatch(["view"]);
  objects.forEach((object, index) => {
    const path = ["objects", index];
    switch (object.type) {
      case "function": if (dimension !== 2) mismatch(path); break;
      case "surface":
      case "plane":
      case "parametricSurface": if (dimension !== 3) mismatch(path); break;
      case "parametricCurve": if (Boolean(object.z) !== (dimension === 3)) mismatch([...path, "z"]); break;
      case "point": if (object.at.length !== dimension) mismatch([...path, "at"]); break;
      case "segment":
      case "vector":
        if (object.from.length !== dimension) mismatch([...path, "from"]);
        if (object.to.length !== dimension) mismatch([...path, "to"]);
        if (object.type === "vector" && object.from.every((value, axis) => value === object.to[axis])) {
          ctx.addIssue({ code: "custom", path, message: "向量的起点和终点须不同。" });
        }
    }
  });
});

export type MathModel = z.infer<typeof mathModelSchema>;
