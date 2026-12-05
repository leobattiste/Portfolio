import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { covers, image, seeded, type Cover } from "./data";
import { motionReduced } from "@/lib/settings";

/* A free-form surface: every cover laid out loosely, a little tilted, at
   different sizes. Drag or fling to wander, pinch or ctrl-scroll to zoom,
   arrows to move with a keyboard. The arrangement is fixed (seeded), so it is
   the same place every visit. */

const CELL = 400;
const COLS = 10;
const ROWS = Math.ceil(covers.length / COLS);
const WORLD_W = COLS * CELL + CELL / 2;
const WORLD_H = ROWS * CELL;
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

type Spot = { cover: Cover; x: number; y: number; size: number; tilt: number };

function layout(): Spot[] {
  const rand = seeded(1973);
  // Mix the genres so wandering turns up something different each step.
  const order = [...covers];
  for (let i = order.length - 1; i > 0; i--) {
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
  open,
  isLit,
  hidden,
  opened,
}: {
  open: (c: Cover) => void;
  isLit: (c: Cover) => boolean;
  hidden: boolean;
  opened: Cover | null;
}) {
  const spots = useMemo(layout, []);
  const stage = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const view = useRef({ x: 0, y: 0, z: 0.6 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: 0, vx: 0, vy: 0, t: 0, pinch: 0, z: 1 });
  const fling = useRef(0);
  const ready = useRef(false);

  const apply = () => {
    const el = world.current;
    const s = stage.current;
    if (!el || !s) return;
    const v = view.current;
    // Keep at least the middle of the screen over the covers.
    const w = s.clientWidth;
    const h = s.clientHeight;
    v.x = Math.min(w / 2, Math.max(w / 2 - WORLD_W * v.z, v.x));
    v.y = Math.min(h / 2, Math.max(h / 2 - WORLD_H * v.z, v.y));
    el.style.transform = `translate3d(${v.x}px, ${v.y}px, 0) scale(${v.z})`;
  };

  const zoomAt = (z: number, cx: number, cy: number) => {
    const v = view.current;
    const next = Math.min(1.6, Math.max(0.3, z));
    v.x = cx - ((cx - v.x) / v.z) * next;
    v.y = cy - ((cy - v.y) / v.z) * next;
    v.z = next;
    apply();
  };

  // Start in the middle, at a size where a few covers fill a phone.
  useIso(() => {
    const s = stage.current;
    if (!s) return;
    const z = Math.min(0.85, Math.max(0.55, s.clientWidth / 1500));
    view.current = { z, x: s.clientWidth / 2 - (WORLD_W * z) / 2, y: s.clientHeight / 2 - (WORLD_H * z) / 2 };
    apply();
    if (!ready.current) {
      ready.current = true;
      s.dataset.ready = motionReduced() ? "still" : "";
    }
  }, []);

  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(fling.current);
      const r = s.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(view.current.z * Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
      else {
        view.current.x -= e.deltaX;
        view.current.y -= e.deltaY;
        apply();
      }
    };
    const onResize = () => apply();
    s.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", onResize);
    return () => {
      s.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onResize);
    };
  }, []);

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
    apply();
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
      apply();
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
        apply();
      }}
    >
      <div ref={world} className="cv-world" style={{ width: WORLD_W, height: WORLD_H }}>
        {spots.map(({ cover, x, y, size, tilt }, i) => {
          const lit = isLit(cover);
          return (
            <button
              key={cover.n}
              type="button"
              data-n={cover.n}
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
                  "--i": i,
                  "--c": cover.color,
                  viewTransitionName: hidden || opened?.n === cover.n || !lit ? undefined : `cv-${cover.n}`,
                } as CSSProperties
              }
            >
              <img src={image(cover)} alt="" width={480} height={480} draggable={false} decoding="async" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
