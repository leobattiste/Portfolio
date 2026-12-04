import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Icon, ArrowUp01Icon, ArrowDown01Icon } from "@/components/Icon";
import { albums, pad, type Album } from "../data";
import { Cover } from "../ui";

/* Digging through a crate. Records stand one behind the other; flip forward
   to see the next. Pull the one in front and its record slides out and spins. */
export function Crate({
  index,
  go,
  open,
}: {
  index: number;
  go: (step: number) => void;
  open: (album: Album) => void;
}) {
  const [pulled, setPulled] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const wheel = useRef({ sum: 0, lock: 0 });
  const swipe = useRef<{ y: number; t: number } | null>(null);
  const current = albums[index];

  useEffect(() => setPulled(false), [index]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = performance.now();
      if (now < wheel.current.lock) return;
      wheel.current.sum += e.deltaY || e.deltaX;
      if (Math.abs(wheel.current.sum) > 50) {
        go(wheel.current.sum > 0 ? 1 : -1);
        wheel.current = { sum: 0, lock: now + 260 };
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [go]);

  return (
    <div
      ref={root}
      className={`cr ${pulled ? "is-pulled" : ""}`}
      onPointerDown={(e) => (swipe.current = { y: e.clientY, t: Date.now() })}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s || Date.now() - s.t > 700) return;
        const dy = e.clientY - s.y;
        if (Math.abs(dy) > 36) go(dy < 0 ? 1 : -1);
      }}
    >
      <div className="cr-head" key={current.slug}>
        <p className="cr-no">No. {pad(current.n)}</p>
        <h1 className="cr-title">{current.title}</h1>
        <p className="cr-artist">
          {current.artist} · {current.year}
        </p>
      </div>

      <div className="cr-stage">
        <div className="cr-records">
          {albums.map((album, i) => {
            const d = i - index;
            if (d < -5 || d > 8) return null;
            const isCurrent = d === 0;
            return (
              <div
                key={album.slug}
                className={`cr-sleeve ${d < 0 ? "is-past" : ""} ${isCurrent ? "is-current" : ""}`}
                style={{ "--d": d, zIndex: 50 - d } as CSSProperties}
              >
                {isCurrent ? (
                  <span className="cr-disc" aria-hidden="true">
                    <span className="cr-label">
                      <Cover album={album} size={250} eager />
                    </span>
                  </span>
                ) : null}
                <button
                  type="button"
                  className="cr-face"
                  tabIndex={isCurrent ? 0 : -1}
                  aria-hidden={isCurrent ? undefined : true}
                  aria-label={
                    isCurrent
                      ? pulled
                        ? `Put ${album.title} back`
                        : `Pull out ${album.title}`
                      : undefined
                  }
                  onClick={() => (isCurrent ? setPulled((p) => !p) : go(d))}
                >
                  <Cover album={album} size={500} eager={Math.abs(d) <= 2} />
                </button>
              </div>
            );
          })}
        </div>
        <div className="cr-box" aria-hidden="true">
          <span>
            {pad(index + 1)} / {albums.length}
          </span>
        </div>
      </div>

      <div className="cr-actions">
        <button type="button" className="alb-pill" onClick={() => setPulled((p) => !p)}>
          {pulled ? "Put it back" : "Pull it out"}
        </button>
        <button type="button" className="alb-pill is-solid" onClick={() => open(current)}>
          Why I love it
        </button>
      </div>

      <div className="sl-arrows">
        <button type="button" className="alb-round" aria-label="Previous record" onClick={() => go(-1)} disabled={index === 0}>
          <Icon icon={ArrowUp01Icon} size={22} />
        </button>
        <span className="sl-count" aria-hidden="true">
          {pad(current.n)}
        </span>
        <button
          type="button"
          className="alb-round"
          aria-label="Next record"
          onClick={() => go(1)}
          disabled={index === albums.length - 1}
        >
          <Icon icon={ArrowDown01Icon} size={22} />
        </button>
      </div>
    </div>
  );
}
