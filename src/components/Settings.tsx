import { useId, type ReactNode } from "react";
import { site, href } from "@/lib/site";
import { toast } from "@/lib/social";
import {
  defaults,
  resetSettings,
  updateSettings,
  useSettings,
  type Settings as Values,
} from "@/lib/settings";
import { BackButton } from "./Layout";
import { animate } from "@/lib/motion";
import { Icon, ArrowRight01Icon } from "./Icon";

/* One setting: its name and a short note on the left, its control on the right. */
function Row({
  label,
  hint,
  id,
  children,
}: {
  label: string;
  hint?: string;
  id: string;
  children: (ids: { label: string; hint?: string }) => ReactNode;
}) {
  return (
    <div className="set-row">
      <div className="set-text">
        <span id={`${id}-label`} className="set-label">
          {label}
        </span>
        {hint ? (
          <p id={`${id}-hint`} className="set-hint">
            {hint}
          </p>
        ) : null}
      </div>
      {children({ label: `${id}-label`, hint: hint ? `${id}-hint` : undefined })}
    </div>
  );
}

function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = useId();
  return (
    <Row id={id} label={label} hint={hint}>
      {(ids) => (
        <button
          type="button"
          role="switch"
          className="switch"
          aria-checked={checked}
          aria-labelledby={ids.label}
          aria-describedby={ids.hint}
          disabled={disabled}
          onClick={() => onChange(!checked)}
        >
          <span className="switch-thumb" aria-hidden="true" />
        </button>
      )}
    </Row>
  );
}

function Choice<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <Row id={id} label={label} hint={hint}>
      {(ids) => (
        <div
          className="segment"
          role="radiogroup"
          aria-labelledby={ids.label}
          aria-describedby={ids.hint}
        >
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={value === o.value}
              onClick={() => onChange(o.value)}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </Row>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="set-group" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <div className="set-list">{children}</div>
    </section>
  );
}

export function Settings() {
  const s = useSettings();
  const set = (patch: Partial<Values>) => updateSettings(patch);
  // Changes you can see across the whole page fade in rather than snap.
  const look = (patch: Partial<Values>) => animate(() => updateSettings(patch));
  const changed = (Object.keys(defaults) as (keyof Values)[]).some(
    (k) => s[k] !== defaults[k],
  );
  return (
    <div className="settings">
      <header className="settings-top">
        <BackButton fallback="/profile/" />
        <h1>Settings</h1>
      </header>
      <p className="settings-note">
        Saved in this browser only. Nothing here is sent to the site.
      </p>

      <Group title="Appearance">
        <Choice
          label="Theme"
          hint="System matches your device."
          value={s.theme}
          options={[
            { value: "system", label: "System" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          onChange={(theme) => look({ theme })}
        />
        <Toggle
          label="Glass effect"
          hint="Frosted, see-through bars and buttons. Off gives solid ones."
          checked={s.glass}
          onChange={(glass) => look({ glass })}
        />
        <Choice
          label="Text size"
          value={s.textSize}
          options={[
            { value: "default", label: "Default" },
            { value: "large", label: "Large" },
          ]}
          onChange={(textSize) => look({ textSize })}
        />
      </Group>

      <Group title="Video">
        <Toggle
          label="Autoplay videos"
          hint={
            s.dataSaver
              ? "Off while Data saver is on."
              : "Play muted as they scroll into view."
          }
          checked={s.autoplay && !s.dataSaver}
          disabled={s.dataSaver}
          onChange={(autoplay) => set({ autoplay })}
        />
        <Toggle
          label="Start videos with sound"
          hint="Browsers only allow sound after your first tap on the page."
          checked={s.sound}
          onChange={(sound) => set({ sound })}
        />
        <Toggle
          label="Data saver"
          hint="Don’t preload or autoplay videos."
          checked={s.dataSaver}
          onChange={(dataSaver) => set({ dataSaver })}
        />
      </Group>

      <Group title="Interaction">
        <Choice
          label="Motion"
          hint="Reduce keeps transitions and animations to a minimum."
          value={s.motion}
          options={[
            { value: "system", label: "Match device" },
            { value: "reduce", label: "Reduce" },
          ]}
          onChange={(motion) => set({ motion })}
        />
        <Toggle
          label="Double-tap to like"
          hint="Double-tap a picture to like it. The heart button always works."
          checked={s.doubleTap}
          onChange={(doubleTap) => set({ doubleTap })}
        />
        <a className="set-row set-link" href={href("/?tour")}>
          <span className="set-text">
            <span className="set-label">Show the tour</span>
            <span className="set-hint">A quick look at how the site works.</span>
          </span>
          <Icon icon={ArrowRight01Icon} size={18} />
        </a>
      </Group>

      <button
        type="button"
        className="settings-reset"
        disabled={!changed}
        onClick={() => {
          animate(resetSettings);
          toast("Settings reset");
        }}
      >
        Reset settings
      </button>

      <Group title="Legal">
        <a className="set-row set-link" href={href("/privacy/")}>
          <span className="set-label">Privacy</span>
          <Icon icon={ArrowRight01Icon} size={18} />
        </a>
        <a className="set-row set-link" href={href("/terms/")}>
          <span className="set-label">Terms</span>
          <Icon icon={ArrowRight01Icon} size={18} />
        </a>
      </Group>

      <footer className="profile-foot">
        <span>
          © {site.updated.slice(0, 4)} {site.name}
        </span>
      </footer>
    </div>
  );
}
