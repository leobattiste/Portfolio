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

async function musicbrainz(a) {
  const artist = a.artist === "Various artists" ? "" : ` AND artist:(${plain(a.artist).replace(/[&!]/g, " ")})`;
  for (const q of [`releasegroup:"${plain(a.title)}"${artist}`, `releasegroup:(${plain(a.title).replace(/[^\p{L}\p{N} ]/gu, " ")})${artist}`]) {
    const r = await json(`https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(q)}&fmt=json&limit=5`);
    const groups = r?.["release-groups"] || [];
    const best = groups.find((g) => g["primary-type"] === "Album" && simple(g.title) === simple(a.title)) || groups.find((g) => g["primary-type"] === "Album") || groups[0];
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
  await writeFile(file, Buffer.from(await res.arrayBuffer()));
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

  // 1. MusicBrainz IDs still missing (tried at most twice across deploys).
  for (const a of later) {
    if (a.mbid) meta.ids[a.n] = a.mbid;
    if (meta.ids[a.n] || (meta.missed[a.n] || 0) >= 2 || Date.now() > until) continue;
    try {
      const id = await musicbrainz(a);
      if (id) meta.ids[a.n] = id;
      else meta.missed[a.n] = (meta.missed[a.n] || 0) + 1;
      stats.mb++;
    } catch {}
    await wait(1100);
  }

  // 2. Apple Music: album link for every cover, and art as a fallback.
  for (const a of albums) {
    if (a.apple) meta.apple[a.n] = a.apple;
    if (meta.apple[a.n] || meta.appleTried[a.n] || Date.now() > until) continue;
    try {
      const hit = await apple(a);
      if (hit?.url) meta.apple[a.n] = hit.url;
      if (hit?.art) meta.art[a.n] = hit.art;
      if (!hit) meta.appleTried[a.n] = 1;
      stats.apple++;
    } catch (e) {
      if (String(e.message) === "403" || String(e.message) === "429") await wait(20000);
    }
    await wait(3100); // Apple allows about 20 searches a minute.
  }
  await writeFile(metaFile, JSON.stringify(meta));

  // 3. Pictures for covers 101 onward: the Cover Art Archive first, then Apple.
  const files = [];
  for (const a of later) {
    const cached = path.join(cacheDir, `${a.n}.jpg`);
    if (!(await exists(cached))) {
      try {
        let ok = false;
        if (meta.ids[a.n]) ok = await download(`https://coverartarchive.org/release-group/${meta.ids[a.n]}/front-500`, cached);
        if (!ok && meta.art[a.n]) ok = await download(meta.art[a.n], cached);
        if (ok) stats.files++;
      } catch {}
    }
    if (await exists(cached)) {
      await copyFile(cached, path.join(outDir, `${String(a.n).padStart(3, "0")}.jpg`));
      files.push(a.n);
    }
  }

  await writeFile(path.join(outDir, "found.json"), JSON.stringify({ ids: meta.ids, files, apple: meta.apple }));
  console.log(
    `Album covers: ${files.length} of ${later.length} new covers served (${stats.files} downloaded now); ` +
      `${Object.keys(meta.apple).length} of ${albums.length} have an Apple Music link (${stats.apple} looked up now).`,
  );
  const gaps = later.filter((a) => !files.includes(a.n)).map((a) => `${a.n} ${a.title}`);
  if (gaps.length) console.log(`Album covers without art: ${gaps.join("; ")}`);
}
