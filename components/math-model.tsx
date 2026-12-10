"use client";

import { useEffect, useRef, useState } from "react";
import { Hand, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import type { PlotControls, PlotDispose, PlotPresentation } from "./math-model-plot";

type Presentation = PlotPresentation & { path: string };

function ModelLegend({ legend }: { legend: PlotPresentation["legend"] | undefined }) {
  if (!legend?.length) return null;
  return <ul className="math-model-legend" aria-label="图中的数学对象" role="list">
    {legend.map(({ name, paint, type }, index) => <li key={index}>
      <span className="math-model-swatch" data-object={type} aria-hidden="true"
        style={{ color: `light-dark(${paint[0]}, ${paint[1]})` }} />
      {name}
    </li>)}
  </ul>;
}

function ActivePlot({ path, presentation, onPresentation }: {
  path: string; presentation: Presentation | undefined; onPresentation: (value: Presentation) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [controls, setControls] = useState<PlotControls>();
  const [failed, setFailed] = useState(false);
  const [touchActive, setTouchActive] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const element = host.current!;
    let dispose: PlotDispose | undefined;
    function fail() { if (!signal.aborted) setFailed(true); }
    async function load() {
      const response = await fetch(path, { signal, mode: "same-origin", redirect: "error" });
      if (!response.ok) throw new Error("模型无法读取");
      const [{ mathModelSchema }, { mountMathPlot }, data] = await Promise.all([
        import("@/domain/math-model"), import("./math-model-plot"), response.json(),
      ]);
      signal.throwIfAborted();
      const plot = await mountMathPlot(element, mathModelSchema.parse(data), signal, fail);
      if (signal.aborted) plot.dispose();
      else {
        dispose = plot.dispose;
        onPresentation({ path, ...plot.presentation });
        setControls(plot.controls);
      }
    }
    void load().catch(fail);
    return () => {
      controller.abort();
      dispose?.();
    };
  }, [path, onPresentation]);

  return <>
    <div className="math-model-stage" data-interactive={touchActive || undefined}
      onTouchStartCapture={(event) => { if (!touchActive) event.stopPropagation(); }}
      onTouchMoveCapture={(event) => { if (!touchActive) event.stopPropagation(); }}>
      <div className="math-model-plot" ref={host} aria-hidden="true" />
      {failed && <div className="math-model-status" role="status">当前无法显示数学模型。</div>}
      {!controls && !failed && <div className="math-model-status" role="status">正在加载模型…</div>}
    </div>
    <div className="math-model-tools">
      <ModelLegend legend={presentation?.legend} />
      {controls && !failed && <div className="math-model-actions" role="group" aria-label="模型视角"
        onKeyDown={(event) => {
          if (event.key === "Escape" && touchActive) {
            event.stopPropagation();
            setTouchActive(false);
          }
        }}>
        <button className="math-model-touch-toggle" type="button" aria-label="触控拖动" aria-pressed={touchActive}
          title={touchActive ? "退出触控拖动" : "启用触控拖动"} onClick={() => setTouchActive((active) => !active)}>
          <Hand size={17} aria-hidden="true" />
        </button>
        <button type="button" aria-label="放大模型" title="放大模型"
          onClick={() => controls.zoom(.85)}><ZoomIn size={17} aria-hidden="true" /></button>
        <button type="button" aria-label="缩小模型" title="缩小模型"
          onClick={() => controls.zoom(1 / .85)}><ZoomOut size={17} aria-hidden="true" /></button>
        <button type="button" aria-label="恢复默认视角" title="恢复默认视角"
          onClick={controls.reset}><RotateCcw size={17} aria-hidden="true" /></button>
      </div>}
    </div>
  </>;
}

export function InlineMathModel({ path, caption, id, tabIndex }: {
  path: string; caption: string; id?: string; tabIndex?: number;
}) {
  const figure = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const [lastPresentation, setPresentation] = useState<Presentation>();
  const presentation = lastPresentation?.path === path ? lastPresentation : undefined;
  useEffect(() => {
    const target = figure.current!;
    const observer = new IntersectionObserver((entries) => {
      let latest: IntersectionObserverEntry | undefined;
      for (const entry of entries) {
        if (entry.target === target && (!latest || entry.time >= latest.time)) latest = entry;
      }
      if (latest) setNear(latest.isIntersecting);
    }, { rootMargin: "180px 0px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  return <figure className="math-model" ref={figure} id={id} tabIndex={tabIndex} data-dimension={presentation?.dimension}>
    {near ? <ActivePlot key={path} path={path} presentation={presentation} onPresentation={setPresentation} /> : <>
      <div className="math-model-stage" />
      <div className="math-model-tools"><ModelLegend legend={presentation?.legend} /></div>
    </>}
    <figcaption>{caption}{presentation && presentation.zScale < 1 &&
      <span className="math-model-scale">z 轴显示比例为 x、y 轴的 {new Intl.NumberFormat("zh-CN", {
        style: "percent", maximumSignificantDigits: 2,
      }).format(presentation.zScale)}，刻度为原值。</span>}
    </figcaption>
  </figure>;
}
