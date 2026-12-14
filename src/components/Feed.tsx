import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type MouseEvent,
  type ReactNode,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { Post } from "@/types";
import {
  site,
  href,
  media,
  isVideo,
  postHref,
  postTitle,
  shortDate,
  kindLabel,
  useContent,
} from "@/lib/site";
import { useLike, share } from "@/lib/social";
import { useSettings } from "@/lib/settings";
import { animate } from "@/lib/motion";
import { postPreview } from "@/lib/post-preview";
import { arrange, allTags, feedOrders, isMediaKind, kinds } from "../content-model.mjs";
import { Avatar } from "./Layout";
import { FeedbackSheet } from "./Feedback";
import {
  Icon,
  FavouriteIcon,
  Comment01Icon,
  Share08Icon,
  PinIcon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Briefcase01Icon,
  BookOpen01Icon,
  Camera01Icon,
  Video01Icon,
  FilterHorizontalIcon,
  HashtagIcon,
  ArrowUpDownIcon,
  Search01Icon,
  Location01Icon,
  Tick02Icon,
  Image01Icon,
} from "./Icon";

export const kindIcon = {
  work: Briefcase01Icon,
  journal: BookOpen01Icon,
  photo: Image01Icon,
  video: Video01Icon,
};
const openLabel = (p: Post) =>
  p.details.link
    ? "Open project"
    : p.kind === "work"
    ? "Read case study"
    : p.kind === "journal"
      ? "Read the entry"
      : p.details.link
        ? "Try it"
        : p.html
          ? "Read more"
          : "";
// Same name on the feed and the post page lets the browser carry the picture across.
export const shared = (p: Post) =>
  ({ viewTransitionName: `media-${p.slug}` }) as CSSProperties;

/* Like Instagram: frames between 4:5 and 1.91:1, set by the first one. */
export function frameRatio(p: Post) {
  const first = p.media[0];
  const natural =
    first?.width && first?.height
      ? first.width / first.height
      : p.kind === "work"
          ? 1200 / 630
          : 4 / 5;
  return Math.min(1.91, Math.max(0.8, natural));
}

/* Tags as links: on the feed they filter in place, elsewhere they open it. */
export function Tags({ post, onTag }: { post: Post; onTag?: (tag: string) => void }) {
  if (!post.tags.length) return null;
  return (
    <ul className="tags" aria-label="Hashtags">
      {post.tags.map((t) => (
        <li key={t}>
          <a
            href={href(`/?tag=${t}`)}
            onClick={(e) => {
              if (!onTag) return;
              e.preventDefault();
              onTag(t);
            }}
          >
            #{t}
          </a>
        </li>
      ))}
    </ul>
  );
}

/* The welcome is a note, not an entry: no kind label, reading time or buttons. */
export const isWelcome = (p: Post) => p.slug === "welcome";

export function PostHead({ post, onTag }: { post: Post; onTag?: (tag: string) => void }) {
  return (
    <header className="post-head">
      {post.pinned ? (
        <a href={href("/profile/")} className="post-avatar" tabIndex={-1} aria-hidden="true">
          <Avatar size={36} />
        </a>
      ) : null}
      <div className="post-byline">
        {post.pinned ? <a href={href("/profile/")}>{site.name}</a> : null}
        <span>
          {isWelcome(post) ? (
            <>
              <span>Project Designer</span>
              <span>Miami, FL</span>
            </>
          ) : (
            <>
              <a
                className="post-type"
                href={href(`/?type=${post.kind}`)}
                onClick={(e) => {
                  if (!onTag) return;
                  e.preventDefault();
                  onTag(post.kind);
                }}
              >
                {kindLabel[post.kind]}
              </a>
              <time dateTime={post.date}>{shortDate(post.date)}</time>
              {post.kind === "journal" ? <span className="post-reading-time">{post.minutes} min read</span> : null}
            </>
          )}
        </span>
      </div>
      {post.pinned ? (
        <span className="post-pin" title="Pinned">
          <Icon icon={PinIcon} size={18} />
          <span className="sr-only">Pinned</span>
        </span>
      ) : null}
    </header>
  );
}

/* Pause every other video, marking it so autoplay knows it wasn't the visitor. */
function pauseOthers(keep: HTMLVideoElement) {
  for (const v of document.querySelectorAll("video"))
    if (v !== keep && !v.paused) {
      v.dataset.auto = "1";
      v.pause();
    }
}

/* A video with its own controls. One plays at a time. When the visitor has
   turned on autoplay it plays muted while mostly on screen and pauses when it
   leaves; a video they paused themselves stays paused. */
function VideoSlide({ src, alt }: { src: string; alt?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const { autoplay, sound, dataSaver } = useSettings();
  const auto = autoplay && !dataSaver;
  useEffect(() => {
    const v = ref.current;
    if (v && !auto) v.muted = !sound;
  }, [auto, sound]);
  useEffect(() => {
    const v = ref.current;
    if (!v || !auto || typeof IntersectionObserver === "undefined") return;
    let stopped = false;
    const onPause = () => {
      if (v.dataset.auto) delete v.dataset.auto;
      else stopped = true;
    };
    const onPlay = () => (stopped = false);
    v.addEventListener("pause", onPause);
    v.addEventListener("play", onPlay);
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (stopped || !v.paused || v.ended) return;
          // Browsers allow sound only once the visitor has touched the page.
          v.muted = !(sound && navigator.userActivation?.hasBeenActive);
          v.play().catch(() => {
            v.muted = true;
            v.play().catch(() => {});
          });
        } else if (!v.paused) {
          v.dataset.auto = "1";
          v.pause();
        }
      },
      { threshold: 0.6 },
    );
    watch.observe(v);
    return () => {
      watch.disconnect();
      v.removeEventListener("pause", onPause);
      v.removeEventListener("play", onPlay);
    };
  }, [auto, sound]);
  return (
    <video
      ref={ref}
      // #t=0.1 shows the first frame before it plays (iOS shows black otherwise).
      src={`${media(src)}#t=0.1`}
      controls
      playsInline
      onLoadedMetadata={(e) => {
        // Frame the card to the video once its size is known.
        const v = e.currentTarget;
        const frame = v.closest<HTMLElement>(".media");
        if (frame && v.videoWidth && v.videoHeight)
          frame.style.setProperty(
            "--ratio",
            String(Math.min(1.91, Math.max(0.8, v.videoWidth / v.videoHeight))),
          );
      }}
      preload={dataSaver ? "none" : "metadata"}
      aria-label={alt || undefined}
      onPlay={(e) => pauseOthers(e.currentTarget)}
    />
  );
}

/* How much of the frame one carousel slide takes; the rest shows the next. */
const PEEK = 0.86;

/* Pictures and video: one fills the frame; several sit in a carousel with the
   next one peeking in. Swipe or use the arrows; double-tap to like. */
export function Media({
  post,
  onDoubleTap,
  eager = false,
}: {
  post: Post;
  onDoubleTap?: () => void;
  eager?: boolean;
}) {
  const items = post.media;
  const [index, setIndex] = useState(0);
  const [burst, setBurst] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const tap = useRef({ at: 0, x: 0, y: 0, timer: 0 });
  const { doubleTap } = useSettings();
  if (!items.length) return null;
  const ratio = frameRatio(post);
  const many = items.length > 1;
  const height = Math.round(1200 / ratio);
  function go(i: number) {
    const el = track.current;
    if (!el) return;
    const slides = el.children as HTMLCollectionOf<HTMLElement>;
    const target = slides[i];
    if (!target) return;
    el.scrollTo({ left: target.offsetLeft - slides[0].offsetLeft, behavior: "smooth" });
  }
  function down(e: PointerEvent) {
    tap.current.x = e.clientX;
    tap.current.y = e.clientY;
  }
  // Tapping a picture never leaves the feed: a double tap likes it, and a
  // video's own controls take its taps.
  function up(e: PointerEvent) {
    const t = tap.current;
    if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10) return;
    if (!doubleTap || !onDoubleTap || (e.target as HTMLElement).closest("button, video")) return;
    const now = Date.now();
    if (now - t.at < 320) {
      t.at = 0;
      onDoubleTap?.();
      setBurst((b) => b + 1);
      return;
    }
    t.at = now;
  }
  return (
    <div
      className={many ? "media is-carousel" : "media"}
      style={
        {
          ...shared(post),
          // A carousel's slides are narrower than the frame, so the strip is
          // shorter for the same picture shape.
          "--ratio": many ? ratio / PEEK : ratio,
        } as CSSProperties
      }
      onPointerDown={down}
      onPointerUp={up}
    >
      <div
        ref={track}
        className="media-track"
        data-single={items.length === 1 ? "" : undefined}
        onScroll={(e) => {
          const el = e.currentTarget;
          const first = el.children[0] as HTMLElement | undefined;
          const second = el.children[1] as HTMLElement | undefined;
          const step = first && second ? second.offsetLeft - first.offsetLeft : el.clientWidth;
          const atEnd = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2;
          setIndex(atEnd ? el.children.length - 1 : Math.round(el.scrollLeft / Math.max(1, step)));
        }}
      >
        {items.map((m, i) => (
          <figure className="slide" key={m.src + i}>
            {isVideo(m.src) ? (
              <VideoSlide src={m.src} alt={m.alt} />
            ) : (
              <img
                src={media(m.src)}
                width="1200"
                height={height}
                alt={m.alt}
                loading={eager && i === 0 ? "eager" : "lazy"}
                decoding="async"
                draggable={false}
              />
            )}
          </figure>
        ))}
      </div>
      {items.length > 1 ? (
        <>
          <button
            type="button"
            className="media-arrow prev glass glass-button"
            aria-label="Previous picture"
            disabled={index === 0}
            onClick={() => go(index - 1)}
          >
            <Icon icon={ArrowLeft01Icon} size={18} />
          </button>
          <button
            type="button"
            className="media-arrow next glass glass-button"
            aria-label="Next picture"
            disabled={index >= items.length - 1}
            onClick={() => go(index + 1)}
          >
            <Icon icon={ArrowRight01Icon} size={18} />
          </button>
        </>
      ) : null}
      {burst ? (
        <span key={burst} className="burst" aria-hidden="true">
          <Icon icon={FavouriteIcon} size={88} stroke={1.2} />
        </span>
      ) : null}
    </div>
  );
}

export function Actions({ post, open }: { post: Post; open?: string }) {
  const { liked, toggle } = useLike(post);
  const [feedback, setFeedback] = useState(false);
  // The welcome post is only a note; it has nothing to open.
  const label = open && post.slug !== "welcome" ? openLabel(post) : "";
  const closeFeedback = useCallback(() => setFeedback(false), []);
  return (
    <div className="actions">
      <button
        type="button"
        className="action like"
        aria-pressed={liked}
        aria-label="Like"
        onClick={toggle}
      >
        <Icon icon={FavouriteIcon} size={24} />
      </button>
      <button
        type="button"
        className="action"
        aria-label="Send feedback on this post"
        aria-haspopup="dialog"
        onClick={() => setFeedback(true)}
      >
        <Icon icon={Comment01Icon} size={23} />
      </button>
      <button
        type="button"
        className="action"
        aria-label="Share"
        onClick={() => share(post)}
      >
        <Icon icon={Share08Icon} size={22} />
      </button>
      {feedback ? <FeedbackSheet post={post} onClose={closeFeedback} /> : null}
      {open && label ? (
        <a className="action open" href={open} aria-label={`${label}: ${postTitle(post)}`}>
          <Icon icon={ArrowRight01Icon} size={24} />
        </a>
      ) : null}
    </div>
  );
}

export function PostCard({
  post,
  onTag,
  eager,
}: {
  post: Post;
  onTag?: (tag: string) => void;
  eager?: boolean;
}) {
  const open = postHref(post);
  const { like } = useLike(post);
  const preview = postPreview(post);
  // Anywhere on the card opens the post, pictures included. Links, buttons and
  // a video (whose taps play it) keep their own.
  function openFromCard(e: MouseEvent) {
    if (!open || e.defaultPrevented) return;
    const target = e.target as HTMLElement;
    if (target.closest("a, button, video, input")) return;
    if (post.kind === "video" && target.closest(".media")) return;
    if (window.getSelection()?.toString()) return;
    // On desktop the feed may open it over itself (PostOverlay cancels this).
    const event = new CustomEvent("open-post", { detail: post.slug, cancelable: true });
    if (!window.dispatchEvent(event)) return;
    location.assign(open);
  }
  return (
    <article
      className={`post post-${post.kind}`}
      data-feed-post={post.slug}
      onClick={openFromCard}
      style={{ "--vt-card": `card-${post.slug}` } as CSSProperties}
    >
      <PostHead post={post} onTag={onTag} />
      {post.title ? (
        <a className="post-title" href={open}>
          <h2>{post.title}</h2>
        </a>
      ) : null}
      <Media post={post} onDoubleTap={post.kind === "video" ? like : undefined} eager={eager} />
      {preview.text ? (
        <p className={`post-caption${preview.excerpt ? " post-excerpt" : ""}`}>
          {preview.text}{preview.excerpt ? "…" : null}
        </p>
      ) : null}
      <Tags post={post} onTag={onTag} />
      {isWelcome(post) ? null : <Actions post={post} open={open} />}
    </article>
  );
}

/* The feed's toolbar: three icon menus. What to show, which hashtag, and in what order.
   Choices live in the address (?type=work&tag=film&sort=oldest), so a filtered feed can be shared. */
const types = [
  { id: "", label: "All" },
  { id: "work", label: "Projects" },
  { id: "journal", label: "Writings" },
  { id: "photo", label: "Photos" },
  { id: "video", label: "Videos" },
];
const orders: Record<string, string> = { newest: "Newest", oldest: "Oldest", featured: "Featured" };
type View = { kind: string; tag: string; order: string };
const everything: View = { kind: "", tag: "", order: "newest" };

function readView(): View {
  const q = new URLSearchParams(location.search);
  const view = { ...everything };
  // Older links used ?tag=work for kinds too.
  for (const t of [...q.getAll("tag"), ...q.getAll("type")].flatMap((t) => t.split(","))) {
    const v = t.trim().toLowerCase();
    if (!v) continue;
    if (types.some((x) => x.id === v)) view.kind = v;
    else if (!view.tag) view.tag = v;
  }
  const order = (q.get("sort") || "").toLowerCase();
  if (feedOrders.includes(order)) view.order = order;
  return view;
}

function writeView(v: View) {
  const url = new URL(location.href);
  for (const k of ["tag", "type", "sort"]) url.searchParams.delete(k);
  if (v.kind) url.searchParams.set("type", v.kind);
  if (v.tag) url.searchParams.set("tag", v.tag);
  if (v.order !== "newest") url.searchParams.set("sort", v.order);
  history.replaceState(history.state, "", url);
}

function Menu({
  id,
  icon,
  label,
  value,
  active,
  open,
  onOpen,
  children,
}: {
  id: string;
  icon: Parameters<typeof Icon>[0]["icon"];
  label: string;
  value: string;
  active: boolean;
  open: boolean;
  onOpen: (open: boolean) => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) onOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    // Focus the search box, or the current choice.
    const first = box.current?.querySelector<HTMLElement>("input, [aria-selected=true], [role=option]");
    first?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open, onOpen]);
  return (
    <div className="menu" ref={box}>
      <button
        ref={trigger}
        type="button"
        className="menu-button glass"
        aria-label={`${label}: ${value}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`menu-${id}`}
        data-active={active ? "" : undefined}
        onClick={() => onOpen(!open)}
      >
        <Icon icon={icon} size={20} />
      </button>
      {open ? (
        <div className="menu-pop glass" id={`menu-${id}`}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

function Choices({
  label,
  items,
  value,
  onPick,
}: {
  label: string;
  items: { id: string; label: string; count?: number }[];
  value: string;
  onPick: (id: string) => void;
}) {
  // Up and down move between choices, like a native select.
  function move(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=option]")];
    const at = all.indexOf(document.activeElement as HTMLElement);
    all[Math.max(0, Math.min(all.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
  }
  return (
    <div className="menu-list" role="listbox" aria-label={label} onKeyDown={move}>
      {items.map((x) => (
        <button
          key={x.id || "all"}
          type="button"
          role="option"
          aria-selected={x.id === value}
          className="menu-option"
          onClick={() => onPick(x.id)}
        >
          <span>{x.label}</span>
          {x.count !== undefined ? <span className="menu-count">{x.count}</span> : null}
          {x.id === value ? <Icon icon={Tick02Icon} size={16} stroke={2} /> : null}
        </button>
      ))}
    </div>
  );
}

function Toolbar({
  view,
  posts,
  onChange,
}: {
  view: View;
  posts: Post[];
  onChange: (v: View) => void;
}) {
  const [open, setOpen] = useState("");
  const [query, setQuery] = useState("");
  const tags = allTags(posts)
    .map((t) => ({ id: t.tag, label: `#${t.tag}`, count: t.count }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const found = tags.filter((t) => t.id.includes(query.trim().replace(/^#/, "").toLowerCase()));
  const toggle = (name: string) => (next: boolean) => {
    setOpen(next ? name : "");
    if (!next) setQuery("");
  };
  const set = (patch: Partial<View>) => {
    onChange({ ...view, ...patch });
    setOpen("");
    setQuery("");
  };
  const typeName = types.find((x) => x.id === view.kind)?.label || "All";
  return (
    <div className="tagbar" role="group" aria-label="Show">
      <div className="tagbar-track">
        <Menu
          id="type"
          icon={FilterHorizontalIcon}
          label="Show"
          value={typeName}
          active={!!view.kind}
          open={open === "type"}
          onOpen={toggle("type")}
        >
          <Choices label="Show" items={types} value={view.kind} onPick={(kind) => set({ kind })} />
        </Menu>
        <Menu
          id="tag"
          icon={HashtagIcon}
          label="Hashtag"
          value={view.tag ? `#${view.tag}` : "All"}
          active={!!view.tag}
          open={open === "tag"}
          onOpen={toggle("tag")}
        >
          <label className="menu-search">
            <Icon icon={Search01Icon} size={16} />
            <input
              type="search"
              value={query}
              placeholder="Search hashtags"
              aria-label="Search hashtags"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && found.length) set({ tag: found[0].id });
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  e.currentTarget.closest(".menu-pop")?.querySelector<HTMLElement>("[role=option]")?.focus();
                }
              }}
            />
          </label>
          {found.length ? (
            <Choices
              label="Hashtags"
              items={query ? found : [{ id: "", label: "All" }, ...found]}
              value={view.tag}
              onPick={(tag) => set({ tag })}
            />
          ) : (
            <p className="menu-empty">No hashtag matches “{query}”.</p>
          )}
        </Menu>
        <Menu
          id="sort"
          icon={ArrowUpDownIcon}
          label="Sort by"
          value={orders[view.order]}
          active={view.order !== "newest"}
          open={open === "sort"}
          onOpen={toggle("sort")}
        >
          <Choices
            label="Sort by"
            items={feedOrders.map((id) => ({ id, label: orders[id] }))}
            value={view.order}
            onPick={(order) => set({ order })}
          />
        </Menu>
      </div>
    </div>
  );
}

type FeedPosition = { search: string; y: number; slug?: string; top?: number };
const feedPositionKey = "leo-feed-position";

export function Feed() {
  const { posts, settled } = useContent();
  const [view, setView] = useState<View>(everything);
  const list = useRef<HTMLDivElement>(null);
  const restore = useRef<(FeedPosition & { view: View; applied?: number }) | null>(null);
  useEffect(() => {
    const sync = () => setView(readView());
    // The tab bar uses ordinary page links. Remember the last feed in this
    // browser tab, without overriding explicit filter links or native Back.
    let feedSearch = location.search;
    try {
      const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const internal = !!document.referrer && new URL(document.referrer).origin === location.origin;
      const saved = JSON.parse(sessionStorage.getItem(feedPositionKey) || "null") as FeedPosition | null;
      if (saved && typeof saved.search === "string" && Number.isFinite(saved.y) &&
          saved.y >= 0 && internal && navigation?.type !== "back_forward" && !location.hash) {
        if (!location.search && saved.search && navigation?.type !== "reload") {
          const url = new URL(location.href);
          url.search = saved.search;
          history.replaceState(history.state, "", url);
        }
        if (saved.search === location.search) restore.current = { ...saved, view: readView() };
      }
      feedSearch = location.search;
    } catch { /* Storage can be disabled. Normal navigation still works. */ }
    sync();
    const remember = () => {
      try {
        // An open desktop post changes the URL but leaves the feed underneath.
        if (!history.state?.overlay) feedSearch = location.search;
        const cards = Array.from(list.current?.querySelectorAll<HTMLElement>("[data-feed-post]") || []);
        const visible = cards.map((card) => ({ card, rect: card.getBoundingClientRect() }))
          .filter(({ rect }) => rect.bottom > 0 && rect.top < window.innerHeight)
          .sort((a, b) => Math.abs(a.rect.top) - Math.abs(b.rect.top))[0];
        const position: FeedPosition = { search: feedSearch, y: window.scrollY };
        if (visible) {
          position.slug = visible.card.dataset.feedPost;
          position.top = visible.rect.top;
        }
        sessionStorage.setItem(feedPositionKey, JSON.stringify(position));
      } catch { /* Ignore unavailable storage. */ }
    };
    const syncHistory = () => {
      if (!history.state?.overlay) {
        feedSearch = location.search;
        sync();
      }
    };
    const cancelRestore = () => { restore.current = null; };
    window.addEventListener("popstate", syncHistory);
    window.addEventListener("pagehide", remember);
    window.addEventListener("pointerdown", cancelRestore, { passive: true });
    window.addEventListener("wheel", cancelRestore, { passive: true });
    window.addEventListener("touchstart", cancelRestore, { passive: true });
    window.addEventListener("keydown", cancelRestore);
    return () => {
      window.removeEventListener("popstate", syncHistory);
      window.removeEventListener("pagehide", remember);
      window.removeEventListener("pointerdown", cancelRestore);
      window.removeEventListener("wheel", cancelRestore);
      window.removeEventListener("touchstart", cancelRestore);
      window.removeEventListener("keydown", cancelRestore);
    };
  }, []);
  useEffect(() => {
    const saved = restore.current;
    if (!saved || saved.view.kind !== view.kind || saved.view.tag !== view.tag || saved.view.order !== view.order) return;
    // Restore against the rendered cards, then correct once if live content
    // changes their positions. Never pull the user back after they scroll.
    const frame = requestAnimationFrame(() => {
      if (restore.current !== saved) return;
      if (saved.applied !== undefined && Math.abs(window.scrollY - saved.applied) > 8) {
        restore.current = null;
        return;
      }
      const card = Array.from(list.current?.querySelectorAll<HTMLElement>("[data-feed-post]") || [])
        .find((item) => item.dataset.feedPost === saved.slug);
      const top = saved.y === 0 ? 0 : card && typeof saved.top === "number"
        ? window.scrollY + card.getBoundingClientRect().top - saved.top : saved.y;
      window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
      saved.applied = window.scrollY;
      if (settled) restore.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [view, posts, settled]);
  // Cards glide to their new places when the filter or order changes.
  function update(next: View) {
    animate(() => setView(next), "reorder");
    writeView(next);
  }
  // A kind label (Project, Writing…) sets the Show menu; a hashtag sets the # menu.
  function pick(tag: string) {
    if (kinds.includes(tag)) {
      const kind = types.some((x) => x.id === tag) ? tag : "";
      update({ ...view, kind, tag: "" });
    } else update({ ...view, tag });
    const top = list.current?.getBoundingClientRect().top;
    if (top !== undefined && top < 0)
      window.scrollBy({ top: top - 120, behavior: "smooth" });
  }
  const shown = arrange(posts, view);
  // Say what is missing, so an empty filter doesn't read as a broken feed.
  const kindName = types.find((x) => x.id === view.kind)?.label.toLowerCase();
  const emptyText =
    view.kind && view.tag
      ? `No ${kindName} tagged #${view.tag} yet.`
      : view.kind
        ? `No ${kindName} yet.`
        : view.tag
          ? `No posts tagged #${view.tag} yet.`
          : "Nothing here yet.";
  return (
    <div className="feed-desk">
      <h1 className="sr-only">
        {site.name}, {site.role.toLowerCase()} in {site.location}
      </h1>
      <FeedAside />
      <div className="feed-main">
      <Toolbar view={view} posts={posts} onChange={update} />
      <div className="feed" ref={list}>
        <h2 className="sr-only">Posts</h2>
        {shown.map((p, i) => (
          <PostCard key={p.slug} post={p} onTag={pick} eager={i === 0} />
        ))}
        {!shown.length ? (
          <div className="empty">
            <p>{emptyText}</p>
            <button type="button" className="pill" onClick={() => update(everything)}>
              Show everything
            </button>
          </div>
        ) : null}
      </div>
      </div>
    </div>
  );
}

/* Desktop only (hidden by CSS below 64rem): who this is, beside the feed. */
function FeedAside() {
  return (
    <aside className="feed-aside" aria-label="About">
      <a className="feed-aside-who" href={href("/profile/")}>
        <Avatar size={72} />
        <span>
          <strong>{site.name}</strong>
          <span>{site.role}</span>
        </span>
      </a>
      {site.location ? (
        <p className="feed-aside-place">
          <Icon icon={Location01Icon} size={16} />
          {site.location}
        </p>
      ) : null}
      {site.bio ? <p className="feed-aside-bio">{site.bio}</p> : null}
      <div className="feed-aside-actions">
        <a className="pill feed-aside-primary" href={href("/contact/")}>
          Message
        </a>
        <a className="pill" href={href("/profile/")}>
          Profile
        </a>
      </div>
    </aside>
  );
}
