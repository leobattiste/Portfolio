/* Draws the link preview image (src/assets/og.png, 1200×630): Leo's name next
   to his photo, with the site's glass tab bar floating over it. Uses the site's real font, colors, icons and photos.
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
.url { position: absolute; left: 80px; bottom: 64px;
  font-size: 24px; font-weight: 600; letter-spacing: -0.01em; }

/* Leo's photo, with the site's glass tab bar floating over it. */
.photo { position: absolute; right: 80px; top: 64px; width: 400px; height: 502px;
  border-radius: 32px; overflow: hidden; }
.photo img { width: 100%; height: 100%; object-fit: cover; object-position: center 20%; display: block; }
.bar { position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%);
  width: 280px; height: 74px; padding: 6px; display: flex; border-radius: 999px;
  background: rgb(255 255 255 / 0.55); backdrop-filter: blur(16px) saturate(1.6);
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.6) inset, 0 16px 40px -12px rgb(23 24 28 / 0.4); color: #17181c; }
.tab { flex: 1; display: grid; place-items: center; border-radius: 999px; }
.tab.on { background: rgb(255 255 255 / 0.75); }
.tab img { width: 34px; height: 34px; border-radius: 50%; object-fit: cover; }
</style></head><body>
<div class="left">
  <h1>${site.name}</h1>
  <p class="role">${site.role} in Miami</p>
</div>
<p class="url">leobattiste.com</p>
<div class="photo">
  <img src="${file("src/assets/portrait.jpg")}">
  <nav class="bar">
    <div class="tab on">${icon("Home01Icon", 28)}</div>
    <div class="tab">${icon("BubbleChatIcon", 28)}</div>
    <div class="tab"><img src="${file("src/assets/portrait.jpg")}"></div>
  </nav>
</div>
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
