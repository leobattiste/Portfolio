import { useEffect, useState, type ComponentType } from "react";
import { ContentProvider, useContent, getPage, site, href } from "@/lib/site";
import { Layout } from "@/components/Layout";
import { Feed } from "@/components/Feed";
import { PostPage } from "@/components/PostPage";
import { PostOverlay } from "@/components/PostOverlay";
import { Messages } from "@/components/Messages";
import { Profile } from "@/components/Profile";
import { Privacy, Terms } from "@/components/Legal";
import { Settings } from "@/components/Settings";
import { CoversApp } from "@/covers/CoversApp";

function NotFound() {
  return (
    <div className="not-found">
      <h1 className="large-title">This page doesn’t exist.</h1>
      <p>It may have moved when the site became a feed.</p>
      <a className="pill" href={href("/")}>
        Go to the feed
      </a>
    </div>
  );
}

function Site({ path }: { path: string }) {
  const content = useContent();
  const post = content.posts.find((p) => path === `/p/${p.slug}/`);
  // A post published after the last build is found once live content loads.
  useEffect(() => {
    if (content.settled) document.title = getPage(path, content).title;
  }, [path, content]);
  let page;
  if (path === "/")
    page = (
      <>
        <Feed />
        <PostOverlay />
      </>
    );
  else if (path === "/contact/") page = <Messages />;
  else if (path === "/profile/") page = <Profile />;
  else if (path === "/settings/") page = <Settings />;
  else if (path === "/privacy/") page = <Privacy />;
  else if (path === "/terms/") page = <Terms />;
  else if (post) page = <PostPage post={post} />;
  else
    page = (
      <div className={content.settled ? undefined : "pending"}>
        <NotFound />
      </div>
    );
  return <Layout path={path}>{page}</Layout>;
}

/* The admin is a separate bundle, loaded only on /admin/. */
function Admin() {
  const [Loaded, setLoaded] = useState<ComponentType | null>(null);
  useEffect(() => {
    import("./admin/Admin").then((module) => setLoaded(() => module.default));
  }, []);
  if (Loaded) return <Loaded />;
  return (
    <div className="page">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="site-header row">
        <a className="site-name" href={href("/")}>
          {site.name}
        </a>
      </header>
      <main id="main" className="row intro">
        <div className="rail-empty" />
        <h1 className="statement">Admin</h1>
      </main>
    </div>
  );
}

export function App({ path }: { path: string }) {
  if (path === "/admin/") return <Admin />;
  // A full-screen app of its own: no tab bar, its own controls.
  if (path === "/the-art-of-album-covers/") return <CoversApp />;
  // A full-screen app of its own: no tab bar, its own controls.
  return (
    <ContentProvider>
      <Site path={path} />
    </ContentProvider>
  );
}
