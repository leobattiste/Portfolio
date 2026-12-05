import { useState } from "react";
import { measure, useImage, type Cover } from "./data";

/* A cover picture. While a remote cover's address is being found, or if it
   can't be, its tile shows the title and artist instead. */
export function Img({ cover, small, alt = "", eager }: { cover: Cover; small?: boolean; alt?: string; eager?: boolean }) {
  const { src } = useImage(cover, small);
  const [broken, setBroken] = useState<string | null>(null);
  if (!src || broken === src)
    return (
      <span className="cv-blank" role={alt ? "img" : undefined} aria-label={alt || undefined}>
        <b>{cover.title}</b>
        <i>{cover.artist}</i>
      </span>
    );
  return (
    <img
      src={src}
      alt={alt}
      width={small ? 200 : 480}
      height={small ? 200 : 480}
      draggable={false}
      decoding="async"
      loading={eager ? "eager" : "lazy"}
      onLoad={() => measure(cover)}
      onError={() => setBroken(src)}
    />
  );
}
