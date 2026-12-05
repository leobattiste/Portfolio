import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { withBundledProjects, albumArchiveSlug } from "../src/content-model.mjs";

test("live content retains the bundled archive without restoring removed file posts", () => {
  const post = (slug, extra = {}) => ({
    slug, date: "2026-12-05", published: true, pinned: false, sort: 0, ...extra,
  });
  const archive = post(albumArchiveSlug, { title: "Bundled archive" });
  const files = [archive, post("removed-project")];
  assert.deepEqual(withBundledProjects([post("live-post")], files).map((p) => p.slug),
    ["live-post", albumArchiveSlug]);
  const liveArchive = post(albumArchiveSlug, { title: "Edited in admin" });
  const merged = withBundledProjects([liveArchive], files);
  assert.equal(merged.length, 1);
  assert.equal(merged[0], liveArchive);
  assert.deepEqual(withBundledProjects([], [{ ...archive, published: false }]), []);
});

test("the archive retains all 100 catalogue entries and the supplied genre groups", async () => {
  const archive = JSON.parse(await readFile(new URL("../content/album-covers.json", import.meta.url), "utf8"));
  assert.equal(archive.albums.length, 100);
  assert.deepEqual(archive.albums.map((a) => a.id), Array.from({ length: 100 }, (_, i) => i + 1));
  assert.equal(archive.genres.length, 9);
  assert.deepEqual(archive.genres.map((g) => archive.albums.filter((a) => a.genre === g.id).length),
    [25, 20, 10, 15, 10, 7, 5, 5, 3]);
  assert.equal(archive.albums[0].title, "The Dark Side of the Moon");
  assert.equal(archive.albums.at(-1).title, "The Freewheelin’ Bob Dylan");
  for (const album of archive.albums) {
    assert.ok(album.artist && Number.isInteger(album.year), album.title);
    assert.match(album.musicbrainzId, /^[0-9a-f-]{36}$/, album.title);
    assert.match(album.sourceUrl, /^https:\/\/musicbrainz\.org\//, album.title);
    assert.match(album.imageSourceUrl, /^https:\/\/(?:coverartarchive\.org|[^/]*archive\.org)\//, album.title);
    assert.match(album.image, /^album-covers\/[\w.-]+$/, album.title);
    await access(new URL(`../src/assets/${album.image}`, import.meta.url));
  }
});

test("the feed links to the archive and its route is prerendered as a full-screen project", async () => {
  const feed = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
  assert.ok(feed.includes(`/p/${albumArchiveSlug}/`));
  assert.ok(feed.includes("Open archive: The Art of Album Covers"));
  const html = await readFile(new URL(`../dist/p/${albumArchiveSlug}/index.html`, import.meta.url), "utf8");
  assert.ok(html.includes("The Art of Album Covers"));
  assert.ok(!html.includes('class="tabbar"'), "archive has its own controls");
  const sitemap = await readFile(new URL("../dist/sitemap.xml", import.meta.url), "utf8");
  assert.ok(sitemap.includes(`/p/${albumArchiveSlug}/`));
});
