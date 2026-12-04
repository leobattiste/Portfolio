import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import raw from "../../.build/content.json";
import type { Post, About, Content } from "@/types";
import { fetchContent, postPath } from "../content-model.mjs";

export const site = raw.site;
export const backend = site.backend as { url: string; key: string };
// The content the site was built with. Live content replaces it once loaded.
export const initial: Content = {
  posts: raw.posts as Post[],
  about: raw.about as About,
};

const ContentContext = createContext<Content & { settled: boolean }>({
  ...initial,
  settled: false,
});
export function ContentProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState(initial);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let active = true;
    fetchContent(backend)
      .then(
        (
          live: {
            posts: Post[];
            about: About | null;
          } | null,
        ) => {
          if (active && live)
            setContent({
              posts: live.posts,
              about: { ...initial.about, ...(live.about || {}) },
            });
        },
      )
      .catch(() => {})
      .finally(() => active && setSettled(true));
    return () => {
      active = false;
    };
  }, []);
  return createElement(
    ContentContext.Provider,
    { value: { ...content, settled } },
    children,
  );
}
export const useContent = () => useContext(ContentContext);

export const prefix = import.meta.env.BASE_URL.replace(/\/$/, "");
export const href = (path: string) => prefix + path;
export const asset = (name: string) => href("/assets/" + name);
// Images are either files shipped with the site or uploads with a full address.
export const media = (source: string) =>
  /^https?:\/\//.test(source) ? source : asset(source);
export const isVideo = (source: string) => /\.(mp4|webm|mov|m4v)(\?|$)/i.test(source);
export const postHref = (p: Post) => href(postPath(p));
export const prettyDate = (date: string) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
/* "Dec 2" this year, "Jan 1, 2025" before. Rendered the same on the server
   and in the browser, so it can't change during hydration. */
export const shortDate = (date: string) => {
  const year = date.slice(0, 4);
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(year === site.updated.slice(0, 4) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
};
export const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};
export const kindLabel = {
  work: "Project",
  journal: "Writing",
  photo: "Image",
  video: "Video",
  life: "Post",
} as const;
export const postTitle = (p: Post) =>
  p.title || p.caption.split(/(?<=[.!?])\s/)[0].slice(0, 80) || kindLabel[p.kind];

export function getPage(path: string, content: Content = initial) {
  const post = content.posts.find((p) => path === `/p/${p.slug}/`);
  if (post) {
    const image = post.media.find((m) => !isVideo(m.src))?.src;
    return {
      title: `${postTitle(post)} | ${site.name}`,
      description: post.caption || `${kindLabel[post.kind]} by ${site.name}.`,
      image: image && !/^https?:/.test(image) ? "/assets/" + image : image,
      type: post.kind === "journal" ? "article" : undefined,
    };
  }
  const pages: Record<
    string,
    { title: string; description: string; noindex?: boolean }
  > = {
    "/": {
      title: `${site.name}, ${site.role.toLowerCase()}`,
      description: site.intro,
    },
    "/contact/": {
      title: `Message | ${site.name}`,
      description: `Send ${site.name} a message. Replies come by email.`,
    },
    "/profile/": { title: `Profile | ${site.name}`, description: site.bio },
    "/rap-album-covers/": {
      title: `24 of my favorite album covers in hip-hop | ${site.name}`,
      description:
        "Explore 24 hip-hop album covers Leo Battiste loves: the designers, photographers and painters behind them, and what makes each one stand out.",
    },
    "/settings/": {
      title: `Settings | ${site.name}`,
      description:
        "Theme, video and motion preferences for this portfolio, saved in your browser.",
      noindex: true,
    },
    "/privacy/": {
      title: `Privacy | ${site.name}`,
      description:
        "How this portfolio handles messages, likes, visits, and browser preferences.",
    },
    "/terms/": {
      title: `Terms | ${site.name}`,
      description: "Terms for using this portfolio and its writing.",
    },
    "/admin/": {
      title: `Admin | ${site.name}`,
      description: "Sign in to manage this site.",
      noindex: true,
    },
  };
  return (
    pages[path] || {
      title: `Page not found | ${site.name}`,
      description: `This page doesn’t exist on ${site.name}’s site.`,
      noindex: true,
    }
  );
}
