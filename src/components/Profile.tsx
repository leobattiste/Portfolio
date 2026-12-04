import { useState } from "react";
import { site, href, useContent } from "@/lib/site";
import { Avatar } from "./Layout";
import { Icon, Location01Icon, Settings01Icon, Share08Icon } from "./Icon";
import { shareLink } from "@/lib/social";

const tabs = [
  { id: "bio", label: "Biography" },
  { id: "expertise", label: "Expertise" },
  { id: "approach", label: "Approach" },
] as const;

export function Profile() {
  const { about } = useContent();
  const [tab, setTab] = useState<"bio" | "expertise" | "approach">("bio");
  // Panels ease in when you switch tabs, not on first load.
  const [switched, setSwitched] = useState(false);
  // Written areas of expertise, or the older plain list of names.
  const expertise = about.expertise?.filter((e) => e.title.trim()).length
    ? about.expertise.filter((e) => e.title.trim())
    : (about.disciplines || []).filter(Boolean).map((title) => ({ title, text: "" }));
  const approach = (about.approach || []).filter((a) => a.trim());
  return (
    <div className="profile">
      <header className="profile-bar">
        <a
          className="glass glass-button"
          href={href("/settings/")}
          aria-label="Settings"
        >
          <Icon icon={Settings01Icon} size={20} />
        </a>
        <button
          type="button"
          className="glass glass-button"
          aria-label="Share profile"
          onClick={() => shareLink(site.name, "/profile/", site.role)}
        >
          <Icon icon={Share08Icon} size={20} />
        </button>
      </header>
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
      <div className="profile-tabs" role="tablist" aria-label="About">
        {tabs
          .filter(
            (t) =>
              t.id === "bio" ||
              (t.id === "expertise" ? expertise.length : approach.length),
          )
          .map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            className="tag-chip glass"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => {
              setSwitched(true);
              setTab(t.id);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      <section
        id="panel-bio"
        role="tabpanel"
        aria-labelledby="tab-bio"
        className={switched ? "profile-panel switched" : "profile-panel"}
        hidden={tab !== "bio"}
      >
        <div className="profile-card">
          {about.statement ? <p className="bio-statement">{about.statement}</p> : null}
          <div className="prose" dangerouslySetInnerHTML={{ __html: about.html }} />
        </div>
      </section>
      <section
        id="panel-expertise"
        role="tabpanel"
        aria-labelledby="tab-expertise"
        className={switched ? "profile-panel switched" : "profile-panel"}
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
      <section
        id="panel-approach"
        role="tabpanel"
        aria-labelledby="tab-approach"
        className={switched ? "profile-panel switched" : "profile-panel"}
        hidden={tab !== "approach"}
      >
        <ol className="approach">
          {approach.map((text, i) => (
            <li key={i}>
              <span className="step-no" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>
      <footer className="profile-foot">
        <span>
          © {site.updated.slice(0, 4)} {site.name}
        </span>
      </footer>
    </div>
  );
}
