import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  Icon,
  Cancel01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Share08Icon,
  AppleMusicIcon,
  SpotifyIcon,
} from "@/components/Icon";
import { albums, collection, listenLinks, pad, useCover, type Album, type Size } from "./data";

/* A cover: the image on a block of the album's colour. While it loads, or if
   no image can be found, the block shows the title instead. */
export function Cover({
  album,
  size = 500,
  className = "",
  eager,
  style,
}: {
  album: Album;
  size?: Size;
  className?: string;
  eager?: boolean;
  style?: CSSProperties;
}) {
  const { src, failed, onError } = useCover(album, size);
  const [loaded, setLoaded] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // A prerendered image can finish loading before the page is interactive,
  // so its load event is missed; check once on mount.
  useEffect(() => {
    if (img.current?.complete && img.current.naturalWidth > 0) setLoaded(true);
  }, [src]);
  return (
    <span
      className={`alb-cover ${loaded ? "is-loaded" : ""} ${className}`}
      style={{ "--tint": album.tint, ...style } as CSSProperties}
    >
      <span className="alb-cover-fallback" aria-hidden="true">
        <b>{album.title}</b>
        <i>{album.artist}</i>
      </span>
      {src && !failed ? (
        <img
          ref={img}
          src={src}
          alt={`Cover of ${album.title} by ${album.artist}`}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(false);
            onError();
          }}
        />
      ) : null}
    </span>
  );
}

export function share(album: Album | null, toast: (t: string) => void) {
  const url = new URL(location.href);
  url.search = album ? `?a=${album.slug}` : "";
  const title = album ? `${album.title} by ${album.artist}` : collection.title;
  if (navigator.share) {
    navigator.share({ title, url: url.toString() }).catch(() => {});
    return;
  }
  navigator.clipboard?.writeText(url.toString()).then(
    () => toast("Link copied"),
    () => toast("Couldn’t copy the link"),
  );
}

/* Everything about one album: big cover, credits, Leo's notes, where to
   listen. A sheet from the bottom on phones, a panel on wide screens; drag
   the top of the sheet down to close it. */
export function Sheet({
  album,
  onClose,
  onMove,
  toast,
}: {
  album: Album;
  onClose: () => void;
  onMove: (step: 1 | -1) => void;
  toast: (t: string) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);
  const [dy, setDy] = useState(0);
  const links = listenLinks(album);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    panel.current?.scrollTo({ top: 0 });
  }, [album]);

  return (
    <div className="alb-sheet-wrap" onClick={onClose}>
      <div
        ref={panel}
        className="alb-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="alb-sheet-title"
        onClick={(e) => e.stopPropagation()}
        style={
          {
            "--tint": album.tint,
            transform: dy ? `translateY(${dy}px)` : undefined,
            transition: drag.current ? "none" : undefined,
          } as CSSProperties
        }
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") onMove(1);
          if (e.key === "ArrowLeft") onMove(-1);
        }}
      >
        <div
          className="alb-sheet-grip"
          onPointerDown={(e) => {
            drag.current = { y: e.clientY, dy: 0 };
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            drag.current.dy = Math.max(0, e.clientY - drag.current.y);
            setDy(drag.current.dy);
          }}
          onPointerUp={() => {
            const moved = drag.current?.dy || 0;
            drag.current = null;
            setDy(0);
            if (moved > 110) onClose();
          }}
        >
          <span aria-hidden="true" />
        </div>
        <div className="alb-sheet-bar">
          <button ref={closeRef} type="button" className="alb-round" aria-label="Close" onClick={onClose}>
            <Icon icon={Cancel01Icon} size={20} />
          </button>
          <span className="alb-sheet-count">
            {pad(album.n)} of {albums.length}
          </span>
          <span className="alb-sheet-nav">
            <button type="button" className="alb-round" aria-label="Previous album" onClick={() => onMove(-1)}>
              <Icon icon={ArrowLeft01Icon} size={20} />
            </button>
            <button type="button" className="alb-round" aria-label="Next album" onClick={() => onMove(1)}>
              <Icon icon={ArrowRight01Icon} size={20} />
            </button>
          </span>
        </div>
        <div className="alb-sheet-body" key={album.slug}>
          <Cover album={album} size={1200} eager className="alb-sheet-cover" />
          <div className="alb-sheet-text">
            <h2 id="alb-sheet-title">{album.title}</h2>
            <p className="alb-sheet-by">
              {album.artist} · {album.year}
            </p>
            <dl className="alb-credits">
              {album.credits.map((c) => (
                <div key={c.role + c.name}>
                  <dt>{c.role}</dt>
                  <dd>{c.name}</dd>
                </div>
              ))}
            </dl>
            {album.notes.map((p, i) => (
              <p key={i} className="alb-note">
                {p}
              </p>
            ))}
            <div className="alb-actions">
              <a className="alb-pill" href={links.apple} target="_blank" rel="noreferrer">
                <Icon icon={AppleMusicIcon} size={18} /> Apple Music
              </a>
              <a className="alb-pill" href={links.spotify} target="_blank" rel="noreferrer">
                <Icon icon={SpotifyIcon} size={18} /> Spotify
              </a>
              <button type="button" className="alb-pill" onClick={() => share(album, toast)}>
                <Icon icon={Share08Icon} size={18} /> Share
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* The article's opening and closing words. Shown once on a first visit
   (short) and from the info button (in full). */
export function About({
  first,
  onClose,
  onRead,
}: {
  first: boolean;
  onClose: () => void;
  onRead: () => void;
}) {
  const start = useRef<HTMLButtonElement>(null);
  useEffect(() => start.current?.focus({ preventScroll: true }), []);
  return (
    <div className="alb-sheet-wrap alb-about-wrap" onClick={onClose}>
      <div
        className={`alb-about ${first ? "is-first" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="alb-about-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="alb-about-stack" aria-hidden="true">
          {albums.slice(0, 5).map((a, i) => (
            <Cover key={a.slug} album={a} size={250} eager style={{ "--i": i, "--a": Math.abs(i - 2) } as CSSProperties} />
          ))}
        </div>
        <h2 id="alb-about-title">{collection.title}</h2>
        {(first ? collection.intro.slice(0, 1) : collection.intro).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        {first ? null : (
          <>
            <h3>Final thoughts</h3>
            {collection.outro.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </>
        )}
        <div className="alb-about-actions">
          <button ref={start} type="button" className="alb-pill is-solid" onClick={onClose}>
            {first ? "Start exploring" : "Back to the covers"}
          </button>
          <button type="button" className="alb-pill" onClick={onRead}>
            Read it as an article
          </button>
        </div>
      </div>
    </div>
  );
}
