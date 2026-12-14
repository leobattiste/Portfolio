import { useEffect, useRef, useState } from "react";
import { useContent, postTitle, site } from "@/lib/site";
import { PostPage } from "./PostPage";
import { Icon, Cancel01Icon } from "./Icon";

/* On desktop the feed opens a post over itself, in a large sheet, instead of
   leaving the page. The address still changes to the post's own (/p/slug/),
   so it can be shared, reloaded or opened in a new tab as a normal page.
   Back, Escape, the close button or a click outside the sheet close it.
   Phones keep opening the full page. */
const DESK = "(min-width: 64rem)";
const slugOf = (path: string) => /^\/p\/([^/]+)\/$/.exec(path)?.[1] || null;

export function PostOverlay() {
  const { posts } = useContent();
  const [slug, setSlug] = useState<string | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const feedTitle = useRef("");

  useEffect(() => {
    const known = (s: string | null) => !!s && posts.some((p) => p.slug === s && !p.details?.link);
    const open = (s: string) => {
      if (!matchMedia(DESK).matches || !known(s)) return false;
      opener.current = document.activeElement;
      if (!history.state?.overlay) feedTitle.current = document.title;
      history.pushState({ overlay: true }, "", `/p/${s}/`);
      setSlug(s);
      return true;
    };
    // A tap on a card.
    const onOpenPost = (e: Event) => {
      if (open((e as CustomEvent<string>).detail)) e.preventDefault();
    };
    // A link to a post: a card's title, its chevron, or a related post inside the sheet.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target || a.origin !== location.origin) return;
      const s = slugOf(a.pathname);
      if (s && open(s)) e.preventDefault();
    };
    const onPop = () => setSlug(history.state?.overlay ? slugOf(location.pathname) : null);
    window.addEventListener("open-post", onOpenPost);
    document.addEventListener("click", onClick);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("open-post", onOpenPost);
      document.removeEventListener("click", onClick);
      window.removeEventListener("popstate", onPop);
    };
  }, [posts]);

  const post = slug ? posts.find((p) => p.slug === slug) : null;

  // While open: the feed stays still, the sheet takes focus and the tab's title.
  useEffect(() => {
    if (!post) return;
    const root = document.documentElement;
    root.classList.add("overlay-open");
    document.title = `${postTitle(post)} | ${site.name}`;
    sheet.current?.focus({ preventScroll: true });
    sheet.current?.scrollTo({ top: 0 });
    return () => root.classList.remove("overlay-open");
  }, [post]);

  useEffect(() => {
    if (post) return;
    if (feedTitle.current) document.title = feedTitle.current;
    (opener.current as HTMLElement | null)?.focus?.({ preventScroll: true });
  }, [post]);

  if (!post) return null;
  const close = () => history.back();
  return (
    <div
      className="post-overlay"
      onClick={(e) => e.target === e.currentTarget && close()}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
      }}
    >
      <div
        className="post-overlay-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={postTitle(post)}
        tabIndex={-1}
        ref={sheet}
      >
        <button type="button" className="post-overlay-close glass glass-button" aria-label="Close" onClick={close}>
          <Icon icon={Cancel01Icon} size={22} />
        </button>
        <PostPage key={post.slug} post={post} />
      </div>
    </div>
  );
}
