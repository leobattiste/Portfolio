# Leo Battiste, product designer

A portfolio set up like a social app: a feed of work, journal entries and personal posts, a DM page that works as the contact form, and a profile. Built with React, TypeScript and Vite, with hand-written styles and Hugeicons. Every public page is rendered to static HTML and hydrated with React.

## Develop

Node.js 22 and pnpm 11.25.0:

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm dev
```

The initial build prepares structured content for the development server. After content changes, rebuild to refresh that content. CSS and React component changes update through Vite while developing.

## Build and test

```sh
pnpm run check
python3 scripts/check-built.py
```

The output is `dist/`: the feed (`/`), DM (`/dm/`), Profile (`/profile/`), one page per post (`/p/<slug>/`), the Aspect ratio experiment, metadata, sitemap and 404 page. Vercel installs with pnpm, serves `dist`, and redirects the old `/studio/`, `/search/`, `/work/`, `/journal/`, `/about/`, `/contact/` and `/playground/` addresses (see `vercel.json`).

## Content and source

- Posts live in the Supabase `posts` table and are written in the admin (`/admin/#/posts`). Each has a kind (work, journal or life), pictures or video, hashtags, an optional long body, and can be pinned or scheduled.
- `content/site.json`, `content/projects/*.json` and `content/journal/*.md`: the starting content, used when the database can't be reached. Projects and entries become posts at build time.
- `src/content-model.mjs`: the post shape shared by the build, the site and the admin, plus sorting and hashtag filtering.
- `src/components/Layout.tsx`: the shell. Top bar, the glass tab bar, the refraction filter and the toast.
- `src/components/Feed.tsx`: post cards, the picture carousel, likes, sharing, the All / Work / Journal filter and grid tiles.
- `src/components/PostPage.tsx`, `Explore.tsx`, `Messages.tsx` (DM), `Profile.tsx`: the other pages.
- `src/components/Experiments.tsx`: the Aspect ratio experiment at `/studio/aspect-ratio/`. Its springs come from `src/lib/spring.ts`.
- `src/styles.css`: tokens, type, prose and forms. `src/components/social.css`: the glass shell and the feed.
- `src/lib`: content loading, likes and sharing, and the small write calls to Supabase.
- `src/admin`: the admin at `/admin/` (posts, inbox, insights, profile, Aspect ratio text).
- `scripts/build.mjs`: validation, React prerendering, sitemap, and static output.

See [Admin guide](docs/ADMIN.md), [Design system](docs/DESIGN-SYSTEM.md), [Content guide](docs/CONTENT.md), and [Hosting guide](docs/LAUNCH.md).

Appearance and the posts a visitor liked stay in their browser. Content, like counts, messages and cookieless page-view counts are stored in Supabase. There are no advertising scripts or third-party trackers.
