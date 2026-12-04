import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { motionReduced } from "@/lib/settings";
import { albums, type Album } from "../data";
import { Cover } from "../ui";

/* An endless wall of covers to wander around. Drag (or scroll, or use the
   arrow keys) in any direction. Each column loops on its own and moves at a
   slightly different pace, so the wall feels loose rather than gridded. When
   left alone it drifts. Pinch or ctrl-scroll to zoom. */

const COLS = 6;
const PER = albums.length / COLS; // 4 covers in each column
const SIZES = [1, 1.3, 0.85, 1.15, 0.95, 1.25]; // each column's cover size, × base
const SPEED = [1, 1.12, 0.9, 1.06, 0.94, 1.15]; // each column's pace when moving up and down
const GAP = 28;

export function Canvas({ open, dataSaver }: { open: (album: Album) => void; dataSaver: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const cols = useRef<(HTMLDivElement | null)[]>([]);
  const [box, setBox] = useState({ w: 1200, h: 800 });
  const base = box.w < 640 ? 118 : 172;

  // Lay out one "tile": 6 columns, 4 covers each, shuffled so neighbours vary.
  const layout = useMemo(() => {
    const order = albums.map((_, i) => (i * 7) % albums.length); // a fixed shuffle
    let x = 0;
    return SIZES.map((k, c) => {
      const size = Math.round(base * k);
      const items = order.slice(c * PER, c * PER + PER).map((i) => albums[i]);
      const period = PER * (size + GAP);
      const col = { x, size, items, period, offset: ((c * 137) % period) };
      x += size + GAP * 1.6;
      return col;
    });
  }, [base]);
  const tileW = layout.reduce((w, c) => w + c.size + GAP * 1.6, 0);
  // Enough copies to cover the screen even zoomed out.
  const copiesX = Math.ceil((box.w / 0.7) / tileW) + 2;
  const copiesY = (period: number) => Math.ceil((box.h / 0.7) / period) + 2;

  const state = useRef({ x: 0, y: 0, vx: 0, vy: 0, zoom: 1, idle: 0, drag: null as null | { x: number; y: number; moved: number; id: number } });

  useEffect(() => {
    const measure = () => {
      const r = root.current?.getBoundingClientRect();
      if (r) setBox({ w: r.width, h: r.height });
    };
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, []);

  // The loop: apply velocity, ease it off, and place every column.
  useEffect(() => {
    let frame = 0;
    const still = motionReduced();
    const tick = () => {
      const s = state.current;
      if (!s.drag) {
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.94;
        s.vy *= 0.94;
        s.idle += 1;
        // After a few seconds alone, drift slowly up and to the left.
        if (!still && s.idle > 150) {
          s.vx += (-0.22 - s.vx) * 0.02;
          s.vy += (-0.32 - s.vy) * 0.02;
        }
      }
      const offX = ((s.x % tileW) + tileW) % tileW;
      if (row.current) {
        row.current.style.transform = `translate3d(${offX - tileW}px,0,0)`;
        root.current?.style.setProperty("--zoom", String(s.zoom));
      }
      cols.current.forEach((el, i) => {
        if (!el) return;
        const c = layout[i % COLS];
        const y = s.y * SPEED[i % COLS] + c.offset;
        const off = ((y % c.period) + c.period) % c.period;
        el.style.transform = `translate3d(0,${off - c.period}px,0)`;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [layout, tileW]);

  // Scrolling pans; ctrl-scroll and pinch zoom.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = state.current;
      s.idle = 0;
      if (e.ctrlKey) {
        s.zoom = Math.min(1.5, Math.max(0.7, s.zoom * Math.exp(-e.deltaY * 0.006)));
        return;
      }
      s.vx = 0;
      s.vy = 0;
      s.x -= e.shiftKey ? e.deltaY : e.deltaX;
      s.y -= e.shiftKey ? 0 : e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; zoom: number } | null>(null);

  return (
    <div
      ref={root}
      className="cv"
      tabIndex={0}
      role="region"
      aria-label="A wall of album covers. Drag, scroll or use the arrow keys to move around; choose a cover to open it."
      onKeyDown={(e) => {
        const s = state.current;
        const step = 26;
        if (e.key === "ArrowLeft") s.vx = step;
        else if (e.key === "ArrowRight") s.vx = -step;
        else if (e.key === "ArrowUp") s.vy = step;
        else if (e.key === "ArrowDown") s.vy = -step;
        else return;
        s.idle = 0;
        e.preventDefault();
      }}
      onPointerDown={(e) => {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const s = state.current;
        s.idle = 0;
        if (pointers.current.size === 2) {
          const [a, b] = [...pointers.current.values()];
          pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: s.zoom };
          s.drag = null;
          return;
        }
        s.drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
        s.vx = s.vy = 0;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const s = state.current;
        if (pinch.current && pointers.current.size === 2) {
          const [a, b] = [...pointers.current.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          s.zoom = Math.min(1.5, Math.max(0.7, (pinch.current.zoom * d) / pinch.current.d));
          return;
        }
        const g = s.drag;
        if (!g || g.id !== e.pointerId) return;
        const dx = e.clientX - g.x;
        const dy = e.clientY - g.y;
        g.x = e.clientX;
        g.y = e.clientY;
        g.moved += Math.abs(dx) + Math.abs(dy);
        s.x += dx / s.zoom;
        s.y += dy / s.zoom;
        s.vx = s.vx * 0.5 + (dx / s.zoom) * 0.5;
        s.vy = s.vy * 0.5 + (dy / s.zoom) * 0.5;
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId);
        if (pointers.current.size < 2) pinch.current = null;
        const s = state.current;
        const g = s.drag;
        s.drag = null;
        s.idle = 0;
        // A tap (not a drag) on a cover opens it.
        if (g && g.moved < 8) {
          s.vx = s.vy = 0;
          const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-slug]");
          const album = albums.find((a) => a.slug === target?.dataset.slug);
          if (album) open(album);
        }
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId);
        state.current.drag = null;
      }}
    >
      <div className="cv-zoom">
        <div ref={row} className="cv-row">
          {Array.from({ length: copiesX }, (_, copy) =>
            layout.map((c, ci) => (
              <div
                key={`${copy}-${ci}`}
                ref={(el) => {
                  cols.current[copy * COLS + ci] = el;
                }}
                className="cv-col"
                style={{ left: copy * tileW + c.x, width: c.size } as CSSProperties}
              >
                {Array.from({ length: copiesY(c.period) }, (_, k) =>
                  c.items.map((album) => {
                    // Only the first copy of each cover is reachable by keyboard and screen readers.
                    const first = copy === 0 && k === 1;
                    return (
                      <button
                        key={`${k}-${album.slug}`}
                        type="button"
                        className="cv-card"
                        data-slug={album.slug}
                        style={{ height: c.size, marginBottom: GAP } as CSSProperties}
                        tabIndex={first ? 0 : -1}
                        aria-hidden={first ? undefined : true}
                        aria-label={first ? `${album.title} by ${album.artist}` : undefined}
                        onKeyDown={(e) => e.key === "Enter" && open(album)}
                      >
                        <Cover album={album} size={dataSaver || c.size < 160 ? 250 : 500} />
                        <span className="cv-label" aria-hidden="true">
                          <b>{album.title}</b> {album.artist}
                        </span>
                      </button>
                    );
                  }),
                )}
              </div>
            )),
          )}
        </div>
      </div>
      <p className="cv-hint" aria-hidden="true">
        Drag to explore
      </p>
    </div>
  );
}
