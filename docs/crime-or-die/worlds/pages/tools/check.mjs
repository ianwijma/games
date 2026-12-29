// Opens every chapter of a page in a locked frame, like the artifact server does, and starts every live map.
// Usage: node check.mjs <folder made by publish.mjs> <desktop|phone> [folder for pictures]
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [folder, kind = "desktop", shots = ""] = process.argv.slice(2);
const root = resolve(folder);
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const { chromium } = createRequire(join(repo, "games/crime-or-die/package.json"))("playwright");
const browsers = join(homedir(), ".cache/ms-playwright");
const executablePath = readdirSync(browsers)
  .filter((d) => d.startsWith("chromium-"))
  .map((d) => join(browsers, d, "chrome-linux64/chrome"))
  .filter(existsSync)
  .pop();
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webp": "image/webp",
};
let wrong = 0;
const bad = (...what) => {
  wrong++;
  console.log("WRONG", ...what);
};
const server = createServer((ask, answer) => {
  const path = decodeURIComponent(ask.url.split("?")[0]);
  if (path === "/") {
    answer.setHeader("content-type", "text/html");
    answer.end(
      `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0"><iframe sandbox="allow-scripts allow-popups allow-modals allow-forms" src="/page/index.html" style="border:0;width:100vw;height:100vh"></iframe>`,
    );
    return;
  }
  const file = join(root, path.replace("/page/", ""));
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    const icon = path.includes("favicon");
    if (!icon) bad("not there:", path);
    answer.statusCode = icon ? 204 : 404;
    answer.end();
    return;
  }
  answer.setHeader("content-type", TYPES[extname(file)] ?? "application/octet-stream");
  answer.setHeader("access-control-allow-origin", "*");
  createReadStream(file).pipe(answer);
}).listen(0);

// Never the graphics card: that hangs on the development machine.
const browser = await chromium.launch({
  executablePath,
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const phone = kind === "phone";
const page = await browser.newPage({
  viewport: phone ? { width: 390, height: 800 } : { width: 1280, height: 860 },
  hasTouch: phone,
  isMobile: phone,
  colorScheme: phone ? "light" : "dark",
});
page.on("pageerror", (e) => bad(String(e).slice(0, 300)));
page.on("console", (m) => m.type() === "error" && bad("console:", m.text().slice(0, 300)));
await page.goto(`http://localhost:${server.address().port}/`);
const frame = page.frames()[1];
await frame.locator("section.on").waitFor();
if (shots) mkdirSync(shots, { recursive: true });
const ids = await frame.locator("section").evaluateAll((all) => all.map((s) => s.id));
for (const [i, id] of ids.entries()) {
  if (i > 0) await frame.locator(".turn button").nth(1).click();
  await page.waitForTimeout(400);
  const wide = await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 0) bad(id, "scrolls sideways", wide);
  if (shots) await page.screenshot({ path: join(shots, `${kind}-${id}.png`) });
  const live = frame.locator("section.on .live");
  for (let k = 0; k < (await live.count()); k++) {
    const one = live.nth(k);
    await one.scrollIntoViewIfNeeded();
    await one.locator(".go").click();
    try {
      await one.locator(".tools").waitFor({ timeout: 15_000 });
      await frame.waitForFunction(
        () => window.liveNow?.city && document.querySelector(".live .note")?.textContent === "",
        null,
        { timeout: 45_000 },
      );
      await one.getByRole("button", { name: "Drive" }).click();
      await frame.waitForFunction(
        () => document.querySelector(".live .meter")?.textContent !== "",
        null,
        { timeout: 20_000 },
      );
      await one.getByRole("button", { name: "Stop driving" }).click();
      await page.waitForTimeout(700);
      if (shots) await one.screenshot({ path: join(shots, `${kind}-${id}-live${k}.png`) });
      console.log("ok", id, "live map", k + 1);
    } catch (e) {
      bad(id, "live map", k + 1, String(e).split("\n")[0]);
    }
    await one.getByRole("button", { name: "Close", exact: true }).click();
  }
  console.log("ok", id);
}
await browser.close();
server.close();
console.log(wrong === 0 ? "All good" : `${wrong} wrong`);
process.exitCode = wrong === 0 ? 0 : 1;
