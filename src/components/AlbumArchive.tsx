import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import collection from "../../content/album-covers.json";
import { href, media } from "@/lib/site";
import { recordView } from "@/lib/backend";
import {
  Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  Cancel01Icon,
  Search01Icon,
  WorkflowSquare01Icon,
  Image01Icon,
} from "./Icon";
import "./album-archive.css";

type Album = (typeof collection.albums)[number];
type Camera = { x: number; y: number; zoom: number };
const normalize = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const number = (id: number) => String(id).padStart(3, "0");

// Interleave genres on the canvas so the first view represents the collection.
// Catalogue IDs and the grouped grid retain the curator's original order.
function interleave(albums: Album[]) {
  const groups = collection.genres.map((g) =>
    albums.filter((a) => a.genre === g.id),
  );
  return Array.from(
    { length: Math.max(0, ...groups.map((g) => g.length)) },
    (_, i) => groups.map((g) => g[i]).filter(Boolean),
  ).flat();
}

function Cover({ album, eager = false }: { album: Album; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="archive-art">
      {!failed && album.image ? (
        <img
          src={media(album.image)}
          alt={`${album.title} — ${album.artist} album cover`}
          width="500"
          height="500"
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="archive-missing">
          <span>Artwork unavailable</span>
          <strong>{album.title}</strong>
          <span>{album.artist}</span>
        </span>
      )}
    </span>
  );
}

function AlbumDetail({
  album,
  albums,
  onClose,
  onChange,
}: {
  album: Album;
  albums: Album[];
  onClose: () => void;
  onChange: (a: Album) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const at = albums.findIndex((a) => a.id === album.id);
  const genre = collection.genres.find((g) => g.id === album.genre);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => previous?.focus({ preventScroll: true });
  }, []);
  return (
    <dialog
      ref={dialog}
      className="archive-detail"
      aria-labelledby="album-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" && at < albums.length - 1) {
          e.preventDefault();
          onChange(albums[at + 1]);
        }
        if (e.key === "ArrowLeft" && at > 0) {
          e.preventDefault();
          onChange(albums[at - 1]);
        }
      }}
    >
      <div className="archive-detail-inner">
        <button
          className="archive-round archive-close"
          aria-label="Close album details"
          onClick={onClose}
        >
          <Icon icon={Cancel01Icon} />
        </button>
        <div className="archive-detail-art">
          <Cover key={album.id} album={album} eager />
        </div>
        <div className="archive-detail-copy">
          <span className="archive-eyebrow">
            Sleeve {number(album.id)} / 100
          </span>
          <h2 id="album-title">{album.title}</h2>
          <p className="archive-artist">{album.artist}</p>
          <dl>
            <div>
              <dt>Released</dt>
              <dd>{album.year}</dd>
            </div>
            <div>
              <dt>Genre</dt>
              <dd>{genre?.label}</dd>
            </div>
          </dl>
          <p className="archive-source-note">
            Artwork from Cover Art Archive. Release editions can feature
            different sleeves.
          </p>
          {album.sourceUrl ? (
            <a
              className="archive-source"
              href={album.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              View on MusicBrainz <Icon icon={ArrowUpRight01Icon} size={17} />
            </a>
          ) : null}
          <div className="archive-detail-nav">
            <button
              className="archive-round"
              aria-label="Previous album"
              disabled={at <= 0}
              onClick={() => onChange(albums[at - 1])}
            >
              <Icon icon={ArrowLeft01Icon} />
            </button>
            <span>
              {at + 1} of {albums.length}
            </span>
            <button
              className="archive-round"
              aria-label="Next album"
              disabled={at >= albums.length - 1}
              onClick={() => onChange(albums[at + 1])}
            >
              <Icon icon={ArrowRight01Icon} />
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function AlbumArchive() {
  // Grid is also the prerendered/no-JavaScript view: every sleeve is discoverable.
  const [view, setView] = useState<"canvas" | "grid">("grid");
  const [genre, setGenre] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Album | null>(null);
  const [about, setAbout] = useState(false);
  const [camera, setCamera] = useState<Camera>({ x: 50, y: 35, zoom: 0.82 });
  const [moved, setMoved] = useState<Record<number, { x: number; y: number }>>(
    {},
  );
  const stage = useRef<HTMLDivElement>(null);
  const aboutDialog = useRef<HTMLDialogElement>(null);
  const state = useRef(camera);
  state.current = camera;
  const drag = useRef<{
    pointer: number;
    x: number;
    y: number;
    camera: Camera;
    album: number | null;
    origin: { x: number; y: number };
    moved: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const filtered = useMemo(
    () =>
      collection.albums.filter(
        (a) =>
          (!genre || a.genre === genre) &&
          normalize(`${a.title} ${a.artist} ${a.year}`).includes(
            normalize(query.trim()),
          ),
      ),
    [genre, query],
  );
  const laidOut = useMemo(() => {
    const cols = Math.max(1, Math.ceil(Math.sqrt(filtered.length)));
    return interleave(filtered).map((a, i) => ({
      album: a,
      x: (i % cols) * 300 + ((a.id * 19) % 39),
      y: Math.floor(i / cols) * 330 + ((a.id * 23) % 52),
      size: 185 + ((a.id * 13) % 42),
      angle: (((a.id * 7) % 9) - 4) * 0.65,
    }));
  }, [filtered]);
  const extent = {
    width: Math.max(400, ...laidOut.map((p) => p.x + 270)),
    height: Math.max(400, ...laidOut.map((p) => p.y + 290)),
  };
  const extentRef = useRef(extent);
  extentRef.current = extent;

  function reset() {
    setCamera({ x: 48, y: 36, zoom: 0.82 });
    setMoved({});
  }
  function bound(c: Camera): Camera {
    const box = stage.current;
    if (!box) return c;
    const ext = extentRef.current;
    return {
      ...c,
      x: Math.min(box.clientWidth - 90, Math.max(90 - ext.width * c.zoom, c.x)),
      y: Math.min(
        box.clientHeight - 90,
        Math.max(90 - ext.height * c.zoom, c.y),
      ),
    };
  }
  function zoomBy(factor: number, point?: { x: number; y: number }) {
    const box = stage.current;
    if (!box) return;
    setCamera((c) => {
      const zoom = Math.max(0.22, Math.min(1.8, c.zoom * factor));
      const p = point || { x: box.clientWidth / 2, y: box.clientHeight / 2 };
      return bound({
        zoom,
        x: p.x - ((p.x - c.x) * zoom) / c.zoom,
        y: p.y - ((p.y - c.y) * zoom) / c.zoom,
      });
    });
  }
  useEffect(() => {
    if (window.matchMedia("(min-width: 761px)").matches) setView("canvas");
    recordView("/p/the-art-of-album-covers/");
  }, []);
  useEffect(() => {
    if (!about) return;
    const previous = document.activeElement as HTMLElement | null;
    aboutDialog.current?.showModal();
    return () => previous?.focus({ preventScroll: true });
  }, [about]);
  useEffect(() => {
    const el = stage.current;
    if (!el || view !== "canvas") return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        zoomBy(Math.exp(-e.deltaY * 0.008), {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
      } else
        setCamera((c) => bound({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [view, filtered.length === 0]);

  function down(e: ReactPointerEvent<HTMLDivElement>) {
    if (
      e.button !== 0 ||
      (e.target instanceof Element && e.target.closest(".archive-canvas-tools"))
    )
      return;
    const target = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-album]",
    );
    const id = target ? Number(target.dataset.album) : null;
    const placement = laidOut.find((p) => p.album.id === id);
    drag.current = {
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      camera: state.current,
      album: id,
      origin: (id !== null && moved[id]) || {
        x: placement?.x || 0,
        y: placement?.y || 0,
      },
      moved: false,
    };
    suppressClick.current = false;
  }
  function move(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    if (!e.buttons) {
      drag.current = null;
      delete e.currentTarget.dataset.dragging;
      return;
    }
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) < 6 && !d.moved) return;
    if (!d.moved) {
      e.currentTarget.setPointerCapture(e.pointerId);
      d.moved = true;
    }
    suppressClick.current = true;
    e.currentTarget.dataset.dragging = "";
    if (d.album !== null)
      setMoved((m) => ({
        ...m,
        [d.album!]: {
          x: Math.max(
            0,
            Math.min(extent.width - 240, d.origin.x + dx / d.camera.zoom),
          ),
          y: Math.max(
            0,
            Math.min(extent.height - 260, d.origin.y + dy / d.camera.zoom),
          ),
        },
      }));
    else
      setCamera(bound({ ...d.camera, x: d.camera.x + dx, y: d.camera.y + dy }));
  }
  function up(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    delete e.currentTarget.dataset.dragging;
    drag.current = null;
    // The click generated by pointerup must not open a sleeve after a drag.
    window.setTimeout(() => {
      suppressClick.current = false;
    }, 0);
  }
  function pick(a: Album) {
    if (!suppressClick.current) setSelected(a);
  }
  function filter(next: string) {
    setGenre(next);
    reset();
  }

  return (
    <div className="album-archive" data-view={view}>
      <a className="skip" href="#main">
        Skip to collection
      </a>
      <header className="archive-header">
        <a className="archive-back" href={href("/")}>
          <Icon icon={ArrowLeft01Icon} size={18} />
          <span>Leo Battiste</span>
        </a>
        <span className="archive-header-note">
          An independent visual archive
        </span>
        <button className="archive-about" onClick={() => setAbout(true)}>
          About the collection <Icon icon={ArrowUpRight01Icon} size={15} />
        </button>
      </header>
      <section className="archive-intro" aria-labelledby="archive-title">
        <div>
          <p className="archive-eyebrow">
            <span className="archive-dot" /> A study in sound & image
          </p>
          <h1 id="archive-title">
            The art of album covers<span>.</span>
          </h1>
        </div>
        <p>
          100 iconic sleeves.
          <br /> A whole world of visual culture.
        </p>
      </section>
      <div className="archive-filterbar">
        <label className="archive-genre">
          <span className="sr-only">Filter by genre</span>
          <select value={genre} onChange={(e) => filter(e.target.value)}>
            <option value="">All genres</option>
            {collection.genres.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        <span className="archive-count" role="status">
          {filtered.length} {filtered.length === 1 ? "cover" : "covers"}
          <span> · {genre ? "Selected genre" : "9 genres"}</span>
        </span>
        <label className="archive-search">
          <Icon icon={Search01Icon} size={18} />
          <input
            type="search"
            aria-label="Search albums or artists"
            placeholder="Find an album or artist"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              reset();
            }}
          />
        </label>
        <div className="archive-view" role="group" aria-label="Collection view">
          <button
            aria-pressed={view === "canvas"}
            onClick={() => {
              setView("canvas");
              reset();
            }}
          >
            <Icon icon={WorkflowSquare01Icon} size={18} />
            <span>Canvas</span>
          </button>
          <button
            aria-pressed={view === "grid"}
            onClick={() => setView("grid")}
          >
            <Icon icon={Image01Icon} size={18} />
            <span>Grid</span>
          </button>
        </div>
      </div>
      <main id="main" className="archive-collection">
        {filtered.length === 0 ? (
          <div className="archive-empty">
            <h2>No sleeves found.</h2>
            <p>Try another album, artist, year, or genre.</p>
            <button
              onClick={() => {
                setQuery("");
                filter("");
              }}
            >
              Clear filters
            </button>
          </div>
        ) : view === "canvas" ? (
          <div
            ref={stage}
            className="archive-stage"
            tabIndex={0}
            aria-label="Album canvas. Drag empty space to explore, drag a sleeve to move it, or click to view. Arrow keys pan; plus and minus zoom; Home resets."
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return;
              const steps: Record<string, [number, number]> = {
                ArrowLeft: [100, 0],
                ArrowRight: [-100, 0],
                ArrowUp: [0, 100],
                ArrowDown: [0, -100],
              };
              if (steps[e.key]) {
                e.preventDefault();
                const [x, y] = steps[e.key];
                setCamera((c) => bound({ ...c, x: c.x + x, y: c.y + y }));
              } else if (["+", "="].includes(e.key)) {
                e.preventDefault();
                zoomBy(1.2);
              } else if (e.key === "-") {
                e.preventDefault();
                zoomBy(1 / 1.2);
              } else if (e.key === "Home") {
                e.preventDefault();
                reset();
              }
            }}
          >
            <div
              className="archive-world"
              style={{
                width: extent.width,
                height: extent.height,
                transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`,
              }}
            >
              {laidOut.map((p, i) => {
                const pos = moved[p.album.id] || p;
                return (
                  <button
                    key={p.album.id}
                    className="archive-sleeve"
                    data-album={p.album.id}
                    style={
                      {
                        left: pos.x,
                        top: pos.y,
                        width: p.size,
                        "--angle": `${p.angle}deg`,
                      } as CSSProperties
                    }
                    onClick={() => pick(p.album)}
                    onFocus={(e) => {
                      // Keyboard browsing brings offscreen sleeves into view.
                      if (e.currentTarget.matches(":focus-visible"))
                        setCamera((c) => ({
                          ...c,
                          x:
                            (stage.current?.clientWidth || 800) / 2 -
                            (pos.x + p.size / 2) * c.zoom,
                          y:
                            (stage.current?.clientHeight || 600) / 2 -
                            (pos.y + p.size / 2) * c.zoom,
                        }));
                    }}
                    aria-label={`${p.album.title}, ${p.album.artist}, ${p.album.year}`}
                  >
                    <Cover album={p.album} eager={i < 18} />
                    <span className="archive-sleeve-caption">
                      <strong>{p.album.title}</strong>
                      <span>
                        {p.album.artist}, {p.album.year}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="archive-canvas-tools">
              <span className="archive-canvas-hint">
                Drag to explore <span>·</span> Click to look closer
              </span>
              <div className="archive-zoom">
                <button
                  aria-label="Zoom out"
                  disabled={camera.zoom <= 0.22}
                  onClick={() => zoomBy(1 / 1.2)}
                >
                  −
                </button>
                <output aria-label="Canvas zoom">
                  {Math.round(camera.zoom * 100)}%
                </output>
                <button
                  aria-label="Zoom in"
                  disabled={camera.zoom >= 1.8}
                  onClick={() => zoomBy(1.2)}
                >
                  +
                </button>
                <span />
                <button className="archive-reset" onClick={reset}>
                  Reset view
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="archive-grid">
            {collection.genres
              .filter((g) => filtered.some((a) => a.genre === g.id))
              .map((g) => (
                <section key={g.id} className="archive-genre-section">
                  <div className="archive-group-heading">
                    <h2>{g.label}</h2>
                    <span>
                      {filtered.filter((a) => a.genre === g.id).length} sleeves
                    </span>
                  </div>
                  <div className="archive-grid-items">
                    {filtered
                      .filter((a) => a.genre === g.id)
                      .map((a, i) => (
                        <button
                          key={a.id}
                          className="archive-grid-sleeve"
                          onClick={() => pick(a)}
                          aria-label={`${a.title}, ${a.artist}, ${a.year}`}
                        >
                          <Cover
                            album={a}
                            eager={i < 6 && g.id === collection.genres[0].id}
                          />
                          <span className="archive-sleeve-caption">
                            <strong>{a.title}</strong>
                            <span>
                              {a.artist} <span aria-hidden="true">·</span>{" "}
                              {a.year}
                            </span>
                          </span>
                        </button>
                      ))}
                  </div>
                </section>
              ))}
          </div>
        )}
      </main>
      <footer className="archive-footer">
        <span>Selected for the artwork. Organized by genre, never ranked.</span>
        <a
          href="https://coverartarchive.org/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Artwork via Cover Art Archive{" "}
          <Icon icon={ArrowUpRight01Icon} size={13} />
        </a>
      </footer>
      {selected ? (
        <AlbumDetail
          album={selected}
          albums={filtered}
          onClose={() => setSelected(null)}
          onChange={setSelected}
        />
      ) : null}
      {about ? (
        <dialog
          className="archive-about-dialog"
          ref={aboutDialog}
          aria-labelledby="archive-about-title"
          onCancel={() => setAbout(false)}
          onClick={(e) => {
            if (e.target === aboutDialog.current) setAbout(false);
          }}
        >
          <button
            className="archive-round archive-close"
            aria-label="Close about the collection"
            onClick={() => setAbout(false)}
          >
            <Icon icon={Cancel01Icon} />
          </button>
          <p className="archive-eyebrow">A collection by Leo Battiste</p>
          <h2 id="archive-about-title">Music you can see.</h2>
          <p>{collection.description}</p>
          <p>
            The collection is organized by genre, not ranked. Each number is a
            catalogue reference.
          </p>
          <p>
            Explore the canvas, rearrange a sleeve, or switch to the grid.
            Select a cover to see the album, artist, release year, and its
            MusicBrainz source.
          </p>
          <p className="archive-source-note">
            Metadata matched through{" "}
            <a
              href="https://musicbrainz.org/"
              target="_blank"
              rel="noopener noreferrer"
            >
              MusicBrainz
            </a>
            . Artwork supplied by{" "}
            <a
              href="https://coverartarchive.org/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Cover Art Archive
            </a>{" "}
            and hosted by the Internet Archive. Album artwork belongs to its
            respective rights holders.
          </p>
        </dialog>
      ) : null}
    </div>
  );
}
