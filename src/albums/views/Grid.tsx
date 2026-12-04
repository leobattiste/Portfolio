import { useState, type CSSProperties } from "react";
import { animate } from "@/lib/motion";
import { albums, pad, type Album } from "../data";
import { Cover } from "../ui";

/* Every cover at once, with numbers. Filter by decade, sort by year. */
const decades = [
  { id: "", label: "All" },
  { id: "198", label: "’80s" },
  { id: "199", label: "’90s" },
  { id: "200", label: "’00s" },
  { id: "201", label: "’10s" },
  { id: "202", label: "’20s" },
];
const orders = [
  { id: "list", label: "My order" },
  { id: "old", label: "Oldest" },
  { id: "new", label: "Newest" },
];

export function Grid({ open }: { open: (album: Album) => void }) {
  const [decade, setDecade] = useState("");
  const [order, setOrder] = useState("list");
  const shown = albums
    .filter((a) => !decade || String(a.year).startsWith(decade))
    .sort((a, b) => (order === "old" ? a.year - b.year : order === "new" ? b.year - a.year : a.n - b.n));
  const change = (fn: () => void) => animate(fn, "reorder");

  return (
    <div className="gr">
      <div className="gr-tools">
        <div className="alb-seg" role="radiogroup" aria-label="Decade">
          {decades.map((d) => (
            <button
              key={d.id}
              type="button"
              role="radio"
              aria-checked={decade === d.id}
              onClick={() => change(() => setDecade(d.id))}
            >
              {d.label}
            </button>
          ))}
        </div>
        <div className="alb-seg" role="radiogroup" aria-label="Order">
          {orders.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={order === o.id}
              onClick={() => change(() => setOrder(o.id))}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
      <ul className="gr-list">
        {shown.map((album) => (
          <li key={album.slug} className="gr-item" style={{ "--vt": `g-${album.slug}` } as CSSProperties}>
            <button type="button" className="gr-card" onClick={() => open(album)}>
              <Cover album={album} size={500} />
              <span className="gr-meta">
                <span className="gr-no">{pad(album.n)}</span>
                <span className="gr-title">{album.title}</span>
                <span className="gr-by">
                  {album.artist} · {album.year}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 ? <p className="gr-empty">None from this decade.</p> : null}
    </div>
  );
}
