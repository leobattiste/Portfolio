import { useEffect, useState } from "react";
import data from "../../content/albums.json";

export type Credit = { role: string; name: string };
export type Album = {
  n: number;
  slug: string;
  title: string;
  artist: string;
  year: number;
  credits: Credit[];
  notes: string[];
  cover: { type: "release-group" | "release"; id: string } | null;
  /** A colour close to the cover's, used before the real one is measured. */
  tint: string;
};

export const collection = data as {
  title: string;
  intro: string[];
  outro: string[];
  albums: Album[];
};
export const albums = collection.albums;
export const bySlug = (slug: string | null) => albums.find((a) => a.slug === slug) || null;
export const pad = (n: number) => String(n).padStart(2, "0");

/* Covers come from the Cover Art Archive (MusicBrainz's image store), by the
   album's MusicBrainz ID. If an ID is missing or its image fails, the visitor's
   browser asks MusicBrainz for the album by title and artist, once, and keeps
   the answer in this browser. */
type Ref = NonNullable<Album["cover"]>;
const FOUND = "album-covers";
const found: Record<string, Ref | "none"> = (() => {
  try {
    return JSON.parse(localStorage.getItem(FOUND) || "{}");
  } catch {
    return {};
  }
})();
const listeners = new Set<() => void>();
const pending = new Map<string, Promise<void>>();
let queue = Promise.resolve();

function remember(slug: string, ref: Ref | "none") {
  found[slug] = ref;
  // Only real finds are kept; a miss (maybe just offline) is tried again next visit.
  const keep = Object.fromEntries(Object.entries(found).filter(([, v]) => v !== "none"));
  try {
    localStorage.setItem(FOUND, JSON.stringify(keep));
  } catch {
    /* Fine: it's looked up again next visit. */
  }
  listeners.forEach((l) => l());
}

/* MusicBrainz allows about one request a second, so lookups wait in line. */
function lookup(album: Album) {
  if (pending.has(album.slug)) return pending.get(album.slug)!;
  const job = (queue = queue.then(async () => {
    const q = `releasegroup:"${album.title.replace(/"/g, "")}" AND artist:"${album.artist.replace(/"/g, "")}"`;
    try {
      const res = await fetch(
        `https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(q)}&fmt=json&limit=1`,
        { headers: { Accept: "application/json" } },
      );
      const json = await res.json();
      const id = json?.["release-groups"]?.[0]?.id;
      remember(album.slug, id ? { type: "release-group", id } : "none");
    } catch {
      remember(album.slug, "none");
    }
    await new Promise((r) => setTimeout(r, 1100));
  }));
  pending.set(album.slug, job);
  return job;
}

function refOf(album: Album): Ref | "none" | null {
  return found[album.slug] || album.cover;
}

export type Size = 250 | 500 | 1200;
export function coverUrl(album: Album, size: Size = 500) {
  const ref = refOf(album);
  if (!ref || ref === "none") return null;
  return `https://coverartarchive.org/${ref.type}/${ref.id}/front-${size}`;
}

/* The cover's address, plus what to do if the image doesn't load. */
export function useCover(album: Album, size: Size = 500) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const l = () => redraw((x) => x + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  const src = coverUrl(album, size);
  useEffect(() => {
    if (!src && found[album.slug] !== "none") lookup(album);
  }, [src, album]);
  return {
    src,
    failed: found[album.slug] === "none",
    onError: () => {
      // A stored ID that doesn't resolve: look the album up by name instead.
      if (!found[album.slug]) lookup(album);
      else remember(album.slug, "none");
    },
  };
}

/* The cover's own colour, measured from a small copy of the image. If the
   image can't be read (no CORS), the hand-picked tint stands in. */
const TINTS = "album-tints";
const tints: Record<string, string> = (() => {
  try {
    return JSON.parse(localStorage.getItem(TINTS) || "{}");
  } catch {
    return {};
  }
})();

function measure(album: Album): Promise<string | null> {
  const src = coverUrl(album, 250);
  if (!src || typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 24;
        const g = c.getContext("2d", { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, 24, 24);
        const px = g.getImageData(0, 0, 24, 24).data;
        // Average the coloured pixels; near-white and near-black ones say little.
        let r = 0, gr = 0, b = 0, n = 0, R = 0, G = 0, B = 0;
        for (let i = 0; i < px.length; i += 4) {
          const [pr, pg, pb] = [px[i], px[i + 1], px[i + 2]];
          R += pr; G += pg; B += pb;
          const max = Math.max(pr, pg, pb), min = Math.min(pr, pg, pb);
          if (max > 235 && min > 225) continue;
          if (max < 28) continue;
          const weight = 1 + (max - min) / 40; // favour saturated pixels
          r += pr * weight; gr += pg * weight; b += pb * weight; n += weight;
        }
        const all = px.length / 4;
        const [fr, fg, fb] = n > all * 0.15 ? [r / n, gr / n, b / n] : [R / all, G / all, B / all];
        const hex = "#" + [fr, fg, fb].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
        resolve(hex);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function useTint(album: Album | null) {
  const [tint, setTint] = useState(album ? tints[album.slug] || album.tint : "#131417");
  useEffect(() => {
    if (!album) return;
    setTint(tints[album.slug] || album.tint);
    if (tints[album.slug]) return;
    let live = true;
    measure(album).then((hex) => {
      if (!hex) return;
      tints[album.slug] = hex;
      try {
        localStorage.setItem(TINTS, JSON.stringify(tints));
      } catch {
        /* Measured again next visit. */
      }
      if (live) setTint(hex);
    });
    return () => {
      live = false;
    };
  }, [album]);
  return tint;
}

export const listenLinks = (a: Album) => ({
  apple: `https://music.apple.com/us/search?term=${encodeURIComponent(`${a.title} ${a.artist}`)}`,
  spotify: `https://open.spotify.com/search/${encodeURIComponent(`${a.title} ${a.artist}`)}`,
});
