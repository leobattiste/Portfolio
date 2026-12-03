import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { site, initial, href, host, media, prettyDate } from "@/lib/site";
import { slugify, fromPost, toPost, tagList } from "../content-model.mjs";
import { PostCard } from "@/components/Feed";
import { db, upload, problem } from "./db";
import { RichText } from "./RichText";
import { mergePlayground } from "../playground-content.mjs";
import { Component } from "react";
import "./admin.css";

/* If one view breaks, the rest of the admin keeps working. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="alert">This view didn’t load. Reload the page, or open another view.</p>
    ) : (
      this.props.children
    );
  }
}

// Rows come straight from the database, so their shape is checked there.
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const views = [
  { id: "inbox", label: "Inbox" },
  { id: "insights", label: "Insights" },
  { id: "posts", label: "Posts" },
  { id: "playground", label: "Aspect ratio" },
  { id: "about", label: "Profile" },
] as const;

const readHash = () => {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  // Saved links from before the feed still open the right editor.
  if (["work", "journal"].includes(parts[0])) return ["posts"];
  if (parts[0] === "studio") return parts[1] === "aspect-ratio" ? ["playground"] : ["posts"];
  return parts;
};
function useHash() {
  const [parts, setParts] = useState<string[]>(readHash);
  useEffect(() => {
    const change = () => setParts(readHash());
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  return parts;
}
const go = (path: string) => {
  location.hash = "#/" + path;
};

/* A delete that asks once more before it runs. */
function DeleteButton({ onConfirm }: { onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  return armed ? (
    <span className="confirm">
      <button type="button" className="text-button danger" onClick={onConfirm}>
        Delete for good
      </button>
      <button type="button" className="text-button" onClick={() => setArmed(false)}>
        Keep
      </button>
    </span>
  ) : (
    <button type="button" className="text-button" onClick={() => setArmed(true)}>
      Delete
    </button>
  );
}

function Shell({ rail, children }: { rail?: ReactNode; children: ReactNode }) {
  return (
    <div className="page admin">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="site-header row">
        <a className="site-name" href={href("/")}>
          {site.name}
        </a>
        <span className="muted">Admin</span>
      </header>
      <main id="main" className="row admin-main">
        {rail ?? <div className="rail-empty" />}
        <div>{children}</div>
      </main>
    </div>
  );
}

/* Sign in ------------------------------------------------------------ */
function SignIn({ recovering }: { recovering: boolean }) {
  const [mode, setMode] = useState<"in" | "create" | "reset">("in");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") || "").trim();
    const password = String(data.get("password") || "");
    const redirect = location.origin + location.pathname;
    setBusy(true);
    setNote("");
    try {
      if (recovering) {
        const { error } = await db.auth.updateUser({ password });
        if (error) throw error;
        location.replace(location.pathname);
      } else if (mode === "in") {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "create") {
        const { error } = await db.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirect },
        });
        if (error) throw error;
        setNote("Check your inbox and open the confirmation link, then sign in here.");
        setMode("in");
      } else {
        const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: redirect });
        if (error) throw error;
        setNote("If that address has an account, a reset link is on its way.");
        setMode("in");
      }
    } catch (error) {
      setNote(problem(error));
    }
    setBusy(false);
  }
  const title = recovering
    ? "Choose a new password"
    : mode === "create"
      ? "Create the admin account"
      : mode === "reset"
        ? "Reset your password"
        : "Sign in";
  const action = recovering
    ? "Save password"
    : mode === "in"
      ? "Sign in"
      : mode === "create"
        ? "Create account"
        : "Send reset link";
  return (
    <Shell>
      <div className="admin-head">
        <h1 className="statement">{title}</h1>
        {mode === "create" ? (
          <p className="statement">Use the email address set as this site’s admin.</p>
        ) : null}
      </div>
      <form className="form" onSubmit={submit}>
        {recovering ? null : (
          <label>
            <span>Email</span>
            <input name="email" type="email" required autoComplete="username" />
          </label>
        )}
        {mode === "reset" && !recovering ? null : (
          <label>
            <span>{recovering ? "New password" : "Password"}</span>
            <input
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete={mode === "in" && !recovering ? "current-password" : "new-password"}
            />
          </label>
        )}
        <div className="form-end">
          <button className="button" type="submit" disabled={busy}>
            {action}
          </button>
          {recovering ? null : mode !== "in" ? (
            <button type="button" className="text-button" onClick={() => setMode("in")}>
              Sign in instead
            </button>
          ) : (
            <>
              <button type="button" className="text-button" onClick={() => setMode("create")}>
                First time? Create account
              </button>
              <button type="button" className="text-button" onClick={() => setMode("reset")}>
                Forgot password
              </button>
            </>
          )}
        </div>
        {note ? (
          <p className="form-note" role="status">
            {note}
          </p>
        ) : null}
      </form>
    </Shell>
  );
}

/* Save bar: the same controls at the foot of every editor ------------- */
function SaveBar({
  onSave,
  onDelete,
  note,
  busy,
  viewPath,
}: {
  onSave: () => void;
  onDelete?: () => void;
  note: string;
  busy: boolean;
  viewPath?: string;
}) {
  return (
    <div className="savebar">
      <button type="button" className="button" onClick={onSave} disabled={busy}>
        {busy ? "Saving" : "Save"}
      </button>
      <span className="savebar-note" role="status">
        {note}
      </span>
      {viewPath ? (
        <a className="text-button" href={href(viewPath)} target="_blank" rel="noopener noreferrer">
          View page
        </a>
      ) : null}
      {onDelete ? <DeleteButton onConfirm={onDelete} /> : null}
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="fact">
      <span>{label}</span>
      <span>
        {children}
        {hint ? <small>{hint}</small> : null}
      </span>
    </label>
  );
}

/* Cover or portrait: shows the image where the page shows it ---------- */
function ImageSlot({
  value,
  onChange,
  className,
  label,
}: {
  value: string;
  onChange: (url: string) => void;
  className: string;
  label: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState("");
  async function choose(file?: File) {
    if (!file) return;
    setState("Uploading");
    try {
      onChange(await upload(file));
      setState("");
    } catch (error) {
      setState(problem(error));
    }
  }
  return (
    <div
      className={`slot ${className}${value ? "" : " slot-empty"}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        choose(e.dataTransfer.files[0]);
      }}
    >
      {value ? <img src={media(value)} alt="" /> : null}
      <div className="slot-actions">
        <button type="button" className="chip" onClick={() => input.current?.click()}>
          {value ? `Replace ${label}` : `Add ${label}`}
        </button>
        {value ? (
          <button type="button" className="chip" onClick={() => onChange("")}>
            Remove
          </button>
        ) : null}
        {state ? (
          <span className="chip" role="status">
            {state}
          </span>
        ) : null}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label={`Upload ${label}`}
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/* Posts: everything in the feed -------------------------------------- */
const kindNames = { work: "Work", journal: "Journal", life: "Life" } as const;
type KindId = keyof typeof kindNames;
const now = () => new Date().toISOString();
const isScheduled = (r: Row) => r.published && new Date(r.published_at) > new Date();
const statusOf = (r: Row) => (!r.published ? "Draft" : isScheduled(r) ? "Scheduled" : "Published");
const rowTitle = (r: Row) =>
  r.title || String(r.caption || "").split(/(?<=[.!?])\s/)[0].slice(0, 80) || "Untitled post";
const thumb = (r: Row) => (Array.isArray(r.media) ? r.media : []).find((m: Row) => m?.src);
// <input type="datetime-local"> works in local time; the database keeps UTC.
const toLocal = (iso: string) => {
  const d = new Date(iso || Date.now());
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromLocal = (value: string) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? now() : d.toISOString();
};
const whenLabel = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/* Quick post: photos, a line and hashtags, published in one tap. */
function QuickPost({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState("");
  const [items, setItems] = useState<Row[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function publish() {
    const tags = tagList([...text.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1]));
    const caption = text.replace(/#[\p{L}\p{N}_]+/gu, "").replace(/\s+/g, " ").trim();
    if (!caption && !items.length) return setNote("Add a photo, a video or a few words.");
    setBusy(true);
    const stem = slugify(caption.split(/\s+/).slice(0, 6).join(" ")) || "post";
    const { error } = await db.from("posts").insert({
      kind: "life",
      slug: `${stem}-${Date.now().toString(36).slice(-4)}`,
      title: "",
      caption,
      body: "",
      media: items,
      tags,
      details: {},
      pinned: false,
      sort: 0,
      published: true,
      published_at: now(),
      updated_at: now(),
    });
    setBusy(false);
    if (error) return setNote(problem(error));
    setText("");
    setItems([]);
    setNote("Published.");
    onDone();
  }
  return (
    <details className="quick">
      <summary>Quick post</summary>
      <MediaPicker items={items} onChange={setItems} />
      <textarea
        className="plain-area"
        rows={3}
        value={text}
        placeholder="Say something. Add #hashtags anywhere."
        aria-label="Quick post text"
        onChange={(e) => setText(e.target.value)}
      />
      <div className="savebar">
        <button type="button" className="button" onClick={publish} disabled={busy}>
          {busy ? "Publishing" : "Publish now"}
        </button>
        <span className="savebar-note" role="status">
          {note}
        </span>
      </div>
    </details>
  );
}

function PostList() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | KindId | "draft">("all");
  const load = useCallback(() => {
    db.from("posts")
      .select("id,slug,kind,title,caption,media,tags,pinned,sort,published,published_at,likes")
      .order("pinned", { ascending: false })
      .order("sort", { ascending: true })
      .order("published_at", { ascending: false })
      .then(({ data, error }) => (error ? setError(problem(error)) : setRows(data)));
  }, []);
  useEffect(load, [load]);
  const pinned = (rows || []).filter((r) => r.pinned);
  // Pinned posts keep the order set here; moving one renumbers them all.
  async function move(row: Row, step: number) {
    const order = [...pinned];
    const from = order.findIndex((r) => r.id === row.id);
    const to = from + step;
    if (to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    setRows((current) => {
      if (!current) return current;
      const rest = current.filter((r) => !r.pinned);
      return [...order.map((r, i) => ({ ...r, sort: i })), ...rest];
    });
    const results = await Promise.all(
      order.map((r, i) => db.from("posts").update({ sort: i }).eq("id", r.id)),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) setError(problem(failed.error));
  }
  const shown = (rows || []).filter((r) =>
    filter === "all" ? true : filter === "draft" ? statusOf(r) !== "Published" : r.kind === filter,
  );
  return (
    <>
      <div className="admin-head">
        <h1 className="statement">Posts</h1>
        <p className="statement">Everything in the feed. Pinned posts stay on top.</p>
        <button type="button" className="button" onClick={() => go("posts/new")}>
          New post
        </button>
      </div>
      <QuickPost onDone={load} />
      <div className="cats" role="group" aria-label="Show">
        {(
          [
            ["all", "All"],
            ["work", "Work"],
            ["journal", "Journal"],
            ["life", "Life"],
            ["draft", "Drafts and scheduled"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      {error ? <p role="alert">{error}</p> : null}
      {rows && !shown.length ? (
        <p className="muted post-rows-empty">Nothing here yet. Start with “New post”.</p>
      ) : null}
      <ul className="post-rows">
        {shown.map((row) => {
          const picture = thumb(row);
          const index = pinned.findIndex((r) => r.id === row.id);
          return (
            <li key={row.id}>
              <a className="post-row" href={`#/posts/${row.id}`}>
                <span className="post-row-thumb">
                  {picture && !/\.(mp4|webm|mov|m4v)/i.test(picture.src) ? (
                    <img src={media(picture.src)} alt="" />
                  ) : (
                    <span>{kindNames[row.kind as KindId]?.[0]}</span>
                  )}
                </span>
                <span className="post-row-text">
                  <strong>{rowTitle(row)}</strong>
                  <small>
                    {kindNames[row.kind as KindId]}, {prettyDate(String(row.published_at).slice(0, 10))}
                    {row.tags?.length ? `, ${row.tags.map((t: string) => "#" + t).join(" ")}` : ""}
                  </small>
                </span>
                <span className="post-row-end">
                  {row.pinned ? <span className="tag">Pinned</span> : null}
                  <span className={`tag status-${statusOf(row).toLowerCase()}`}>{statusOf(row)}</span>
                  <span className="post-row-likes" title="Likes">
                    ♥ {row.likes || 0}
                  </span>
                </span>
              </a>
              {row.pinned && filter === "all" ? (
                <span className="post-row-order">
                  <button
                    type="button"
                    aria-label={`Move ${rowTitle(row)} up`}
                    disabled={index <= 0}
                    onClick={() => move(row, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${rowTitle(row)} down`}
                    disabled={index >= pinned.length - 1}
                    onClick={() => move(row, 1)}
                  >
                    ↓
                  </button>
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/* Reads an upload's size so the feed can frame it before it loads. */
async function measure(file: File): Promise<{ width?: number; height?: number }> {
  const url = URL.createObjectURL(file);
  try {
    if (file.type.startsWith("video/")) {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.src = url;
      await new Promise((resolve, reject) => {
        video.onloadedmetadata = resolve;
        video.onerror = reject;
      });
      return { width: video.videoWidth, height: video.videoHeight };
    }
    const image = new Image();
    image.src = url;
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  } catch {
    return {};
  } finally {
    URL.revokeObjectURL(url);
  }
}

function MediaPicker({ items, onChange }: { items: Row[]; onChange: (items: Row[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState("");
  const [over, setOver] = useState(false);
  const latest = useRef(items);
  latest.current = items;
  async function add(files: FileList | File[]) {
    const list = [...files].filter((f) => /^(image|video)\//.test(f.type));
    if (!list.length) return;
    try {
      for (const [i, file] of list.entries()) {
        setState(`Uploading ${i + 1} of ${list.length}`);
        const [src, size] = await Promise.all([upload(file), measure(file)]);
        onChange([...latest.current, { src, alt: "", ...size }]);
      }
      setState("");
    } catch (error) {
      setState(problem(error));
    }
  }
  const update = (i: number, patch: Row) =>
    onChange(items.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  function shift(i: number, step: number) {
    const next = [...items];
    const to = i + step;
    if (to < 0 || to >= next.length) return;
    [next[i], next[to]] = [next[to], next[i]];
    onChange(next);
  }
  return (
    <div
      className={`media-picker${over ? " media-over" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        add(e.dataTransfer.files);
      }}
    >
      {items.length ? (
        <ol className="media-list">
          {items.map((m, i) => (
            <li key={m.src + i}>
              <div className="media-thumb">
                {/\.(mp4|webm|mov|m4v)(\?|$)/i.test(m.src) ? (
                  <video src={media(m.src)} muted playsInline />
                ) : (
                  <img src={media(m.src)} alt="" />
                )}
                <span className="media-index">{i + 1}</span>
              </div>
              <input
                value={m.alt || ""}
                className={m.alt ? "" : "media-missing"}
                placeholder="Describe it for people who can’t see it"
                aria-label={`Description of picture ${i + 1}`}
                onChange={(e) => update(i, { alt: e.target.value })}
              />
              <div className="media-tools">
                <button type="button" className="chip" onClick={() => shift(i, -1)} disabled={i === 0}>
                  Earlier
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => shift(i, 1)}
                  disabled={i === items.length - 1}
                >
                  Later
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => onChange(items.filter((_, j) => j !== i))}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      <div className="media-drop">
        <button type="button" className="button" onClick={() => input.current?.click()}>
          {items.length ? "Add more" : "Add photos or video"}
        </button>
        <span className="muted">
          {state || "Or drop files here. They swipe in this order, like a carousel."}
        </span>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        aria-label="Upload photos or video"
        onChange={(e) => {
          if (e.target.files) add(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function TagInput({
  value,
  onChange,
  known,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  known: string[];
}) {
  const [draft, setDraft] = useState("");
  function commit(text = draft) {
    const tags = tagList([...value, ...text.split(/[\s,]+/)]);
    onChange(tags);
    setDraft("");
  }
  return (
    <div className="tag-input">
      {value.map((t) => (
        <span key={t} className="chip">
          #{t}
          <button
            type="button"
            aria-label={`Remove #${t}`}
            onClick={() => onChange(value.filter((x) => x !== t))}
          >
            ×
          </button>
        </span>
      ))}
      <input
        value={draft}
        list="known-tags"
        placeholder={value.length ? "Add another" : "design, film, ios"}
        aria-label="Add hashtags"
        onChange={(e) => {
          const text = e.target.value;
          if (/[\s,]$/.test(text)) commit(text);
          else setDraft(text);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => draft && commit()}
      />
      <datalist id="known-tags">
        {known
          .filter((t) => !value.includes(t))
          .map((t) => (
            <option key={t} value={t} />
          ))}
      </datalist>
    </div>
  );
}

const blankPost = () => ({
  kind: "life",
  title: "",
  slug: "",
  caption: "",
  body: "",
  media: [],
  tags: [],
  details: {},
  pinned: false,
  sort: 0,
  published: false,
  published_at: now(),
});

/* A case study starts with its usual shape, so there is never a blank page. */
const caseStudyTemplate =
  "<h2>The problem</h2><p></p><h2>The process</h2><p></p><h2>The result</h2><p></p>";
const isEmptyBody = (html: string) => !String(html || "").replace(/<[^>]*>/g, "").trim();

/* Reads a picture's size from its address, so the feed can frame the cover before it loads. */
async function sizeOfUrl(url: string): Promise<{ width?: number; height?: number }> {
  try {
    const image = new Image();
    image.src = media(url);
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  } catch {
    return {};
  }
}

const tomorrowNine = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
};

function PostEditor({ id }: { id: string }) {
  const [row, setRow] = useState<Row | null>(() => (id === "new" ? blankPost() : null));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [known, setKnown] = useState<string[]>([]);
  const [wide, setWide] = useState(false);
  const [saved, setSaved] = useState<Row | null>(null);
  const [stash, setStash] = useState<{ row: Row; at: string } | null>(null);
  const dirty = useRef(false);
  const draftKey = `leo-draft-${id}`;
  useEffect(() => {
    db.from("posts")
      .select("tags")
      .then(({ data }) => setKnown(tagList((data || []).flatMap((r) => r.tags || [])).sort()));
    if (id === "new") return;
    let active = true;
    db.from("posts")
      .select("*")
      .eq("id", id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data) setNote(error ? problem(error) : "This post no longer exists.");
        else {
          setRow(data);
          setSaved(data);
        }
      });
    return () => {
      active = false;
    };
  }, [id]);
  // Anything typed here is kept on this device until it is saved.
  useEffect(() => {
    try {
      const text = localStorage.getItem(draftKey);
      if (text) setStash(JSON.parse(text));
    } catch {
      /* private window: no draft */
    }
  }, [draftKey]);
  useEffect(() => {
    if (!row || !dirty.current) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(draftKey, JSON.stringify({ row, at: new Date().toISOString() }));
      } catch {
        /* storage full or blocked */
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [row, draftKey]);
  const forget = () => {
    dirty.current = false;
    try {
      localStorage.removeItem(draftKey);
    } catch {
      /* nothing to clear */
    }
  };
  if (!row) return <p className="muted">{note || "Loading"}</p>;
  const set = (patch: Row) => {
    dirty.current = true;
    setRow((current) => ({ ...(current || {}), ...patch }));
  };
  const setDetail = (patch: Row) => set({ details: { ...(row.details || {}), ...patch } });
  const kind = row.kind as KindId;
  const pickKind = (k: KindId) =>
    set({
      kind: k,
      ...(k === "work" && isEmptyBody(row.body) ? { body: caseStudyTemplate } : {}),
    });
  const detail = (key: string, placeholder = "") => (
    <input
      value={row.details?.[key] ?? ""}
      placeholder={placeholder}
      onChange={(e) => setDetail({ [key]: e.target.value })}
    />
  );
  const cover = (row.media || [])[0]?.src || "";
  async function setCover(url: string) {
    const rest = (row?.media || []).slice(1);
    if (!url) return set({ media: rest });
    const size = await sizeOfUrl(url);
    set({ media: [{ src: url, alt: row?.title || "", ...size }, ...rest] });
  }
  async function save(publish: boolean) {
    if (!row) return;
    const fallback =
      row.title || String(row.caption || "").split(/\s+/).slice(0, 6).join(" ") ||
      `${kind}-${String(row.published_at).slice(0, 10)}`;
    const slug = slugify(row.slug || fallback);
    if (!slug) return setNote("The address needs at least one letter or number.");
    if (kind !== "life" && !String(row.title || "").trim())
      return setNote("Add a title before saving.");
    if (kind === "life" && !String(row.caption || "").trim() && !row.media?.length)
      return setNote("Add a photo, a video or a description before saving.");
    const details = Object.fromEntries(
      Object.entries(row.details || {}).filter(([, v]) => typeof v === "string" && v.trim()),
    );
    const payload = {
      kind,
      slug,
      title: String(row.title || "").trim(),
      caption: String(row.caption || "").trim(),
      body: kind === "life" ? row.body || "" : isEmptyBody(row.body) ? "" : row.body,
      media: (row.media || []).map((m: Row) => ({ ...m, alt: String(m.alt || "").trim() })),
      tags: tagList(row.tags),
      details,
      pinned: !!row.pinned,
      sort: row.sort ?? 0,
      published: publish,
      published_at: row.published_at || now(),
      updated_at: now(),
    };
    setBusy(true);
    const { data, error } =
      id === "new"
        ? await db.from("posts").insert(payload).select().single()
        : await db.from("posts").update(payload).eq("id", id).select().single();
    setBusy(false);
    if (error)
      return setNote(
        error.code === "23505"
          ? "Another post already uses this address. Change the address and save again."
          : problem(error),
      );
    forget();
    setStash(null);
    setRow(data);
    setSaved(data);
    const missing = (data.media || []).some((m: Row) => !m.alt);
    setNote(
      (!data.published
        ? "Saved as a draft."
        : isScheduled(data)
          ? `Scheduled. It goes live ${whenLabel(data.published_at)}.`
          : "Published. It’s live in the feed.") +
        (missing && data.published ? " Some pictures have no description yet." : ""),
    );
    if (id === "new") go(`posts/${data.id}`);
  }
  async function remove() {
    const { error } = await db.from("posts").delete().eq("id", id);
    if (error) setNote(problem(error));
    else {
      forget();
      go("posts");
    }
  }
  const preview = toPost({ ...row, published_at: row.published_at || now() });
  const path = row.details?.link || `/p/${row.slug || slugify(row.title)}/`;
  const live = !!saved?.published && !isScheduled(saved);
  const future = new Date(row.published_at) > new Date();
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(href(path), location.origin).href);
      setNote("Link copied.");
    } catch {
      setNote(`Copy this link: ${new URL(href(path), location.origin).href}`);
    }
  }
  return (
    <>
      <a className="back" href="#/posts">
        All posts
      </a>
      <h1 className="sr-only">{id === "new" ? "New post" : "Edit post"}</h1>
      {stash ? (
        <div className="stash" role="status">
          <span>
            Unsaved changes from {new Date(stash.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}{" "}
            were kept on this device.
          </span>
          <button
            type="button"
            className="chip"
            onClick={() => {
              dirty.current = true;
              setRow(stash.row);
              setStash(null);
            }}
          >
            Restore
          </button>
          <button
            type="button"
            className="chip"
            onClick={() => {
              forget();
              setStash(null);
            }}
          >
            Discard
          </button>
        </div>
      ) : null}
      <div className="kind-picker cats" role="group" aria-label="Kind of post">
        {(Object.keys(kindNames) as KindId[]).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => pickKind(k)}>
            {kindNames[k]}
          </button>
        ))}
      </div>
      <p className="kind-hint muted">
        {kind === "work"
          ? "A project with a case study. Opens on its own page."
          : kind === "journal"
            ? "Writing, shown title first."
            : "Photos and video, posted like Instagram. Several swipe as a carousel."}
      </p>
      {kind === "life" ? (
        <section className="admin-section">
          <h2 className="label">Photos and video</h2>
          <MediaPicker items={row.media || []} onChange={(m) => set({ media: m })} />
        </section>
      ) : (
        <>
          <textarea
            className="statement title-input"
            rows={1}
            value={row.title}
            placeholder="Title"
            aria-label="Title"
            onChange={(e) => set({ title: e.target.value })}
          />
          <section className="admin-section">
            <h2 className="label">Cover</h2>
            <ImageSlot
              className="cover"
              label="cover"
              value={cover}
              onChange={setCover}
            />
          </section>
        </>
      )}
      <textarea
        className="statement title-input lead-input"
        rows={2}
        value={row.caption}
        placeholder={kind === "life" ? "Write a description" : "Description, shown on the card"}
        aria-label="Description"
        onChange={(e) => set({ caption: e.target.value })}
      />
      <section className="admin-section">
        <h2 className="label">Hashtags</h2>
        <TagInput value={row.tags || []} onChange={(tags) => set({ tags })} known={known} />
      </section>
      {kind === "work" ? (
        <section className="admin-section">
          <h2 className="label">Project details</h2>
          <div className="facts">
            <Field label="Role">{detail("role")}</Field>
            <Field label="Status">{detail("status", "Live, In progress, Concept")}</Field>
            <Field label="Link">{detail("liveUrl", "https://")}</Field>
            <Field label="Source code" hint="Optional">
              {detail("sourceUrl", "https://")}
            </Field>
          </div>
        </section>
      ) : null}
      {kind !== "life" ? (
        <section className="admin-section">
          <h2 className="label">{kind === "work" ? "Case study" : "Entry"}</h2>
          <RichText
            value={row.body}
            onChange={(body) => set({ body })}
            placeholder={
              kind === "work"
                ? "Tell the story: the problem, the decisions, what changed. Drop in images or video anywhere."
                : "Write the entry. Drop in images or video anywhere."
            }
          />
        </section>
      ) : null}
      <section className="admin-section">
        <h2 className="label">When</h2>
        <div className="when">
          <button
            type="button"
            className="chip"
            aria-pressed={!future}
            onClick={() => set({ published_at: now() })}
          >
            Now
          </button>
          <button type="button" className="chip" onClick={() => set({ published_at: tomorrowNine() })}>
            Tomorrow 9 am
          </button>
          <input
            type="datetime-local"
            aria-label="Date and time"
            value={toLocal(row.published_at)}
            onChange={(e) => set({ published_at: fromLocal(e.target.value) })}
          />
        </div>
        <p className="muted when-note">
          {future
            ? `Goes live ${whenLabel(row.published_at)}.`
            : "Goes live as soon as you publish. Pick a later time to schedule it."}
        </p>
        <details className="more-settings">
          <summary>More settings</summary>
          <div className="facts">
            <Field label="Pinned" hint="Pinned posts stay at the top of the feed">
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!row.pinned}
                  onChange={(e) => set({ pinned: e.target.checked })}
                />
                Pin to the top
              </label>
            </Field>
            <Field label="Address" hint={`/p/${slugify(row.slug || row.title || row.caption.split(/\s+/).slice(0, 6).join(" ")) || "…"}/`}>
              <input
                value={row.slug}
                placeholder={slugify(row.title)}
                onChange={(e) => set({ slug: e.target.value })}
              />
            </Field>
            <Field label="Opens" hint="Leave empty to open the post. Or point it at a page, like /studio/aspect-ratio/">
              {detail("link", "/p/…/")}
            </Field>
          </div>
        </details>
      </section>
      <section className="admin-section">
        <h2 className="label">Preview</h2>
        <div className="cats preview-size" role="group" aria-label="Preview width">
          <button type="button" aria-pressed={!wide} onClick={() => setWide(false)}>
            Phone
          </button>
          <button type="button" aria-pressed={wide} onClick={() => setWide(true)}>
            Wide
          </button>
        </div>
        {/* inert: the preview looks like the feed but can't navigate away from the editor */}
        <div className={`composer-preview${wide ? " preview-wide" : ""}`} inert>
          <PostCard post={preview} />
        </div>
      </section>
      <div className="savebar">
        <button type="button" className="button" onClick={() => save(true)} disabled={busy}>
          {busy ? "Saving" : saved?.published ? (future ? "Schedule" : "Update") : future ? "Schedule" : "Publish"}
        </button>
        <button type="button" className="text-button" onClick={() => save(false)} disabled={busy}>
          {saved?.published ? "Unpublish" : "Save draft"}
        </button>
        <span className="savebar-note" role="status">
          {note}
        </span>
        {live ? (
          <>
            <a className="text-button" href={href(path)} target="_blank" rel="noopener noreferrer">
              View page
            </a>
            <button type="button" className="text-button" onClick={copyLink}>
              Copy link
            </button>
          </>
        ) : null}
        {id === "new" ? null : <DeleteButton onConfirm={remove} />}
      </div>
    </>
  );
}

/* About: laid out like the About page -------------------------------- */
function AboutEditor() {
  const [row, setRow] = useState<Row | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    db.from("site_content")
      .select("value")
      .eq("key", "about")
      .maybeSingle()
      .then(({ data }) => setRow({ ...initial.about, ...(data?.value || {}) }));
  }, []);
  if (!row) return <p className="muted">Loading</p>;
  const set = (patch: Row) => setRow((current) => ({ ...current, ...patch }));
  async function save() {
    if (!row) return;
    setBusy(true);
    const value = {
      ...row,
      disciplines: (row.disciplines || []).map((d: string) => d.trim()).filter(Boolean),
      expertise: (row.expertise || [])
        .map((e: Row) => ({ title: String(e.title || "").trim(), text: String(e.text || "").trim() }))
        .filter((e: Row) => e.title),
      approach: (row.approach || []).map((a: string) => a.trim()).filter(Boolean),
    };
    const { error } = await db
      .from("site_content")
      .upsert({ key: "about", value, updated_at: new Date().toISOString() });
    setBusy(false);
    setNote(error ? problem(error) : "Saved and live on the site.");
  }
  return (
    <>
      <h1 className="sr-only">Edit the profile</h1>
      <textarea
        className="statement title-input"
        rows={3}
        value={row.statement}
        placeholder="One sentence about how you work"
        aria-label="Opening statement"
        onChange={(e) => set({ statement: e.target.value })}
      />
      <section className="admin-section about-grid">
        <ImageSlot
          className="portrait-slot"
          label="portrait"
          value={row.portrait}
          onChange={(portrait) => set({ portrait })}
        />
        <RichText
          value={row.html}
          onChange={(html) => set({ html })}
          placeholder="Who you are, what you care about, what you’re doing now."
        />
      </section>
      <section className="admin-section">
        <h2 className="label">Expertise</h2>
        <div className="expertise-editor">
          {(row.expertise || []).map((e: Row, i: number) => {
            const change = (patch: Row) =>
              set({ expertise: row.expertise.map((x: Row, j: number) => (j === i ? { ...x, ...patch } : x)) });
            return (
              <div key={i} className="expertise-item">
                <input
                  value={e.title}
                  placeholder="Area, like Product Design"
                  aria-label={`Area ${i + 1}`}
                  onChange={(ev) => change({ title: ev.target.value })}
                />
                <textarea
                  className="plain-area"
                  rows={4}
                  value={e.text}
                  placeholder="What you do in this area"
                  aria-label={`Description of area ${i + 1}`}
                  onChange={(ev) => change({ text: ev.target.value })}
                />
                <button
                  type="button"
                  className="text-button"
                  onClick={() => set({ expertise: row.expertise.filter((_: Row, j: number) => j !== i) })}
                >
                  Remove
                </button>
              </div>
            );
          })}
          <button
            type="button"
            className="chip"
            onClick={() => set({ expertise: [...(row.expertise || []), { title: "", text: "" }] })}
          >
            Add an area
          </button>
        </div>
      </section>
      <section className="admin-section">
        <h2 className="label">Approach</h2>
        <div className="expertise-editor">
          {(row.approach || []).map((text: string, i: number) => (
            <div key={i} className="expertise-item">
              <textarea
                className="plain-area"
                rows={4}
                value={text}
                placeholder="What happens in this step"
                aria-label={`Step ${i + 1}`}
                onChange={(ev) =>
                  set({ approach: row.approach.map((x: string, j: number) => (j === i ? ev.target.value : x)) })
                }
              />
              <button
                type="button"
                className="text-button"
                onClick={() => set({ approach: row.approach.filter((_: string, j: number) => j !== i) })}
              >
                Remove step {i + 1}
              </button>
            </div>
          ))}
          <button
            type="button"
            className="chip"
            onClick={() => set({ approach: [...(row.approach || []), ""] })}
          >
            Add a step
          </button>
        </div>
      </section>
      <SaveBar note={note} busy={busy} onSave={save} viewPath="/profile/" />
    </>
  );
}

/* Aspect ratio: the experiment's words. Its card in the feed is a post. */
function PlaygroundEditor() {
  const base = initial.playground;
  const [row, setRow] = useState<typeof base | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    db.from("site_content")
      .select("value")
      .eq("key", "playground")
      .maybeSingle()
      .then(({ data }) => setRow(mergePlayground(base, data?.value)));
  }, [base]);
  if (!row) return <p className="muted">Loading</p>;
  const setAspect = (patch: Partial<typeof base.aspect>) =>
    setRow({ ...row, aspect: { ...row.aspect, ...patch } });
  const setRatio = (value: number, patch: Partial<(typeof base.aspect.ratios)[number]>) =>
    setAspect({
      ratios: row.aspect.ratios.map((r) => (r.value === value ? { ...r, ...patch } : r)),
    });
  async function save() {
    if (!row) return;
    setBusy(true);
    const { error } = await db
      .from("site_content")
      .upsert({ key: "playground", value: row, updated_at: new Date().toISOString() });
    setBusy(false);
    setNote(error ? problem(error) : "Saved and live on the site.");
  }
  async function reset() {
    if (!confirm("Go back to the original Aspect ratio text?")) return;
    setBusy(true);
    const { error } = await db.from("site_content").delete().eq("key", "playground");
    setBusy(false);
    if (error) setNote(problem(error));
    else {
      setRow(base);
      setNote("Back to the original text.");
    }
  }
  return (
    <>
      <h1 className="sr-only">Edit the Aspect ratio experiment</h1>
      <section className="admin-section">
        <h2 className="label">Aspect ratio</h2>
        <div className="facts">
          <Field label="Name" hint="The experiment’s page title">
            <input
              value={row.aspect.cardTitle}
              onChange={(e) => setAspect({ cardTitle: e.target.value })}
            />
          </Field>
          <Field label="Search summary">
            <input
              value={row.aspect.description}
              onChange={(e) => setAspect({ description: e.target.value })}
            />
          </Field>
        </div>
        <textarea
          className="statement title-input lead-input"
          rows={2}
          value={row.aspect.lead}
          aria-label="Opening lines. A new line starts a new row."
          onChange={(e) => setAspect({ lead: e.target.value })}
        />
      </section>
      <section className="admin-section">
        <h2 className="label">Guide to each ratio</h2>
        {row.aspect.ratios.map((r) => (
          <div className="facts" key={r.value}>
            <h3 className="statement">
              {r.value.toFixed(2)}:1
            </h3>
            <Field label="Name">
              <input value={r.name} onChange={(e) => setRatio(r.value, { name: e.target.value })} />
            </Field>
            <Field label="Also called" hint="For example 4:3. Can be empty.">
              <input value={r.note ?? ""} onChange={(e) => setRatio(r.value, { note: e.target.value })} />
            </Field>
            <Field label="In the movies">
              <input value={r.film} onChange={(e) => setRatio(r.value, { film: e.target.value })} />
            </Field>
            <Field label="Fun fact">
              <textarea
                className="plain-area"
                rows={3}
                value={r.fact}
                onChange={(e) => setRatio(r.value, { fact: e.target.value })}
              />
            </Field>
            <Field label="Essay" hint="Leave a blank line between paragraphs">
              <textarea
                className="plain-area"
                rows={8}
                value={r.essay.join("\n\n")}
                onChange={(e) =>
                  setRatio(r.value, { essay: e.target.value.split(/\n\s*\n/) })
                }
              />
            </Field>
          </div>
        ))}
      </section>
      <section className="admin-section">
        <h2 className="label">Notes</h2>
        <RichText
          value={row.aspect.notes}
          onChange={(notes) => setAspect({ notes })}
          placeholder="What this experiment is about."
        />
      </section>
      <SaveBar note={note} busy={busy} onSave={save} viewPath="/studio/aspect-ratio/" />
      <button type="button" className="button" onClick={reset} disabled={busy}>
        Reset to original text
      </button>
    </>
  );
}

/* Inbox --------------------------------------------------------------- */
const when = (stamp: string) =>
  new Date(stamp).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
function Inbox({ onCount }: { onCount: (n: number) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpen] = useState("");
  const load = useCallback(() => {
    db.from("messages")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500)
      .then(({ data }) => {
        setRows(data || []);
        onCount((data || []).filter((m) => !m.read).length);
      });
  }, [onCount]);
  useEffect(load, [load]);
  async function mark(id: string, read: boolean) {
    await db.from("messages").update({ read }).eq("id", id);
    load();
  }
  return (
    <>
      <div className="admin-head">
        <h1 className="statement">Inbox</h1>
        <p className="statement">Messages sent from the contact page.</p>
      </div>
      {rows && !rows.length ? (
        <p className="muted">
          No messages yet. They’ll appear here when someone writes to you.
        </p>
      ) : null}
      <ul className="inbox">
        {(rows || []).map((m) => (
          <li key={m.id} className={m.read ? undefined : "unread"}>
            <button
              type="button"
              className="line"
              aria-expanded={open === m.id}
              onClick={() => {
                setOpen(open === m.id ? "" : m.id);
                if (!m.read) mark(m.id, true);
              }}
            >
              <span className="line-title">{m.name}</span>
              <span className="line-note">{m.message}</span>
              <span className="line-end">{when(m.created_at)}</span>
            </button>
            {open === m.id ? (
              <div className="message">
                <p className="message-body">{m.message}</p>
                <div className="message-end">
                  <a
                    className="button"
                    href={`mailto:${m.email}?subject=${encodeURIComponent("Re: your message")}`}
                  >
                    Reply to {m.email}
                  </a>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      mark(m.id, false);
                      setOpen("");
                    }}
                  >
                    Mark unread
                  </button>
                  <DeleteButton
                    onConfirm={async () => {
                      await db.from("messages").delete().eq("id", m.id);
                      load();
                    }}
                  />
                </div>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

/* Insights ------------------------------------------------------------ */
const shortDay = (value: string) =>
  new Date(value + "T12:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
function Ranked({ rows, name }: { rows: Row[]; name: (row: Row) => string }) {
  const top = Math.max(1, ...rows.map((r) => r.views));
  return (
    <ul className="ranked">
      {rows.map((r) => (
        <li key={name(r)} style={{ "--share": `${(r.views / top) * 100}%` } as CSSProperties}>
          <span>{name(r)}</span>
          <span>{Number(r.views).toLocaleString()}</span>
        </li>
      ))}
    </ul>
  );
}
function Insights() {
  const [days, setDays] = useState(30);
  const [result, setResult] = useState<{ days: number; data: Row } | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    db.rpc("insights", { days }).then(({ data }) => {
      if (active)
        setResult({
          days,
          // Whatever comes back, every list is a list.
          data: {
            views: Number(data?.views) || 0,
            visitors: Number(data?.visitors) || 0,
            daily: Array.isArray(data?.daily) ? data.daily : [],
            pages: Array.isArray(data?.pages) ? data.pages : [],
            referrers: Array.isArray(data?.referrers) ? data.referrers : [],
          },
        });
    });
    return () => {
      active = false;
    };
  }, [days]);
  const [liked, setLiked] = useState<Row[]>([]);
  useEffect(() => {
    db.from("posts")
      .select("slug,title,caption,likes,details")
      .then(({ data }) => {
        const map: Record<string, string> = {
          "/": "Feed",
          "/contact/": "DM",
          "/profile/": "Profile",
          "/privacy/": "Privacy",
          "/terms/": "Terms",
          "/studio/aspect-ratio/": "Aspect ratio",
        };
        for (const p of data || []) map[p.details?.link || `/p/${p.slug}/`] = rowTitle(p);
        setTitles(map);
        setLiked(
          (data || [])
            .filter((p) => p.likes > 0)
            .sort((a, b) => b.likes - a.likes)
            .slice(0, 10)
            .map((p) => ({ path: p.details?.link || `/p/${p.slug}/`, views: p.likes })),
        );
      });
  }, []);
  const data = result?.days === days ? result.data : null;
  const peak = Math.max(1, ...(data?.daily || []).map((d: Row) => d.views));
  const reads = (data?.pages || []).filter((p: Row) => /^\/p\/.+/.test(p.path));
  const name = (r: Row) => titles[r.path] || r.path;
  return (
    <>
      <div className="admin-head">
        <h1 className="statement">Insights</h1>
        <p className="statement">What’s being read, counted without cookies.</p>
        <div className="cats" role="group" aria-label="Period">
          {[7, 30, 90].map((n) => (
            <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>
              Last {n} days
            </button>
          ))}
        </div>
      </div>
      {!data ? (
        <p className="muted">Loading</p>
      ) : (
        <>
          <dl className="totals">
            <div>
              <dt>Page views</dt>
              <dd>{Number(data.views).toLocaleString()}</dd>
            </div>
            <div>
              <dt>Visits</dt>
              <dd>{Number(data.visitors).toLocaleString()}</dd>
            </div>
          </dl>
          <section className="admin-section">
            <h2 className="label">Views per day</h2>
            {data.views && data.daily.length ? (
              <>
                <div
                  className="bars"
                  role="img"
                  aria-label={`Views per day over the last ${days} days. The busiest day had ${peak} views.`}
                >
                  {data.daily.map((d: Row) => (
                    <span
                      key={d.day}
                      title={`${shortDay(d.day)}: ${d.views} views, ${d.visitors} visits`}
                      style={{ height: `${d.views ? Math.max(3, (d.views / peak) * 100) : 0.5}%` }}
                    />
                  ))}
                </div>
                <div className="bars-axis">
                  <span>{shortDay(data.daily[0].day)}</span>
                  <span>Busiest day: {peak}</span>
                  <span>{shortDay(data.daily[data.daily.length - 1].day)}</span>
                </div>
              </>
            ) : (
              <p className="muted">
                No views in this period yet. Counting starts once the site is live.
              </p>
            )}
          </section>
          {data.pages.length ? (
            <section className="admin-section">
              <h2 className="label">Pages</h2>
              <Ranked rows={data.pages.slice(0, 12)} name={name} />
            </section>
          ) : null}
          {reads.length ? (
            <section className="admin-section">
              <h2 className="label">Most viewed posts</h2>
              <Ranked rows={reads} name={name} />
            </section>
          ) : null}
          {liked.length ? (
            <section className="admin-section">
              <h2 className="label">Most liked</h2>
              <Ranked rows={liked} name={name} />
            </section>
          ) : null}
          {data.referrers.length ? (
            <section className="admin-section">
              <h2 className="label">Where visitors came from</h2>
              <Ranked rows={data.referrers} name={(r) => r.referrer} />
            </section>
          ) : null}
        </>
      )}
    </>
  );
}

/* First run: copy the content the site was built with into the database */
function ImportContent({ onDone }: { onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      const steps: [string, Row[], string][] = [["posts", initial.posts.map(fromPost), "slug"]];
      for (const [table, rows, key] of steps)
        for (let i = 0; i < rows.length; i += 200) {
          setNote(`Importing ${table}`);
          const { error } = await db
            .from(table)
            .upsert(rows.slice(i, i + 200), { onConflict: key });
          if (error) throw error;
        }
      const { error } = await db.from("site_content").upsert([
        { key: "about", value: initial.about },
        { key: "seeded", value: true },
      ]);
      if (error) throw error;
      onDone();
    } catch (error) {
      setNote(problem(error));
    }
    setBusy(false);
  }
  return (
    <div className="banner">
      <p>
        Your current content isn’t in the database yet. Import the{" "}
        {initial.posts.length} posts the site was built with so you can edit them
        here. Until you do, the site keeps showing the content it was built with.
      </p>
      <button type="button" className="button" onClick={run} disabled={busy}>
        {busy ? note || "Importing" : "Import content"}
      </button>
      {!busy && note ? <p role="alert">{note}</p> : null}
    </div>
  );
}

/* The admin ----------------------------------------------------------- */
export default function Admin() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovering, setRecovering] = useState(false);
  const [access, setAccess] = useState<{ user: string; allowed: boolean } | null>(null);
  const [seeded, setSeeded] = useState<boolean | null>(null);
  const [unread, setUnread] = useState(0);
  const [view = "inbox", id] = useHash();

  useEffect(() => {
    document.title = `Admin | ${site.name}`;
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((event, next) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const user = session?.user.id;
  useEffect(() => {
    if (!user) return;
    db.rpc("is_admin").then(({ data }) => setAccess({ user, allowed: !!data }));
  }, [user]);
  const allowed = access && access.user === user ? access.allowed : null;
  useEffect(() => {
    if (!allowed) return;
    db.from("site_content")
      .select("key")
      .eq("key", "seeded")
      .maybeSingle()
      .then(({ data }) => setSeeded(!!data));
    db.from("messages")
      .select("id", { count: "exact", head: true })
      .eq("read", false)
      .then(({ count }) => setUnread(count || 0));
  }, [allowed]);

  if (session === undefined)
    return (
      <Shell>
        <p className="muted">Loading</p>
      </Shell>
    );
  if (!session || recovering) return <SignIn recovering={recovering && !!session} />;
  if (allowed === null)
    return (
      <Shell>
        <p className="muted">Checking access</p>
      </Shell>
    );
  if (!allowed)
    return (
      <Shell>
        <div className="admin-head">
          <h1 className="statement">This account can’t manage the site.</h1>
          <p className="statement">
            You’re signed in as {session.user.email}, which isn’t this site’s admin address.
          </p>
          <button type="button" className="button" onClick={() => db.auth.signOut()}>
            Sign out
          </button>
        </div>
      </Shell>
    );

  let page: ReactNode;
  if (view === "insights") page = <Insights />;
  else if (view === "posts") page = id ? <PostEditor key={id} id={id} /> : <PostList />;
  else if (view === "playground") page = <PlaygroundEditor />;
  else if (view === "about") page = <AboutEditor />;
  else page = <Inbox onCount={setUnread} />;

  return (
    <Shell
      rail={
        <nav className="admin-nav" aria-label="Admin">
          {views.map((v) => (
            <a key={v.id} href={`#/${v.id}`} aria-current={view === v.id ? "page" : undefined}>
              {v.label}
              {v.id === "inbox" && unread ? <span>{unread}</span> : null}
            </a>
          ))}
          <hr />
          <a href={href("/")} target="_blank" rel="noopener noreferrer">
            View site
          </a>
          <button type="button" onClick={() => db.auth.signOut()}>
            Sign out
          </button>
        </nav>
      }
    >
      {seeded === false ? <ImportContent onDone={() => setSeeded(true)} /> : null}
      <Guard key={view + (id || "")}>{page}</Guard>
    </Shell>
  );
}
