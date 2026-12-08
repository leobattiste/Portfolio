import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motionReduced } from "@/lib/settings";

/* A four-step tour for first-time visitors on the feed. It points at the real
   controls, so it stays true as the site changes: if a target is missing the
   step is skipped. Shown once (remembered in this browser); Settings → Show
   the tour, or /?tour, plays it again. */

const KEY = "leo-tour";

type Step = { target: string | string[]; title: string; body: string };

const steps: Step[] = [
  {
    target: ".tagbar",
    title: "Filter the feed",
    body: "Show only projects, writings, images or videos, pick a hashtag, or change the order.",
  },
  {
    target: ["article.post .media", "article.post"],
    title: "Open a post",
    body: "Tap any post to see all of it. Double-tap a picture to like it.",
  },
  {
    target: '.tabbar a[href="/contact/"]',
    title: "Message me",
    body: "The chat tab is the quickest way to reach me. Your message comes straight to me.",
  },
  {
    target: '.tabbar a[href="/profile/"]',
    title: "About me, and your settings",
    body: "My profile has my background and how I work. Open Settings from the three-dot menu for dark mode, video autoplay and more.",
  },
];

const find = (target: Step["target"]) => {
  for (const selector of Array.isArray(target) ? target : [target]) {
    const el = document.querySelector<HTMLElement>(selector);
    if (el && el.getClientRects().length) return el;
  }
  return null;
};

function seen() {
  try {
    return localStorage.getItem(KEY) === "done";
  } catch {
    return true;
  }
}

function remember() {
  try {
    localStorage.setItem(KEY, "done");
  } catch {
    /* Private mode: it may show again next visit. */
  }
}

type Box = { top: number; left: number; width: number; height: number; round: boolean };

export function Tour({ path }: { path: string }) {
  const [index, setIndex] = useState(-1);
  const [box, setBox] = useState<Box | null>(null);
  const [card, setCard] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<Element | null>(null);

  // Start: first visit to the feed, or ?tour in the address.
  useEffect(() => {
    if (path !== "/") return;
    const url = new URL(location.href);
    const asked = url.searchParams.has("tour");
    if (asked) {
      url.searchParams.delete("tour");
      history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    } else if (seen() || navigator.webdriver) return;
    const timer = window.setTimeout(() => {
      returnFocus.current = document.activeElement;
      setIndex(0);
    }, asked ? 300 : 1200);
    return () => clearTimeout(timer);
  }, [path]);

  const close = useCallback(() => {
    remember();
    setIndex(-1);
    setBox(null);
    setCard(null);
    const back = returnFocus.current as HTMLElement | null;
    back?.focus?.();
  }, []);

  // Skip any step whose control isn't on the page.
  const go = useCallback(
    (from: number, direction: 1 | -1) => {
      let i = from;
      while (i >= 0 && i < steps.length && !find(steps[i].target)) i += direction;
      if (i < 0 || i >= steps.length) close();
      else setIndex(i);
    },
    [close],
  );

  // Measure the target; bring it on screen first if it isn't.
  const measure = useCallback(() => {
    if (index < 0) return;
    const el = find(steps[index].target);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const pad = 6;
    setBox({
      // Stay a few pixels inside the screen so the ring is never cut off.
      top: Math.max(4, r.top - pad),
      left: r.left - pad,
      width: r.width + pad * 2,
      height: r.height + pad * 2 - Math.max(0, 4 - (r.top - pad)),
      round: !!el.closest(".tabbar"),
    });
  }, [index]);

  useEffect(() => {
    if (index < 0) return;
    const el = find(steps[index].target);
    if (!el) {
      go(index, 1);
      return;
    }
    const r = el.getBoundingClientRect();
    const fixed = getComputedStyle(el.closest(".tabbar") || el).position === "fixed";
    if (!fixed && (r.top < 80 || r.bottom > innerHeight - 260)) {
      el.scrollIntoView({ block: "center", behavior: motionReduced() ? "auto" : "smooth" });
    }
    measure();
    const again = () => measure();
    addEventListener("scroll", again, { passive: true });
    addEventListener("resize", again);
    // Smooth scrolling ends after a moment; measure once more when it settles.
    const settle = window.setTimeout(again, 450);
    return () => {
      removeEventListener("scroll", again);
      removeEventListener("resize", again);
      clearTimeout(settle);
    };
  }, [index, go, measure]);

  // Put the card below the target if it fits, otherwise above.
  useLayoutEffect(() => {
    if (!box || !cardRef.current) return;
    const gap = 12;
    const edge = 16;
    const w = cardRef.current.offsetWidth;
    const h = cardRef.current.offsetHeight;
    const below = box.top + box.height + gap;
    const top =
      below + h <= innerHeight - edge ? below : Math.max(edge, box.top - gap - h);
    const left = Math.min(
      Math.max(edge, box.left + box.width / 2 - w / 2),
      innerWidth - w - edge,
    );
    setCard({ top, left });
  }, [box]);

  // Focus Next once the card is placed (a hidden button can't take focus).
  const placed = card !== null;
  useEffect(() => {
    if (index >= 0 && placed) nextRef.current?.focus({ preventScroll: true });
  }, [index, placed]);

  // Escape works wherever focus is.
  useEffect(() => {
    if (index < 0) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, close]);

  if (index < 0) return null;
  const step = steps[index];
  const last = index === steps.length - 1;

  return (
    <div
      className="tour"
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") go(index + 1, 1);
        if (event.key === "ArrowLeft" && index > 0) go(index - 1, -1);
        // Keep Tab inside the card.
        if (event.key === "Tab" && cardRef.current) {
          const items = cardRef.current.querySelectorAll<HTMLElement>("button");
          const first = items[0];
          const end = items[items.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            end.focus();
          } else if (!event.shiftKey && document.activeElement === end) {
            event.preventDefault();
            first.focus();
          }
        }
      }}
    >
      {/* Blocks the page while the tour runs; the spotlight cuts a hole in the dim. */}
      <div className="tour-shield" aria-hidden="true" />
      {box ? (
        <div
          className={box.round ? "tour-spot round" : "tour-spot"}
          aria-hidden="true"
          style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
        />
      ) : null}
      <div
        ref={cardRef}
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        style={card ? { top: card.top, left: card.left } : { visibility: "hidden" }}
        key={index}
      >
        <p className="tour-count">
          {index + 1} of {steps.length}
        </p>
        <h2 id="tour-title">{step.title}</h2>
        <p id="tour-body">{step.body}</p>
        <div className="tour-actions">
          <button type="button" className="tour-skip" onClick={close}>
            {last ? "Close" : "Skip"}
          </button>
          <span className="tour-dots" aria-hidden="true">
            {steps.map((_, i) => (
              <i key={i} data-on={i === index ? "" : undefined} />
            ))}
          </span>
          {index > 0 ? (
            <button type="button" className="tour-back" onClick={() => go(index - 1, -1)}>
              Back
            </button>
          ) : null}
          <button
            ref={nextRef}
            type="button"
            className="tour-next"
            onClick={() => (last ? close() : go(index + 1, 1))}
          >
            {last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
