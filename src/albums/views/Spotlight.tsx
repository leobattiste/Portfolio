import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Icon, ArrowUp01Icon, ArrowDown01Icon } from "@/components/Icon";
import { albums, pad, type Album } from "../data";
import { Cover } from "../ui";

/* One cover at a time, tilted like a sleeve held up to the light, on a field
   of its own colour. Earlier covers stack off to the bottom left, later ones
   to the top right. Tap the cover to flip it and read the back. */
export function Spotlight({
  index,
  go,
  open,
}: {
  index: number;
  go: (step: number) => void;
  open: (album: Album) => void;
}) {
  const n = albums.length;
  const [flipped, setFlipped] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const wheel = useRef({ sum: 0, lock: 0 });
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const swiped = useRef(false);
  const current = albums[index];

  useEffect(() => setFlipped(false), [index]);

  // Wheel and trackpad: one album per deliberate scroll.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = performance.now();
      if (now < wheel.current.lock) return;
      wheel.current.sum += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(wheel.current.sum) > 60) {
        go(wheel.current.sum > 0 ? 1 : -1);
        wheel.current = { sum: 0, lock: now + 420 };
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [go]);

  // The cover leans a little toward the pointer.
  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !stage.current) return;
    const r = stage.current.getBoundingClientRect();
    stage.current.style.setProperty("--px", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    stage.current.style.setProperty("--py", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
  };

  return (
    <div
      ref={stage}
      className="sl"
      onPointerMove={onPointerMove}
      onPointerLeave={() => {
        stage.current?.style.setProperty("--px", "0");
        stage.current?.style.setProperty("--py", "0");
      }}
      onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY, t: Date.now() })}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 40 || Date.now() - s.t > 700) return;
        // Up or left brings the next cover in from the top right.
        swiped.current = true;
        setTimeout(() => (swiped.current = false), 50);
        go(Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? 1 : -1) : dx < 0 ? 1 : -1);
      }}
    >
      <div className="sl-stage" aria-live="polite">
        {albums.map((album, i) => {
          // Shortest way round the loop, so the list never ends.
          let d = i - index;
          if (d > n / 2) d -= n;
          if (d < -n / 2) d += n;
          const near = Math.abs(d) <= 3;
          const isCurrent = d === 0;
          return (
            <div
              key={album.slug}
              className={`sl-item ${isCurrent ? "is-current" : ""} ${near ? "" : "is-far"}`}
              style={{ "--d": d, "--ad": Math.abs(d), "--s": Math.sign(d), zIndex: 10 - Math.abs(d) } as CSSProperties}
              aria-hidden={!isCurrent}
            >
              <button
                type="button"
                className={`sl-card ${isCurrent && flipped ? "is-flipped" : ""}`}
                tabIndex={isCurrent ? 0 : -1}
                aria-label={
                  isCurrent
                    ? flipped
                      ? `Back of ${album.title}: credits. Press to turn it over.`
                      : `${album.title} by ${album.artist}. Press to see the credits on the back.`
                    : undefined
                }
                onClick={() => {
                  if (swiped.current) return;
                  if (isCurrent) setFlipped((f) => !f);
                  else go(d);
                }}
              >
                <span className="sl-face sl-front">
                  {near ? <Cover album={album} eager={Math.abs(d) <= 1} /> : null}
                </span>
                <span className="sl-face sl-back" style={{ "--tint": album.tint } as CSSProperties}>
                  {isCurrent ? (
                    <>
                      <span className="sl-back-no">No. {pad(album.n)}</span>
                      <span className="sl-back-title">{album.title}</span>
                      <span className="sl-back-credits">
                        {album.credits.map((c) => (
                          <span key={c.role + c.name}>
                            <i>{c.role}</i>
                            {c.name}
                          </span>
                        ))}
                      </span>
                      <span className="sl-back-year">
                        {album.artist} · {album.year}
                      </span>
                    </>
                  ) : null}
                </span>
              </button>
              <span className="sl-shadow" aria-hidden="true" />
            </div>
          );
        })}
      </div>

      <div className="sl-caption" key={current.slug}>
        <h1 className="sl-title">{current.title}</h1>
        <p className="sl-artist">{current.artist}</p>
        <button type="button" className="alb-pill sl-read" onClick={() => open(current)}>
          Why I love it
        </button>
      </div>

      <div className="sl-arrows">
        <button type="button" className="alb-round" aria-label="Previous album" onClick={() => go(-1)}>
          <Icon icon={ArrowUp01Icon} size={22} />
        </button>
        <span className="sl-count" aria-hidden="true">
          {pad(current.n)}
        </span>
        <button type="button" className="alb-round" aria-label="Next album" onClick={() => go(1)}>
          <Icon icon={ArrowDown01Icon} size={22} />
        </button>
      </div>
    </div>
  );
}
