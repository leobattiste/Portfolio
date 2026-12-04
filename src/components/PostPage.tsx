import type { Post } from "@/types";
import { useContent, host, postTitle } from "@/lib/site";
import { useLike } from "@/lib/social";
import { isMediaKind } from "../content-model.mjs";
import { PostHead, Media, Actions, Tags, PostCard } from "./Feed";
import { Icon, Link01Icon, Github01Icon } from "./Icon";
import { BackButton } from "./Layout";

const external = { target: "_blank", rel: "noopener noreferrer" };

/* Posts that share the most hashtags come first, then the newest. */
const moreHeading = {
  journal: "Read from the journal",
  work: "Explore other case studies",
  photo: "More images",
  video: "More videos",
  life: "Discover others",
} as const;

function related(post: Post, posts: Post[]) {
  return posts
    .filter(
      (p) =>
        p.slug !== post.slug &&
        !p.pinned &&
        (post.kind === "life" || p.kind === post.kind),
    )
    .map((p) => ({ p, shared: p.tags.filter((t) => post.tags.includes(t)).length }))
    .sort((a, b) => b.shared - a.shared || b.p.date.localeCompare(a.p.date))
    .slice(0, 3)
    .map(({ p }) => p);
}

export function PostPage({ post }: { post: Post }) {
  const { posts } = useContent();
  const { like } = useLike(post);
  const d = post.details;
  const facts = [
    ["Role", d.role],
    ["Platform", d.platform],
    ["Status", d.status],
  ].filter(([, value]) => value);
  const life = isMediaKind(post.kind);
  const more = related(post, posts);
  return (
    <>
      <article className={`post-page post-${post.kind}`}>
        <BackButton fallback="/" />
        <PostHead post={post} />
        {/* The title always sits above the pictures. Images and videos keep
            their description below them, like the feed. */}
        <div className="post-page-heading">
          {post.title ? <h1>{post.title}</h1> : <h1 className="sr-only">{postTitle(post)}</h1>}
          {post.caption && !life ? <p className="post-lead">{post.caption}</p> : null}
        </div>
        <Media post={post} onDoubleTap={like} eager />
        {facts.length || d.liveUrl || d.sourceUrl ? (
          <section className="facts-card" aria-label="Project information">
            {facts.length ? (
              <dl>
                {facts.map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {d.liveUrl || d.sourceUrl ? (
              <div className="facts-links">
                {d.liveUrl ? (
                  <a className="pill" href={d.liveUrl} {...external}>
                    <Icon icon={Link01Icon} size={18} />
                    {host(d.liveUrl)}
                  </a>
                ) : null}
                {d.sourceUrl ? (
                  <a className="pill" href={d.sourceUrl} {...external}>
                    <Icon icon={Github01Icon} size={18} />
                    Source code
                  </a>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}
        {/* Like the feed card: hashtags, then the actions. Images and videos
            keep Instagram's order: actions, then the description. */}
        {life ? null : <Tags post={post} />}
        <Actions post={post} />
        {life && post.caption ? <p className="post-lead post-caption-below">{post.caption}</p> : null}
        {life ? <Tags post={post} /> : null}
        {post.html ? (
          <div className="prose post-body" dangerouslySetInnerHTML={{ __html: post.html }} />
        ) : null}
        {/* After a long read, the same actions again, so nobody scrolls back up. */}
        {post.html ? (
          <div className="post-actions-end">
            <Actions post={post} />
          </div>
        ) : null}
      </article>
      {more.length ? (
        <section className="related" aria-labelledby="more-heading">
          <h2 id="more-heading">{moreHeading[post.kind]}</h2>
          <div className="feed">
            {more.map((p) => (
              <PostCard key={p.slug} post={p} />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
