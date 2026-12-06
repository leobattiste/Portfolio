/* The square cover of the Pheelm case study: a wall of posters of films on
   Pheelm, tilted, fading into black under the wordmark and the line
   "Discover films by Black directors."

   Posters are the ones pheelm.com shows (TMDB images), fetched on deploys
   only (Vercel) and kept in the build cache. Elsewhere the
   wall is drawn with plain tiles so the file always exists.
   Writes assets/pheelm-square.jpg (1200×1200). */
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

// Films featured on pheelm.com, with Touki Bouki and Sinners first. Posters
// are the ones Pheelm itself uses (its films table, from TMDB).
const FILMS = [
  ["Touki Bouki", "kcBYKHyg9GcQqa6DWq0AuQDhtPI"],
  ["Sinners", "fWPgbnt2LSqkQ6cdQc0SZN9CpLm"],
  ["Moonlight", "qLnfEmPrDjJfPyyddLJPkXmshkp"],
  ["Atlantics", "zRnZM6HqglFK31MYyrTSQVlj1dQ"],
  ["Saint Omer", "43YbWCYPKcSmZ1L9NiVv19np2mT"],
  ["Get Out", "tFXcEccSQMf3lfhfXKSU9iRBpa3"],
  ["Daughters of the Dust", "sk5qednzLeDZMIhto6Oa9QFKOon"],
  ["Black Girl", "hYYAk9I9KkscSr8DC30KyDjzsVu"],
  ["Do the Right Thing", "63rmSDPahrH7C1gEFYzRuIBAN9W"],
  ["Killer of Sheep", "z1CqJKI6gmdAMprD1NOYSCHVXEv"],
  ["Timbuktu", "tCpHpn8msgonS9HVDMkrcSZh4an"],
  ["12 Years a Slave", "xdANQijuNrJaw1HA61rDccME4Tm"],
  ["If Beale Street Could Talk", "qhUIOTSi3kr4290tKrVyeriyvrv"],
  ["Mandabi", "8L5GJMgWUfyuIwtKSvoa7Ovejk3"],
  ["Nope", "AcKVlWaNVVVFQwro3nLXqPljcYA"],
];
const COLS = 5;
const ROWS = 3;
const PW = 236;
const PH = 354;
const GAP = 18;
const SIZE = 1200;

const UA = { "User-Agent": "LeoBattistePortfolio/1.0 ( https://www.leobattiste.com )", Accept: "application/json" };
const exists = (f) => stat(f).then((s) => s.size > 1000, () => false);

async function poster([title, id], cacheDir) {
  const file = path.join(cacheDir, id + ".jpg");
  if (await exists(file)) return file;
  const res = await fetch(`https://image.tmdb.org/t/p/w500/${id}.jpg`, {
    headers: { "User-Agent": UA["User-Agent"] },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`poster ${res.status}`);
  await writeFile(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

const round = (w, h, r) =>
  Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}" ry="${r}"/></svg>`);

async function tile(file, i) {
  const base = file
    ? sharp(await readFile(file)).resize(PW, PH, { fit: "cover" })
    : sharp({ create: { width: PW, height: PH, channels: 4, background: `hsl(${(i * 47) % 360} 25% ${18 + (i % 3) * 6}%)` } });
  return base
    .ensureAlpha()
    .composite([{ input: round(PW, PH, 18), blend: "dest-in" }])
    .png()
    .toBuffer();
}

export async function pheelmCover(outFile, cacheDir, { online }) {
  await mkdir(cacheDir, { recursive: true });
  const found = [];
  if (online) {
    for (const film of FILMS) {
      if (found.length >= COLS * ROWS) break;
      try {
        found.push(await poster(film, cacheDir));
      } catch (e) {
        console.log(`Pheelm cover: no poster for ${film[0]} (${e.message})`);
      }
    }
  }
  // Too few posters: fill with plain tiles rather than repeat one film.
  const files = Array.from({ length: COLS * ROWS }, (_, i) => found[i] || null);

  // The wall, laid out flat, then tilted as one piece.
  const wallW = COLS * PW + (COLS - 1) * GAP;
  const wallH = ROWS * PH + (ROWS - 1) * GAP;
  const tiles = await Promise.all(files.map(tile));
  const wall = await sharp({ create: { width: wallW, height: wallH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(
      tiles.map((input, i) => {
        const col = i % COLS;
        const row = Math.floor(i / COLS);
        return { input, left: col * (PW + GAP), top: row * (PH + GAP) };
      }),
    )
    .png()
    .toBuffer();
  const tilted = await sharp(wall).rotate(-8, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const t = await sharp(tilted).metadata();
  // The middle of the tilted wall, high up, cut to the square.
  const cutLeft = Math.max(0, Math.round((t.width - SIZE) / 2));
  const cutTop = Math.max(0, Math.round(t.height * 0.05));
  const view = await sharp(tilted)
    .extract({ left: cutLeft, top: cutTop, width: Math.min(SIZE, t.width), height: Math.min(SIZE, t.height - cutTop) })
    .png()
    .toBuffer();

  const fade = Buffer.from(
    `<svg width="${SIZE}" height="${SIZE}"><defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="#0b0b0b" stop-opacity="0"/>` +
      `<stop offset="0.42" stop-color="#0b0b0b" stop-opacity="0"/>` +
      `<stop offset="0.72" stop-color="#0b0b0b" stop-opacity="0.94"/>` +
      `<stop offset="1" stop-color="#0b0b0b" stop-opacity="1"/></linearGradient></defs>` +
      `<rect width="${SIZE}" height="${SIZE}" fill="url(#f)"/></svg>`,
  );
  const brand = path.join(path.dirname(new URL(import.meta.url).pathname), "brand/pheelm");
  const logo = await sharp(path.join(brand, "logo.png")).resize({ width: 250 }).png().toBuffer();
  const headline = await sharp(path.join(brand, "headline.png")).resize({ width: 600 }).png().toBuffer();
  const hm = await sharp(headline).metadata();

  await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: "#0b0b0b" } })
    .composite([
      { input: view, left: 0, top: 0 },
      { input: fade, left: 0, top: 0 },
      { input: logo, left: 80, top: SIZE - 80 - hm.height - 48 - 100 },
      { input: headline, left: 80, top: SIZE - 80 - hm.height },
    ])
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(outFile);
  return found.length;
}
