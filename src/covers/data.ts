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

/* Covers are copies from the Cover Art Archive, served with the site so they
   load fast and never break. -s is a small copy for the grids. */
export const image = (c: Cover, small = false) =>
  href(`/assets/covers/${String(c.n).padStart(3, "0")}${small ? "-s" : ""}.webp`);

export const decades = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
export const decadeLabel = (d: number) => `’${String(d).slice(2)}s`;

/* Colour order: the colourful covers round the colour wheel from red, then
   the neutral ones from light to dark. */
export const byColour = [...covers].sort((a, b) => {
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

export const listen = (c: Cover) => ({
  apple: `https://music.apple.com/us/search?term=${encodeURIComponent(`${c.title} ${c.artist}`)}`,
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
