/* Draws the link preview image (src/assets/og.png, 1200×630): Leo's name next
   to a piece of the site itself, a feed card with the glass tab bar floating
   over it. Uses the site's real font, colors, icons and photos.
   Run from the repo root: node scripts/brand/og.mjs */
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import * as icons from "@hugeicons/core-free-icons";

// Playwright is a tool on the machine, not a site dependency (CommonJS lookup finds it).
const { chromium } = createRequire(import.meta.url)("playwright");
const root = process.cwd();
const file = (p) => "file://" + path.join(root, p);
const font = file(
  "node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2",
);
const site = JSON.parse(await readFile("content/site.json", "utf8"));

// Hugeicons data → inline SVG, the same strokes the site draws.
function icon(name, size = 26, stroke = 1.6) {
  const parts = icons[name]
    .map(([tag, a]) => {
      const attrs = Object.entries(a)
        .filter(([k]) => k !== "key")
        .map(([k, v]) => `${k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}="${k === "strokeWidth" ? stroke : v}"`)
        .join(" ");
      return `<${tag} ${attrs}/>`;
    })
    .join("");
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none">${parts}</svg>`;
}

const html = `<!doctype html><html><head><style>
@font-face { font-family: S; src: url("${font}") format("woff2"); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; overflow: hidden; background: #fafafb; color: #17181c;
  font-family: S, sans-serif; position: relative; }
.left { position: absolute; left: 80px; top: 0; bottom: 0; width: 560px;
  display: flex; flex-direction: column; justify-content: center; }
h1 { font-size: 104px; font-weight: 750; letter-spacing: -0.05em; line-height: 0.95; }
.role { margin-top: 22px; font-size: 34px; font-weight: 450; letter-spacing: -0.02em; color: #62656e; }
.url { position: absolute; left: 80px; bottom: 64px; display: flex; align-items: center; gap: 12px;
  font-size: 24px; font-weight: 600; letter-spacing: -0.01em; }
.url i { width: 12px; height: 12px; border-radius: 50%; background: #ffc233; }

/* A slice of the feed, cut off by the bottom edge like a phone screen. */
.feed { position: absolute; left: 700px; top: 72px; width: 420px;
  display: flex; flex-direction: column; gap: 14px; }
.card { padding: 22px; border-radius: 30px; background: #fff; border: 1px solid #e6e7eb;
  box-shadow: 0 30px 60px -30px rgb(23 24 28 / 0.25); }
.by { display: flex; align-items: center; gap: 12px; }
.by img { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; }
.by b { display: block; font-size: 19px; font-weight: 650; letter-spacing: -0.01em; }
.by span { font-size: 16px; color: #62656e; }
.card h2 { margin: 18px 0 14px; font-size: 30px; font-weight: 700; letter-spacing: -0.03em; }
.cover { width: 100%; height: auto; border-radius: 18px; display: block; }
.actions { display: flex; gap: 18px; margin-top: 16px; color: #17181c; }

/* The glass tab bar, floating over the card. */
.bar { position: absolute; left: 760px; top: 494px; width: 300px; height: 78px; padding: 6px;
  display: flex; border-radius: 999px;
  background: rgb(255 255 255 / 0.62); backdrop-filter: blur(14px) saturate(1.6);
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.7) inset, 0 16px 40px -12px rgb(23 24 28 / 0.35); }
.tab { flex: 1; display: grid; place-items: center; border-radius: 999px; position: relative; }
.tab.on { background: rgb(23 24 28 / 0.07); }
.tab img { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; }
.tab .dot { position: absolute; top: 14px; right: 26px; width: 12px; height: 12px; border-radius: 50%;
  background: #ffc233; box-shadow: 0 0 0 2.5px #fff; }
</style></head><body>
<div class="left">
  <h1>${site.name}</h1>
  <p class="role">${site.role} in Miami</p>
</div>
<p class="url"><i></i>leobattiste.com</p>
<div class="feed">
<div class="card">
  <div class="by"><img src="${file("src/assets/portrait.jpg")}"><div><b>${site.name}</b><span>Project · Nov 11</span></div></div>
  <h2>Pheelm</h2>
  <img class="cover" src="${file("src/assets/pheelm-cover.png")}">
  <div class="actions">${icon("FavouriteIcon")}${icon("Share08Icon")}</div>
</div>
<div class="card">
  <div class="by"><img src="${file("src/assets/portrait.jpg")}"><div><b>${site.name}</b><span>Writing · Jan 1 · 7 min read</span></div></div>
  <h2>Why is everything becoming a subscription?</h2>
</div>
</div>
<nav class="bar">
  <div class="tab on">${icon("Home01Icon", 28)}</div>
  <div class="tab">${icon("BubbleChatIcon", 28)}<i class="dot"></i></div>
  <div class="tab"><img src="${file("src/assets/portrait.jpg")}"></div>
</nav>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await writeFile("/tmp/og-source.html", html);
await page.goto("file:///tmp/og-source.html");
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
await page.screenshot({ path: "src/assets/og.png" });
await browser.close();
console.log("wrote src/assets/og.png");
