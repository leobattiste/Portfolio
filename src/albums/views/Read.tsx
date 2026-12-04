import { albums, collection, pad } from "../data";
import { Cover } from "../ui";

/* The whole piece as an article: intro, each cover with its credits and
   Leo's notes, and the closing thoughts. */
export function Read() {
  return (
    <article className="rd">
      <header className="rd-head">
        <h1>{collection.title}</h1>
        {collection.intro.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </header>
      {albums.map((a) => (
        <section key={a.slug} className="rd-album" id={`r-${a.slug}`} aria-labelledby={`rt-${a.slug}`}>
          <div className="rd-cover">
            <Cover album={a} size={500} />
          </div>
          <div className="rd-text">
            <p className="rd-no">{pad(a.n)}</p>
            <h2 id={`rt-${a.slug}`}>{a.title}</h2>
            <p className="rd-by">
              {a.artist} · {a.year}
            </p>
            <dl className="alb-credits">
              {a.credits.map((c) => (
                <div key={c.role + c.name}>
                  <dt>{c.role}</dt>
                  <dd>{c.name}</dd>
                </div>
              ))}
            </dl>
            {a.notes.map((p, i) => (
              <p key={i} className="alb-note">
                {p}
              </p>
            ))}
          </div>
        </section>
      ))}
      <footer className="rd-foot">
        <h2>Final thoughts</h2>
        {collection.outro.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </footer>
    </article>
  );
}
