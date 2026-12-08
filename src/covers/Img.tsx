import { useState } from "react";
import { measure, useImage, type Cover } from "./data";

/* A cover picture. While a remote cover's address is being found, or if it
   can't be, its tile shows the title and artist instead. */
export function Img({ cover, small, alt = "", eager }: { cover: Cover; small?: boolean; alt?: string; eager?: boolean }) {
  const { src } = useImage(cover, small);
  const [broken, setBroken] = useState<string | null>(null);
  const alternate = src && broken === src && src.includes("coverartarchive.org/") ? src.replace(/\/front-(250|500)$/, "/front") : null;
  const [failedAlternate, setFailedAlternate] = useState<string | null>(null);
  const current = alternate && alternate !== failedAlternate ? alternate : broken === src ? null : src;
  if (!current)
    return (
      <span className="cv-blank" role={alt ? "img" : undefined} aria-label={alt || undefined}>
        <b>{cover.title}</b>
        <i>{cover.artist}</i>
      </span>
    );
  return (
    <img
      src={current}
      alt={alt}
      width={small ? 200 : 480}
      height={small ? 200 : 480}
      draggable={false}
      decoding="async"
      loading={eager ? "eager" : "lazy"}
      onLoad={() => measure(cover)}
      onError={() => { if (alternate) setFailedAlternate(alternate); else setBroken(src); }}
    />
  );
}
