import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { readFile } from "node:fs/promises";

// Exercise the actual React components in a DOM, without replacing the browser QA requirement.
test("Feed filters, likes, theme, the Aspect ratio experiment and DM work together", async () => {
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
    const chip = (name) =>
      [...document.querySelectorAll(".tagbar button")].find((b) => b.textContent.trim() === name);
    assert.ok(posts().length >= 3, "the feed shows every kind of post");
    assert.ok(posts()[0].querySelector(".post-pin"), "the pinned post comes first");

    assert.match(posts()[0].textContent, /Welcome to my small corner of the internet/);
    assert.deepEqual(
      [...document.querySelectorAll(".tagbar button")].map((b) => b.textContent.trim()),
      ["All", "Work", "Journal"],
      "the filter is plain words, not hashtags",
    );

    // The filter works in place and keeps its choice in the address.
    await click(chip("Journal"));
    assert.equal(chip("Journal").getAttribute("aria-pressed"), "true");
    assert.ok(posts().length > 0 && posts().every((p) => p.classList.contains("post-journal")));
    assert.equal(new URL(location.href).searchParams.getAll("tag").join(), "journal");
    await click(chip("Work"));
    assert.ok(posts().every((p) => p.classList.contains("post-work")));
    await click(chip("All"));
    assert.equal(location.search, "");
    // A hashtag on a post narrows the feed to it and appears as a chip that clears it.
    await click(document.querySelector('.feed .tags a[href="/?tag=playground"]'));
    assert.equal(posts().length, 1);
    await click(chip("#playground"));
    assert.equal(location.search, "");

    // Likes: the heart fills and the post is remembered in this browser only.
    const heart = posts().find((p) => p.querySelector("h2")?.textContent === "Pheelm").querySelector(".like");
    await click(heart);
    assert.equal(heart.getAttribute("aria-pressed"), "true");
    assert.ok(JSON.parse(localStorage.getItem("leo-likes")).includes("pheelm"));
    assert.match(heart.getAttribute("aria-label"), /1 like$/);
    await click(heart);
    assert.equal(heart.getAttribute("aria-pressed"), "false");

    await click(document.querySelector(".theme-toggle"));
    assert.equal(document.documentElement.dataset.theme, "dark");
    assert.equal(localStorage.getItem("leo-appearance"), "dark");
    const buttonNamed = (name) => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === name);
    await render("/studio/aspect-ratio/");
    assert.equal(
      document.querySelector('.tab[href="/"]').getAttribute("aria-current"),
      "page",
      "the experiment belongs to the feed",
    );
    const frame = () => document.querySelector(".ratio-frame");
    await click(buttonNamed("Standard"));
    assert.equal(document.querySelector("[data-ratio]").textContent, "1.33 : 1");
    assert.equal(frame().style.getPropertyValue("--letter"), "0%", "4:3 uses side bars, not top and bottom");
    assert.ok(parseFloat(frame().style.getPropertyValue("--pillar")) > 12);
    await key(frame(), { key: "End" });
    assert.equal(document.querySelector("[data-ratio]").textContent, "2.76 : 1");
    assert.equal(document.querySelector(".ratio-readout span").textContent, "Ultra Panavision");

    // DM: name, then email, then the message, one bubble at a time.
    await render("/dm/");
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
  } finally {
    await React.act(async () => root.unmount());
    win.close();
  }
});
