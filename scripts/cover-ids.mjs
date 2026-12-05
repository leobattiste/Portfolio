/* Covers 101 onward: find any missing MusicBrainz release group, then download
   each cover from the Cover Art Archive so the site serves it itself, like
   covers 1–100. Runs during the deploy build (Vercel) only. Downloads are kept
   in the build cache (node_modules/.cache), so later deploys reuse them.
   Writes dist/assets/covers/found.json: { ids: {n: mbid}, files: [n, …] }. */
import { readFile, writeFile, mkdir, copyFile, stat } from "node:fs/promises";
import path from "node:path";

const UA = "LeoBattistePortfolio/1.0 ( https://www.leobattiste.com )";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s) => s.replace(/["“”’]/g, "").replace(/\(.*?\)/g, "").trim();
const exists = (f) => stat(f).then((s) => s.size > 1000, () => false);

async function lookUp(a) {
  const artist = a.artist === "Various artists" ? "" : ` AND artist:"${clean(a.artist)}"`;
  const q = `releasegroup:"${clean(a.title)}"${artist}`;
  const res = await fetch(
    `https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(q)}&fmt=json&limit=1`,
    { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(10000) },
  );
  if (!res.ok) return null;
  return (await res.json())?.["release-groups"]?.[0]?.id || null;
}

export async function findCoverIds(dataFile, outDir, cacheDir, { budgetMs = 300000 } = {}) {
  const { albums } = JSON.parse(await readFile(dataFile, "utf8"));
  const later = albums.filter((a) => a.n > 100);
  const ids = {};
  const until = Date.now() + budgetMs;
  let looked = 0;
  for (const a of later) {
    if (a.mbid) {
      ids[a.n] = a.mbid;
      continue;
    }
    if (Date.now() > until) continue;
    try {
      const id = await lookUp(a);
      if (id) ids[a.n] = id;
    } catch {
      /* Tried again on the next deploy, and in the browser. */
    }
    looked++;
    await wait(1100);
  }
  await mkdir(cacheDir, { recursive: true });
  const files = [];
  let fetched = 0;
  for (const a of later) {
    const id = ids[a.n];
    if (!id) continue;
    const cached = path.join(cacheDir, `${a.n}-${id}.jpg`);
    if (!(await exists(cached)) && Date.now() < until + 180000) {
      try {
        const res = await fetch(`https://coverartarchive.org/release-group/${id}/front-500`, {
          headers: { "User-Agent": UA },
          signal: AbortSignal.timeout(20000),
        });
        if (res.ok) {
          await writeFile(cached, Buffer.from(await res.arrayBuffer()));
          fetched++;
        }
      } catch {
        /* No art for this one yet. */
      }
    }
    if (await exists(cached)) {
      await copyFile(cached, path.join(outDir, `${String(a.n).padStart(3, "0")}.jpg`));
      files.push(a.n);
    }
  }
  await writeFile(path.join(outDir, "found.json"), JSON.stringify({ ids, files }));
  console.log(
    `Album covers: ${Object.keys(ids).length} of ${later.length} have IDs (${looked} looked up); ` +
      `${files.length} served from the site (${fetched} downloaded now).`,
  );
  const gaps = later.filter((a) => !files.includes(a.n)).map((a) => `${a.n} ${a.title}`);
  if (gaps.length) console.log(`Album covers without art: ${gaps.join("; ")}`);
}
