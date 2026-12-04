import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  Icon,
  Cancel01Icon,
  InformationCircleIcon,
  ShuffleIcon,
  Album02Icon,
  Move01Icon,
  Vynil01Icon,
  GridViewIcon,
  Book02Icon,
} from "@/components/Icon";
import { href } from "@/lib/site";
import { useSettings } from "@/lib/settings";
import { animate } from "@/lib/motion";
import { albums, bySlug, collection, coverUrl, useTint, type Album } from "./data";
import { About, Sheet } from "./ui";
import { Spotlight } from "./views/Spotlight";
import { Canvas } from "./views/Canvas";
import { Crate } from "./views/Crate";
import { Grid } from "./views/Grid";
import { Read } from "./views/Read";
import "./albums.css";

/* "Album covers": a small app inside the site for exploring Leo's 24
   favourite hip-hop album covers. Full screen, its own controls, five ways to
   look: Spotlight, Canvas, Crate, Grid and Read. The address keeps the view
   and the open album (?view=canvas&a=illmatic), so any state can be shared. */

const views = [
  { id: "spotlight", label: "Spotlight", icon: Album02Icon },
  { id: "canvas", label: "Canvas", icon: Move01Icon },
  { id: "crate", label: "Crate", icon: Vynil01Icon },
  { id: "grid", label: "Grid", icon: GridViewIcon },
  { id: "read", label: "Read", icon: Book02Icon },
] as const;
type View = (typeof views)[number]["id"];
const SEEN = "albums-seen";

/* A colour mixed toward black, as a hex the status bar accepts. */
function shade(hex: string, keep: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * keep));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}

export function AlbumsApp() {
  const settings = useSettings();
  const [view, setView] = useState<View>("spotlight");
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState<Album | null>(null);
  const [about, setAbout] = useState<"first" | "full" | null>(null);
  const [note, setNote] = useState("");
  const noteTimer = useRef(0);
  const shown = albums[index];
  const tint = useTint(view === "spotlight" || view === "crate" ? shown : open);

  const toast = useCallback((text: string) => {
    setNote(text);
    clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(""), 2200);
  }, []);

  // Start from the address: view, open album. First visit: a short intro.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const v = q.get("view") as View | null;
    if (v && views.some((x) => x.id === v)) setView(v);
    const a = bySlug(q.get("a"));
    if (a) {
      setIndex(a.n - 1);
      setOpen(a);
    } else {
      try {
        if (!localStorage.getItem(SEEN)) setAbout("first");
      } catch {
        /* No storage: skip the intro rather than show it every time. */
      }
    }
    document.documentElement.dataset.app = "albums";
    return () => {
      delete document.documentElement.dataset.app;
    };
  }, []);

  // Keep the address in step, without adding history entries.
  useEffect(() => {
    const q = new URLSearchParams();
    if (view !== "spotlight") q.set("view", view);
    if (open) q.set("a", open.slug);
    const search = q.toString();
    const next = location.pathname + (search ? `?${search}` : "");
    if (next !== location.pathname + location.search) history.replaceState(history.state, "", next);
  }, [view, open]);

  // The phone's status bar takes the colour of the stage.
  useEffect(() => {
    const bar = document.querySelector('meta[name="theme-color"]');
    bar?.setAttribute("content", view === "spotlight" ? shade(tint, 0.74) : "#0d0d0f");
  }, [tint, view]);

  // Warm the cache so every view opens with its covers ready.
  useEffect(() => {
    if (settings.dataSaver) return;
    const run = () =>
      albums.forEach((a, i) =>
        setTimeout(() => {
          const src = coverUrl(a, 500);
          if (src) new Image().src = src;
        }, i * 60),
      );
    const idle = (window as Window & { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback;
    if (idle) idle(run);
    else setTimeout(run, 800);
  }, [settings.dataSaver]);

  const go = useCallback(
    (step: number) => setIndex((i) => (((i + step) % albums.length) + albums.length) % albums.length),
    [],
  );
  const goClamped = useCallback(
    (step: number) => setIndex((i) => Math.min(albums.length - 1, Math.max(0, i + step))),
    [],
  );
  const openAlbum = useCallback((a: Album) => {
    setIndex(a.n - 1);
    setOpen(a);
  }, []);
  const switchTo = (v: View) => {
    if (v === view) return;
    animate(() => setView(v));
  };
  const closeAbout = () => {
    setAbout(null);
    try {
      localStorage.setItem(SEEN, "1");
    } catch {
      /* Fine. */
    }
  };

  // Keyboard: 1–5 switch views, S shuffles, arrows move, Escape closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const typing = (e.target as HTMLElement).closest("input, textarea");
      if (typing) return;
      if (e.key === "Escape") {
        if (open) setOpen(null);
        else if (about) closeAbout();
        return;
      }
      if (open || about) return;
      const n = Number(e.key);
      if (n >= 1 && n <= views.length) switchTo(views[n - 1].id);
      else if (e.key.toLowerCase() === "s") openAlbum(albums[Math.floor(Math.random() * albums.length)]);
      else if (view === "spotlight" || view === "crate") {
        const step = view === "crate" ? goClamped : go;
        if (e.key === "ArrowDown" || e.key === "ArrowRight") step(1);
        else if (e.key === "ArrowUp" || e.key === "ArrowLeft") step(-1);
        else return;
        e.preventDefault();
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const leave = (e: React.MouseEvent) => {
    try {
      if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) {
        e.preventDefault();
        history.back();
      }
    } catch {
      /* Follow the link. */
    }
  };

  return (
    <div
      className={`alb alb-${view}`}
      style={{ "--stage": tint } as CSSProperties}
      data-sheet={open || about ? "" : undefined}
    >
      <a className="skip" href="#alb-main">
        Skip to the covers
      </a>
      <header className="alb-top">
        <a className="alb-round" href={href("/")} aria-label="Close and go back to the site" onClick={leave}>
          <Icon icon={Cancel01Icon} size={20} />
        </a>
        <p className="alb-name">
          Album covers <span>{albums.length}</span>
        </p>
        <span className="alb-top-end">
          <button
            type="button"
            className="alb-round"
            aria-label="Open a random album"
            onClick={() => openAlbum(albums[Math.floor(Math.random() * albums.length)])}
          >
            <Icon icon={ShuffleIcon} size={20} />
          </button>
          <button type="button" className="alb-round" aria-label="About this collection" onClick={() => setAbout("full")}>
            <Icon icon={InformationCircleIcon} size={20} />
          </button>
        </span>
      </header>

      <main id="alb-main" className="alb-main" aria-label={collection.title} tabIndex={-1}>
        {view === "spotlight" ? <Spotlight index={index} go={go} open={openAlbum} /> : null}
        {view === "canvas" ? <Canvas open={openAlbum} dataSaver={settings.dataSaver} /> : null}
        {view === "crate" ? <Crate index={index} go={goClamped} open={openAlbum} /> : null}
        {view === "grid" ? <Grid open={openAlbum} /> : null}
        {view === "read" ? <Read /> : null}
      </main>

      <nav className="alb-dock" aria-label="Views">
        {views.map((v, i) => (
          <button
            key={v.id}
            type="button"
            className="alb-dock-item"
            aria-pressed={view === v.id}
            aria-label={v.label}
            title={`${v.label} (${i + 1})`}
            onClick={() => switchTo(v.id)}
          >
            <Icon icon={v.icon} size={21} />
            <span aria-hidden="true">{v.label}</span>
          </button>
        ))}
      </nav>

      {open ? (
        <Sheet
          album={open}
          onClose={() => setOpen(null)}
          onMove={(step) => {
            const next = albums[(open.n - 1 + step + albums.length) % albums.length];
            setIndex(next.n - 1);
            setOpen(next);
          }}
          toast={toast}
        />
      ) : null}
      {about ? (
        <About
          first={about === "first"}
          onClose={closeAbout}
          onRead={() => {
            closeAbout();
            switchTo("read");
          }}
        />
      ) : null}
      <div className="alb-toast" role="status" aria-live="polite">
        {note ? <span>{note}</span> : null}
      </div>
    </div>
  );
}
