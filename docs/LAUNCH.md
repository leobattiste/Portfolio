# Launch and hosting

## Current outputs

- Live site: https://www.leobattiste.com (Vercel, project `portfolio`, deployed from `main`; leobattiste.com redirects to www)
- Source: https://github.com/leobattiste/Portfolio
- Optional GitHub Pages hosting, off unless `PAGES_ENABLED` is set (see below)

The GitHub Actions workflow always builds, tests, and uploads a preview artifact.

## Enable public GitHub Pages

In repository Settings → Pages, choose GitHub Actions as the build source. In Settings → Secrets and variables → Actions → Variables, add `PAGES_ENABLED` with value `true`. Run the Portfolio checks and publishing workflow, or push to main. No deployment tokens are needed: GitHub's scoped Actions token and OIDC handle it.

## Vercel

Import the repository with its root directory left at the repository root. The tracked `vercel.json` installs the locked pnpm dependencies, runs `pnpm run build`, and serves `dist/`. Node.js is pinned to `22.x` in `package.json`, matching GitHub Actions. The site does not generate a `public/` directory.

The site is a feed now. Vercel sends permanent redirects from the older addresses: `/studio/` and `/work/` open the feed filtered to work, `/playground/` and the removed Aspect ratio experiment (`/studio/aspect-ratio/`) open the feed, `/journal/` to journal posts, `/about/` to `/profile/`, `/dm/` to `/contact/`, and every project or entry address (`/studio/pheelm/`, `/work/pheelm/`, `/journal/…`) to its post at `/p/…/`. Static hosts serve their normal 404 page for old addresses.

With Vercel's Git integration, pushing to `main` builds a production deployment; other branches receive preview deployments. Set `SITE_ORIGIN` to the final HTTPS portfolio origin for canonical URLs, social metadata and the sitemap. Leave `BASE_PATH` unset for a Vercel root-domain deployment.

## Domain

www.leobattiste.com is connected in Vercel and is the site's `origin` in `content/site.json`, which sets canonical addresses, share images and the sitemap. `SITE_ORIGIN`, if set in Vercel, overrides it. Do not use Pheelm.com for the portfolio: it hosts the project itself.

## Before promoting the portfolio

- Review the published bio and Journal introduction.
- Expand Pheelm's process story with your own research, iterations, and results.

## Verification

`pnpm run check` builds the site from the files in `content/`, type-checks it, and runs the tests: the feed filter, likes, the contact flow, redirects, draft exclusion, metadata, unique headings and IDs, image alt text, and that every internal link and asset in the built site resolves. `python3 scripts/check-built.py` then parses every built page and the sitemap.

Browser QA requires the managed preview/browser tools. If those are unavailable, desktop/mobile visual checks and screen-reader behavior remain unverified; static validation is not a substitute.

## No Paywall project

The article reader is in `apps/no-paywall/` and opens at `/no-paywall`. Its own Vercel project (`folio-reader`) builds that directory with Next.js on Node.js 24; the portfolio remains a Vite site. Root `vercel.json` proxies the path and its API/assets to the reader, and redirects the former `/artivle-paywall-remover` address. The portfolio project entry is `content/posts/no-paywall.json` (`kind: work`), with matching live content in Supabase. See the app's README for development and verification.
