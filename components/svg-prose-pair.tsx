"use client";

import { type ReactNode, useLayoutEffect, useRef } from "react";

export function SvgProsePair({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const pair = ref.current!;
    const text = pair.firstElementChild as HTMLElement;
    const paragraph = text.firstElementChild as HTMLElement;
    const image = pair.querySelector("img")!;
    const figure = image.parentElement!;
    const lastPassage = pair.lastElementChild === figure ? text : pair.lastElementChild!;
    const math = text.querySelectorAll<HTMLElement>(".katex-display, .inline-math");
    const reader = pair.closest(".textbook-prose")?.closest(".continuous-layout, .textbook-layout");
    const frameBounds = reader?.closest<HTMLElement>(".shell")
      ?? pair.closest<HTMLElement>(".editor-preview, .question-paper");
    const continuous = Boolean(pair.closest(".continuous-stream"));
    let frame = 0;
    let stopped = false;

    function measure() {
      const before = pair.getBoundingClientRect();
      pair.removeAttribute("data-svg-side");
      pair.style.removeProperty("--svg-prose-text-width");
      const frameRight = frameBounds?.getBoundingClientRect().right ?? before.right;
      tryPair(frameRight - before.left);
      // Continuous reading manages its own scroll anchoring. Keep the passage
      // in view when an already passed figure changes layout after load or resize.
      if (continuous && before.bottom <= 0) {
        const shift = pair.getBoundingClientRect().height - before.height;
        if (shift) window.scrollBy({ top: shift, behavior: "instant" });
      }
    }

    function clearanceAbove(leadTop: number, figureLeft: number, gap: number) {
      const previous = pair.previousElementSibling;
      if (!previous) return 0;
      const bounds = previous.getBoundingClientRect();
      if (!/^H[1-6]$/.test(previous.tagName)) return Math.max(0, leadTop - bounds.bottom);
      if (bounds.right + gap > figureLeft && parseFloat(getComputedStyle(previous).borderBottomWidth) > 0) {
        return Math.max(0, leadTop - bounds.bottom);
      }

      // The adjacent heading starts this section. Its unused right side can
      // hold the top of the image without crossing into the previous section.
      const heading = document.createRange();
      heading.selectNodeContents(previous);
      const clear = heading.getBoundingClientRect().right + gap <= figureLeft;
      return Math.max(0, leadTop - (clear ? bounds.top : bounds.bottom));
    }

    function tryPair(frameWidth: number) {
      const { naturalWidth: width, naturalHeight: height } = image;
      if (!image.complete || !width || !height || width === 300 || height === 150) return;
      const { fontSize, lineHeight, columnGap } = getComputedStyle(pair);
      const em = parseFloat(fontSize);
      const line = parseFloat(lineHeight) || em * 1.8;
      // SVGs without reliable absolute dimensions can still report a browser
      // default size. Only pair images whose regular rendering agrees with it.
      const imageBox = image.getBoundingClientRect();
      if (Math.abs(imageBox.width - width) > 1 || Math.abs(imageBox.height - height) > 1) return;
      if (width > 28 * em || height > 19 * em || width / height < 1 || width / height > 8) return;

      const gap = parseFloat(columnGap);
      const normalWidth = paragraph.getBoundingClientRect().width;
      // Every pair in this frame ends on the same line, inset from its edge.
      // Images claim the right-side space before asking the passage for width.
      const figureRight = frameWidth - gap;
      if (figureRight <= normalWidth) return;
      const textWidth = Math.min(normalWidth, Math.floor(figureRight - width - gap));
      if (textWidth < 30 * em || normalWidth - textWidth > normalWidth * 0.18) return;

      const normalHeight = text.getBoundingClientRect().height;
      if (normalHeight > 8 * line) return;
      const stackedHeight = pair.getBoundingClientRect().height;

      // Measure the real text and KaTeX at the proposed width. Both the trial
      // and the decision finish in the same frame without replacing DOM nodes.
      pair.style.setProperty("--svg-prose-text-width", `${textWidth}px`);
      const pairedHeight = text.getBoundingClientRect().height;
      if ([...math].some((element) => element.scrollWidth > element.clientWidth + 1) ||
        pairedHeight - normalHeight > line + 1) {
        pair.style.removeProperty("--svg-prose-text-width");
        return;
      }
      pair.style.setProperty("--svg-prose-right-edge", `${figureRight}px`);
      pair.style.setProperty("--svg-prose-image-width", `${width}px`);
      const rise = Math.min(pairedHeight, (pairedHeight + height) / 2);
      pair.style.setProperty("--svg-prose-rise", `${rise}px`);
      pair.setAttribute("data-svg-side", "");

      const leadTop = text.getBoundingClientRect().top;
      const placed = image.getBoundingClientRect();
      const overhang = placed.bottom - lastPassage.getBoundingClientRect().bottom;
      if (overhang > 0) {
        const lift = Math.min(overhang / 2, line * 1.5, clearanceAbove(leadTop, placed.left, gap));
        if (lift > 0) pair.style.setProperty("--svg-prose-rise", `${rise + lift}px`);
      }

      // A right-aligned figure must still relate to the passage. Assess the
      // unused height after the following paragraphs have had room to wrap.
      const passageBottom = lastPassage.getBoundingClientRect().bottom;
      const emptyHeight = image.getBoundingClientRect().bottom - passageBottom;
      let detached = false;
      if (emptyHeight > line) {
        const lead = document.createRange();
        lead.selectNodeContents(paragraph);
        detached = placed.left - lead.getBoundingClientRect().right > Math.max(1.75 * width, 18 * em);
      }
      if (detached || emptyHeight > Math.max(2 * line, passageBottom - leadTop) ||
        stackedHeight - pair.getBoundingClientRect().height < line * 0.85) {
        pair.removeAttribute("data-svg-side");
        pair.style.removeProperty("--svg-prose-text-width");
      }
    }

    function schedule() {
      if (!stopped && !frame) frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    }

    const widths = new WeakMap<Element, number>();
    const observer = new ResizeObserver((entries) => {
      for (const { target, contentRect } of entries) {
        if (widths.get(target) === contentRect.width) continue;
        widths.set(target, contentRect.width);
        schedule();
      }
    });
    observer.observe(pair);
    if (frameBounds) observer.observe(frameBounds);
    image.addEventListener("load", schedule);
    image.addEventListener("error", schedule);
    document.fonts.addEventListener("loadingdone", schedule);
    if (image.complete) measure();
    return () => {
      stopped = true;
      observer.disconnect();
      cancelAnimationFrame(frame);
      image.removeEventListener("load", schedule);
      image.removeEventListener("error", schedule);
      document.fonts.removeEventListener("loadingdone", schedule);
    };
  }, [children]);

  return <div className="svg-prose-pair" ref={ref}>{children}</div>;
}
