import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  ArrowDown01Icon,
  SquareIcon,
  InformationCircleIcon,
  ShuffleIcon,
  GridViewIcon,
  FilterHorizontalIcon,
  AppleMusicIcon,
  SpotifyIcon,
  Share08Icon,
} from "@/components/Icon";
import { GlassFilter, Toast } from "@/components/Layout";
import { shareLink } from "@/lib/social";
import { href } from "@/lib/site";
import { animate } from "@/lib/motion";
import {
  archive,
  bySlug,
  covers,
  colours,
  decadeLabel,
  decades,
  genres,
  listen,
  matches,
  noFilter,
  appleLink,
  findApple,
  types,
  type Cover,
  type Filter,
} from "./data";
import { Canvas } from "./Canvas";
import { Img } from "./Img";
import "@/components/social.css";
import "./covers.css";

/* The art of album covers: an archive of 100 covers, full screen. Three ways
   to look (a free canvas, a wall by genre), switched and
   filtered from one floating bar at the bottom. The address keeps the view and
   the open cover, so any state can be shared. */

const sortOptions = [
  { id: "", label: "Sort by" },
  { id: "added", label: "Recently added" },
  { id: "oldest", label: "Oldest" },
  { id: "newest", label: "Newest" },
  { id: "title", label: "Album A–Z" },
  { id: "artist", label: "Artist A–Z" },
] as const;
type Sort = (typeof sortOptions)[number]["id"];

const views = [
  { id: "canvas", label: "Canvas", icon: SquareIcon },
  { id: "wall", label: "Wall", icon: GridViewIcon },
] as const;
type View = (typeof views)[number]["id"];

export function CoversApp() {
  const [info, setInfo] = useState(false);
  const [view, setView] = useState<View>("canvas");
  const [open, setOpen] = useState<Cover | null>(null);
  const [filter, setFilter] = useState<Filter>(noFilter);
  const [filtering, setFiltering] = useState(false);
  const [sort, setSort] = useState<Sort>("");
  const filtered = Object.values(filter).some(Boolean);
  const isLit = useCallback((c: Cover) => matches(c, filter), [filter]);

  // Start from the address.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const v = q.get("view") as View | null;
    if (v && views.some((x) => x.id === v)) setView(v);
    const a = bySlug(q.get("a"));
    if (a) setOpen(a);
    document.documentElement.dataset.app = "covers";
    return () => {
      delete document.documentElement.dataset.app;
    };
  }, []);

  // Keep the address in step, without adding history entries.
  useEffect(() => {
    const q = new URLSearchParams();
    if (view !== "canvas") q.set("view", view);
    if (open) q.set("a", open.slug);
    const next = location.pathname + (q.size ? `?${q}` : "");
    if (next !== location.pathname + location.search) history.replaceState(history.state, "", next);
  }, [view, open]);

  /* Every change here animates only a few named covers: the ones given in
     `keep`. Naming all 200 made the browser picture 200 images at once,
     which ran phones out of memory mid-switch (Safari reloads the page with
     an error). Everything else simply crossfades. */
  const morph = (update: () => void, keep: Element[] = []) => {
    const root = document.documentElement;
    root.dataset.cvMorph = "";
    keep.forEach((el) => ((el as HTMLElement).dataset.morph = ""));
    return animate(update).finally(() => {
      delete root.dataset.cvMorph;
      document.querySelectorAll<HTMLElement>(".cv [data-morph]").forEach((el) => delete el.dataset.morph);
    });
  };
  // Tiles on screen now, at most a screenful, for the wall to reorder.
  const onScreen = () =>
    [...document.querySelectorAll(".cv-wall [data-n]")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > 0 && r.top < innerHeight;
      })
      .slice(0, 24);
  const switchTo = (v: View) => {
    if (v === view) return;
    setFiltering(false);
    setInfo(false);
    morph(() => setView(v));
  };
  const openRef = useRef<Cover | null>(null);
  openRef.current = open;
  /* Opening or closing a cover morphs only that cover between its tile and
     the large picture. Every other cover, and the bars, stay part of the page,
     so nothing flies over the open cover. */
  const show = (c: Cover | null) => {
    const n = (c || openRef.current)?.n;
    morph(() => setOpen(c), [...document.querySelectorAll(`.cv [data-n="${n}"]`)]);
  };
  const ordered = [...covers].sort((a, b) => {
    if (sort === "added") return b.n - a.n;
    if (sort === "oldest") return a.year - b.year || a.n - b.n;
    if (sort === "newest") return b.year - a.year || a.n - b.n;
    if (sort === "title") return a.title.localeCompare(b.title) || a.n - b.n;
    if (sort === "artist") return a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title);
    return a.n - b.n;
  });
  const lit = ordered.filter(isLit);
  const step = (d: 1 | -1) => {
    if (!open) return;
    // Next and previous follow what's on screen: genre order on the wall.
    const list = view === "wall" && !sort ? genres.flatMap((g) => lit.filter((c) => c.genre === g.id)) : lit;
    const i = list.findIndex((c) => c.n === open.n);
    const next = list[(i + d + list.length) % list.length];
    if (next) setOpen(next);
  };

  // A random cover from those the filters allow, never the one already open.
  const shuffle = () => {
    const pool = lit.filter((c) => c.n !== open?.n);
    if (!pool.length) return;
    const c = pool[Math.floor(Math.random() * pool.length)];
    setFiltering(false);
    setInfo(false);
    if (open) setOpen(c);
    else show(c);
  };

  // Keyboard: 1–2 switch views, F opens filters, arrows step, Escape closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        if (open) show(null);
        else {
          setFiltering(false);
          setInfo(false);
        }
        return;
      }
      if (open && e.key === "ArrowRight") step(1);
      if (open && e.key === "ArrowLeft") step(-1);
      if (open) return;
      const n = Number(e.key);
      if (n >= 1 && n <= views.length) switchTo(views[n - 1].id);
      if (e.key === "f") {
        setInfo(false);
        setFiltering((f) => !f);
      }
      if (e.key === "s") shuffle();
      if (e.key === "i") {
        setFiltering(false);
        setInfo((f) => !f);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // On the canvas covers fade in CSS; on the wall the visible tiles reorder.
  const refilter = (next: (f: Filter) => Filter) =>
    view === "wall" ? morph(() => setFilter(next), onScreen()) : setFilter(next);
  const choose = (key: keyof Filter, value: string) => refilter((f) => ({ ...f, [key]: value }));
  const menus: { key: keyof Filter; all: string; options: { id: string; label: string }[] }[] = [
    { key: "type", all: "All types", options: types },
    { key: "genre", all: "All genres", options: genres },
    { key: "decade", all: "All decades", options: decades.map((d) => ({ id: String(d), label: decadeLabel(d) })) },
    { key: "colour", all: "All colours", options: colours },
  ];

  const tile = (c: Cover) => (
    <li key={c.n} data-n={c.n} style={{ viewTransitionName: open?.n === c.n ? undefined : `cv-${c.n}` } as CSSProperties}>
      <button type="button" onClick={() => show(c)} aria-label={`${c.title}, ${c.artist}, ${c.year}`}>
        <Img cover={c} />
      </button>
    </li>
  );

  return (
    <div className="cv" data-view={view}>
      <a className="skip" href="#cv-main">
        Skip to the covers
      </a>
      <header className="cv-top">
        <a className="glass glass-button" href={href("/")} aria-label="Back to the feed">
          <Icon icon={ArrowLeft01Icon} size={22} />
        </a>
        <h1 className="sr-only">{archive.title}</h1>
        <button
          type="button"
          className="glass glass-button"
          aria-label="Share"
          onClick={() => shareLink(archive.title, location.pathname + location.search, `An archive of ${covers.length} iconic album covers.`)}
        >
          <Icon icon={Share08Icon} size={22} />
        </button>
      </header>

      <main id="cv-main" className="cv-main" tabIndex={-1}>
        <Canvas key={sort} order={sort ? ordered : undefined} open={show} isLit={isLit} hidden={view !== "canvas"} opened={open} />
        {view === "wall" ? (
          <div className="cv-scroll">
            {sort ? <ul className="cv-wall">{lit.map(tile)}</ul> : genres.map((g) => {
              const list = lit.filter((c) => c.genre === g.id);
              if (!list.length) return null;
              return (
                <section key={g.id} aria-label={g.label}>
                  <ul className="cv-wall">{list.map(tile)}</ul>
                </section>
              );
            })}
          </div>
        ) : null}
      </main>

      {filtering ? (
        <div className="cv-filter glass" role="dialog" aria-label="Filter the covers">
          {menus.map((m) => (
            <label key={m.key} className={`cv-select ${filter[m.key] ? "is-on" : ""}`}>
              <span className="sr-only">{m.all.replace("All ", "")}</span>
              <select value={filter[m.key]} onChange={(e) => choose(m.key, e.target.value)}>
                <option value="">{m.all}</option>
                {m.options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
              <Icon icon={ArrowDown01Icon} size={18} />
            </label>
          ))}
          <label className={`cv-select cv-sort ${sort ? "is-on" : ""}`}>
            <span className="sr-only">Sort by</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              {sortOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            <Icon icon={ArrowDown01Icon} size={18} />
          </label>
          {filtered ? (
            <p className="cv-count" aria-live="polite">
              {lit.length === 1 ? "1 cover" : `${lit.length} covers`}
            </p>
          ) : null}
          {filtered ? (
            <button type="button" className="cv-clear" onClick={() => refilter(() => noFilter)}>
              Clear filters
            </button>
          ) : null}
          {filtered && !lit.length ? <p className="cv-none">No covers match. Try fewer filters.</p> : null}
        </div>
      ) : null}

      {info ? (
        <div className="cv-filter cv-info glass" role="dialog" aria-label="About this archive">
          <h2>{archive.title}</h2>
          <p>
            Album covers are often the first thing we meet of a record, long before the first song.
            This is an archive of {covers.length} covers I love, from 1940s jazz to last year’s rap,
            with the photographers, painters and designers who made them and a short story behind each one.
          </p>
          <h3>How it works</h3>
          <ul>
            <li><strong>Canvas</strong> lays every cover out on an endless table. Drag, scroll or pinch to wander; it loops in every direction.</li>
            <li><strong>Wall</strong> lines them up in a grid, grouped by genre.</li>
            <li><strong>Filter</strong> by type of art, genre, decade or colour. On the canvas the rest fade back; on the wall they step aside.</li>
            <li>Tap a cover to see it large with its credits and story, step through with the arrows, and play it on Apple Music or Spotify.</li>
          </ul>
        </div>
      ) : null}

      <nav className="tabbar cv-bar" aria-label="View and filter">
        <div className="tabs glass glass-lens" role="radiogroup" aria-label="View">
          {views.map((v, i) => (
            <button
              key={v.id}
              type="button"
              className="tab"
              role="radio"
              aria-checked={view === v.id}
              aria-label={v.label}
              title={`${v.label} (${i + 1})`}
              onClick={() => switchTo(v.id)}
            >
              <Icon icon={v.icon} size={24} />
            </button>
          ))}
          <button
            type="button"
            className="tab"
            aria-label="Open a random cover"
            title="Shuffle (S)"
            onClick={shuffle}
          >
            <Icon icon={ShuffleIcon} size={24} />
          </button>
        </div>
        <button
          type="button"
          className={`glass glass-lens cv-filter-button ${filtered ? "is-on" : ""}`}
          aria-label={filtered ? "Filter, on" : "Filter"}
          aria-expanded={filtering}
          title="Filter (F)"
          onClick={() => {
            setInfo(false);
            setFiltering((f) => !f);
          }}
        >
          <Icon icon={FilterHorizontalIcon} size={24} />
        </button>
        <button
          type="button"
          className="glass glass-lens cv-filter-button"
          aria-label="About this archive"
          aria-expanded={info}
          title="About (I)"
          onClick={() => {
            setFiltering(false);
            setInfo((f) => !f);
          }}
        >
          <Icon icon={InformationCircleIcon} size={24} />
        </button>
      </nav>
      <Toast />
      <GlassFilter />

      {open ? <Detail cover={open} close={() => show(null)} step={step} /> : null}
    </div>
  );
}

/* One cover, large, on a field of its own colour. Swipe or use the arrows to
   move through the covers in the current view. */
function Detail({ cover, close, step }: { cover: Cover; close: () => void; step: (d: 1 | -1) => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const links = listen(cover);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, []);
  // Braces matter: newer browsers return a promise from scrollTo, and an
  // effect may only return a cleanup function.
  useEffect(() => {
    panel.current?.scrollTo({ top: 0 });
  }, [cover]);
  return (
    <div
      ref={panel}
      tabIndex={-1}
      className="cv-detail"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cv-detail-title"
      style={{ "--c": cover.color } as CSSProperties}
      onClick={(e) => e.target === e.currentTarget && close()}
      onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s.y)) step(dx < 0 ? 1 : -1);
      }}
    >
      <button type="button" className="cv-round cv-close glass" aria-label="Close" onClick={close}>
        <Icon icon={Cancel01Icon} size={22} />
      </button>
      <figure>
        <span className="cv-big" style={{ viewTransitionName: `cv-${cover.n}` }}>
          <Img cover={cover} eager alt={`Cover of ${cover.title} by ${cover.artist}`} />
        </span>
        <figcaption key={cover.n}>
          <h2 id="cv-detail-title">{cover.title}</h2>
          <p>
            {cover.artist} · {cover.year}
          </p>
          <p className="cv-note">{cover.note}</p>
          {cover.credits.length ? (
            <dl className="cv-credits">
              {cover.credits.map((c) => (
                <div key={c.role + c.name}>
                  <dt>{c.role}</dt>
                  <dd>{c.name}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </figcaption>
      </figure>
      <div className="cv-controls">
        <a
          className="cv-round glass"
          href={links.apple}
          target="_blank"
          rel="noreferrer"
          aria-label="Listen on Apple Music"
          onClick={(e) => {
            if (appleLink(cover)) return;
            // Find the album first, then go straight to it.
            e.preventDefault();
            findApple(cover).then((url) => {
              location.href = url || links.apple;
            });
          }}
        >
          <Icon icon={AppleMusicIcon} size={22} />
        </a>
        <button type="button" className="cv-round glass" aria-label="Previous cover" onClick={() => step(-1)}>
          <Icon icon={ArrowLeft01Icon} size={22} />
        </button>
        <button type="button" className="cv-round glass" aria-label="Next cover" onClick={() => step(1)}>
          <Icon icon={ArrowRight01Icon} size={22} />
        </button>
        <a className="cv-round glass" href={links.spotify} target="_blank" rel="noreferrer" aria-label="Listen on Spotify">
          <Icon icon={SpotifyIcon} size={22} />
        </a>
      </div>
    </div>
  );
}
