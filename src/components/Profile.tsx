import { useEffect, useRef, useState } from "react";
import { site, href, useContent } from "@/lib/site";
import { Avatar } from "./Layout";
import { Icon, Location01Icon, MoreHorizontalIcon, Settings01Icon, Share08Icon } from "./Icon";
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
  const actions = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  useEffect(() => {
    const menu = actions.current;
    if (!menu) return;
    const closeOutside = (event: PointerEvent) => {
      if (!menu.contains(event.target as Node)) menu.open = false;
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  function closeActions() {
    if (actions.current) actions.current.open = false;
    trigger.current?.focus();
  }
  // Written areas of expertise, or the older plain list of names.
  const expertise = about.expertise?.filter((e) => e.title.trim()).length
    ? about.expertise.filter((e) => e.title.trim())
    : (about.disciplines || []).filter(Boolean).map((title) => ({ title, text: "" }));
  const approach = (about.approach || []).filter((a) => a.trim());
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
        <details
          className="profile-actions"
          ref={actions}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !event.currentTarget.open) return;
            event.preventDefault();
            closeActions();
          }}
          onBlur={(event) => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
              event.currentTarget.open = false;
            }
          }}
        >
          <summary ref={trigger} className="glass glass-button" aria-label="Profile options">
            <Icon icon={MoreHorizontalIcon} size={22} />
          </summary>
          <div className="menu-pop glass">
            <a className="menu-option" href={href("/settings/")} onClick={closeActions}>
              <Icon icon={Settings01Icon} size={20} />
              Settings
            </a>
            <button
              className="menu-option"
              type="button"
              onClick={() => {
                closeActions();
                void shareLink(site.name, "/profile/", site.role);
              }}
            >
              <Icon icon={Share08Icon} size={20} />
              Share profile
            </button>
          </div>
        </details>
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
    </div>
  );
}
