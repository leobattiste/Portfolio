import { useState } from "react";
import { site, href, useContent } from "@/lib/site";
import { shareLink } from "@/lib/social";
import { Avatar } from "./Layout";
import { Icon, Location01Icon, Mail01Icon, Share08Icon } from "./Icon";

const tabs = [
  { id: "bio", label: "Biography" },
  { id: "expertise", label: "Expertise" },
] as const;

export function Profile() {
  const { about } = useContent();
  const [tab, setTab] = useState<"bio" | "expertise">("bio");
  // Written areas of expertise, or the older plain list of names.
  const expertise = about.expertise?.filter((e) => e.title.trim()).length
    ? about.expertise.filter((e) => e.title.trim())
    : (about.disciplines || []).filter(Boolean).map((title) => ({ title, text: "" }));
  return (
    <div className="profile">
      <section className="profile-head">
        <Avatar size={92} />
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
      <div className="profile-actions">
        <a className="pill pill-primary" href={href("/dm/")}>
          Message
        </a>
        <a className="pill" href={`mailto:${site.email}`}>
          <Icon icon={Mail01Icon} size={18} />
          Email
        </a>
        <button
          type="button"
          className="pill pill-icon"
          aria-label="Share profile"
          onClick={() => shareLink(`${site.name}, ${site.role.toLowerCase()}`, href("/"))}
        >
          <Icon icon={Share08Icon} size={20} />
        </button>
      </div>
      <div className="segments" role="tablist" aria-label="About">
        {tabs
          .filter((t) => t.id === "bio" || expertise.length)
          .map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <section
        id="panel-bio"
        role="tabpanel"
        aria-labelledby="tab-bio"
        className="profile-panel"
        hidden={tab !== "bio"}
      >
        {about.statement ? <p className="bio-statement">{about.statement}</p> : null}
        <div className="prose" dangerouslySetInnerHTML={{ __html: about.html }} />
      </section>
      <section
        id="panel-expertise"
        role="tabpanel"
        aria-labelledby="tab-expertise"
        className="profile-panel"
        hidden={tab !== "expertise"}
      >
        <ul className="expertise">
          {expertise.map((e) => (
            <li key={e.title}>
              <h2>{e.title}</h2>
              {e.text ? <p>{e.text}</p> : null}
            </li>
          ))}
        </ul>
      </section>
      <footer className="profile-foot">
        <span>
          © {site.updated.slice(0, 4)} {site.name}
        </span>
        <a href={href("/privacy/")}>Privacy</a>
        <a href={href("/terms/")}>Terms</a>
      </footer>
    </div>
  );
}
