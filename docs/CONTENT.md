# Publishing content

Day to day, post from the admin (`/admin/#/posts`); see the [Admin guide](ADMIN.md). The files below are the starting content and the fallback the site builds from when the database can't be reached.

## Your profile

Edit `content/site.json` for your name, role, introduction, bio, email and location, and `origin` (the live address, https://www.leobattiste.com).

## Projects

Copy `content/projects/_template.json` to a new filename. Set a unique lowercase `slug`, title, description, order, and `published: true` when ready. Add a cover to `src/assets` with descriptive `coverAlt`. Add sections with unique IDs, titles, and body text. Only published projects appear in the feed, as Work posts; every published project gets `/p/slug/`. Optional: `tags` (hashtags), `pinned`, and `date` (YYYY-MM-DD, the date shown on the card).

Pheelm is the first published project. Its copy is based on Leo's confirmed ownership, the public product, and the repository. Add research, iterations, screenshots, and verified outcomes as they become available. The `sources` field is editorial provenance and is not rendered.

### The Art of Album Covers

The Art of Album Covers opens an interactive archive at `/p/the-art-of-album-covers/`, outside the feed's narrow page shell. Its project file is bundled with the application and remains in the feed when database content loads, unless a live entry already uses its slug. This exception applies only to this interactive project; other file content remains fallback content. Edit its selection in `content/album-covers.json`. The original release years and nine genre groupings are editorial data; the catalogue numbers identify entries and do not rank them. Artwork comes from the Cover Art Archive, with MusicBrainz and image source links retained per entry.

The canvas supports panning, moving sleeves, zooming, and resetting. The grouped grid opens by default on mobile.

Artwork is served locally from `src/assets/album-covers/`, with MusicBrainz and Cover Art Archive provenance recorded per entry. Run `python3 scripts/fetch-album-covers.py` to resume missing artwork, or add `--ids 20 93 --refresh` to refresh particular sleeves. The importer rate-limits MusicBrainz and preserves the curated titles, artists, years, and genre order. Specific release overrides retain the original UK *Is This It* and Zippo *Catch a Fire* sleeves.

## Journal

Create `content/journal/your-story.md`. Start with JSON metadata between `---` lines, followed by Markdown. See `art-of-simplicity.md` for a published example. Required metadata: slug, title, description, topic, date (YYYY-MM-DD), published. Each entry becomes a Journal post at `/p/slug/`, and its topic becomes its hashtag (or list `tags`).

Supported Markdown: paragraphs, `##` headings, `###` headings, lists starting with `-`, blockquotes starting with `>`, links, bold text, and inline code. Raw HTML is escaped. Drafts (`published: false`) are omitted from the website and sitemap. They remain visible in this public GitHub repository: keep confidential drafts outside it.

## Check and publish

1. Edit content or assets.
2. Run `pnpm run check` and `python3 scripts/check-built.py`.
3. Push to a branch and open a pull request. GitHub Actions checks all pages and uploads a downloadable preview artifact.
4. Merge to `main`. When Pages is enabled, checks and deployment run automatically.

For a preview artifact, download and extract it, then run `python3 -m http.server 8000` in the extracted folder and open localhost:8000. This is a local preview, not a hosted PR deployment.

The ChatGPT Site is a separate private publication. Update it through the Sites workflow using the same source commit and a freshly built archive.

The redesigned build installs dependencies first (`pnpm install --frozen-lockfile`), validates content, compiles TypeScript, builds Vite assets, then renders React to every static route. Generated content and server bundles stay in ignored `.build/`.
