import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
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
import { matches } from "../content-model.mjs";
import { AspectRatioArt } from "./Experiments";
import { Avatar } from "./Layout";
import {
  Icon,
  FavouriteIcon,
  Share08Icon,
  PinIcon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Briefcase01Icon,
  BookOpen01Icon,
  Camera01Icon,
  Cancel01Icon,
} from "./Icon";

export const kindIcon = {
  work: Briefcase01Icon,
  journal: BookOpen01Icon,
  life: Camera01Icon,
};
const openLabel = (p: Post) =>
  p.kind === "work"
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
      : p.details.art
        ? 16 / 9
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

export function PostHead({ post, onTag }: { post: Post; onTag?: (tag: string) => void }) {
  return (
    <header className="post-head">
      <a href={href("/profile/")} className="post-avatar" tabIndex={-1} aria-hidden="true">
        <Avatar size={36} />
      </a>
      <div className="post-byline">
        <a href={href("/profile/")}>{site.name}</a>
        <span>
          <a
            href={href(`/?tag=${post.kind}`)}
            onClick={(e) => {
              if (!onTag) return;
              e.preventDefault();
              onTag(post.kind);
            }}
          >
            {kindLabel[post.kind]}
          </a>
          <time dateTime={post.date}>{shortDate(post.date)}</time>
          {post.kind === "journal" ? <span>{post.minutes} min read</span> : null}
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

/* Pictures and video: swipe or use the arrows; double-tap to like. */
export function Media({
  post,
  open,
  onDoubleTap,
  eager = false,
}: {
  post: Post;
  open?: string;
  onDoubleTap?: () => void;
  eager?: boolean;
}) {
  const items = post.media;
  const art = post.details.art === "aspect-ratio";
  const [index, setIndex] = useState(0);
  const [burst, setBurst] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const tap = useRef({ at: 0, x: 0, y: 0, timer: 0 });
  if (!items.length && !art) return null;
  const ratio = frameRatio(post);
  const height = Math.round(1200 / ratio);
  function go(i: number) {
    const el = track.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }
  function down(e: PointerEvent) {
    tap.current.x = e.clientX;
    tap.current.y = e.clientY;
  }
  function up(e: PointerEvent) {
    const t = tap.current;
    if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10) return;
    if ((e.target as HTMLElement).closest("button")) return;
    if (open && e.pointerType === "mouse") return void location.assign(open);
    const now = Date.now();
    if (now - t.at < 320) {
      clearTimeout(t.timer);
      t.at = 0;
      onDoubleTap?.();
      setBurst((b) => b + 1);
      return;
    }
    t.at = now;
    if (open) t.timer = window.setTimeout(() => location.assign(open), 320);
  }
  return (
    <div
      className="media"
      style={{ ...shared(post), "--ratio": ratio } as CSSProperties}
      onPointerDown={down}
      onPointerUp={up}
    >
      <div
        ref={track}
        className="media-track"
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
      >
        {art ? (
          <div className="slide slide-art">
            <AspectRatioArt />
          </div>
        ) : null}
        {items.map((m, i) => (
          <figure className="slide" key={m.src + i}>
            {isVideo(m.src) ? (
              <video
                src={media(m.src)}
                muted
                loop
                autoPlay
                playsInline
                preload="metadata"
                aria-label={m.alt || undefined}
              />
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
          <span className="media-count glass" aria-hidden="true">
            {index + 1}/{items.length}
          </span>
          <span className="media-dots" aria-hidden="true">
            {items.map((m, i) => (
              <i key={m.src + i} data-on={i === index ? "" : undefined} />
            ))}
          </span>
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
  const { liked, count, toggle } = useLike(post);
  const label = open ? openLabel(post) : "";
  return (
    <div className="actions">
      <button
        type="button"
        className="action like"
        aria-pressed={liked}
        aria-label={`Like, ${count} ${count === 1 ? "like" : "likes"}`}
        onClick={toggle}
      >
        <Icon icon={FavouriteIcon} size={24} />
        <span aria-hidden="true">{count || ""}</span>
      </button>
      <button
        type="button"
        className="action"
        aria-label="Share"
        onClick={() => share(post)}
      >
        <Icon icon={Share08Icon} size={22} />
      </button>
      {open && label ? (
        <a className="pill" href={open}>
          {label}
          <span className="sr-only">: {postTitle(post)}</span>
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
  const life = post.kind === "life";
  return (
    <article className={`post post-${post.kind}`}>
      <PostHead post={post} onTag={onTag} />
      {life ? null : (
        <a className="post-title" href={open}>
          <h2>{post.title}</h2>
          {post.details.subtitle ? <p>{post.details.subtitle}</p> : null}
        </a>
      )}
      <Media post={post} open={open} onDoubleTap={like} eager={eager} />
      {life ? (
        <div className="post-caption">
          {post.title ? (
            <h2>
              <a href={open}>{post.title}</a>
            </h2>
          ) : null}{" "}
          <p>{post.caption}</p>
        </div>
      ) : post.caption ? (
        <p className="post-caption">{post.caption}</p>
      ) : null}
      <Tags post={post} onTag={onTag} />
      <Actions post={post} open={open} />
    </article>
  );
}

/* A square for the Profile grid and related posts. */
export function Tile({ post }: { post: Post }) {
  const picture = post.media.find((m) => !isVideo(m.src));
  return (
    <a className={`tile tile-${post.kind}`} href={postHref(post)}>
      {picture ? (
        <img src={media(picture.src)} width="400" height="400" alt="" loading="lazy" />
      ) : post.details.art === "aspect-ratio" ? (
        <span className="tile-art" aria-hidden="true">
          <AspectRatioArt />
        </span>
      ) : (
        <span className="tile-text" aria-hidden="true">
          {postTitle(post)}
        </span>
      )}
      <span className="sr-only">
        {kindLabel[post.kind]}: {postTitle(post)}
      </span>
      <span className="tile-kind glass" aria-hidden="true">
        <Icon icon={kindIcon[post.kind]} size={14} stroke={1.8} />
      </span>
    </a>
  );
}

/* All, Work, Journal. A hashtag picked on a post shows as one more chip,
   which clears the filter when pressed. */
const sections = [
  { id: "", label: "All" },
  { id: "work", label: "Work" },
  { id: "journal", label: "Journal" },
];
function FilterBar({
  chosen,
  onPick,
}: {
  chosen: string[];
  onPick: (tags: string[]) => void;
}) {
  const tag = chosen.length === 1 && !sections.some((x) => x.id === chosen[0]) ? chosen[0] : "";
  return (
    <div className="tagbar" role="group" aria-label="Show">
      <div className="tagbar-track">
        {sections.map((x) => (
          <button
            key={x.label}
            type="button"
            className="tag-chip glass"
            aria-pressed={x.id ? chosen.length === 1 && chosen[0] === x.id : !chosen.length}
            onClick={() => onPick(x.id ? [x.id] : [])}
          >
            {x.label}
          </button>
        ))}
        {tag ? (
          <button
            type="button"
            className="tag-chip glass"
            aria-pressed="true"
            aria-label={`#${tag}, show everything instead`}
            onClick={() => onPick([])}
          >
            #{tag}
            <Icon icon={Cancel01Icon} size={14} stroke={2} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

const readTags = () =>
  new URLSearchParams(location.search)
    .getAll("tag")
    .flatMap((t) => t.split(","))
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

export function Feed() {
  const { posts } = useContent();
  const [chosen, setChosen] = useState<string[]>([]);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sync = () => setChosen(readTags());
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  function update(next: string[]) {
    setChosen(next);
    const url = new URL(location.href);
    url.searchParams.delete("tag");
    for (const t of next) url.searchParams.append("tag", t);
    history.replaceState(history.state, "", url);
  }
  function pick(tag: string) {
    update([tag]);
    const top = list.current?.getBoundingClientRect().top;
    if (top !== undefined && top < 0)
      window.scrollBy({ top: top - 120, behavior: "smooth" });
  }
  const shown = posts.filter((p) => matches(p, chosen));
  return (
    <>
      <h1 className="sr-only">
        {site.name}, {site.role.toLowerCase()} in {site.location}
      </h1>
      <FilterBar chosen={chosen} onPick={update} />
      <div className="feed" ref={list}>
        <h2 className="sr-only">Posts</h2>
        {shown.map((p, i) => (
          <PostCard key={p.slug} post={p} onTag={pick} eager={i === 0} />
        ))}
        {!shown.length ? (
          <div className="empty">
            <p>Nothing here yet.</p>
            <button type="button" className="pill" onClick={() => update([])}>
              Show everything
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}
