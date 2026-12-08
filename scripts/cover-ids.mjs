/* Runs during the deploy build (Vercel) only.
   1. Covers 101 onward: find any missing MusicBrainz release group and
      download the cover from the Cover Art Archive; if MusicBrainz has no art,
      use the album artwork from Apple's catalogue instead. Served from the
      site as assets/covers/NNN.jpg, like covers 1–100.
   2. Every cover: find the album on Apple Music, so the Apple Music button
      opens the album itself rather than an empty search.
   Results and downloads are kept in the build cache (node_modules/.cache), so
   each deploy only does what's left. Writes assets/covers/found.json:
   { ids: {n: mbid}, files: [n, …], apple: {n: url} }. */
import { readFile, writeFile, mkdir, copyFile, stat } from "node:fs/promises";
import path from "node:path";
import jpeg from "jpeg-js";
import sharp from "sharp";

/* The cover's colour, measured as the browser does for the colour filter: a
   24×24 sample, vivid pixels counting more. Same numbers as data.ts read24. */
export async function colourOf(file) {
  const img = jpeg.decode(await readFile(file), { useTArray: true, maxMemoryUsageInMB: 256 });
  let r = 0, gr = 0, b = 0, w = 0;
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const i = (Math.floor(((y + 0.5) * img.height) / 24) * img.width + Math.floor(((x + 0.5) * img.width) / 24)) * 4;
      const px = img.data;
      const k = 1 + (Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2])) / 30;
      r += px[i] * k; gr += px[i + 1] * k; b += px[i + 2] * k; w += k;
    }
  [r, gr, b] = [r / w, gr / w, b / w];
  const max = Math.max(r, gr, b) / 255, min = Math.min(r, gr, b) / 255;
  const light = (max + min) / 2;
  const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * light - 1));
  let hue = 0;
  if (max !== min) {
    const [R, G, B] = [r / 255, gr / 255, b / 255];
    const d = max - min;
    hue = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    hue = (hue * 60 + 360) % 360;
  }
  const vivid = sat * (1 - Math.abs(light - 0.5) * 1.6);
  return {
    color: "#" + [r, gr, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join(""),
    hue: vivid > 0.16 ? Math.round(hue) : -1,
    light: Math.round(light * 100) === 50 ? 51 : Math.round(light * 100),
  };
}

const UA = "LeoBattistePortfolio/1.0 ( https://www.leobattiste.com )";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const plain = (s) => s.replace(/[’‘]/g, "'").replace(/[“”"]/g, "").replace(/\(.*?\)/g, "").replace(/[.]+$/, "").trim();
const exists = (f) => stat(f).then((s) => s.size > 1000, () => false);
const simple = (s) => plain(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

async function json(url, headers = {}) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", ...headers }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

let lastMusicBrainz = 0;
async function mbJson(url) {
  await wait(Math.max(0, 1100 - (Date.now() - lastMusicBrainz)));
  lastMusicBrainz = Date.now();
  return json(url);
}
const artistKey = s => simple(s).replace(/\b(the|and)\b/g, "").replace(/\s+/g, "");
const titleAliases = { "led zeppelin iv": ["led zeppelin iv", "untitled"], "metallica": ["metallica"], "a tribute to jack johnson": ["a tribute to jack johnson", "jack johnson"] };
async function musicbrainz(a) {
  const artist = a.artist === "Various artists" ? "" : ` AND artist:(${plain(a.artist).replace(/[&!]/g, " ")})`;
  for (const q of [`releasegroup:"${plain(a.title)}"${artist}`, `releasegroup:(${plain(a.title).replace(/[^\p{L}\p{N} ]/gu, " ")})${artist}`]) {
    const r = await mbJson(`https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(q)}&fmt=json&limit=25`);
    const groups = r?.["release-groups"] || [];
    const titles = titleAliases[simple(a.title)] || [simple(a.title)];
    const best = groups.find(g => {
      const credited = (g["artist-credit"] || []).map(c => (c.name || c.artist?.name || "") + (c.joinphrase || "")).join("");
      const date = Number((g["first-release-date"] || "").slice(0, 4));
      return g["primary-type"] === "Album" && titles.includes(simple(g.title)) &&
        artistKey(credited) === artistKey(a.artist) && (!date || Math.abs(date - a.year) <= 2);
    });
    if (best?.id) return best.id;
    await wait(1100);
  }
  return null;
}

/* An Apple result counts only if its title is the album's (allowing a suffix
   like "(Remastered)" or "Deluxe Edition") and its artist matches; singles,
   live and instrumental versions never count. */
const SKIP = /\b(single|ep|live|instrumentals?|karaoke|tribute|cover|sampler|remix(es)?|acapella|a cappella)\b/;
export function appleMatch(a, x) {
  const title = simple(a.title);
  const name = simple(x.collectionName || "");
  if (!(name === title || name.startsWith(title + " "))) return false;
  // Version words anywhere after the title, brackets included.
  const rest = (x.collectionName || "").toLowerCase().replace(/[’']/g, "'");
  const tail = rest.slice(Math.max(0, rest.indexOf(title.split(" ").pop() || "") + 1));
  if (SKIP.test(name.slice(title.length)) || SKIP.test(tail.replace(/[^a-z ]+/g, " "))) return false;
  if (a.artist === "Various artists") return true;
  const want = simple(a.artist).split(" ").filter((w) => w.length > 2 && !["and", "the"].includes(w));
  const got = simple(x.artistName || "");
  return want.length === 0 || want.some((w) => got.includes(w));
}

async function apple(a) {
  const term = `${plain(a.title)} ${a.artist === "Various artists" ? "" : plain(a.artist)}`;
  const r = await json(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=album&limit=15&country=us`);
  const hit = (r?.results || []).find((x) => appleMatch(a, x));
  if (!hit) return null;
  return {
    url: hit.collectionViewUrl?.split("?")[0],
    art: hit.artworkUrl100?.replace(/\/\d+x\d+bb\./, "/600x600bb."),
  };
}

async function download(url, file) {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) return false;
  // Decode and normalize to a real JPEG; never cache an HTML error or a PNG under a JPG name.
  const bytes = Buffer.from(await res.arrayBuffer());
  const image = await sharp(bytes, { limitInputPixels: 40000000 }).resize(600, 600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  await writeFile(file, image);
  return true;
}

export async function findCoverIds(dataFile, outDir, cacheDir, { budgetMs = 360000 } = {}) {
  const { albums } = JSON.parse(await readFile(dataFile, "utf8"));
  await mkdir(cacheDir, { recursive: true });
  const metaFile = path.join(cacheDir, "meta.json");
  const meta = await readFile(metaFile, "utf8").then(JSON.parse, () => ({}));
  meta.ids ||= {};
  if (meta.appleVersion !== 3) Object.assign(meta, { apple: {}, art: {}, appleTried: {}, appleVersion: 3 });
  meta.appleTried ||= {};
  meta.missed ||= {};
  const until = Date.now() + budgetMs;
  const later = albums.filter((a) => a.n > 100);
  const stats = { mb: 0, apple: 0, files: 0 };

  // First resolve and download the actual front artwork. Prioritize missing images
  // over optional Apple Music links. Release-group art may be absent even if an
  // individual edition has a front image in Cover Art Archive.
  meta.releaseIds ||= {};
  const files = [];
  const colours = {};
  const caa = (kind, id) => `https://coverartarchive.org/${kind}/${id}/front-500`;
  const attempt = async (url, file) => {
    try { return await download(url, file); } catch { return false; }
  };
  for (const a of later) {
    const cached = path.join(cacheDir, `${a.n}.jpg`);
    if (a.mbid) meta.ids[a.n] = a.mbid;
    if (!(await exists(cached)) && Date.now() < until) {
      try {
        // Recheck the search for unresolved entries rather than accepting a random result.
        if (!a.mbid && !meta.ids[a.n]) {
          const id = await musicbrainz(a);
          if (id) { meta.ids[a.n] = id; stats.mb++; }
        }
        const id = meta.ids[a.n];
        let ok = false;
        if (meta.releaseIds[a.n]) ok = await attempt(caa("release", meta.releaseIds[a.n]), cached);
        if (!ok && id) ok = await attempt(caa("release-group", id), cached);
        if (!ok && id && Date.now() < until) {
          const r = await mbJson(`https://musicbrainz.org/ws/2/release?release-group=${id}&fmt=json&limit=100`);
          const editions = (r.releases || []).filter(x => x["cover-art-archive"]?.front)
            .sort((x, y) => Math.abs(Number((x.date || "9999").slice(0,4))-a.year) - Math.abs(Number((y.date || "9999").slice(0,4))-a.year));
          for (const edition of editions.slice(0, 5)) {
            if (Date.now() > until) break;
            if (await attempt(caa("release", edition.id), cached)) {
              meta.releaseIds[a.n] = edition.id;
              ok = true; break;
            }
          }
        }
        if (ok) stats.files++;
      } catch {}
    }
    if (await exists(cached)) {
      await copyFile(cached, path.join(outDir, `${String(a.n).padStart(3, "0")}.jpg`));
      files.push(a.n);
      if (a.hue === -1 && a.light === 50) {
        try { colours[a.n] = await colourOf(cached); } catch {}
      }
    }
    // Persist incremental progress for subsequent builds.
    await writeFile(metaFile, JSON.stringify(meta));
  }
  // Apple Music is a listening link, not an artwork source for new downloads.
  for (const a of albums) {
    if (a.apple) meta.apple[a.n] = a.apple;
    if (meta.apple[a.n] || meta.appleTried[a.n] || Date.now() > until) continue;
    try {
      const hit = await apple(a);
      if (hit?.url) meta.apple[a.n] = hit.url;
      if (!hit) meta.appleTried[a.n] = 1;
      stats.apple++;
    } catch (e) {
      if (String(e.message) === "403" || String(e.message) === "429") break;
    }
    await wait(3100);
  }
  await writeFile(metaFile, JSON.stringify(meta));
  await writeFile(path.join(outDir, "found.json"), JSON.stringify({ ids: meta.ids, releaseIds: meta.releaseIds, files, apple: meta.apple, colours }));
  console.log(
    `Album covers: ${files.length} of ${later.length} new covers served (${stats.files} downloaded now); ` +
      `${Object.keys(meta.apple).length} of ${albums.length} have an Apple Music link (${stats.apple} looked up now); ` +
      `${Object.keys(colours).length} colours measured.`,
  );
  const gaps = later.filter((a) => !files.includes(a.n)).map((a) => `${a.n} ${a.title}`);
  if (gaps.length) console.log(`Album covers without art: ${gaps.join("; ")}`);
}
