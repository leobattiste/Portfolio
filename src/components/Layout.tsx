import { useEffect, useState, type ReactNode } from "react";
import { site, href, media, useContent } from "@/lib/site";
import { recordView } from "@/lib/backend";
import { motionReduced } from "@/lib/settings";
import { Tour } from "./Tour";
import {
  Icon,
  Home01Icon,
  Chat01Icon,
  ArrowLeft01Icon,
  Location01Icon,
} from "./Icon";
import "./social.css";

const tabs = [
  { id: "feed", label: "Feed", path: "/", icon: Home01Icon },
  { id: "dm", label: "DM", path: "/contact/", icon: Chat01Icon },
  { id: "profile", label: "Profile", path: "/profile/", icon: null },
] as const;
const sectionOf = (path: string) =>
  path === "/contact/"
      ? "dm"
      : ["/profile/", "/settings/", "/privacy/", "/terms/"].includes(path)
        ? "profile"
        : path === "/" || path.startsWith("/p/")
          ? "feed"
          : null; // A page that doesn't exist isn't any tab.

export function Avatar({ size = 32 }: { size?: number }) {
  const { about } = useContent();
  return (
    <span
      className="avatar"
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

/* The top back button on pages that sit under another page. It returns to
   wherever you came from on this site, or to the page named in `fallback`. */
export function BackButton({ fallback, label = "Back" }: { fallback: string; label?: string }) {
  return (
    <a
      className="back glass glass-button"
      href={href(fallback)}
      aria-label={label}
      onClick={(event) => {
        try {
          if (
            history.length > 1 &&
            document.referrer &&
            new URL(document.referrer).origin === location.origin
          ) {
            event.preventDefault();
            history.back();
          }
        } catch {
          /* The link goes to the fallback page. */
        }
      }}
    >
      <Icon icon={ArrowLeft01Icon} size={20} />
    </a>
  );
}

/* The refraction behind the tab bar. Chromium can run an SVG filter on what's
   behind an element; other browsers get frosted glass instead. */
const lensMap = encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='80' viewBox='0 0 240 80' preserveAspectRatio='none'><defs><linearGradient id='x'><stop offset='0' stop-color='#f00'/><stop offset='1' stop-color='#000'/></linearGradient><linearGradient id='y' x2='0' y2='1'><stop offset='0' stop-color='#0f0'/><stop offset='1' stop-color='#000'/></linearGradient><filter id='b' x='-20%' y='-50%' width='140%' height='200%'><feGaussianBlur stdDeviation='7'/></filter></defs><rect width='240' height='80' fill='url(#x)'/><rect width='240' height='80' fill='url(#y)' style='mix-blend-mode:screen'/><rect x='16' y='14' width='208' height='52' rx='26' fill='#808080' filter='url(#b)'/></svg>`,
);
export function GlassFilter() {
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

export function Toast() {
  const [text, setText] = useState("");
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    let timer = 0;
    let gone = 0;
    const show = (event: Event) => {
      setText((event as CustomEvent<string>).detail);
      setLeaving(false);
      clearTimeout(timer);
      clearTimeout(gone);
      // It sinks away before it's removed.
      timer = window.setTimeout(() => setLeaving(true), 2200);
      gone = window.setTimeout(() => setText(""), 2450);
    };
    window.addEventListener("leo-toast", show);
    return () => window.removeEventListener("leo-toast", show);
  }, []);
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {text ? (
        <span className="toast glass" data-leaving={leaving ? "" : undefined}>
          {text}
        </span>
      ) : null}
    </div>
  );
}

/* The panel beside the feed on wide screens: who this is, or on the profile
   (which already says that) the latest posts. Hidden by CSS below 80rem. */
function Aside({ section }: { section: string | null }) {
  const { posts } = useContent();
  if (section === "profile") {
    const latest = posts.slice(0, 4);
    if (!latest.length) return <aside className="aside" aria-hidden="true" />;
    return (
      <aside className="aside" aria-label="Latest posts">
        <div className="aside-card">
          <h2>Latest posts</h2>
          <ul className="aside-list">
            {latest.map((p) => (
              <li key={p.slug}>
                <a href={href(`/p/${p.slug}/`)}>{p.title}</a>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    );
  }
  return (
    <aside className="aside" aria-label="About">
      <div className="aside-card">
        <a className="aside-who" href={href("/profile/")}>
          <Avatar size={52} />
          <span>
            <strong>{site.name}</strong>
            <span>{site.role}</span>
          </span>
        </a>
        {site.location ? (
          <p className="aside-place">
            <Icon icon={Location01Icon} size={16} />
            {site.location}
          </p>
        ) : null}
        <p className="aside-text">{site.bio}</p>
        {section === "dm" ? null : (
          <a className="pill aside-cta" href={href("/contact/")}>
            Send a message
          </a>
        )}
      </div>
    </aside>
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
  }, []);
  return (
    <div className="app">
      <a className="skip" href="#main">
        Skip to content
      </a>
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
              onClick={(event) => {
                // Already here and scrolled down: glide back to the top
                // instead of reloading, like a native tab bar.
                if (path !== t.path || window.scrollY < 8) return;
                event.preventDefault();
                window.scrollTo({ top: 0, behavior: motionReduced() ? "auto" : "smooth" });
              }}
              aria-label={t.label}
            >
              {t.icon ? <Icon icon={t.icon} size={24} /> : <Avatar size={20} />}
            </a>
          ))}
        </div>
      </nav>
      <Aside section={section} />
      <Toast />
      <Tour path={path} />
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
