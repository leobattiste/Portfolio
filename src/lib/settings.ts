import { useSyncExternalStore } from "react";

/* Visitor settings. They live in this browser only (local storage) and are
   never sent anywhere. Each one maps to a data attribute on <html> or is read
   directly by the feed. */
export type Settings = {
  theme: "system" | "light" | "dark";
  glass: boolean;
  textSize: "default" | "large";
  motion: "system" | "reduce";
  autoplay: boolean;
  sound: boolean;
  dataSaver: boolean;
  doubleTap: boolean;
};

export const defaults: Settings = {
  theme: "system",
  glass: true,
  textSize: "default",
  motion: "system",
  autoplay: false,
  sound: true,
  dataSaver: false,
  doubleTap: true,
};

const KEY = "leo-settings";
const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T) =>
  options.includes(value as T) ? (value as T) : fallback;
const flag = (value: unknown, fallback: boolean) =>
  typeof value === "boolean" ? value : fallback;

/* Anything unreadable or out of range falls back to the default. */
export function clean(raw: unknown): Settings {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    theme: oneOf(s.theme, ["system", "light", "dark"], defaults.theme),
    glass: flag(s.glass, defaults.glass),
    textSize: oneOf(s.textSize, ["default", "large"], defaults.textSize),
    motion: oneOf(s.motion, ["system", "reduce"], defaults.motion),
    autoplay: flag(s.autoplay, defaults.autoplay),
    sound: flag(s.sound, defaults.sound),
    dataSaver: flag(s.dataSaver, defaults.dataSaver),
    doubleTap: flag(s.doubleTap, defaults.doubleTap),
  };
}

function read(): Settings {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY) || "{}"));
  } catch {
    return defaults;
  }
}

let current: Settings = defaults;
let started = false;
const listeners = new Set<() => void>();

/* Puts the settings on <html>. The inline script in the page head does the
   same thing before first paint, so there is no flash. */
export function apply(s: Settings = current) {
  const root = document.documentElement;
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = s.theme === "system" ? (dark ? "dark" : "light") : s.theme;
  root.dataset.theme = theme;
  const set = (name: string, on: boolean, value: string) => {
    if (on) root.setAttribute(name, value);
    else root.removeAttribute(name);
  };
  set("data-glass", !s.glass, "off");
  set("data-text", s.textSize === "large", "large");
  set("data-motion", s.motion === "reduce", "reduce");
  const bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.setAttribute("content", theme === "dark" ? "#131417" : "#fafafb");
}

/* Called once in the browser, before the page hydrates. */
export function startSettings() {
  if (started) return;
  started = true;
  current = read();
  apply();
  try {
    const query = matchMedia("(prefers-color-scheme: dark)");
    query.addEventListener("change", () => current.theme === "system" && apply());
  } catch {
    /* Older browsers keep the theme they loaded with. */
  }
  // A change made in another tab shows up here too.
  addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    current = read();
    apply();
    listeners.forEach((l) => l());
  });
}

export function getSettings() {
  return current;
}

export function updateSettings(patch: Partial<Settings>) {
  current = clean({ ...current, ...patch });
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* Private mode: the change still applies until the page closes. */
  }
  apply();
  listeners.forEach((l) => l());
}

export function resetSettings() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* Nothing stored to remove. */
  }
  current = defaults;
  apply();
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/* The page is prerendered with the defaults, then shows the visitor's own. */
export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings, () => defaults);
}

/* Motion follows the device unless the visitor chose to reduce it. */
export const motionReduced = () =>
  typeof document !== "undefined" &&
  (document.documentElement.dataset.motion === "reduce" ||
    !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
