// Checks the story book in a real browser, on a phone and on a desktop at the same time, in a few seconds.
//   node docs/crime-or-die/story/check.mjs              only the checks
//   node docs/crime-or-die/story/check.mjs oops top     and a picture of these pages, in /tmp/story-book
// Needs `npm install`, or PLAYWRIGHT=<folder of an installed playwright>.
import { mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const need = createRequire(join(here, "../../../games/crime-or-die/package.json"));
const { chromium } = need(process.env.PLAYWRIGHT ?? "playwright");
const wanted = process.argv.slice(2);
const out = "/tmp/story-book";
mkdirSync(out, { recursive: true });

// Any Chromium that Playwright has installed will do. Never the graphics card.
const cache = join(homedir(), ".cache/ms-playwright");
const newest = readdirSync(cache).filter((name) => /^chromium-\d+$/.test(name)).sort((a, b) => a.length - b.length || a.localeCompare(b)).at(-1);
const browser = await chromium.launch({
  executablePath: newest && join(cache, newest, "chrome-linux64/chrome"),
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});

const wrong = [];
const rest = (page, ms) => page.waitForTimeout(ms);
// Opens the book with a pretend store, so that readers and hearts can be tried without the server. `null`: storage off.
async function open(kind, viewport, colorScheme, inStore) {
  const page = await browser.newPage({ viewport, colorScheme, reducedMotion: "reduce" });
  page.on("pageerror", (error) => wrong.push(`${kind}: ${error}`));
  await page.addInitScript((inside) => {
    const kept = new Map(Object.entries(inside ?? {}));
    window.kept = kept;
    window.writes = 0;
    const can = () => { if (!inside) throw Object.assign(new Error("off"), { status: 403, code: "not_enabled" }); };
    window.pa = { data: {
      get: async (key) => { can(); return kept.get(key); },
      set: async (key, value) => {
        can();
        if (!/^[A-Za-z0-9._:-]{1,128}$/.test(key)) throw new Error("bad key");
        window.writes++;
        kept.set(key, value);
      },
      delete: async (key) => { can(); kept.delete(key); },
      list: async (start) => { can(); return [...kept].filter(([key]) => key.startsWith(start)).map(([key, value]) => ({ key, value })); },
    } };
  }, inStore);
  await page.goto(new URL("book/index.html", import.meta.url).href);
  await page.evaluate(() => document.fonts.ready);
  await rest(page, 300);
  return page;
}
const must = (kind, what, ok) => { if (!ok) wrong.push(`${kind}: ${what}`); };
const inStore = (page, key) => page.evaluate((one) => window.kept.get(one), key);
const lit = (page) => page.evaluate(() => [...document.querySelectorAll('.ideas button[aria-pressed="true"]')].map((heart) => heart.getAttribute("aria-label").slice(7)).join());
const pageNow = (page) => page.evaluate(() => {
  const track = document.getElementById("track");
  return track.children[Math.round(track.scrollLeft / track.children[0].offsetWidth)].id;
});

// Two readers and a newcomer: each has their own page and hearts.
async function readers() {
  const kind = "readers";
  const page = await open(kind, { width: 390, height: 760 }, "dark", {
    "reader:ian": { name: "Ian" }, "reader:tom": { name: "Tom" }, "at:ian": { page: "oops", down: 0 }, "like:ian:OOPS": { name: "OOPS" },
  });
  const heart = (name) => page.evaluate((one) => document.querySelector(`.ideas button[aria-label="I like ${one}"]`).click(), name);
  const choose = (name) => page.click(`#readers button:text-is("${name}")`);
  must(kind, "does not ask who is reading", await page.evaluate(() => document.getElementById("asker").open));
  if (wanted.length) await page.screenshot({ path: join(out, "phone-who.png") });
  await choose("Tom");
  await rest(page, 200);
  must(kind, "Tom has hearts of somebody else", (await lit(page)) === "");
  must(kind, "Tom is on the page of somebody else", (await pageNow(page)) === "cover");
  await heart("BOTCH");
  await rest(page, 100);
  must(kind, "the heart of Tom is not kept", Boolean(await inStore(page, "like:tom:BOTCH")));
  await page.evaluate(() => document.querySelector("[data-ask]").click());
  await choose("Ian");
  await rest(page, 300);
  must(kind, "Ian does not get the right hearts back", (await lit(page)) === "OOPS");
  must(kind, "Ian does not get the right page back", (await pageNow(page)) === "oops");
  await page.evaluate(() => document.querySelector("[data-ask]").click());
  await page.fill("#name", "Zoë B.");
  await page.press("#name", "Enter");
  await rest(page, 300);
  must(kind, "a newcomer is not kept", (await inStore(page, "reader:zoe-b"))?.name === "Zoë B.");
  must(kind, "a newcomer has hearts already", (await lit(page)) === "");
}
// Without storage the book still works, and does not say that something is saved.
async function storageOff() {
  const page = await open("storage off", { width: 390, height: 760 }, "dark", null);
  must("storage off", "asks who is reading", !(await page.evaluate(() => document.getElementById("asker").open)));
  await page.evaluate(() => document.querySelector(".ideas button").click());
  await rest(page, 100);
  must("storage off", "a heart stays on that is not saved", (await lit(page)) === "");
  must("storage off", "does not say it", /not saved/.test(await page.textContent("#hello")));
}

async function look(kind, viewport, colorScheme) {
  const page = await open(kind, viewport, colorScheme, {
    "reader:ian": { name: "Ian" }, "at:ian": { page: "hundred", down: 0.5 }, "like:ian:OOPS": { name: "OOPS" },
  });
  must(kind, "asks who is reading while there is only one", !(await page.evaluate(() => document.getElementById("asker").open)));
  must(kind, "does not open at the page of last time", (await pageNow(page)) === (kind === "phone" ? "hundred" : "owners"));
  must(kind, "does not scroll to where you were", await page.evaluate(() => {
    const leaf = document.getElementById("hundred");
    return Math.abs(leaf.scrollTop / (leaf.scrollHeight - leaf.clientHeight) - 0.5) < 0.01;
  }));
  if (wanted.length) await page.screenshot({ path: join(out, `${kind}-back.png`) });
  // Fast page turning is written once, when it rests.
  const before = await page.evaluate(() => window.writes);
  for (let turn = 0; turn < 4; turn++) await page.click("#next");
  for (let turn = 0; turn < 3; turn++) await page.click("#back");
  await rest(page, 1500);
  must(kind, "does not keep the new page", (await inStore(page, "at:ian"))?.page === "oops");
  must(kind, "writes too often", (await page.evaluate(() => window.writes)) - before === 1);
  const found = await page.evaluate(async () => {
    const bad = [];
    const all = (what) => [...document.querySelectorAll(what)];
    const twice = (list, what) => {
      for (const one of list.filter((name, at) => list.indexOf(name) !== at)) bad.push(`${what} twice: ${one}`);
    };
    twice(all(".leaf[id]").map((leaf) => leaf.id), "page");
    const names = all(".ideas li").map((item) => ({ item, name: item.querySelector("b").textContent, full: item.querySelector(".full")?.textContent }));
    twice(names.map(({ name }) => name), "name");
    for (const link of all('a[href^="#"]')) if (!document.querySelector(link.getAttribute("href"))) bad.push(`link to nowhere: ${link.getAttribute("href")}`);
    for (const link of all("[data-idea]")) if (!names.some(({ name }) => name === link.dataset.idea)) bad.push(`no such name: ${link.dataset.idea}`);
    for (const { item, name, full } of names) {
      if (/undefined/.test(item.textContent)) bad.push(`a part is missing: ${name}`);
      const spelled = full?.replace("'n'", "N").split(/\s+/).filter((word) => /^[A-Z]/.test(word)).map((word) => word[0]).join("");
      if (full && spelled !== name.replace("-", "")) bad.push(`letters do not fit: ${name} is ${spelled}`);
    }
    for (const leaf of all(".leaf")) {
      if (leaf.scrollWidth > leaf.clientWidth) bad.push(`too wide: ${leaf.id}`);
      if (leaf.id && !leaf.textContent.trim()) bad.push(`empty: ${leaf.id}`);
    }
    // The filter and the hearts really do something.
    const select = document.getElementById("which");
    const showing = (value) => {
      select.value = value;
      select.dispatchEvent(new Event("change"));
      return all(".ideas li").filter((item) => item.offsetParent).length;
    };
    if (showing("all") !== names.length) bad.push("the filter hides names in All");
    if (showing("liked") !== 1) bad.push("the hearts are not read back");
    names[1].item.querySelector("button").click();
    await new Promise((done) => setTimeout(done, 50));
    if (showing("liked") !== 2) bad.push("a new heart is not kept");
    showing("all");
    return { bad, pages: all(".leaf").length, names: names.length };
  });
  wrong.push(...found.bad.map((what) => `${kind}: ${what}`));
  for (const id of wanted) {
    const there = await page.evaluate((to) => {
      const leaf = document.getElementById(to);
      leaf?.scrollIntoView({ behavior: "instant", inline: "start" });
      return Boolean(leaf);
    }, id);
    if (!there) wrong.push(`${kind}: no page called ${id}`);
    await page.waitForTimeout(200);
    await page.screenshot({ path: join(out, `${kind}-${id}.png`) });
  }
  return found;
}
const [{ pages, names }] = await Promise.all([
  look("phone", { width: 390, height: 760 }, "dark"),
  look("desktop", { width: 1280, height: 860 }, "light"),
  readers(),
  storageOff(),
]);
await browser.close();
console.log(`${pages} pages, ${names} names.${wanted.length ? ` Pictures in ${out}` : ""}`);
console.log(wrong.length ? `WRONG:\n${wrong.join("\n")}` : "All good.");
process.exitCode = wrong.length ? 1 : 0;
