// One shape for content, whether it comes from the database or the files in /content.
// Used by the build script (Node), the public site, and the admin.

const text = (html) => String(html || "").replace(/<[^>]+>/g, " ");
export const minutes = (html) =>
  Math.max(1, Math.ceil(text(html).split(/\s+/).filter(Boolean).length / 200));
export const slugify = (value) =>
  String(value)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
// Hashtags are one word: "Product design" becomes #productdesign.
export const toTag = (value) =>
  String(value)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "");
export const tagList = (values) => [
  ...new Set((values || []).map(toTag).filter(Boolean)),
];
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

export const kinds = ["work", "journal", "photo", "video"];
// Picture-first posts: photos and videos.
export const isMediaKind = (kind) => kind === "photo" || kind === "video";

/* Database row <-> post ------------------------------------------------ */
export const toPost = (r) => ({
  slug: r.slug,
  kind: kinds.includes(r.kind) ? r.kind : "journal",
  title: r.title || "",
  caption: r.caption || "",
  html: r.body || "",
  media: Array.isArray(r.media) ? r.media.filter((m) => m && m.src) : [],
  tags: r.tags || [],
  details: r.details || {},
  pinned: !!r.pinned,
  featured: !!r.featured,
  sort: r.sort ?? 0,
  published: !!r.published,
  date: String(r.published_at || "").slice(0, 10),
  likes: r.likes || 0,
  minutes: minutes(r.body),
});
export const fromPost = (p) => ({
  slug: p.slug,
  kind: p.kind,
  title: p.title,
  caption: p.caption,
  body: p.html,
  media: p.media,
  tags: p.tags,
  details: p.details,
  pinned: p.pinned,
  featured: !!p.featured,
  sort: p.sort ?? 0,
  published: p.published,
  published_at: `${p.date}T12:00:00Z`,
});

// Pinned posts first in their set order, then everything newest first.
export const sortPosts = (posts) =>
  [...posts].sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      (a.pinned ? a.sort - b.sort : 0) ||
      b.date.localeCompare(a.date) ||
      a.slug.localeCompare(b.slug),
  );

// This project ships with an interactive route, rather than an editable case
// study. Keep its entry when live content loads, without reviving other file
// content that the editor may have removed. A live entry with this slug wins.
export const albumArchiveSlug = "the-art-of-album-covers";
export function withBundledProjects(posts, bundledPosts) {
  const present = new Set(posts.map((post) => post.slug));
  return sortPosts([
    ...posts,
    ...bundledPosts.filter(
      (post) =>
        post.slug === albumArchiveSlug && post.published && !present.has(post.slug),
    ),
  ]);
}

/* The files in /content become posts too ------------------------------ */
// A project file lists sections; the site and the editor work with one HTML body.
export const sectionsToHtml = (project) =>
  [
    ...(project.sections || []).map(
      (s) => `<h2>${escape(s.title)}</h2><p>${escape(s.body)}</p>`,
    ),
    project.closing ? `<p>${escape(project.closing)}</p>` : "",
  ].join("");

export const projectToPost = (p, updated) => ({
  slug: p.slug,
  kind: "work",
  title: p.title,
  caption: p.description,
  html: sectionsToHtml(p),
  media: p.cover ? [{ src: p.cover, alt: p.coverAlt || "" }] : [],
  tags: tagList(p.tags || p.disciplines),
  details: {
    subtitle: p.subtitle || "",
    role: p.role || "",
    platform: p.platform || "",
    status: p.status || "",
    liveUrl: p.liveUrl || "",
    sourceUrl: p.sourceUrl || "",
  },
  pinned: !!p.pinned,
  featured: !!p.featured,
  sort: p.order ?? 0,
  published: !!p.published,
  date: p.date || updated,
  likes: 0,
  minutes: minutes(sectionsToHtml(p)),
});

export const articleToPost = (a, html) => ({
  slug: a.slug,
  kind: "journal",
  title: a.title,
  caption: a.description,
  html,
  media: a.cover ? [{ src: a.cover, alt: a.coverAlt || "" }] : [],
  tags: tagList(a.tags || [a.topic]),
  details: {},
  pinned: false,
  sort: 0,
  published: !!a.published,
  date: a.date,
  likes: 0,
  minutes: minutes(html),
});

export const defaultAbout = (site) => ({
  statement:
    "I work across brand and product, so how something looks and how it works come from the same place.",
  html: `<p>I’m ${escape(site.name)}, a ${escape(site.role.toLowerCase())}${site.location ? ` based in ${escape(site.location)}` : ""}. I like owning a product from the first idea to the shipped code, because the decisions that matter most tend to fall between disciplines.</p>`,
  portrait: "portrait.jpg",
  disciplines: ["Product Design", "Web Design", "Web Development"],
  expertise: [
    {
      title: "Product Design",
      text: "I design digital products from concept to final experience, focusing on both user needs and business goals. From research and user flows to wireframes, interface design, interactive prototypes, and design systems, I create experiences that are intuitive, functional, and purposeful.",
    },
    {
      title: "Web Design",
      text: "I design websites that reflect your brand, communicate your message, and provide a seamless browsing experience. My approach brings together visual direction, page layouts, typography, navigation, and interactions to create cohesive experiences across all devices.",
    },
    {
      title: "Web Development",
      text: "I build responsive websites and web applications that are functional, accessible, and easy to maintain. From front-end and back-end development to database integration, user authentication, and content management, I focus on performance, reliability, and scalability.",
    },
  ],
  approach: [
    "I begin every project by understanding its purpose and intended audience. Then, I define the project’s requirements and establish a clear direction through research and exploration.",
    "I translate ideas into wireframes, visual designs, and interactive prototypes. Through experimentation, feedback, and iteration, I refine the design with a focus on usability, functionality, and visual consistency.",
    "I bring the design to life through development, testing, and refinement. With careful attention to performance, accessibility, and responsiveness, I ensure the final product is reliable, well-crafted, and ready for launch.",
  ],
});

// Reads published content from the database. Returns null until the admin has
// imported content, so the site keeps showing the content it was built with.
export async function fetchContent({ url, key }, { signal } = {}) {
  const get = async (query) => {
    const response = await fetch(`${url}/rest/v1/${query}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal,
    });
    if (!response.ok) throw new Error(`${query}: ${response.status}`);
    return response.json();
  };
  const stored = Object.fromEntries(
    (await get("site_content?select=key,value")).map((row) => [row.key, row.value]),
  );
  if (!stored.seeded) return null;
  // Row security already hides drafts and posts scheduled for later.
  const posts = await get(
    "posts?select=*&published=eq.true&order=pinned.desc,sort.asc,published_at.desc",
  );
  return {
    posts: sortPosts(posts.map(toPost)),
    about: stored.about || null,
  };
}

/* Feed helpers shared by the site and the admin ----------------------- */
export const postPath = (p) => p.details?.link || `/p/${p.slug}/`;

// Every hashtag in use, most used first. Kinds are offered separately.
export function allTags(posts) {
  const counts = new Map();
  for (const p of posts) for (const t of p.tags) counts.set(t, (counts.get(t) || 0) + 1);
  return [...counts]
    .filter(([t]) => !kinds.includes(t))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag, count]) => ({ tag, count }));
}

// A post shows for a filter when it has any of the chosen tags, its kind included.
export const matches = (post, chosen) =>
  !chosen.length || chosen.some((t) => t === post.kind || post.tags.includes(t));

/* The feed's three menus: a kind, a hashtag, and an order. Pinned posts stay on top. */
export const feedOrders = ["newest", "oldest", "featured"];
export function arrange(posts, { kind = "", tag = "", order = "newest" } = {}) {
  const shown = posts.filter(
    (p) => (!kind || p.kind === kind) && (!tag || p.tags.includes(tag)),
  );
  const pinned = shown.filter((p) => p.pinned).sort((a, b) => a.sort - b.sort);
  const rest = shown.filter((p) => !p.pinned);
  const newest = (a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug);
  rest.sort(
    order === "oldest"
      ? (a, b) => -newest(a, b)
      : order === "featured"
        ? (a, b) => Number(b.featured) - Number(a.featured) || newest(a, b)
        : newest,
  );
  return [...pinned, ...rest];
}
