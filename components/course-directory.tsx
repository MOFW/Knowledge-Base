"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ListTree, Pin, PinOff, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { matchesDirectory, type DirectoryEntry } from "@/lib/directory";
import { browserNavigation } from "@/lib/browser-history";
import { courseReadingHref } from "@/lib/reading-anchor";
import { readExampleVisit, type ExampleSource } from "@/lib/example-return";
import { findReadingBlock, readingLine } from "@/lib/reading-window";
import { AppLink } from "./app-link";

const dockedDirectory = "(min-width: 70rem)";

export function ReadingRail({ directory, children, continuous = false, readingSource }: {
  directory?: ReactNode; children?: ReactNode; continuous?: boolean;
  readingSource?: Pick<ExampleSource, "ownerId" | "courseId"> & { topicId?: string };
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const rail = useRef<HTMLElement>(null);
  const preserved = useRef<{ element: HTMLElement; top: number } | null>(null);
  const [state, setState] = useState<"initial" | "open" | "closed">("initial");
  const [pinned, setPinned] = useState(false);
  const open = state === "open";
  const ownerId = readingSource?.ownerId;
  const courseId = readingSource?.courseId ?? null;
  const topicId = readingSource?.topicId;
  const hasDirectory = Boolean(directory);
  const preferenceKey = `hkb-directory-pinned:${ownerId}`;

  useLayoutEffect(() => {
    if (!ownerId || !hasDirectory) return;
    const media = matchMedia(dockedDirectory);
    let fixed = false;
    try { fixed = localStorage.getItem(preferenceKey) === "true"; } catch { /* Browser storage is optional. */ }
    const frame = requestAnimationFrame(() => {
      setPinned(fixed);
      if ((fixed && media.matches) || readExampleVisit(ownerId, courseId, topicId)?.directoryOpen) setState("open");
    });
    return () => cancelAnimationFrame(frame);
  }, [ownerId, courseId, topicId, hasDirectory, preferenceKey]);

  useLayoutEffect(() => {
    const anchor = preserved.current;
    preserved.current = null;
    if (anchor?.element.isConnected) {
      window.scrollBy({ top: anchor.element.getBoundingClientRect().top - anchor.top, behavior: "instant" });
    }
    if (open && panel.current) locateCurrent(panel.current.querySelector(".browse-list"));
  }, [open]);

  const changeOpen = useCallback((next: boolean) => {
    const layout = rail.current?.closest(".continuous-layout, .textbook-layout");
    if (scrollY && layout && matchMedia(dockedDirectory).matches) {
      const toolbarBottom = rail.current?.closest(".continuous-masthead")?.getBoundingClientRect().bottom;
      const line = toolbarBottom === undefined ? readingLine() : Math.min(readingLine(), toolbarBottom + 56);
      const sections = Array.from(layout.querySelectorAll<HTMLElement>("[data-reading-note], #topic-start"));
      const active = sections.reverse().find((section) => section.getBoundingClientRect().top <= line) ?? sections.at(-1);
      if (active) {
        const { element } = findReadingBlock(active, line);
        preserved.current = { element, top: element.getBoundingClientRect().top };
      }
    }
    setState(next ? "open" : "closed");
  }, []);

  function setPreference(value: boolean) {
    setPinned(value);
    if (ownerId) try { localStorage.setItem(preferenceKey, String(value)); } catch { /* Browser storage is optional. */ }
  }

  useEffect(() => {
    if (!open) return;
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      event.preventDefault();
      trigger.current?.click();
    }
    function outside(event: MouseEvent) {
      const path = event.composedPath();
      if ((!pinned || !matchMedia(dockedDirectory).matches) && panel.current && trigger.current &&
          !path.includes(panel.current) && !path.includes(trigger.current)) {
        changeOpen(false);
      }
    }
    window.addEventListener("keydown", escape);
    window.addEventListener("click", outside);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("click", outside);
    };
  }, [open, pinned, changeOpen]);

  function close() {
    if (pinned && matchMedia(dockedDirectory).matches) setPreference(false);
    changeOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return <aside ref={rail} className={continuous ? "reading-rail continuous-rail" : "reading-rail"} aria-label={continuous ? "课程导航" : "笔记工具"}>
    {directory && <div className="reading-directory">
      <button type="button" ref={trigger} className="reading-rail-icon directory-trigger"
        title={open ? "关闭课程目录" : "课程目录"} aria-label={open ? "关闭课程目录" : "课程目录"}
        aria-expanded={open} aria-controls={id} onMouseDown={continuous ? (event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
        } : undefined} onClick={open ? close : () => changeOpen(true)}>
        {open ? <X size={19} aria-hidden="true" /> : <ListTree size={19} aria-hidden="true" />}
      </button>
      <section className="course-directory-panel" id={id} aria-labelledby={id + "-title"} hidden={!open} ref={panel}>
        <header className="course-directory-head"><h2 id={id + "-title"}>课程目录</h2>
          {ownerId && <button type="button" className="reading-rail-icon directory-pin" aria-label="固定课程目录"
            aria-pressed={pinned} title={pinned ? "取消固定课程目录" : "固定课程目录"} onClick={() => setPreference(!pinned)}>
            {pinned ? <PinOff size={17} aria-hidden="true" /> : <Pin size={17} aria-hidden="true" />}
          </button>}
        </header>
        {state !== "initial" && <div onClick={(event) => {
          if ((!continuous || !pinned || !matchMedia(dockedDirectory).matches) &&
              event.defaultPrevented && event.target instanceof Element && event.target.closest("a[data-app-link]")) setState("closed");
        }}>{directory}</div>}
      </section>
    </div>}
    {children && <div className="reading-rail-actions" inert={open}>{children}</div>}
  </aside>;
}

function locateCurrent(list: HTMLElement | null, onlyIfOutside = false) {
  const current = list?.querySelector<HTMLElement>('[aria-current="page"]');
  if (!list || !current || !list.getClientRects().length) return;
  const row = current.getBoundingClientRect();
  const frame = list.getBoundingClientRect();
  if (onlyIfOutside && row.top >= frame.top && row.bottom <= frame.bottom) return;
  list.scrollTop += row.top - frame.top - (list.clientHeight - current.offsetHeight) / 2;
}

function Highlight({ label, query }: { label: string; query: string }) {
  const term = query.trim().toLocaleLowerCase().split(/\s+/).find((part) => part && label.toLocaleLowerCase().includes(part));
  if (!term) return label;
  const index = label.toLocaleLowerCase().indexOf(term);
  return <>{label.slice(0, index)}<mark>{label.slice(index, index + term.length)}</mark>{label.slice(index + term.length)}</>;
}

export function CourseDirectory({ courseId, currentTopic, currentChapter, entries, jump, searchable = true }: {
  courseId: string;
  currentTopic?: string;
  currentChapter?: string | null;
  entries: DirectoryEntry[];
  jump?: (topicId: string, chapterId?: string) => boolean;
  searchable?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [feedback, setFeedback] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const searching = Boolean(query.trim());
  const visible = searching ? entries.filter(({ title, path }) => matchesDirectory(query, title, path)) : entries;

  useLayoutEffect(() => {
    if (!searching) locateCurrent(list.current, true);
  }, [currentTopic, searching]);

  function row({ kind, id, title, path, topicId, depth }: DirectoryEntry, children?: ReactNode) {
    const chapterId = kind === "chapter" ? id : undefined;
    const current = kind === "topic" && id === currentTopic ? "page" : chapterId && chapterId === currentChapter ? "location" : undefined;
    const className = "browse-row contents-" + kind;
    const label = <span><Highlight label={title} query={query} />{searching && path && <small>{path}</small>}</span>;
    return <li key={kind + id} data-directory-depth={!searching && kind === "chapter" ? Math.min(2, depth) : undefined}>
      {topicId ? <AppLink className={className} href={courseReadingHref(courseId, topicId, undefined, chapterId)}
        aria-current={current}
        onNavigate={jump ? (event) => {
          if (!jump(topicId, chapterId)) return;
          event.preventDefault();
          setFeedback("");
        } : undefined}>{label}</AppLink>
        : <button className={className} type="button" onClick={() => setFeedback(`「${title}」暂无笔记。`)}>{label}</button>}
      {children}
    </li>;
  }

  let index = 0;
  function tree(depth: number) {
    const group: ReactNode[] = [];
    while (visible[index]?.depth === depth) {
      const entry = visible[index++];
      group.push(row(entry, visible[index]?.depth === depth + 1 ? tree(depth + 1) : undefined));
    }
    return <ul className={depth === 0 ? "directory-contents" : undefined} style={{ "--depth": depth } as CSSProperties}>{group}</ul>;
  }

  return <>
    {searchable && <label className="course-directory-search">
      <Search size={16} aria-hidden="true" />
      <input aria-label="查找章节或笔记" type="search" value={query} placeholder="查找章节或笔记" onChange={(event) => {
        setQuery(event.target.value);
        setFeedback("");
        if (list.current) list.current.scrollTop = 0;
      }} />
    </label>}
    {feedback && <p className="directory-feedback" role="status">{feedback}</p>}
    <div className="browse-list" ref={list}>
      {visible.length ? <nav aria-label="完整课程目录">
        {searching ? <ul className="directory-contents">{visible.map((entry) => row(entry))}</ul> : tree(0)}
      </nav> : <p className="empty">{searching ? "没有匹配的章节或笔记。" : "还没有章节或笔记。"}</p>}
    </div>
  </>;
}

export function CourseReturnLink({ courseId, children }: { courseId: string; children: ReactNode }) {
  const router = useRouter();
  const href = `/courses/${courseId}`;
  return <AppLink href={href} onNavigate={(event) => {
    const navigation = browserNavigation();
    const prior = navigation?.entries()[navigation.currentEntry.index - 1]?.url;
    if (!prior || new URL(prior).pathname !== href) return;
    event.preventDefault();
    router.back();
  }}>{children}</AppLink>;
}
