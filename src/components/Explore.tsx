import { useEffect, useState } from "react";
import type { Post } from "@/types";
import { href, useContent, postHref, postTitle, kindLabel, shortDate } from "@/lib/site";
import { allTags } from "../content-model.mjs";
import { Tile, kindIcon } from "./Feed";
import { Icon, Search01Icon, Cancel01Icon } from "./Icon";

const plain = (html: string) => html.replace(/<[^>]+>/g, " ");
const haystack = (p: Post) =>
  [p.title, p.caption, p.kind, p.details.subtitle, ...p.tags.map((t) => "#" + t), plain(p.html)]
    .join(" ")
    .toLowerCase();

export function Explore() {
  const { posts } = useContent();
  const [query, setQuery] = useState("");
  useEffect(() => {
    const q = new URLSearchParams(location.search).get("q");
    if (q) setQuery(q);
  }, []);
  function change(value: string) {
    setQuery(value);
    const url = new URL(location.href);
    if (value) url.searchParams.set("q", value);
    else url.searchParams.delete("q");
    history.replaceState(history.state, "", url);
  }
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results = words.length
    ? posts.filter((p) => {
        const text = haystack(p);
        return words.every((w) => text.includes(w));
      })
    : [];
  const tags = allTags(posts);
  return (
    <div className="explore">
      <h1 className="large-title">Explore</h1>
      <form className="search glass" role="search" onSubmit={(e) => e.preventDefault()}>
        <Icon icon={Search01Icon} size={20} />
        <label className="sr-only" htmlFor="search-input">
          Search posts
        </label>
        <input
          id="search-input"
          type="search"
          placeholder="Search posts and hashtags"
          autoComplete="off"
          value={query}
          onChange={(e) => change(e.target.value)}
        />
        {query ? (
          <button type="button" aria-label="Clear search" onClick={() => change("")}>
            <Icon icon={Cancel01Icon} size={18} />
          </button>
        ) : null}
      </form>
      {words.length ? (
        <section aria-live="polite" aria-label="Results">
          <p className="results-count">
            {results.length} {results.length === 1 ? "post" : "posts"}
          </p>
          <ul className="results">
            {results.map((p) => (
              <li key={p.slug}>
                <a href={postHref(p)}>
                  <span className="result-icon">
                    <Icon icon={kindIcon[p.kind]} size={18} />
                  </span>
                  <span>
                    <strong>{postTitle(p)}</strong>
                    <small>
                      {kindLabel[p.kind]}, {shortDate(p.date)}
                    </small>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <>
          {tags.length ? (
            <section aria-labelledby="tags-heading">
              <h2 id="tags-heading" className="group-title">
                Hashtags
              </h2>
              <ul className="tag-cloud">
                {tags.map(({ tag, count }) => (
                  <li key={tag}>
                    <a className="tag-chip glass" href={href(`/?tag=${tag}`)}>
                      #{tag}
                      <span>{count}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section aria-labelledby="all-heading">
            <h2 id="all-heading" className="group-title">
              Everything
            </h2>
            <div className="grid">
              {posts.map((p) => (
                <Tile key={p.slug} post={p} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
