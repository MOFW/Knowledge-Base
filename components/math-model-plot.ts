import Plotly from "plotly.js-gl3d-dist-min";
import type { Camera, Data, Layout, LayoutAxis, PlotData, PlotlyHTMLElement, Scene } from "plotly.js";
import type { MathModel } from "@/domain/math-model";
import { sampleShape, type SampledShape } from "@/lib/math-model-samples";

const palettes = {
  blue: ["#276ca6", "#72b9ef"], green: ["#3a7745", "#8ed498"], orange: ["#a95a24", "#f5af71"],
  purple: ["#7456a9", "#ba9be9"], red: ["#ae4051", "#f28f9b"], teal: ["#237f7a", "#6bcfc6"],
} as const;
const defaultColors = Object.keys(palettes) as (keyof typeof palettes)[];
const transparent = "rgba(0,0,0,0)";
const axisKeys = ["x", "y", "z"] as const;
const noRoom = new Set<() => void>();
let plots = 0;

async function reservePlot(signal: AbortSignal) {
  while (plots >= 4 && !signal.aborted) {
    await new Promise<void>((resolve) => {
      const wake = () => {
        noRoom.delete(wake);
        signal.removeEventListener("abort", wake);
        resolve();
      };
      noRoom.add(wake);
      signal.addEventListener("abort", wake, { once: true });
    });
  }
  signal.throwIfAborted();
  plots++;
  return () => {
    plots--;
    noRoom.values().next().value?.();
  };
}

type MathObject = MathModel["objects"][number];
function surfaceContours(shape: Extract<SampledShape, { kind: "surface" }>, object: MathObject) {
  const contour = ([min, max]: Range, count: number) => {
    const size = (max - min) / (count + 1);
    if (!Number.isFinite(size) || size <= 0) return;
    return { show: true, highlight: false, color: "rgba(28,52,59,.57)", width: 1,
      start: min + size, end: min + (count + .01) * size, size };
  };
  if (object.type === "surface") return { x: contour(object.xRange, 3), y: contour(object.yRange, 3) };
  if (object.type !== "parametricSurface") return;
  const points = shape.grid.flat();
  const extent = (axis: 1 | 2): Range => {
    const values = points.flatMap((point) => point[axis] === null ? [] : [point[axis]]);
    return [Math.min(...values), Math.max(...values)];
  };
  return { y: contour(extent(1), 1), z: contour(extent(2), 3) };
}

function trace(shape: SampledShape, is3D: boolean, color: string, object: MathObject, span: number): Data[] {
  const { opacity = 1, type } = object;
  const base = { opacity, showlegend: false, hoverinfo: "skip" } as const;
  const colorscale: PlotData["colorscale"] = [[0, color], [1, color]];
  if (shape.kind === "surface") {
    const axis = (i: number) => shape.grid.map((row) => row.map((point) => point[i]));
    const plane = type === "plane";
    const surface = { ...base, type: "surface", x: axis(0), y: axis(1), z: axis(2),
      colorscale, showscale: false, connectgaps: false,
      // The gl3d material's key light is placed in its camera-space coordinates.
      lighting: { ambient: plane ? .76 : .48, diffuse: plane ? .2 : .51, specular: .07,
        roughness: .9, fresnel: .025 },
      lightposition: { x: -8000, y: 4500, z: -9500 },
    } satisfies Data & { lighting: Record<string, number>; lightposition: Record<string, number> };
    // The Plotly type package only declares the 2D contour trace's contour options.
    const contours = opacity >= .7 && !plane ? surfaceContours(shape, object) : undefined;
    return [{ ...surface, contours } as Data];
  }
  if (shape.kind === "vector") {
    const { from, to } = shape;
    const line = { color, width: is3D ? 4.5 : 2.6 };
    const x = [from[0], to[0]], y = [from[1], to[1]];
    if (!is3D) {
      const marker = { color, size: [0, 13], symbol: ["circle", "arrow"], angleref: "previous" } as const;
      return [{ ...base, type: "scatter", mode: "lines+markers", x, y, line,
        marker: { ...marker, symbol: [...marker.symbol], size: [...marker.size] } }];
    }
    const delta = axisKeys.map((_, index) => to[index]! - from[index]!);
    const length = Math.hypot(...delta);
    const headFraction = length ? Math.min(.17, .095 * span / length) : 0;
    const tip = delta.map((value) => value * headFraction);
    const head = { type: "cone", x: [to[0]], y: [to[1]], z: [to[2]!],
      u: [tip[0]], v: [tip[1]], w: [tip[2]],
      sizemode: "raw", sizeref: 1, anchor: "tip", colorscale, showscale: false, showlegend: false,
      opacity, hoverinfo: "skip", lighting: { ambient: .84, diffuse: .25, specular: 0 },
    } satisfies Data & {
        u: number[]; v: number[]; w: number[]; sizemode: "raw"; sizeref: number; anchor: "tip";
        lighting: Record<string, number>;
      };
    const shaft = { ...base, type: "scatter3d", mode: "lines+markers", line,
      marker: { color, size: [3, 0] },
      x: [from[0], to[0] - tip[0] * .8], y: [from[1], to[1] - tip[1] * .8],
      z: [from[2]!, to[2]! - tip[2] * .8],
    } satisfies Data;
    return length ? [shaft, head] : [shaft];
  }
  const { points, kind } = shape;
  return [{
    ...base, type: is3D ? "scatter3d" : "scatter", mode: kind === "point" ? "markers" : "lines",
    x: points.map(([x]) => x), y: points.map(([, y]) => y), ...(is3D && { z: points.map(([, , z]) => z) }),
    marker: { color, size: is3D ? 8 : 6, line: { color: "#fffefa", width: 1.2 } },
    line: { color, width: is3D ? 4 : 2.6 }, connectgaps: false,
  }];
}

type Range = [number, number];
type FullPlot = PlotlyHTMLElement & {
  _fullLayout: {
    xaxis?: { range: Range }; yaxis?: { range: Range };
    scene?: { _scene?: { getCamera(): MathCamera } };
  };
};
const zoomRange = ([a, b]: Range, factor: number): Range => {
  const center = (a + b) / 2;
  const half = (b - a) * factor / 2;
  return [center - half, center + half];
};

function sceneScale(model: MathModel, shapes: SampledShape[]) {
  const bounds: Range[] = axisKeys.map(() => [Infinity, -Infinity]);
  for (const shape of shapes) {
    const points = shape.kind === "vector" ? [shape.from, shape.to] : shape.kind === "surface" ? shape.grid.flat() : shape.points;
    for (const point of points) {
      point.forEach((value, index) => {
        if (value === null) return;
        bounds[index][0] = Math.min(bounds[index][0], value);
        bounds[index][1] = Math.max(bounds[index][1], value);
      });
    }
  }
  const explicit = [model.axes?.xRange, model.axes?.yRange, model.axes?.zRange];
  const spanOf = ([min, max]: Range) => max - min;
  const span = Math.max(...bounds.map((range, i) => spanOf(explicit[i] ?? range)), 0) || 2;
  const ranges = bounds.map((range, i): Range => {
    if (explicit[i]) return explicit[i];
    const [min, max] = range;
    const center = Number.isFinite(min) ? (min + max) / 2 : 0;
    const half = Math.max(spanOf(range) * .53, span * .09);
    return [center - half, center + half];
  });
  const [x, y, z] = ranges.map(spanOf);
  const horizontal = Math.max(x, y);
  const hasSurface = model.objects.some(({ type }) => type === "surface");
  const metricObject = model.objects.some(({ type }) => type === "parametricSurface" || type === "segment" || type === "vector");
  const zScale = hasSurface && !metricObject && z > 1.35 * horizontal ? .82 * horizontal / z : 1;
  const normalizer = 1.15 / Math.max(horizontal, z * zScale);
  return { ranges, span, zScale, aspectratio: { x: x * normalizer, y: y * normalizer, z: z * zScale * normalizer } };
}

type MathCamera = Camera & { projection: { type: "orthographic" } };
function camera(view: MathModel["view"]): MathCamera {
  const azimuth = (view?.azimuth ?? -38) * Math.PI / 180;
  const elevation = (view?.elevation ?? 33) * Math.PI / 180;
  const r = view?.distance ?? 1.73;
  return {
    center: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 },
    projection: { type: "orthographic" },
    eye: { x: r * Math.cos(elevation) * Math.cos(azimuth),
      y: r * Math.cos(elevation) * Math.sin(azimuth), z: r * Math.sin(elevation) },
  };
}

export type PlotControls = { zoom: (factor: number) => void; reset: () => void };
export type PlotDispose = () => void;
export type PlotPresentation = {
  dimension: MathModel["dimension"];
  legend: { name: string; paint: readonly [string, string]; type: MathObject["type"] }[];
  zScale: number;
};

export async function mountMathPlot(host: HTMLDivElement, model: MathModel, signal: AbortSignal,
  onError: () => void): Promise<{ controls: PlotControls; dispose: PlotDispose; presentation: PlotPresentation }> {
  const release = await reservePlot(signal);
  let disposed = false;
  let theme: MutationObserver | undefined;
  let resize: ResizeObserver | undefined;
  const media = matchMedia("(prefers-color-scheme: dark)");
  function dispose() {
    if (disposed) return;
    disposed = true;
    theme?.disconnect();
    resize?.disconnect();
    media.removeEventListener("change", updateTheme);
    host.removeEventListener("webglcontextlost", handleContextLoss, true);
    host.removeEventListener("wheel", keepPageWheel, true);
    try { Plotly.purge(host); } finally { release(); }
  }
  function fail() {
    dispose();
    if (!signal.aborted) onError();
  }
  function handleContextLoss() {
    // Let Plotly complete its own context-loss handling before disposing the scene.
    queueMicrotask(fail);
  }
  // Plotly's gl3d wheel listener can cancel the native scroll even with
  // scrollZoom disabled. Stop delivery to the plot and leave the default action.
  function keepPageWheel(event: WheelEvent) { event.stopPropagation(); }
  function handle(task: Promise<unknown>) { void task.catch(() => { if (!disposed) fail(); }); }
  // Plotly's public relayout API also accepts dotted paths, which its type package omits.
  function relayout(update: Record<string, unknown>) { handle(Plotly.relayout(host, update)); }

  const is3D = model.dimension === 3;
  const axes = model.axes;
  let shapes: SampledShape[];
  let scale: ReturnType<typeof sceneScale> | undefined;
  let plot: FullPlot;
  const defaultCamera = camera(model.view);
  let currentCamera = defaultCamera;
  // Plotly's orthographic camera uses a fixed projection volume. Scale the
  // displayed unit lengths together to zoom, keeping the data ranges intact.
  const defaultZoom = model.view?.distance === undefined ? 1 : 1.9 / model.view.distance;
  let zoom = defaultZoom;
  function aspectRatio() {
    if (!scale) return;
    const { x, y, z } = scale.aspectratio;
    return { x: x * zoom, y: y * zoom, z: z * zoom };
  }
  const paints = model.objects.map(({ color }, index) => {
    const selected = color ?? defaultColors[index % defaultColors.length];
    return selected.startsWith("#") ? [selected, selected] as const : palettes[selected as keyof typeof palettes];
  });
  const config = { displayModeBar: false, displaylogo: false, scrollZoom: false, doubleClick: false,
    showTips: false, showSendToCloud: false, plotGlPixelRatio: 1.5 } as const;
  function figure() {
    const css = getComputedStyle(host);
    const dark = css.colorScheme === "dark";
    const ink = css.getPropertyValue("--ink").trim();
    const line = css.getPropertyValue("--line").trim();
    const muted = css.getPropertyValue("--muted").trim();
    const axis = (name: string, range?: Range): Partial<LayoutAxis> => ({
      title: { text: name, standoff: 5, font: { color: ink, size: 13 } },
      range: range && [...range], autorange: !range, type: "linear", nticks: is3D ? name === "z" ? 5 : 4 : 6,
      visible: axes?.showAxes ?? true, showgrid: axes?.showGrid ?? true, gridcolor: line,
      zeroline: true, zerolinecolor: muted, showline: !is3D, linecolor: line,
      showspikes: false, tickfont: { color: muted, size: is3D ? 11 : 12 },
    });
    const xaxis = axis("x", axes?.xRange);
    const yaxis = axis("y", axes?.yRange);
    const points = model.objects.filter((object) => object.type === "point");
    const focus = points.length === 1 && model.objects.some(({ type }) => type === "plane") ? points[0] : undefined;
    const annotations = focus?.name && scale && focus.at.every((value, i) => value >= scale!.ranges[i][0] && value <= scale!.ranges[i][1])
      ? [{ x: focus.at[0], y: focus.at[1], z: focus.at[2], showarrow: true,
        text: focus.name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;"),
        ax: 22, ay: 26, arrowwidth: 1, arrowhead: 0, standoff: 5,
        arrowcolor: muted, font: { color: ink, size: 11 },
      }] : undefined;
    const scene: Partial<Scene> = {
      bgcolor: transparent, camera: currentCamera, dragmode: "turntable", aspectmode: "manual", hovermode: false,
      aspectratio: aspectRatio(),
      xaxis: axis("x", scale?.ranges[0]), yaxis: axis("y", scale?.ranges[1]), zaxis: axis("z", scale?.ranges[2]),
      annotations,
    };
    const data = shapes.flatMap((shape, index) =>
      trace(shape, is3D, paints[index][Number(dark)], model.objects[index], scale?.span ?? 1));
    const layout: Partial<Layout> = {
      autosize: true, uirevision: "math-model", paper_bgcolor: transparent, plot_bgcolor: transparent,
      font: { color: ink, family: "Inter Variable, system-ui, sans-serif", size: 13 },
      showlegend: false, hovermode: false,
      margin: is3D ? { l: 14, r: 14, t: 4, b: 10 } : { l: 39, r: 14, t: 10, b: 36 },
      ...(is3D ? { scene } : { xaxis, yaxis, dragmode: "pan" }),
    };
    return { data, layout };
  }
  function updateTheme() {
    if (!disposed) {
      currentCamera = plot._fullLayout.scene?._scene?.getCamera() ?? currentCamera;
      const { data, layout } = figure();
      handle(Plotly.react(host, data, layout, config));
    }
  }

  try {
    shapes = model.objects.map(sampleShape);
    if (!shapes.some((shape) => shape.kind === "vector" || (shape.kind === "surface"
      ? shape.grid.some((row) => row.some(([x]) => x !== null)) : shape.points.some(([x]) => x !== null)))) {
      throw new Error("模型在定义域内没有可绘制的点");
    }
    if (is3D) scale = sceneScale(model, shapes);
    const { data, layout } = figure();
    plot = await Plotly.newPlot(host, data, layout, config) as FullPlot;
    signal.throwIfAborted();
    if (is3D && (!host.querySelector("canvas") || host.querySelector(".no-webgl"))) throw new Error("WebGL 不可用");
    host.addEventListener("webglcontextlost", handleContextLoss, true);
    host.addEventListener("wheel", keepPageWheel, { capture: true, passive: true });
    theme = new MutationObserver(updateTheme);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    media.addEventListener("change", updateTheme);
    let width = host.clientWidth;
    let height = host.clientHeight;
    resize = new ResizeObserver(() => {
      if (disposed || !host.clientWidth || (width === host.clientWidth && height === host.clientHeight)) return;
      width = host.clientWidth;
      height = host.clientHeight;
      void Promise.resolve(Plotly.Plots.resize(host)).catch(() => {});
    });
    resize.observe(host);
  } catch (error) {
    dispose();
    throw error;
  }

  return {
    dispose,
    presentation: { dimension: model.dimension, zScale: scale?.zScale ?? 1,
      legend: model.objects.length > 1 ? model.objects.flatMap(({ name, type }, index) =>
        name ? [{ name, type, paint: paints[index] }] : []) : [],
    },
    controls: {
      zoom(factor) {
        if (is3D) {
          currentCamera = plot._fullLayout.scene?._scene?.getCamera() ?? currentCamera;
          zoom = Math.min(2.6, Math.max(.42, zoom / factor));
          relayout({ "scene.camera": currentCamera, "scene.aspectratio": aspectRatio() });
        } else {
          const { xaxis, yaxis } = plot._fullLayout;
          if (xaxis && yaxis) relayout({
            "xaxis.range": zoomRange(xaxis.range, factor), "yaxis.range": zoomRange(yaxis.range, factor),
          });
        }
      },
      reset() {
        if (is3D) {
          currentCamera = defaultCamera;
          zoom = defaultZoom;
          relayout({ "scene.camera": currentCamera, "scene.aspectratio": aspectRatio() });
        } else {
          relayout({
            ...(axes?.xRange ? { "xaxis.range": [...axes.xRange] } : { "xaxis.autorange": true }),
            ...(axes?.yRange ? { "yaxis.range": [...axes.yRange] } : { "yaxis.autorange": true }),
          });
        }
      },
    },
  };
}
