import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { covers, seeded, type Cover } from "./data";
import { Img } from "./Img";
import { motionReduced } from "@/lib/settings";

/* A free-form surface with no edges: every cover laid out loosely, a little
   tilted, at different sizes, and the whole arrangement repeats in every
   direction. Each cover is drawn once, at whichever repeat is nearest the
   middle of the screen, so wandering never runs out. Drag or fling to wander,
   pinch or ctrl-scroll to zoom, arrows to move with a keyboard. The
   arrangement is fixed (seeded), so it is the same place every visit. */

const CELL = 400;
const COLS = 10;
const ROWS = Math.ceil(covers.length / COLS);
const WORLD_W = COLS * CELL + CELL / 2;
const WORLD_H = ROWS * CELL;
const IMAGE_MARGIN = 320;
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

type Spot = { cover: Cover; x: number; y: number; size: number; tilt: number };

function layout(sorted?: Cover[]): Spot[] {
  const rand = seeded(1973);
  // Mix the genres so wandering turns up something different each step.
  const order = sorted ? [...sorted] : [...covers];
  for (let i = sorted ? 0 : order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.map((cover, i) => {
    const row = Math.floor(i / COLS);
    const col = i % COLS;
    const size = 250 + Math.round(rand() * 100);
    // Brick rows, then a nudge, so it never reads as a grid.
    const x = col * CELL + (row % 2 ? CELL / 2 : 0) + (CELL - size) / 2 + (rand() - 0.5) * 70;
    const y = row * CELL + (CELL - size) / 2 + (rand() - 0.5) * 64;
    const tilt = Math.round((rand() - 0.5) * 9 * 10) / 10;
    return { cover, x, y, size, tilt };
  });
}

export function Canvas({
  order,
  open,
  isLit,
  hidden,
  opened,
}: {
  order?: Cover[];
  open: (c: Cover) => void;
  isLit: (c: Cover) => boolean;
  hidden: boolean;
  opened: Cover | null;
}) {
  // The parent remounts the canvas on sort changes, so the initial order is stable.
  const spots = useMemo(() => layout(order), []);
  const stage = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const view = useRef({ x: 0, y: 0, z: 0.6 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: 0, vx: 0, vy: 0, t: 0, pinch: 0, z: 1 });
  const fling = useRef(0);
  const frame = useRef(0);
  const ready = useRef(false);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const nearby = useRef<Set<number> | null>(null);
  const [drawn, setDrawn] = useState<Set<number> | null>(null);

  const apply = () => {
    const el = world.current;
    const s = stage.current;
    if (!el || !s) return;
    const v = view.current;
    const width = s.clientWidth;
    const height = s.clientHeight;
    el.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`;
    // The middle of the screen, in surface units; each cover jumps to the
    // repeat of itself that sits within half a surface of it.
    const cx = (width / 2 - v.x) / v.z;
    const cy = (height / 2 - v.y) / v.z;
    const halfWidth = (width / 2 + IMAGE_MARGIN) / v.z;
    const halfHeight = (height / 2 + IMAGE_MARGIN) / v.z;
    const next = new Set<number>();
    spots.forEach((spot, i) => {
      const node = items.current[i];
      if (!node) return;
      const mx = spot.x + spot.size / 2;
      const my = spot.y + spot.size / 2;
      const dx = Math.round((cx - mx) / WORLD_W) * WORLD_W;
      const dy = Math.round((cy - my) / WORLD_H) * WORLD_H;
      if (
        Math.abs(mx + dx - cx) > halfWidth + spot.size / 2 ||
        Math.abs(my + dy - cy) > halfHeight + spot.size / 2
      ) return;

      // Keep every button reachable by keyboard, but only move and paint nearby covers.
      next.add(spot.cover.n);
      const translate = dy ? `${dx}px ${dy}px` : `${dx}px`;
      if (node.style.translate !== translate) node.style.translate = translate;
      if (!ready.current) {
        node.dataset.enter = "";
        node.style.setProperty("--i", String(next.size - 1));
      }
    });
    const previous = nearby.current;
    if (!previous || previous.size !== next.size || [...next].some((id) => !previous.has(id))) {
      nearby.current = next;
      setDrawn(next);
    }
  };

  const schedule = () => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      // Present the new position and its nearby artwork in the same frame.
      flushSync(apply);
    });
  };

  const zoomAt = (z: number, cx: number, cy: number) => {
    const v = view.current;
    // Zoomed out no further than one full surface across, so no gaps show.
    const s = stage.current!;
    const least = Math.max(0.3, s.clientWidth / (WORLD_W - 300), s.clientHeight / (WORLD_H - 300));
    const next = Math.min(1.6, Math.max(least, z));
    v.x = cx - ((cx - v.x) / v.z) * next;
    v.y = cy - ((cy - v.y) / v.z) * next;
    v.z = next;
    schedule();
  };

  // Start in the middle, at a size where a few covers fill a phone.
  useIso(() => {
    const s = stage.current;
    if (!s || hidden) return;
    if (!ready.current) {
      const z = Math.min(0.85, Math.max(0.55, s.clientWidth / 1500));
      view.current = order && spots[0]
        ? { z, x: s.clientWidth / 2 - (spots[0].x + spots[0].size / 2) * z, y: s.clientHeight / 2 - (spots[0].y + spots[0].size / 2) * z }
        : { z, x: s.clientWidth / 2 - (WORLD_W * z) / 2, y: s.clientHeight / 2 - (WORLD_H * z) / 2 };
    }
    apply();
    if (!ready.current) {
      ready.current = true;
      s.dataset.ready = motionReduced() ? "still" : "";
    }
  }, [hidden]);

  useEffect(() => {
    const s = stage.current;
    if (!s || hidden) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(fling.current);
      if (e.ctrlKey || e.metaKey) {
        const r = s.getBoundingClientRect();
        zoomAt(view.current.z * Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
      } else {
        view.current.x -= e.deltaX;
        view.current.y -= e.deltaY;
        schedule();
      }
    };
    s.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", schedule);
    return () => {
      s.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame.current);
      cancelAnimationFrame(fling.current);
      frame.current = 0;
      pointers.current.clear();
    };
  }, [hidden]);

  const down = (e: React.PointerEvent) => {
    cancelAnimationFrame(fling.current);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.current?.setPointerCapture(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size === 1) Object.assign(g, { moved: 0, vx: 0, vy: 0, t: performance.now() });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      g.pinch = Math.hypot(a.x - b.x, a.y - b.y);
      g.z = view.current.z;
    }
  };
  const move = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    const g = gesture.current;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const r = stage.current!.getBoundingClientRect();
      g.moved = 99;
      zoomAt((g.z * Math.hypot(a.x - b.x, a.y - b.y)) / g.pinch, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      return;
    }
    const now = performance.now();
    const dt = Math.max(1, now - g.t);
    g.t = now;
    g.vx = g.vx * 0.6 + (dx / dt) * 16 * 0.4;
    g.vy = g.vy * 0.6 + (dy / dt) * 16 * 0.4;
    g.moved += Math.abs(dx) + Math.abs(dy);
    view.current.x += dx;
    view.current.y += dy;
    schedule();
  };
  const up = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size) return;
    const g = gesture.current;
    // A tap that didn't travel opens the cover under it.
    if (g.moved < 8) {
      const hit = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>(
        "[data-n]",
      );
      const c = hit && covers.find((x) => x.n === Number(hit.dataset.n));
      if (c) open(c);
      return;
    }
    if (motionReduced()) return;
    // Let it glide to a stop.
    let { vx, vy } = g;
    const step = () => {
      vx *= 0.94;
      vy *= 0.94;
      view.current.x += vx;
      view.current.y += vy;
      flushSync(apply);
      if (Math.abs(vx) + Math.abs(vy) > 0.3) fling.current = requestAnimationFrame(step);
    };
    if (Math.abs(vx) + Math.abs(vy) > 1) fling.current = requestAnimationFrame(step);
  };

  return (
    <div
      ref={stage}
      className="cv-canvas"
      hidden={hidden}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={(e) => {
        const by = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
        if (!by || (e.target as HTMLElement).tagName === "BUTTON") return;
        e.preventDefault();
        view.current.x += by[0];
        view.current.y += by[1];
        schedule();
      }}
    >
      <div ref={world} className="cv-world">
        {spots.map(({ cover, x, y, size, tilt }, i) => {
          const lit = isLit(cover);
          // The prerender shows the rows at the top of the canvas before hydration.
          const visible = !hidden && (drawn?.has(cover.n) ?? y < 3 * CELL);
          return (
            <button
              key={cover.n}
              ref={(node) => {
                items.current[i] = node;
              }}
              type="button"
              data-n={cover.n}
              data-far={visible ? undefined : ""}
              className={`cv-spot ${lit ? "" : "is-dim"}`}
              tabIndex={lit ? 0 : -1}
              aria-label={`${cover.title}, ${cover.artist}, ${cover.year}`}
              // Clicks are handled on release, so a drag never opens a cover.
              onClick={(e) => {
                if (e.detail === 0) open(cover);
              }}
              onFocus={(e) => {
                // Bring a cover reached by Tab into view.
                const s = stage.current;
                if (!s || e.currentTarget.matches(":hover")) return;
                const v = view.current;
                v.x = s.clientWidth / 2 - (x + size / 2) * v.z;
                v.y = s.clientHeight / 2 - (y + size / 2) * v.z;
                apply();
              }}
              style={
                {
                  left: x,
                  top: y,
                  width: size,
                  height: size,
                  "--tilt": `${tilt}deg`,
                  "--c": cover.color,
                  viewTransitionName: visible && lit && opened?.n !== cover.n ? `cv-${cover.n}` : undefined,
                } as CSSProperties
              }
            >
              {visible ? <Img cover={cover} /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
