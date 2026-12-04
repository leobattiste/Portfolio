/* Cover image for the "Rap album covers" project post (src/assets/rap-album-covers.png,
   1200×900). Abstract on purpose: the sleeves are plain blocks in each album's
   colour, tilted the way Spotlight shows them, so no album artwork is copied.
   Run from the repo root: node scripts/brand/rap-album-covers.mjs */
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const font =
  "file://" +
  path.join(process.cwd(), "node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2");
const { albums } = JSON.parse(await readFile("content/albums.json", "utf8"));
const picks = [16, 14, 1, 6, 19, 18, 21].map((n) => albums.find((a) => a.n === n).tint);

const sleeves = picks
  .map((tint, i) => {
    const d = i - 3; // −3 … 3 around the front sleeve
    const x = 690 + d * 120;
    const y = 250 - d * 74;
    const s = d === 0 ? 1 : 0.82 - Math.abs(d) * 0.04;
    return `<div class="sl" style="left:${x}px;top:${y}px;z-index:${10 - Math.abs(d)};--t:${tint};transform:translate(-50%,-50%) scale(${s}) skewY(14deg) scaleX(.94); filter: brightness(${1 - Math.abs(d) * 0.13})"></div>`;
  })
  .join("");

const html = `<!doctype html><html><head><style>
@font-face { font-family: S; src: url("${font}") format("woff2"); font-weight: 100 900; }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 900px; overflow: hidden; font-family: S, sans-serif; color: #f4f4f5;
  background: radial-gradient(80% 70% at 62% 34%, #7d1d1a, #2a0b0a 70%, #160707); position: relative; }
.sl { position: absolute; width: 330px; height: 330px; border-radius: 3px;
  background: linear-gradient(155deg, color-mix(in oklab, var(--t) 70%, white) -30%, var(--t) 55%, color-mix(in oklab, var(--t) 70%, black));
  box-shadow: -7px 7px 0 -1px rgb(10 10 12 / .9), inset 0 0 0 1px rgb(255 255 255 / .14), 0 40px 60px -30px rgb(0 0 0 / .8); }
.text { position: absolute; left: 72px; bottom: 64px; }
h1 { font-size: 92px; font-weight: 760; letter-spacing: -0.05em; line-height: .92; }
p { margin-top: 18px; font-size: 28px; font-weight: 500; color: rgb(244 244 245 / .7); letter-spacing: -0.01em; }
</style></head><body>${sleeves}
<div class="text"><h1>Rap album<br>covers</h1><p>24 covers · 5 ways to explore</p></div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
await writeFile("/tmp/rap-album-covers.html", html);
await page.goto("file:///tmp/rap-album-covers.html");
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "src/assets/rap-album-covers.png" });
await browser.close();
console.log("wrote src/assets/rap-album-covers.png");
