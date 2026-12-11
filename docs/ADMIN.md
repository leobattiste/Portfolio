# Admin, inbox and insights

The admin lives at `/admin/`. It is a separate bundle that only loads on that page.

## First sign-in

1. In Supabase, open the `portfolio` project, then Authentication, URL Configuration. Set **Site URL** to the live site address and add `https://your-domain/admin/` to **Redirect URLs**. Confirmation and password-reset emails link back there.
2. Open `/admin/`, choose "First time? Create account", and sign up with the admin email address. The address is kept in the database (`private.admin_emails`), not in this repository; it is separate from the public contact address.
3. Open the confirmation email, then sign in.
4. If the admin shows "Import content", press it once. It copies the posts the site was built with into the database. From then on the database is the source of the site's content. (This site's content is already in the database.)

Only confirmed accounts whose email is listed in `private.admin_emails` can read or change anything. Anyone else who signs up sees "This account can't manage the site."

## What each section edits

| Section | Edits | Stored in |
| --- | --- | --- |
| Posts | Everything in the feed, in four kinds. **Projects** have a title, cover, description (shown on the card), hashtags, role, status, link, and a case study written in the editor (it starts with The problem / The process / The result). **Writings** have a title, cover, description, hashtags and the entry. **Photos** and **Videos** work like Instagram: the pictures or clips (several swipe as a carousel), an optional title, a description and hashtags. Photos and video for Projects and Writings go inside the editor. The welcome post is filed as “Other” and shows only under All. Big photos are shrunk before upload. Files can be up to 500 MB; anything over 6 MB (most videos) uploads in resumable pieces with a percentage shown. Pictures should have a description; empty ones are outlined. “Quick post” at the top of the list publishes photos or videos, a line and #hashtags in one tap, filed under Images or Videos by what is attached. Unsaved changes are kept on the device you typed them on and offered back when you return. “When” has Now, Tomorrow 9 am and a date picker; Publish, Save draft and Unpublish are separate buttons, and a live post shows Copy link. The preview can be switched between Phone and Wide. “Feature this post” (under the hashtags) puts it first when visitors sort by Featured. | `posts` |
| Profile | Opening statement, portrait, bio, Expertise (a title and description for each area) and Approach (numbered steps) | `site_content` (`about`) |
| Inbox | Messages from the Contact page, and private feedback sent from a post (the `post` column holds its slug; email may be empty) | `messages` |
| Insights | Page views, visits, top pages, most viewed and most liked posts, sources | `page_views` via `insights()`, `posts.likes` |

### Posting

- **Draft, live or scheduled.** Unticked "Published" keeps a draft. Ticked with a date in the future schedules it: the post appears in the feed by itself at that time. Ticked with today's date puts it live now.
- **Pinned.** Pinned posts stay at the top of the feed. With more than one, set their order with the arrows on the Posts list.
- **Pictures.** The first picture sets the frame in the feed (between 4:5 and 1.91:1, like Instagram). Add a description to each for people who can't see it. Use "Earlier" and "Later" to reorder. This applies to Images and Videos; Projects and Writings have one cover, with any other pictures placed in the text.
- **Hashtags.** Type and press Enter, a comma or a space. "Product design" becomes #productdesign. They show on the post; tapping one filters the feed to it.
- **Opens.** Leave empty and the post opens its own page. Point it at another page (like `/profile/`) and the card opens that page instead.

Images and video upload to the public `media` storage bucket (50 MB per file).

## How changes reach the site

Every page is built as static HTML, then asks the database for current content when it loads. A saved change shows up on the next page load, with no deploy. A new post's address works straight away too: the 404 page looks the address up before saying it doesn't exist.

The static HTML itself (what search engines and link previews read) refreshes on the next deploy. `pnpm run build` reads from the database; if it can't be reached, or `CONTENT_FROM_FILES=1` is set, it builds from the files in `/content`. `pnpm run check` always builds from the files so tests don't depend on live data.

## Visit counting

Each page load on the public site records the path, the referring site, the time and a random id kept in `sessionStorage` until the tab closes. No cookies, no IP addresses. Browsers sending Do Not Track are not counted. The admin is never counted.

## Database

The schema was applied as the `portfolio_schema` and `feed_posts` migrations in the Supabase project: tables with row-level security, the `is_admin()`, `insights()` and `like_post()` functions, and the `media` bucket with its policies. The project address and publishable key are in `content/site.json` under `backend`; the publishable key is safe to ship because access is decided by the database rules.

The `projects` and `articles` tables from before the feed are no longer read by the site. Their content was copied into `posts`; they can be dropped once you're happy with the feed.
