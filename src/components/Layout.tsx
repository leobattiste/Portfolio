import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { site, href, media, useContent } from "@/lib/site";
import { recordView } from "@/lib/backend";
import {
  Icon,
  Home01Icon,
  Search01Icon,
  BubbleChatIcon,
  DarkModeIcon,
  ArrowLeft01Icon,
} from "./Icon";
import "./social.css";

const storageKey = "leo-appearance";

const tabs = [
  { id: "feed", label: "Feed", path: "/", icon: Home01Icon },
  { id: "dm", label: "DM", path: "/dm/", icon: BubbleChatIcon },
  { id: "profile", label: "Profile", path: "/profile/", icon: null },
] as const;
const sectionOf = (path: string) =>
  path === "/search/"
    ? "search"
    : path === "/dm/"
      ? "dm"
      : ["/profile/", "/privacy/", "/terms/"].includes(path)
        ? "profile"
        : "feed";
const isTabPage = (path: string) =>
  ["/", "/search/", "/dm/", "/profile/"].includes(path);

export function Avatar({ size = 32, ring = false }: { size?: number; ring?: boolean }) {
  const { about } = useContent();
  return (
    <span
      className={`avatar${ring ? " avatar-ring" : ""}`}
      style={{ width: size, height: size }}
    >
      {about.portrait ? (
        <img src={media(about.portrait)} width={size} height={size} alt="" />
      ) : (
        <span>{site.name.slice(0, 1)}</span>
      )}
    </span>
  );
}

function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);
  function apply(next: "light" | "dark") {
    document.documentElement.dataset.theme = next;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", next === "dark" ? "#131417" : "#fafafb");
    try {
      localStorage.setItem(storageKey, next);
    } catch {}
    setTheme(next);
  }
  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const next = theme === "dark" ? "light" : "dark";
    const root = document.documentElement;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || still) return apply(next);
    // The new theme opens as a circle from the button that was pressed.
    const box = event.currentTarget.getBoundingClientRect();
    root.style.setProperty("--tx", `${box.left + box.width / 2}px`);
    root.style.setProperty("--ty", `${box.top + box.height / 2}px`);
    root.classList.add("theme-switch");
    document
      .startViewTransition(() => apply(next))
      .finished.finally(() => root.classList.remove("theme-switch"));
  }
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="theme-toggle glass glass-button"
      onClick={toggle}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
    >
      <Icon icon={DarkModeIcon} size={20} />
    </button>
  );
}

/* Back goes to where you came from when that was this site, so the feed
   keeps its filter and scroll position; otherwise it opens the feed. */
function BackButton() {
  function back(event: MouseEvent<HTMLAnchorElement>) {
    try {
      if (
        history.length > 1 &&
        document.referrer &&
        new URL(document.referrer).host === location.host
      ) {
        event.preventDefault();
        history.back();
      }
    } catch {}
  }
  return (
    <a className="glass glass-button" href={href("/")} onClick={back} aria-label="Back">
      <Icon icon={ArrowLeft01Icon} size={20} />
    </a>
  );
}

/* The refraction behind the tab bar. Chromium can run an SVG filter on what's
   behind an element; other browsers get frosted glass instead. */
const lensMap = encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='80' viewBox='0 0 240 80' preserveAspectRatio='none'><defs><linearGradient id='x'><stop offset='0' stop-color='#f00'/><stop offset='1' stop-color='#000'/></linearGradient><linearGradient id='y' x2='0' y2='1'><stop offset='0' stop-color='#0f0'/><stop offset='1' stop-color='#000'/></linearGradient><filter id='b' x='-20%' y='-50%' width='140%' height='200%'><feGaussianBlur stdDeviation='7'/></filter></defs><rect width='240' height='80' fill='url(#x)'/><rect width='240' height='80' fill='url(#y)' style='mix-blend-mode:screen'/><rect x='16' y='14' width='208' height='52' rx='26' fill='#808080' filter='url(#b)'/></svg>`,
);
function GlassFilter() {
  return (
    <svg className="glass-defs" width="0" height="0" aria-hidden="true" focusable="false">
      {/* Sized to each element (objectBoundingBox), so one map fits any pill. */}
      <filter
        id="glass-lens"
        primitiveUnits="objectBoundingBox"
        x="0"
        y="0"
        width="1"
        height="1"
        colorInterpolationFilters="sRGB"
      >
        <feImage
          href={`data:image/svg+xml,${lensMap}`}
          x="0"
          y="0"
          width="1"
          height="1"
          preserveAspectRatio="none"
          result="map"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="map"
          scale="0.09"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </svg>
  );
}

function Toast() {
  const [text, setText] = useState("");
  useEffect(() => {
    let timer = 0;
    const show = (event: Event) => {
      setText((event as CustomEvent<string>).detail);
      clearTimeout(timer);
      timer = window.setTimeout(() => setText(""), 2400);
    };
    window.addEventListener("leo-toast", show);
    return () => window.removeEventListener("leo-toast", show);
  }, []);
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {text ? <span className="toast glass">{text}</span> : null}
    </div>
  );
}

export function Layout({ path, children }: { path: string; children: ReactNode }) {
  const section = sectionOf(path);
  useEffect(() => recordView(path), [path]);
  useEffect(() => {
    // Refraction only where the browser can draw it (Chromium on desktop and Android).
    const brands = (
      navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }
    ).userAgentData?.brands;
    if (brands?.some((b) => /Chromium/.test(b.brand)))
      document.documentElement.dataset.refract = "";
    // The top bar turns to glass once the page scrolls under it.
    const onScroll = () =>
      document.documentElement.toggleAttribute("data-scrolled", window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <div className="app">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          {isTabPage(path) ? null : <BackButton />}
          <a className="wordmark" href={href("/")}>
            {site.name}
          </a>
          <ThemeToggle />
        </div>
      </header>
      <main id="main" className="page">
        {children}
      </main>
      <nav className="tabbar" aria-label="Main">
        <div className="tabs glass glass-lens">
          {tabs.map((t) => (
            <a
              key={t.id}
              className="tab"
              href={href(t.path)}
              aria-current={section === t.id ? "page" : undefined}
            >
              {t.icon ? <Icon icon={t.icon} size={24} /> : <Avatar size={26} />}
              <span>{t.label}</span>
            </a>
          ))}
        </div>
        <a
          className="tab-search glass glass-lens"
          href={href("/search/")}
          aria-label="Explore"
          aria-current={section === "search" ? "page" : undefined}
        >
          <Icon icon={Search01Icon} size={24} />
        </a>
      </nav>
      <Toast />
      <GlassFilter />
    </div>
  );
}

/* Every block of a long page is a row: a label in the rail, content beside it. */
export function Section({
  label,
  className = "section",
  children,
}: {
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`row ${className}`}>
      {label ? <h2 className="label">{label}</h2> : <div aria-hidden="true" />}
      <div>{children}</div>
    </section>
  );
}

export function Intro({ rail, children }: { rail?: ReactNode; children: ReactNode }) {
  return (
    <div className="row intro">
      {rail ?? <div className="rail-empty" />}
      <div>{children}</div>
    </div>
  );
}
