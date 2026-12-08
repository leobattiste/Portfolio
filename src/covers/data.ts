import { useEffect, useState } from "react";
import data from "../../content/album-covers.json";
import { href } from "@/lib/site";

export type Cover = {
  n: number;
  slug: string;
  title: string;
  artist: string;
  year: number;
  genre: string;
  /** MusicBrainz release group: where the cover and its facts come from. */
  mbid: string;
  /** The cover's own colour, measured from the image. */
  color: string;
  /** Hue in degrees, or -1 for a cover with little colour (black, white, grey). */
  hue: number;
  light: number;
  type: string;
  /** Who made the cover, as credited on the sleeve. */
  credits: { role: string; name: string }[];
  /** A short story about the cover. */
  note: string;
  /** The album on Apple Music, once found. */
  apple?: string;
};

export const archive = data as {
  title: string;
  genres: { id: string; label: string }[];
  types: { id: string; label: string }[];
  albums: Cover[];
};
export const covers = archive.albums;
export const genres = archive.genres;
export const types = archive.types;
export const bySlug = (slug: string | null) => covers.find((c) => c.slug === slug) || null;

/* The first 100 covers are copies from the Cover Art Archive, served with the
   site so they load fast and never break (-s is a small copy). Later ones load
   from the Cover Art Archive itself, by MusicBrainz release group: IDs found
   at deploy (found.json), else looked up once from this browser and kept. */
const local = (c: Cover) => c.n <= 100;
const FOUND = "album-cover-ids";
const COLOURS = "album-cover-colours";
const read = (key: string) => {
  try {
    return JSON.parse(localStorage.getItem(key) || "{}");
  } catch {
    return {};
  }
};
const save = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Found again next visit. */
  }
};
const ids: Record<number, string> = {};
// Covers the deploy downloaded: served from the site like the first 100.
const served = new Set<number>();
const releaseIds: Record<number, string> = {};
// Apple Music album links found at deploy.
const appleLinks: Record<number, string> = {};
const missed = new Set<number>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
let started = false;

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  Object.assign(ids, read(FOUND));
  // Colours measured on an earlier visit.
  const known = read(COLOURS) as Record<number, Pick<Cover, "color" | "hue" | "light">>;
  covers.forEach((c) => known[c.n] && Object.assign(c, known[c.n]));
  fetch(href("/assets/covers/found.json"))
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((built: {
      ids?: Record<number, string>;
      releaseIds?: Record<number, string>;
      files?: number[];
      apple?: Record<number, string>;
      colours?: Record<number, Pick<Cover, "color" | "hue" | "light">>;
    }) => {
      // Colours measured at deploy, for covers whose JSON colour is a placeholder.
      covers.forEach((c) => built.colours?.[c.n] && Object.assign(c, built.colours[c.n]));
      Object.assign(appleLinks, built.apple || {});
      Object.assign(ids, built.ids || {});
      Object.assign(releaseIds, built.releaseIds || {});
      (built.files || []).forEach((n) => served.add(n));
      changed();
      lookUpMissing();
    });
}

/* MusicBrainz allows about one request a second, so lookups wait in line. */
async function lookUpMissing() {
  const store = read(FOUND);
  for (const c of covers) {
    if (local(c) || c.mbid || ids[c.n] || served.has(c.n)) continue;
    const artist = c.artist === "Various artists" ? "" : ` AND artist:"${c.artist.replace(/"/g, "")}"`;
    const q = `releasegroup:"${c.title.replace(/["“”]/g, "")}"${artist}`;
    try {
      const res = await fetch(
        `https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(q)}&fmt=json&limit=15`,
        { headers: { Accept: "application/json" } },
      );
      const groups = (await res.json())?.["release-groups"] || [];
      const artistKey = (s: string) => simple(s).replace(/\b(the|and)\b/g, "").replace(/\s+/g, "");
      const id = groups.find((g: { title: string; id: string; "primary-type"?: string; "first-release-date"?: string; "artist-credit"?: { name?: string; artist?: { name?: string }; joinphrase?: string }[] }) => {
        const credited = (g["artist-credit"] || []).map(a => (a.name || a.artist?.name || "") + (a.joinphrase || "")).join("");
        const year = Number((g["first-release-date"] || "").slice(0, 4));
        return g["primary-type"] === "Album" && simple(g.title) === simple(c.title) && artistKey(credited) === artistKey(c.artist) && (!year || Math.abs(year - c.year) <= 2);
      })?.id;
      if (id) {
        ids[c.n] = store[c.n] = id;
        save(FOUND, store);
      } else missed.add(c.n);
    } catch {
      missed.add(c.n);
    }
    changed();
    await new Promise((r) => setTimeout(r, 1100));
  }
}

export function image(c: Cover, small = false): string | null {
  if (local(c)) return href(`/assets/covers/${String(c.n).padStart(3, "0")}${small ? "-s" : ""}.webp`);
  if (served.has(c.n)) return href(`/assets/covers/${String(c.n).padStart(3, "0")}.jpg`);
  const id = c.mbid || ids[c.n];
  const release = releaseIds[c.n];
  return release ? `https://coverartarchive.org/release/${release}/front-${small ? 250 : 500}` : id ? `https://coverartarchive.org/release-group/${id}/front-${small ? 250 : 500}` : null;
}

/* The cover's address, updating as IDs are found. */
export function useImage(c: Cover, small = false) {
  const [, redraw] = useState(0);
  useEffect(() => {
    start();
    const l = () => redraw((x) => x + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { src: image(c, small), missing: missed.has(c.n) };
}

/* Remote covers have no measured colour yet: measure one once it has loaded
   (Cover Art Archive allows it), for the colour view and filter. */
export function measure(c: Cover) {
  const src = image(c, true);
  if (local(c) || !src || c.hue !== -1 || c.light !== 50) return;
  // A separate copy asked for with CORS, so a refusal never hides the cover.
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => read24(c, img);
  img.src = src;
}
function read24(c: Cover, img: HTMLImageElement) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 24;
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 24, 24);
    const px = g.getImageData(0, 0, 24, 24).data;
    let r = 0, gr = 0, b = 0, w = 0;
    for (let i = 0; i < px.length; i += 4) {
      const max = Math.max(px[i], px[i + 1], px[i + 2]);
      const min = Math.min(px[i], px[i + 1], px[i + 2]);
      const k = 1 + (max - min) / 30;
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
    const result = {
      color: "#" + [r, gr, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join(""),
      hue: vivid > 0.16 ? Math.round(hue) : -1,
      light: Math.round(light * 100) === 50 ? 51 : Math.round(light * 100),
    };
    Object.assign(c, result);
    const all = read(COLOURS);
    all[c.n] = result;
    save(COLOURS, all);
  } catch {
    /* No CORS for this one: it keeps the neutral colour. */
  }
}

export const decades = [1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
export const decadeLabel = (d: number) => `’${String(d).slice(2)}s`;

/* Colour order: the colourful covers round the colour wheel from red, then
   the neutral ones from light to dark. */
export const byColour = () => [...covers].sort((a, b) => {
  if (a.hue < 0 || b.hue < 0) return a.hue < 0 && b.hue < 0 ? b.light - a.light : a.hue < 0 ? 1 : -1;
  return ((a.hue + 345) % 360) - ((b.hue + 345) % 360);
});

/* A colour family from the measured colour, for the colour filter. */
export const colours = [
  { id: "red", label: "Red" },
  { id: "orange", label: "Orange" },
  { id: "yellow", label: "Yellow" },
  { id: "green", label: "Green" },
  { id: "blue", label: "Blue" },
  { id: "purple", label: "Purple" },
  { id: "pink", label: "Pink" },
  { id: "white", label: "White" },
  { id: "grey", label: "Grey" },
  { id: "black", label: "Black" },
];
export function family(c: Cover) {
  if (c.hue < 0) return c.light > 70 ? "white" : c.light < 22 ? "black" : "grey";
  const h = c.hue;
  if (h < 15 || h >= 345) return "red";
  if (h < 45) return "orange";
  if (h < 70) return "yellow";
  if (h < 165) return "green";
  if (h < 255) return "blue";
  if (h < 290) return "purple";
  return "pink";
}

export type Filter = { type: string; genre: string; decade: string; colour: string };
export const noFilter: Filter = { type: "", genre: "", decade: "", colour: "" };
export const matches = (c: Cover, f: Filter) =>
  (!f.type || c.type === f.type) &&
  (!f.genre || c.genre === f.genre) &&
  (!f.decade || Math.floor(c.year / 10) * 10 === Number(f.decade)) &&
  (!f.colour || family(c) === f.colour);

/* Apple Music: the album itself when its link is known. Otherwise the button
   asks Apple's catalogue on the tap (its search pages open the app with no
   search in it), and falls back to the search page if that fails. */
type AppleHit = { collectionName?: string; artistName?: string; collectionViewUrl?: string };
const simple = (s: string) =>
  s
    .replace(/[’‘]/g, "'")
    .replace(/[“”"]/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/[.]+$/, "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const SKIP = /\b(single|ep|live|instrumentals?|karaoke|tribute|cover|sampler|remix(es)?|acapella|a cappella)\b/;
/* Same rule as the deploy step: the album's own title and artist only. */
function appleMatch(c: Cover, x: AppleHit) {
  const title = simple(c.title);
  const name = simple(x.collectionName || "");
  if (!(name === title || name.startsWith(title + " "))) return false;
  // Version words anywhere after the title, brackets included.
  const rest = (x.collectionName || "").toLowerCase().replace(/[’']/g, "'");
  const tail = rest.slice(Math.max(0, rest.indexOf(title.split(" ").pop() || "") + 1));
  if (SKIP.test(name.slice(title.length)) || SKIP.test(tail.replace(/[^a-z ]+/g, " "))) return false;
  if (c.artist === "Various artists") return true;
  const want = simple(c.artist).split(" ").filter((w) => w.length > 2 && !["and", "the"].includes(w));
  const got = simple(x.artistName || "");
  return want.length === 0 || want.some((w) => got.includes(w));
}

export function appleLink(c: Cover) {
  return c.apple || appleLinks[c.n] || null;
}
export function findApple(c: Cover): Promise<string | null> {
  if (appleLink(c)) return Promise.resolve(appleLink(c));
  return new Promise((resolve) => {
    const name = `cvApple${c.n}_${Date.now()}`;
    const script = document.createElement("script");
    const done = (url: string | null) => {
      delete (window as unknown as Record<string, unknown>)[name];
      script.remove();
      resolve(url);
    };
    (window as unknown as Record<string, unknown>)[name] = (r: { results?: AppleHit[] }) => {
      const hit = (r?.results || []).find((x) => appleMatch(c, x));
      const url = hit?.collectionViewUrl?.split("?")[0] || null;
      if (url) appleLinks[c.n] = url;
      done(url);
    };
    const term = `${c.title} ${c.artist === "Various artists" ? "" : c.artist}`.replace(/[“”"]/g, "");
    script.src = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=album&limit=15&country=us&callback=${name}`;
    script.onerror = () => done(null);
    setTimeout(() => done(null), 4000);
    document.head.append(script);
  });
}

export const listen = (c: Cover) => ({
  apple: appleLink(c) || `https://music.apple.com/us/search?term=${encodeURIComponent(`${c.title} ${c.artist}`)}`,
  spotify: `https://open.spotify.com/search/${encodeURIComponent(`${c.title} ${c.artist}`)}`,
});

/* A small, repeatable random number generator, so the canvas is the same
   arrangement on every visit and in the prerendered page. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
