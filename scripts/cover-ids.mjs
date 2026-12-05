/* Finds the MusicBrainz release group for archive covers that have no ID yet,
   so their art can come from the Cover Art Archive. Runs during the deploy
   build (Vercel), politely: one request a second, a few minutes at most.
   Writes dist/assets/covers/found.json; the page also looks up anything still
   missing from the visitor's browser. */
import { readFile, writeFile } from "node:fs/promises";

const UA = "LeoBattistePortfolio/1.0 ( https://www.leobattiste.com )";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s) => s.replace(/["“”’]/g, "").replace(/\(.*?\)/g, "").trim();

export async function findCoverIds(dataFile, outFile, { budgetMs = 240000 } = {}) {
  const { albums } = JSON.parse(await readFile(dataFile, "utf8"));
  const missing = albums.filter((a) => !a.mbid);
  const found = {};
  const until = Date.now() + budgetMs;
  for (const a of missing) {
    if (Date.now() > until) break;
    const artist = a.artist === "Various artists" ? "" : ` AND artist:"${clean(a.artist)}"`;
    const q = `releasegroup:"${clean(a.title)}"${artist}`;
    try {
      const res = await fetch(
        `https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(q)}&fmt=json&limit=1`,
        { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(8000) },
      );
      if (res.ok) {
        const id = (await res.json())?.["release-groups"]?.[0]?.id;
        if (id) found[a.n] = id;
      } else if (res.status === 503) await wait(2000);
    } catch {
      // Offline or blocked: the visitor's browser will try instead.
      if (!Object.keys(found).length && missing.indexOf(a) > 2) break;
    }
    await wait(1100);
  }
  await writeFile(outFile, JSON.stringify(found));
  console.log(`Cover IDs: found ${Object.keys(found).length} of ${missing.length} missing.`);
}
