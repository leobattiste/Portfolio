# Design system

The design lives in `src/styles.css` (tokens, type, prose, forms) and `src/components/social.css` (the glass shell and the feed). There is no CSS framework and no component library; icons are Hugeicons, always decorative, with the name on the control around them. Every page is rendered to static HTML at build time and hydrated with React for the interactions.

## Tokens

| Token | Light | Dark | Used for |
| --- | --- | --- | --- |
| `--paper` | `#fafafb` | `#131417` | Page background |
| `--ink` | `#17181c` | `#ecedef` | Text, focus rings |
| `--graphite` | `var(--ink)` | `var(--ink)` | Secondary text, labels |
| `--mist` | `#e4e5e9` | `#2a2c32` | Hairlines |
| `--wash` | `#f0f1f4` | `#1d1e23` | Hover fills, inputs |
| `--marigold` | `#ffc233` | `#ffc233` | The highlighter: keyboard position, saved state, selection |

Marigold is the only accent: the ring around the profile picture, the underline on the feed's links, the send button in DM, and selected text. A liked heart is red, because that's what a like means everywhere.

Posts sit on `--card` (`#ffffff` / `#1a1b1f`) with a `--card-line` hairline.

Body text, captions, dates, labels, links, placeholders and text statuses all use the existing site foreground: ink on light surfaces and the site’s off-white on dark surfaces. Secondary text uses the same foreground without grey or transparency. Hashtags use `--hashtag`: 80% card-border color mixed with 20% theme foreground, for a subtle increase in visibility in each theme. Solid inverse controls use the existing paper color for contrast; yellow accents retain the existing dark ink. The album-detail overlay uses its existing off-white for every text level on its always-dark background.

## Type

One family, PP Neue Montreal, served locally as WOFF2 in the supplied upright and italic weights. Emphasized text uses the supplied Semibold face (600), including headings and strong text.

Four type roles, at the default 16px browser base:

- Large: keep the existing responsive page-title, profile, Settings and large-statistic sizes.
- Small titles: `--text-title`, 1.125rem (18px), semibold.
- Normal text: `--text-body`, 1rem (16px), including captions, prose, controls, hashtags, and other metadata.
- Compact metadata: `--text-time`, 0.75rem (12px), including post types, dates, reading times and message delivery metadata.

The Large text preference still increases the root size by 12.5%, so these rem-based roles respect the visitor's text settings.

## Layout

One centred column, 40rem wide, like a phone held in the middle of the screen. There is no header. The site follows the device's light or dark setting, live, unless the visitor picks Light or Dark on the Settings page. Post pages, Settings, Privacy and Terms have a back button at the top: it returns to the page you came from on this site, or to a sensible parent (the feed for posts, Profile for Settings, Settings for the legal pages). Individual post pages and desktop post sheets put hashtags and a single like/comment/share row after all content. Feed cards retain their own action row. Tapping a post's kind label (Project, Writing…) sets the Show menu, not the hashtag menu. An empty filter names what's missing ("No images yet."). A floating tab bar at the bottom holds Feed, DM and Profile.

On desktop (from 64rem) the feed page widens: a sticky about card on the left (`FeedAside` in Feed.tsx), the posts in two columns (three from 90rem). Tapping a post there opens it over the feed in a sheet (`PostOverlay.tsx`); the address changes to the post's own, and Back, Escape, the close button or a click outside close it. Other pages and phones keep the single column.

The legal pages keep the older wide layout: an 11rem label rail beside the content (`<Section label="…">` and `<Intro>` in `Layout.tsx`).

## Liquid glass

`.glass` is frosted: a translucent fill, `backdrop-filter: blur() saturate()`, a hairline, and a rim of light brighter at the top left (`::after`). `.glass-lens` adds refraction in Chromium browsers: an SVG displacement filter (`#glass-lens`, sized to each element) bends what's behind the tab bar at its edges. Safari and Firefox get the frosted version. With "reduce transparency" on, glass becomes a solid card; with "increase contrast", it gets an ink outline.

Don't give the tab bar, or anything that contains it, a `view-transition-name`, `filter` or `opacity`: each one cuts the glass off from what's behind it.

Glass is for controls that float over content: the bars, the feed filter, the composer, small badges. Content itself sits on cards, not glass.

## Posts

- Author names and avatars appear only on pinned posts, both in the feed and on individual pages. Other posts start with their compact type/date metadata.
- Individual pages show the full body without repeating the card description, then hashtags and one like/comment/share row. The separator sits below that row. Recommendation headings use the same responsive size and semibold styling as the large post title. The pinned welcome remains a note without actions.
- Text uses its container’s full available width with natural wrapping. Headlines, descriptions, prose and bios have no balanced/pretty line breaks; long words wrap instead of clipping, and admin text rows wrap rather than truncate.

- **Projects:** title, description or excerpt, cover, hashtags and "Read case study".
- **Writings:** title first, description or excerpt next, read time in the byline, no picture needed.
- A supplied description stays complete on cards. With no description, the card shows decoded plain text from the body, limited to two responsive lines with an ellipsis. Empty rich text produces no excerpt; full bodies remain complete on individual pages.
- **Photos, Videos** (and older posts): the title (optional), then description or excerpt, then media.
- Tapping a picture or video stays in the feed (double-tap a photo to like it; videos have their own controls, with sound). Tapping anywhere else on the card opens the post.
- Pictures are framed between 4:5 and 1.91:1, set by the first one. Swipe or use the arrows.
- The feed has three equal-width icon menus above the posts: filter (All, Projects, Writings, Photos, Videos), hashtag (#: All, then every hashtag alphabetically, with a search box) and sort (up-and-down arrows: Newest, Oldest, Featured). A menu set to something other than All or Newest turns dark; its accessible name says what it is set to. Tapping a hashtag on a post sets the tag menu. Pinned posts stay on top in every order. The choices are kept in the address (`/?type=journal&tag=film&sort=oldest`).
- The pinned post (the welcome) leads with its title when it has no picture.

## Interaction

- **Page transitions.** `@view-transition { navigation: auto }` cross-fades between pages. A post's pictures carry the same `view-transition-name` on the feed and on the post page, and the active tab's highlight slides to the new tab.
- **Theme.** Follows the device setting and switches with it; nothing is stored.
- **Likes.** The heart pops and fills; the count is stored but never shown to visitors.
- **Control height.** Every button, chip, tab and round control is `--control` (46px); the chat bar is 56px with its 46px send button; settings rows size to their content.
- **Feedback.** The bubble after the heart opens a private sheet (`Feedback.tsx`). It goes to the admin Inbox with the post slug, never onto the post. Liked posts are remembered under `leo-likes`.
- **Share.** Opens the phone's share sheet, or copies the link and says so in a toast.
- **DM.** A contact page in the shape of a chat: an invitation, then the visitor's email (picked out even from a sentence), then the message, then a thank-you.

All motion answers an action. `prefers-reduced-motion` turns transitions off.

## Checks

`pnpm run check` builds the site and runs content, route and DOM interaction tests. The DOM suite hydrates the prerendered feed and exercises hashtag filters, likes and the contact conversation. It does not replace looking at the pages in a browser.

## Settings

The Profile page has a header row: the gear (left) opens `/settings/` and the share button (right) shares the profile link.

The settings page, a page with a top back button (it returns to the page you came from, or to Profile). Choices live in this browser only (`localStorage["leo-settings"]`, code in `src/lib/settings.ts`) and are never sent to the database.

| Setting | Default | Effect |
| --- | --- | --- |
| Theme | System | `data-theme` on `<html>`: System, Light or Dark |
| Glass effect | On | Off sets `data-glass="off"`: bars and buttons turn solid |
| Text size | Default | Large sets `data-text="large"` (root font size 112.5%) |
| Autoplay videos | Off | Videos play muted while 60% on screen and pause when they leave; one at a time. A video the visitor paused stays paused |
| Start videos with sound | On | Off starts every video muted. Browsers only allow sound after the first tap |
| Data saver | Off | Videos use `preload="none"` and never autoplay |
| Motion | Match device | Reduce sets `data-motion="reduce"` (near-instant transitions, no page-transition animation) |
| Double-tap to like | On | Off stops the double-tap heart on pictures; the heart button still works |

A small script in the page head (`index.html` and `scripts/build.mjs`) reads the saved choices before first paint so there is no flash. Privacy and Terms are linked from the Legal group at the bottom of Settings and have their own back buttons.

## Glass during page switches

Page-to-page transitions fade between pictures of the old and new page, and those pictures leave out backdrop blur, so the tab bar would flash see-through. The script in `<head>` sets `data-vt` on `<html>` from `pageswap` (old page) and `pagereveal` (new page) until the transition finishes, and every `.glass` surface is solid (`--card`) while it's set. During a switch only (never at rest: a `view-transition-name` stops `backdrop-filter` from seeing the page behind, which makes the glass see-through), the tab bar gets its own `view-transition-name` (`tabbar`) and its group is lifted with `z-index`, so feed pictures that morph between pages (`media-<slug>`) pass under it instead of covering it. To watch a real switch in tests, run headed Chromium under `xvfb-run` and don't use Playwright request interception (`page.route`), which makes Chromium skip the transition.

## Motion

Motion answers something the visitor did; nothing animates on its own on page load. Everything below is cut to near-instant by the device's reduced-motion setting or Settings → Motion → Reduce (`src/lib/motion.ts` skips same-page transitions entirely).

- **Page to page:** the old page fades out (0.14s), the new one fades in and settles up 6px (0.26s), so the two never show through each other. Feed pictures morph into the post page (`media-<slug>`). The tab bar's pill slides to the new tab.
- **Filtering and sorting the feed:** `animate(update, "reorder")` runs a same-page view transition; each card is its own layer (`--vt-card`), so cards glide to their new places, new ones fade in and removed ones fade out.
- **Settings:** changing theme, glass or text size crossfades the page. Switch thumbs stretch while pressed.
- **Profile tabs:** the panel eases in (fade + 6px) when you switch tabs, not on first load.
- **Tab bar:** tapping the tab you're already on, when scrolled down, glides back to the top instead of reloading.
- **Toast:** rises in, sinks away.
- **Carousel dots:** the current one stretches into a short bar.
- **Pressed states:** like and share, menu options, segmented choices and settings rows give slightly when pressed; arrows on settings links nudge right.
- **Existing:** like pop, double-tap heart burst, menu pop-in, typing dots and message bubbles on Contact.

## First-visit tour

`src/components/Tour.tsx`, mounted in the layout. On a first visit to the feed it waits about a second, then dims the page and walks through four real controls: the feed menus, a post's picture, the chat tab and the profile tab (which leads to Settings). A spotlight glides between them, and a card offers Skip, Back and Next with a step count. It's remembered in this browser (`localStorage["leo-tour"]`), so it shows once. Settings → Interaction → Show the tour, or `/?tour`, plays it again. A step whose control isn't on the page is skipped. Keyboard: focus starts on Next, Tab stays inside the card, arrows move between steps, Escape closes. It doesn't start for automated browsers (`navigator.webdriver`) unless `?tour` is in the address.

## Icons and share image

- **Favicon:** Leo's initials in Schibsted Grotesk Bold on an ink tile. The SVG flips to a light tile in dark browser tabs. `favicon.ico` (16/32/48) covers browsers and crawlers that don't take SVG; `apple-touch-icon.png` is the square 180px version (iOS rounds it). Regenerate with `python3 scripts/brand/favicon.py` (the letters are outlined by `scripts/brand/glyphs.py`, so the icon needs no web font).
- **Share image (`og.png`, 1200×630):** Leo's name, role and address beside his colour photo, on the site's dark theme (`#131417` paper, `#ecedef` ink). No tab bar, no post previews. Drawn from the site's real font, colors, icons and photo by `node scripts/brand/og.mjs` (needs Playwright on the machine). Posts with their own cover still use that cover.

## The art of album covers

`/the-art-of-album-covers/` is a full-screen archive of 200 album covers (`src/covers/`, data in `content/album-covers.json`). Covers 1–100 are copies from the Cover Art Archive, served from `src/assets/covers/` (480px and a 200px `-s` copy), each with its MusicBrainz release-group ID. Covers 101–200 are downloaded from the Cover Art Archive during the deploy build (`scripts/cover-ids.mjs`, Vercel only) and served from the site as `assets/covers/NNN.jpg`; downloads stay in the build cache. Their `mbid` is stored once known; any still missing is looked up on MusicBrainz at deploy, then in the browser. If MusicBrainz has no art, the album artwork from Apple's catalogue (iTunes Search API) is used. The same step finds each album's Apple Music link for the listen button (cached across deploys; about 110 a deploy until all are found); without one, the button looks the album up on the tap. The build log line "Album covers: …" lists any cover still without art. To fix one, put its release-group ID in `mbid`. Two views from the floating bar: Canvas (an endless surface: the arrangement repeats in every direction and each cover is drawn at the repeat nearest the screen; drag, fling, pinch or ctrl-scroll to zoom), and Wall (by genre). The view pill ends with a shuffle button that opens a random cover from those the filters allow (S). The filter panel shows how many covers match. After the filter button an info button opens a panel about the project and how it works. The bottom bar is the site tab bar; filters are four dropdowns (type, genre, decade, colour family). Type is hand-assigned in the JSON; colour family comes from the measured colour. Covers 101–200 whose JSON colour is still the placeholder (hue -1, light 50) are measured at deploy from the downloaded jpg (`colourOf`, jpeg-js, same maths as the browser) and shipped in found.json `colours`. Filters dim covers on the canvas and hide them in the grids. Transitions name only a few covers (`morph` in CoversApp.tsx): the opened cover, or on the wall the tiles on screen when a filter changes; switching views is a plain crossfade. Naming all 200 ran iPhones out of memory. The address keeps `?view=` and the open cover `?a=`. Each album has `credits` (role and name, as on the sleeve; uncertain ones left out) and a short `note`, from a researched pass over sources like Discogs, liner notes and Wikipedia, shown when a cover is opened. Keys: 1–2 views, F filter, I about, arrows and Escape in an open cover.
