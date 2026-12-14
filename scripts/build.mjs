import { readFile, writeFile, mkdir, cp, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import {
  html as e,
  markdown,
  parseArticle,
  readingTime,
  validateContent,
} from "./lib.mjs";
import {
  fetchContent,
  defaultAbout,
  projectToPost,
  articleToPost,
  sortPosts,
  postPath,
} from "../src/content-model.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = async (p) =>
  JSON.parse(await readFile(path.join(root, p), "utf8"));
const site = await read("content/site.json");
const origin = (
  process.env.SITE_ORIGIN ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : site.origin)
).replace(/\/$/, "");
const prefix = (process.env.BASE_PATH || "").replace(/\/$/, "");
const u = (p) => prefix + p,
  absolute = (p) => origin + u(p);
const allProjects = await Promise.all(
  (await readdir(path.join(root, "content/projects")))
    .filter((f) => f.endsWith(".json"))
    .map((f) => read("content/projects/" + f)),
);
const allArticles = await Promise.all(
  (await readdir(path.join(root, "content/journal")))
    .filter((f) => f.endsWith(".md"))
    .map(async (f) =>
      parseArticle(
        await readFile(path.join(root, "content/journal", f), "utf8"),
      ),
    ),
);
// Posts written straight as files: content/posts/*.json, in the feed's own shape.
const allPosts = (
  await Promise.all(
    (await readdir(path.join(root, "content/posts")))
      .filter((f) => f.endsWith(".json"))
      .map((f) => read("content/posts/" + f)),
  )
).map((p) => ({
  kind: "journal",
  title: "",
  caption: "",
  html: "",
  media: [],
  tags: [],
  details: {},
  pinned: false,
  sort: 0,
  likes: 0,
  minutes: 1,
  ...p,
}));
validateContent({ ...site, origin }, allProjects, allArticles);
// The files in /content are the starting content and the offline fallback.
const fromFiles = {
  posts: sortPosts([
    ...allProjects
      .filter((p) => p.published)
      .map((p) => projectToPost(p, site.updated)),
    ...allArticles
      .filter((a) => a.published)
      .map(({ body, ...a }) => articleToPost(a, markdown(body, u))),
    ...allPosts.filter((p) => p.published),
  ]),
  about: defaultAbout(site),
};
// Once content has been imported in the admin, the database is the source.
let live = null;
if (site.backend?.url && !process.env.CONTENT_FROM_FILES) {
  try {
    live = await fetchContent(site.backend, { signal: AbortSignal.timeout(10000) });
  } catch (error) {
    console.warn(`Database not reachable (${error.message}); building from /content.`);
  }
}
const { posts } = live || fromFiles;
const about = { ...fromFiles.about, ...(live?.about || {}) };
console.log(`Content source: ${live ? "database" : "files in /content"}.`);
await mkdir(path.join(root, ".build"), { recursive: true });
await writeFile(
  path.join(root, ".build/content.json"),
  JSON.stringify({ site, posts, about }),
);
execFileSync(path.join(root, "node_modules/.bin/tsc"), ["--noEmit"], {
  cwd: root,
  stdio: "inherit",
});
await build({ root });
const manifest = JSON.parse(
    await readFile(path.join(root, "dist/.vite/manifest.json"), "utf8"),
  ),
  entry = manifest["index.html"];
await build({
  root,
  build: {
    ssr: "src/entry-server.tsx",
    outDir: ".build/server",
    emptyOutDir: true,
    manifest: false,
    rollupOptions: { output: { entryFileNames: "entry-server.mjs" } },
  },
});
const { render } = await import(
  path.join(root, ".build/server/entry-server.mjs")
);
const out = path.join(root, "dist");
await cp(path.join(root, "src/assets"), path.join(out, "assets"), {
  recursive: true,
});
await writeFile(path.join(out, ".nojekyll"), "");
// The Pheelm case study's square cover: posters fetched on deploys only.
{
  const { pheelmCover } = await import("./pheelm-cover.mjs");
  const n = await pheelmCover(path.join(out, "assets/pheelm-square.jpg"), path.join(root, "node_modules/.cache/pheelm"), {
    online: !!process.env.VERCEL,
  });
  if (process.env.VERCEL) console.log(`Pheelm cover: ${n} posters.`);
}
// Album covers without a stored MusicBrainz ID: look them up on deploys only.
{
  const { findCoverIds } = await import("./cover-ids.mjs");
  const coversOut = path.join(out, "assets/covers");
  if (process.env.VERCEL)
    await findCoverIds(
      path.join(root, "content/album-covers.json"),
      coversOut,
      path.join(root, "node_modules/.cache/album-covers"),
    );
  else await writeFile(path.join(coversOut, "found.json"), JSON.stringify({ ids: {}, files: [] }));
}
// Posts that point at another page don't get a post page.
const postRoutes = posts
  .filter((p) => !p.details?.link)
  .map((p) => postPath(p));
const routes = [
  "/",
  "/contact/",
  "/profile/",
  "/settings/",
  "/the-art-of-album-covers/",
  "/privacy/",
  "/terms/",
  ...postRoutes,
];
const unlisted = new Set();
for (const route of [...routes, "/admin/", "/404.html"]) {
  const { html, meta } = render(route),
    canonical = absolute(route),
    image = absolute(meta.image || "/assets/og.png");
  if (meta.noindex) unlisted.add(route);
  const structured = {
    "@context": "https://schema.org",
    "@type": meta.type === "article" ? "Article" : "WebPage",
    name: meta.title,
    url: canonical,
    description: meta.description,
    author: { "@type": "Person", name: site.name, url: absolute("/") },
  };
  const document = `<!doctype html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0,viewport-fit=cover"/><noscript><style>.pending{visibility:visible!important}</style></noscript><meta name="theme-color" content="#fafafb"/><script>try{var s=JSON.parse(localStorage.getItem("leo-settings")||"{}"),d=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)"),t=s.theme==="light"||s.theme==="dark"?s.theme:m.matches?"dark":"light",c=document.querySelector(\'meta[name="theme-color"]\');d.dataset.theme=t;if(s.glass===false)d.dataset.glass="off";if(s.textSize==="large")d.dataset.text="large";if(s.motion==="reduce")d.dataset.motion="reduce";if(c)c.content=t==="dark"?"#131417":"#fafafb";addEventListener("pageswap",function(e){if(e.viewTransition){d.dataset.vt="";e.viewTransition.ready.catch(function(){});e.viewTransition.finished.catch(function(){})}});addEventListener("pagereveal",function(e){if(e.viewTransition){d.dataset.vt="";e.viewTransition.ready.catch(function(){});e.viewTransition.finished.catch(function(){}).finally(function(){delete d.dataset.vt})}});addEventListener("pageshow",function(e){if(e.persisted)delete d.dataset.vt});}catch(e){}</script><title>${e(meta.title)}</title><meta name="description" content="${e(meta.description)}"/><meta name="robots" content="${meta.noindex ? "noindex,follow" : "index,follow"}"/><link rel="canonical" href="${e(canonical)}"/><meta property="og:title" content="${e(meta.title)}"/><meta property="og:description" content="${e(meta.description)}"/><meta property="og:type" content="${meta.type || "website"}"/><meta property="og:url" content="${e(canonical)}"/><meta property="og:image" content="${e(image)}"/><meta property="og:image:width" content="1200"/><meta property="og:image:height" content="630"/><meta property="og:image:alt" content="${e(meta.image ? meta.title : "Leo Battiste, product designer in Miami, next to a post from his feed")}"/><meta name="twitter:card" content="summary_large_image"/><link rel="icon" href="${u("/assets/favicon.ico")}" sizes="32x32"/><link rel="icon" type="image/svg+xml" href="${u("/assets/favicon.svg")}"/><link rel="apple-touch-icon" href="${u("/assets/apple-touch-icon.png")}"/>${(entry.css || []).map((file) => `<link rel="stylesheet" href="${u("/" + file)}"/>`).join("")}<script type="application/ld+json">${JSON.stringify(structured).replace(/</g, "\\u003c")}</script><script type="module" crossorigin src="${u("/" + entry.file)}"></script></head><body><div id="root">${html}</div></body></html>`;
  const file =
    route === "/"
      ? "index.html"
      : route === "/404.html"
        ? "404.html"
        : route.slice(1) + "index.html";
  await mkdir(path.dirname(path.join(out, file)), { recursive: true });
  await writeFile(path.join(out, file), document);
}
await writeFile(
  path.join(out, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${routes.filter((p) => !unlisted.has(p)).map((p) => `<url><loc>${e(absolute(p))}</loc><lastmod>${site.updated}</lastmod></url>`).join("")}</urlset>`,
);
await writeFile(
  path.join(out, "robots.txt"),
  `User-agent: *\nAllow: /\nSitemap: ${absolute("/sitemap.xml")}\n`,
);
await writeFile(
  path.join(out, "build-info.json"),
  JSON.stringify({
    name: site.name,
    posts: posts.length,
    pages: routes.length,
    origin,
    basePath: prefix,
  }),
);
console.log(
  `Built ${routes.length} pages from ${posts.length} posts.`,
);
