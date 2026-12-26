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
async function look(kind, viewport, colorScheme) {
  const page = await browser.newPage({ viewport, colorScheme, reducedMotion: "reduce" });
  page.on("pageerror", (error) => wrong.push(`${kind}: ${error}`));
  // A pretend store, so the hearts can be tried without the server.
  await page.addInitScript(() => {
    const kept = new Map([["like:OOPS", { name: "OOPS" }]]);
    window.pa = { data: {
      set: async (key, value) => {
        if (!/^[A-Za-z0-9._:-]{1,128}$/.test(key)) throw new Error("bad key");
        kept.set(key, value);
      },
      delete: async (key) => kept.delete(key),
      list: async (start) => [...kept].filter(([key]) => key.startsWith(start)).map(([key, value]) => ({ key, value })),
    } };
  });
  await page.goto(new URL("book/index.html", import.meta.url).href);
  await page.evaluate(() => document.fonts.ready);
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
]);
await browser.close();
console.log(`${pages} pages, ${names} names.${wanted.length ? ` Pictures in ${out}` : ""}`);
console.log(wrong.length ? `WRONG:\n${wrong.join("\n")}` : "All good.");
process.exitCode = wrong.length ? 1 : 0;
