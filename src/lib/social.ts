import { useEffect, useState } from "react";
import type { Post } from "@/types";
import { like } from "./backend";
import { postHref, postTitle } from "./site";

/* Likes: the count lives in the database; which posts you liked lives only
   in this browser, so the heart stays filled when you come back. */
const likedKey = "leo-likes";
const readLiked = (): string[] => {
  try {
    const value = JSON.parse(localStorage.getItem(likedKey) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};
const writeLiked = (slugs: string[]) => {
  try {
    localStorage.setItem(likedKey, JSON.stringify(slugs));
  } catch {}
};

// Counts changed in this visit, shared between a card and its post page.
const counts = new Map<string, number>();

export function useLike(post: Post) {
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(post.likes);
  useEffect(() => {
    const sync = () => {
      setLiked(readLiked().includes(post.slug));
      setCount(counts.get(post.slug) ?? post.likes);
    };
    sync();
    window.addEventListener("leo-like", sync);
    return () => window.removeEventListener("leo-like", sync);
  }, [post.slug, post.likes]);
  function set(next: boolean) {
    if (next === liked) return;
    const before = counts.get(post.slug) ?? post.likes;
    const slugs = readLiked().filter((s) => s !== post.slug);
    writeLiked(next ? [...slugs, post.slug] : slugs);
    counts.set(post.slug, Math.max(0, before + (next ? 1 : -1)));
    window.dispatchEvent(new Event("leo-like"));
    like(post.slug, next)
      .then((n) => {
        counts.set(post.slug, n);
        window.dispatchEvent(new Event("leo-like"));
      })
      .catch(() => {});
  }
  return { liked, count, toggle: () => set(!liked), like: () => set(true) };
}

/* A short message above the tab bar. */
export const toast = (text: string) =>
  window.dispatchEvent(new CustomEvent("leo-toast", { detail: text }));

export const share = (post: Post) =>
  shareLink(postTitle(post), postHref(post), post.caption);

/* The phone's share sheet, or the link copied with a note saying so. */
export async function shareLink(title: string, path: string, text = "") {
  const url = new URL(path, location.href).href;
  try {
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return;
    }
  } catch (error) {
    if ((error as Error).name === "AbortError") return;
  }
  try {
    await navigator.clipboard.writeText(url);
    toast("Link copied");
  } catch {
    toast(url);
  }
}

export const reducedMotion = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
