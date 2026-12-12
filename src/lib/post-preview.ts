import { Parser } from "htmlparser2";
import type { Post } from "../types";

const blocks = new Set([
  "address", "article", "aside", "blockquote", "br", "dd", "div", "dl", "dt",
  "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3",
  "h4", "h5", "h6", "header", "hr", "li", "main", "nav", "ol", "p",
  "pre", "section", "table", "tbody", "td", "tfoot", "th", "thead", "tr", "ul",
]);
const hidden = new Set(["script", "style", "template", "noscript"]);

// Runs identically during prerendering and hydration, without browser-only DOM APIs.
export function postBodyText(html: string): string {
  const parts: string[] = [];
  let hiddenDepth = 0;
  const parser = new Parser({
    onopentag(name) {
      if (hiddenDepth || hidden.has(name)) hiddenDepth++;
      else if (blocks.has(name)) parts.push(" ");
    },
    ontext(value) {
      if (!hiddenDepth) parts.push(value);
    },
    onclosetag(name) {
      if (hiddenDepth) hiddenDepth--;
      else if (blocks.has(name)) parts.push(" ");
    },
  }, { decodeEntities: true });
  parser.end(html);
  return parts.join("").replace(/\s+/gu, " ").trim();
}

export function postPreview(post: Pick<Post, "caption" | "html">) {
  const description = post.caption.trim();
  if (description) return { text: description, excerpt: false };
  const text = postBodyText(post.html);
  return { text, excerpt: Boolean(text) };
}
