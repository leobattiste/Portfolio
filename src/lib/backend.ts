import { backend } from "./site";

// Small write-only calls from the public site. Reading happens in content-model.
function send(path: string, body: Record<string, unknown>, prefer = "return=minimal") {
  return fetch(`${backend.url}/rest/v1/${path}`, {
    method: "POST",
    keepalive: true,
    headers: {
      apikey: backend.key,
      Authorization: `Bearer ${backend.key}`,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: JSON.stringify(body),
  });
}

export async function sendMessage(message: {
  name: string;
  email: string;
  message: string;
  /** Set when it's feedback on a post: the post's slug. */
  post?: string;
}) {
  const response = await send("messages", message);
  if (!response.ok) throw new Error(String(response.status));
}

/* Adds or takes back one like. Returns the new count. */
export async function like(slug: string, liked: boolean) {
  const response = await send("rpc/like_post", { post_slug: slug, liked }, "");
  if (!response.ok) throw new Error(String(response.status));
  const count = await response.json();
  if (typeof count !== "number") throw new Error("Post not found");
  return count;
}

/* Counts one page view. No cookie and nothing kept after the tab closes:
   the id lives in sessionStorage so one visit isn't counted as several people. */
export function recordView(path: string) {
  try {
    if (navigator.doNotTrack === "1") return;
    let visitor = sessionStorage.getItem("leo-visit");
    if (!visitor) {
      visitor = crypto.randomUUID();
      sessionStorage.setItem("leo-visit", visitor);
    }
    let referrer = "";
    try {
      const from = new URL(document.referrer);
      if (from.host !== location.host) referrer = from.hostname.replace(/^www\./, "");
    } catch {}
    send("page_views", { path, referrer, visitor }).catch(() => {});
  } catch {}
}
