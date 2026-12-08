import type { MathModel } from "@/domain/math-model";
import { compileMathExpression } from "@/lib/math-expression";

type Coordinate = number | null;
type Point = [Coordinate, Coordinate, Coordinate];
type FinitePoint = [number, number] | [number, number, number];

export type SampledShape =
  | { kind: "line" | "point"; points: Point[] }
  | { kind: "surface"; grid: Point[][] }
  | { kind: "vector"; from: FinitePoint; to: FinitePoint };

const curveSteps = 401;
const surfaceSteps = 41;
const maxSample = 1e8;
const at = ([min, max]: [number, number], count: number) =>
  Array.from({ length: count }, (_, index) => min + (max - min) * (index / (count - 1)));
const boundedPoint = (x: number, y: number, z = 0): Point =>
  [x, y, z].every((coordinate) => Math.abs(coordinate) <= maxSample) ? [x, y, z] : [null, null, null];

function curve(range: [number, number], evaluate: (t: number) => Point) {
  const parameters = at(range, curveSteps);
  const points = parameters.map(evaluate);
  // A midpoint far from both endpoints is likely a pole inside this segment.
  // Keep invalid samples as gaps, without joining across a typical asymptote.
  return points.flatMap((point, index): Point[] => {
    const previous = points[index - 1];
    if (!previous || point[0] === null || previous[0] === null) return [point];
    const mid = evaluate((parameters[index] + parameters[index - 1]) / 2);
    const discontinuous = mid.some((value, axis) => {
      const a = previous[axis]!;
      const b = point[axis]!;
      return value === null || Math.abs(value - (a + b) / 2) > 2 * Math.max(Math.abs(a - b), 1e-10);
    });
    return discontinuous ? [[null, null, null], point] : [point];
  });
}

export function sampleShape(object: MathModel["objects"][number]): SampledShape {
  switch (object.type) {
    case "function": {
      const f = compileMathExpression(object.expression, ["x"]);
      return { kind: "line", points: curve(object.xRange, (x) => boundedPoint(x, f(x, 0))) };
    }
    case "plane":
    case "surface": {
      const f = compileMathExpression(object.expression, ["x", "y"]);
      const xs = at(object.xRange, object.type === "plane" ? 2 : surfaceSteps);
      return { kind: "surface", grid: at(object.yRange, xs.length)
        .map((y) => xs.map((x) => boundedPoint(x, y, f(x, y)))) };
    }
    case "parametricCurve": {
      const x = compileMathExpression(object.x, ["t"]);
      const y = compileMathExpression(object.y, ["t"]);
      const z = object.z ? compileMathExpression(object.z, ["t"]) : () => 0;
      return { kind: "line", points: curve(object.tRange, (t) => boundedPoint(x(t, 0), y(t, 0), z(t, 0))) };
    }
    case "parametricSurface": {
      const x = compileMathExpression(object.x, ["u", "v"]);
      const y = compileMathExpression(object.y, ["u", "v"]);
      const z = compileMathExpression(object.z, ["u", "v"]);
      const us = at(object.uRange, surfaceSteps);
      return { kind: "surface", grid: at(object.vRange, surfaceSteps)
        .map((v) => us.map((u) => boundedPoint(x(u, v), y(u, v), z(u, v)))) };
    }
    case "point": return { kind: "point", points: [boundedPoint(object.at[0], object.at[1], object.at[2])] };
    case "segment": return { kind: "line", points: [
      boundedPoint(object.from[0], object.from[1], object.from[2]),
      boundedPoint(object.to[0], object.to[1], object.to[2]),
    ] };
    case "vector": return { kind: "vector", from: object.from, to: object.to };
  }
}
