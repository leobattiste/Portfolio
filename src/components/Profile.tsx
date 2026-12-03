import { useState } from "react";
import type { Kind } from "@/types";
import { site, href, media, useContent, isVideo } from "@/lib/site";
import { allTags } from "../content-model.mjs";
import { Avatar } from "./Layout";
import { Tile } from "./Feed";
import { Icon, Location01Icon, Mail01Icon, InstagramIcon, GridViewIcon, Briefcase01Icon, BookOpen01Icon } from "./Icon";

const views = [
  { id: "all", label: "Posts", icon: GridViewIcon },
  { id: "work", label: "Work", icon: Briefcase01Icon },
  { id: "journal", label: "Journal", icon: BookOpen01Icon },
] as const;

export function Profile() {
  const { posts, about } = useContent();
  const [view, setView] = useState<"all" | Kind>("all");
  const [more, setMore] = useState(false);
  const count = (k: Kind) => posts.filter((p) => p.kind === k).length;
  // Highlights: the hashtags chosen in the admin, or the most used ones.
  const chosen = (about.highlights || []).filter(Boolean);
  // Each circle gets a picture no earlier circle used; otherwise its initial.
  const used = new Set<string>();
  const highlights = (chosen.length ? chosen : allTags(posts).slice(0, 6).map((t) => t.tag)).map(
    (tag) => {
      const cover = posts
        .filter((p) => p.tags.includes(tag))
        .flatMap((p) => p.media)
        .find((m) => !isVideo(m.src) && !used.has(m.src));
      if (cover) used.add(cover.src);
      return { tag, cover };
    },
  );
  const shown = view === "all" ? posts : posts.filter((p) => p.kind === view);
  return (
    <div className="profile">
      <section className="profile-head">
        <Avatar size={92} ring />
        <div>
          <h1>{site.name}</h1>
          <p className="profile-role">{site.role}</p>
          {site.location ? (
            <p className="profile-place">
              <Icon icon={Location01Icon} size={16} />
              {site.location}
            </p>
          ) : null}
        </div>
      </section>
      <ul className="stats">
        <li>
          <strong>{posts.length}</strong> posts
        </li>
        <li>
          <strong>{count("work")}</strong> {count("work") === 1 ? "project" : "projects"}
        </li>
        <li>
          <strong>{count("journal")}</strong> {count("journal") === 1 ? "entry" : "entries"}
        </li>
      </ul>
      <div className={`bio${more ? " bio-open" : ""}`}>
        {about.statement ? <p className="bio-statement">{about.statement}</p> : null}
        <div className="prose" id="bio-text" dangerouslySetInnerHTML={{ __html: about.html }} />
        <button
          type="button"
          className="text-more"
          aria-expanded={more}
          aria-controls="bio-text"
          onClick={() => setMore(!more)}
        >
          {more ? "Less" : "More"}
        </button>
      </div>
      <div className="profile-actions">
        <a className="pill pill-primary" href={href("/dm/")}>
          Message
        </a>
        <a className="pill" href={`mailto:${site.email}`}>
          <Icon icon={Mail01Icon} size={18} />
          Email
        </a>
        {site.instagram ? (
          <a
            className="pill pill-icon"
            href={site.instagram}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram"
          >
            <Icon icon={InstagramIcon} size={20} />
          </a>
        ) : null}
      </div>
      {highlights.length ? (
        <ul className="highlights" aria-label="Highlights">
          {highlights.map((h) => (
            <li key={h.tag}>
              <a href={href(`/?tag=${h.tag}`)}>
                <span className="highlight-ring">
                  {h.cover ? (
                    <img src={media(h.cover.src)} width="72" height="72" alt="" loading="lazy" />
                  ) : (
                    <span aria-hidden="true">{h.tag.slice(0, 1).toUpperCase()}</span>
                  )}
                </span>
                <span className="highlight-name">#{h.tag}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {about.disciplines?.filter(Boolean).length ? (
        <section className="skills" aria-labelledby="skills-heading">
          <h2 id="skills-heading" className="group-title">
            What I do
          </h2>
          <ul>
            {about.disciplines.filter(Boolean).map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <section aria-label="Posts">
        <div className="segments" role="group" aria-label="Show">
          {views.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={view === v.id}
              onClick={() => setView(v.id)}
            >
              <Icon icon={v.icon} size={20} />
              <span>{v.label}</span>
            </button>
          ))}
        </div>
        <div className="grid">
          {shown.map((p) => (
            <Tile key={p.slug} post={p} />
          ))}
        </div>
      </section>
      <footer className="profile-foot">
        <span>© {site.updated.slice(0, 4)} {site.name}</span>
        <a href={href("/privacy/")}>Privacy</a>
        <a href={href("/terms/")}>Terms</a>
      </footer>
    </div>
  );
}
