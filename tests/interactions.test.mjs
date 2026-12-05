import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { readFile } from "node:fs/promises";

// Exercise the actual React components in a DOM, without replacing the browser QA requirement.
test("Feed, contact, and album archive interactions work together", async () => {
  const dom = new JSDOM(
    await readFile(new URL("../dist/index.html", import.meta.url), "utf8"),
    { url: "https://portfolio.test/", pretendToBeVisual: true },
  );
  const win = dom.window;
  for (const key of Object.getOwnPropertyNames(win))
    if (/^(HTML|SVG|CSS)/.test(key) && !(key in globalThis))
      Object.defineProperty(globalThis, key, {
        value: win[key],
        configurable: true,
        writable: true,
      });
  for (const key of [
    "window",
    "document",
    "navigator",
    "HTMLElement",
    "HTMLInputElement",
    "HTMLButtonElement",
    "Element",
    "Node",
    "NodeFilter",
    "Event",
    "MouseEvent",
    "KeyboardEvent",
    "CustomEvent",
    "MutationObserver",
    "DocumentFragment",
    "HTMLSelectElement",
    "HTMLTextAreaElement",
    "SVGElement",
  ])
    Object.defineProperty(globalThis, key, {
      value:
        key === "window" ? win : key === "document" ? win.document : win[key],
      configurable: true,
      writable: true,
    });
  globalThis.localStorage = win.localStorage;
  globalThis.location = win.location;
  globalThis.history = win.history;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  globalThis.requestAnimationFrame = win.requestAnimationFrame.bind(win);
  globalThis.cancelAnimationFrame = win.cancelAnimationFrame.bind(win);
  win.matchMedia = (query) => ({
    matches: query.includes("max-width: 47.99rem"),
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  win.HTMLElement.prototype.scrollIntoView = function () {};
  // The test runs on the content the site was built with, not the live database.
  globalThis.fetch = () => Promise.reject(new Error("offline"));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const React = await import("react"),
    { hydrateRoot } = await import("react-dom/client"),
    { App } = await import("../.build/server/entry-server.mjs");
  let root;
  const hydrationErrors = [];
  const render = async (path) =>
    React.act(async () => {
      if (!root) root = hydrateRoot(document.getElementById("root"), React.createElement(App, { path }), { onRecoverableError: error => hydrationErrors.push(error) });
      else root.render(React.createElement(App, { path }));
      await new Promise((r) => setTimeout(r, 30));
    });
  const click = async (element) => {
    assert.ok(element, "expected interactive element");
    await React.act(async () => {
      element.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 20));
    });
  };
  const key = async (target, init) =>
    React.act(async () => {
      target.dispatchEvent(new win.KeyboardEvent("keydown", { bubbles: true, ...init }));
      await new Promise((r) => setTimeout(r, 20));
    });
  const type = async (input, value) =>
    React.act(async () => {
      Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value").set.call(input, value);
      input.dispatchEvent(new win.Event("input", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 30));
    });
  try {
    await render("/");
    assert.deepEqual(hydrationErrors, [], "static HTML hydrates without mismatches");
    const posts = () => [...document.querySelectorAll(".feed > article.post")];
    const menu = (label) => document.querySelector(`.menu-button[aria-label^="${label}:"]`);
    const option = (name) =>
      [...document.querySelectorAll(".menu-pop [role=option]")].find((b) => b.querySelector("span").textContent.trim() === name);
    assert.ok(posts().length >= 3, "the feed shows every kind of post");
    assert.ok(posts()[0].querySelector(".post-pin"), "the pinned post comes first");
    assert.match(posts()[0].textContent, /Welcome to my small corner of the internet/);
    assert.deepEqual(
      [...document.querySelectorAll(".menu-button")].map((b) => b.getAttribute("aria-label")),
      ["Show: All", "Hashtag: All", "Sort by: Newest"],
      "three icon menus that name their value",
    );

    // Type: pick a kind from the menu; the button then says it.
    await click(menu("Show"));
    assert.deepEqual(
      [...document.querySelectorAll(".menu-pop [role=option]")].map((b) => b.textContent.trim()),
      ["All", "Projects", "Writings", "Images", "Videos"],
    );
    await click(option("Writings"));
    assert.ok(!document.querySelector(".menu-pop"), "the menu closes after a choice");
    assert.ok(posts().length > 0 && posts().every((p) => p.classList.contains("post-journal")));
    assert.equal(new URL(location.href).searchParams.get("type"), "journal");
    await click(menu("Show"));
    await click(option("Projects"));
    assert.ok(posts().every((p) => p.classList.contains("post-work")));
    assert.equal(menu("Show").getAttribute("aria-label"), "Show: Projects");
    await click(menu("Show"));
    await click(option("All"));
    assert.equal(location.search, "");

    // Hashtags: alphabetical, searchable, and combined with the type.
    await click(menu("Hashtag"));
    const names = [...document.querySelectorAll(".menu-pop [role=option]")].map((b) => b.querySelector("span").textContent.trim());
    assert.equal(names[0], "All");
    const tagNames = names.slice(1);
    assert.deepEqual(tagNames, [...tagNames].sort(), "hashtags are alphabetical");
    await type(document.querySelector(".menu-search input"), "fil");
    assert.deepEqual(
      [...document.querySelectorAll(".menu-pop [role=option]")].map((b) => b.querySelector("span").textContent.trim()),
      ["#film"],
    );
    await click(option("#film"));
    assert.equal(posts().length, 1);
    assert.equal(new URL(location.href).searchParams.get("tag"), "film");
    assert.equal(menu("Hashtag").getAttribute("aria-label"), "Hashtag: #film");
    const allTagsAgain = async () => {
      await click(menu("Hashtag"));
      await click(option("All"));
    };
    await allTagsAgain();
    // A hashtag on a post does the same.
    await click(document.querySelector('.feed .tags a[href="/?tag=film"]'));
    assert.equal(posts().length, 1);
    await allTagsAgain();
    assert.equal(location.search, "");

    // Sort: oldest first keeps the pinned post on top; featured puts Pheelm next.
    const titles = () => posts().map((p) => p.querySelector("h2")?.textContent);
    await click(menu("Sort by"));
    await click(option("Oldest"));
    assert.match(posts()[0].textContent, /Welcome/);
    assert.equal(new URL(location.href).searchParams.get("sort"), "oldest");
    await click(menu("Sort by"));
    await click(option("Featured"));
    assert.equal(titles()[1], "Pheelm");
    await click(menu("Sort by"));
    await click(option("Newest"));
    assert.equal(location.search, "");

    // Likes: the heart fills and the post is remembered in this browser only.
    const heart = posts().find((p) => p.querySelector("h2")?.textContent === "Pheelm").querySelector(".like");
    await click(heart);
    assert.equal(heart.getAttribute("aria-pressed"), "true");
    assert.ok(JSON.parse(localStorage.getItem("leo-likes")).includes("pheelm"));
    // The count stays private: no number beside the heart.
    assert.equal(heart.textContent.trim(), "");
    // Feedback, not comments: the bubble opens a private sheet.
    const card = heart.closest("article");
    assert.ok(card.querySelector('[aria-label="Send feedback on this post"]'));
    await click(heart);
    assert.equal(heart.getAttribute("aria-pressed"), "false");

    assert.ok(!document.querySelector(".theme-toggle, .topbar"), "no top bar and no theme switch");
    // DM: name, then email, then the message, one bubble at a time.
    await render("/contact/");
    const field = () => document.getElementById("composer-input");
    const send = async (value) => {
      await React.act(async () => {
        Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, "value").set.call(field(), value);
        field().dispatchEvent(new win.Event("input", { bubbles: true }));
        await new Promise((r) => setTimeout(r, 20));
      });
      await click(document.querySelector(".send"));
    };
    const bubbles = () => [...document.querySelectorAll(".bubble")].map((b) => b.textContent);
    assert.match(bubbles()[0], /working together/);
    assert.match(bubbles()[1], /email/);
    await send("not an email");
    assert.match(document.querySelector(".dm-problem").textContent, /doesn’t look like an email/);
    await send("sure, it's ada@example.com.");
    assert.ok(bubbles().includes("ada@example.com"), "the address is picked out of the sentence");
    assert.match(bubbles().at(-1), /write your message/);
    await send("Hello there");
    await React.act(async () => new Promise((r) => setTimeout(r, 30)));
    // The test is offline, so the message can't be delivered; the page says so.
    assert.ok(document.querySelector(".bubble-status").textContent.includes("Not delivered"));
    assert.ok([...document.querySelectorAll("button")].some((b) => b.textContent === "Try again"));

    // Hydrate the archive's own prerendered grid, as on a direct mobile visit.
    await React.act(async () => root.unmount());
    root = null;
    const archiveDocument = new JSDOM(await readFile(new URL("../dist/p/the-art-of-album-covers/index.html", import.meta.url), "utf8"));
    document.getElementById("root").innerHTML = archiveDocument.window.document.getElementById("root").innerHTML;
    archiveDocument.window.close();
    hydrationErrors.length = 0;
    await render("/p/the-art-of-album-covers/");
    assert.deepEqual(hydrationErrors, [], "the archive's static grid hydrates without mismatches");
    assert.equal(document.querySelector(".album-archive").dataset.view, "grid", "mobile starts in the grid");
    const sleeves = () => document.querySelectorAll(".archive-grid-sleeve");
    assert.equal(sleeves().length, 100);
    assert.equal(document.querySelectorAll(".archive-genre-section").length, 9);
    assert.ok(!document.querySelector(".tabbar"), "the archive uses its own controls");

    const genre = document.querySelector(".archive-genre select");
    const jazz = [...genre.options].find((option) => option.textContent === "Jazz");
    await React.act(async () => {
      Object.getOwnPropertyDescriptor(win.HTMLSelectElement.prototype, "value").set.call(genre, jazz.value);
      genre.dispatchEvent(new win.Event("change", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 20));
    });
    assert.equal(sleeves().length, 10, "genre filtering shows the ten jazz sleeves");
    const searchAlbums = () => document.querySelector('[aria-label="Search albums or artists"]');
    await type(searchAlbums(), "A Love Supreme");
    assert.equal(sleeves().length, 1);
    assert.match(sleeves()[0].textContent, /John Coltrane/);
    await type(searchAlbums(), "no-such-album-in-the-archive");
    assert.ok(document.querySelector(".archive-empty"));
    assert.equal(sleeves().length, 0);
    await click(document.querySelector(".archive-empty button"));
    assert.equal(searchAlbums().value, "");
    assert.equal(genre.value, "");
    assert.equal(sleeves().length, 100, "clearing filters restores the whole collection");

    await click([...document.querySelectorAll(".archive-view button")].find((button) => button.textContent === "Canvas"));
    assert.equal(document.querySelectorAll(".archive-sleeve").length, 100);
    const wheelCanvas = async () => {
      const stage = document.querySelector(".archive-stage");
      // JSDOM has no layout; give the real camera bounds a usable viewport.
      Object.defineProperty(stage, "clientWidth", { value: 1000, configurable: true });
      Object.defineProperty(stage, "clientHeight", { value: 600, configurable: true });
      const before = document.querySelector(".archive-world").style.transform;
      await React.act(async () => {
        stage.dispatchEvent(new win.WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: 80 }));
        await new Promise((r) => setTimeout(r, 20));
      });
      assert.notEqual(document.querySelector(".archive-world").style.transform, before, "wheel input pans the canvas");
    };
    await wheelCanvas();
    await type(searchAlbums(), "no-such-album-in-the-archive");
    assert.ok(document.querySelector(".archive-empty"));
    assert.ok(!document.querySelector(".archive-stage"));
    await click(document.querySelector(".archive-empty button"));
    assert.equal(document.querySelector(".album-archive").dataset.view, "canvas");
    assert.ok(document.querySelector(".archive-stage"), "the canvas returns after clearing no results");
    await wheelCanvas();
  } finally {
    await React.act(async () => root.unmount());
    win.close();
  }
});
