# Album covers

`/rap-album-covers/` is a small full-screen app inside the site for exploring Leo's 24 favourite hip-hop album covers. It has no site tab bar; its own controls are a close button (back to where you came from, or the feed), shuffle, an info button, and a dock with five views.

## Views

- **Spotlight** (default): one cover at a time, leaning like a sleeve held at an angle, on a field of the cover's own colour. Earlier covers stack bottom-left, later ones top-right; the list loops. Scroll, swipe, arrow keys or the side arrows move. Tap the cover to flip it and read the credits on the back. "Why I love it" opens the album.
- **Canvas**: an endless wall of covers. Drag, scroll or use the arrow keys to wander; each column loops on its own at a slightly different pace. Left alone, it drifts. Pinch or ctrl-scroll to zoom. Tap a cover to open it.
- **Crate**: records stand one behind another; flip forward through them. "Pull it out" lifts the sleeve and the record slides out and spins, with the cover as its label.
- **Grid**: every cover with its number, filterable by decade and sortable by year (cards glide when the order changes).
- **Read**: the whole piece as an article: intro, each album with credits and notes, final thoughts.

Opening an album shows a sheet (a panel on wide screens) with the large cover, credits, Leo's notes, Apple Music and Spotify search links, and Share. Drag it down to close on phones. A short intro shows on a first visit; the info button shows the full intro and closing thoughts.

The address keeps the state: `?view=canvas`, `?a=illmatic` (album open), so any view or album can be shared. Keys: 1–5 switch views, S shuffles, arrows move, Escape closes.

## Data

`content/albums.json` holds the intro, the closing thoughts and the 24 albums: number, title, artist, year, credits, notes (paragraphs), `cover` (a MusicBrainz `release-group` or `release` ID) and `tint` (a hand-picked colour close to the cover's, used until the real colour is measured).

To add or change an album, edit that file. Find the album on musicbrainz.org; the ID is the last part of its address (`/release-group/<id>`). Prefer the release group; use a specific release if the group's default cover is the wrong edition.

## Covers

Images come from the Cover Art Archive: `https://coverartarchive.org/<type>/<id>/front-<250|500|1200>`. If an album has no ID (Pray for Paris, for now) or its image doesn't load, the visitor's browser asks MusicBrainz for the album by title and artist, one request a second, and keeps the answer in local storage. While a cover loads, or if none is found, a block in the album's colour shows its title. The stage colour in Spotlight is measured from a small copy of the cover when the browser allows it, otherwise the `tint` is used. Covers are preloaded in the background after the app opens, unless Data saver is on (Settings), which also uses smaller images on Canvas.

Motion follows the site's Motion setting and the device's reduced-motion setting: no drift, no spinning, no springs.
