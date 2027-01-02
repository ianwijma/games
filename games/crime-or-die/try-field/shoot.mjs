// TRY-OUT for task 12, never merged. Pictures of the towns with the real drawing of the game:
//   node try-field/shoot.mjs above <out dir> [way,way]            each town as a whole, the ways side by side, one sheet for each size
//   node try-field/shoot.mjs spots <out.png> "title" '<json>'     [{ size, seed, way, x, y, height, label }], side by side
// With the graphics card of the machine, or `CPU=1` for swiftshader.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const [, , what, to, ...rest] = process.argv;
const server = await createServer({
  ...{ root: resolve(here, ".."), configFile: false, logLevel: "error", appType: "mpa" },
  server: { port: 0, host: "127.0.0.1", hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const { SIZES, SEEDS, townOf } = await server.ssrLoadModule("/try-field/towns.ts");
await server.listen();
const args = process.env.CPU
  ? ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]
  : ["--use-angle=gl-egl", "--ignore-gpu-blocklist"];
const browser = await chromium.launch({ channel: "chromium", args });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on("pageerror", (e) => console.error("PAGE", String(e)));
page.on("console", (m) => m.type() === "error" && console.error("CONSOLE", m.text()));
await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/cli/page.html`);
await page.waitForFunction(() => window.cod);

const NAMES = { coast: "Now: a coast", bare: "Bare coast", ring: "Field, ring road", open: "Field, no ring road", river: "Field, with a river" };
async function shot({ size, seed, way, x = 0, y = 0, height = 0 }, w, h) {
  const settings = { ...townOf(size, seed, way), "time-of-day": 12, weather: "clear" };
  await page.evaluate(([s, a, b]) => window.cod.load(s, a, b), [settings, w, h]);
  return page.evaluate((c) => window.cod.single(c), { x, y, height });
}
async function sheet(file, title, pictures, columns) {
  const image = await page.evaluate(([t, p, c]) => window.cod.sheet(t, p, c), [title, pictures, columns]);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(image.split(",")[1], "base64"));
  console.log(file);
}

if (what === "above") {
  const ways = (rest[0] ?? "coast,ring,open").split(",");
  for (const size of SIZES) {
    const pictures = [];
    for (const way of ways) {
      for (const seed of SEEDS) {
        const image = await shot({ size, seed, way }, 420, 420);
        pictures.push({ label: `${NAMES[way]}   ${size} km, ${seed}`, image });
      }
    }
    await sheet(resolve(to, `above-${size}km.png`), `${size} km, five seeds, from above`, pictures, SEEDS.length);
  }
} else if (what === "gates") {
  // One gate of every town from close by, and the same spot in each way.
  const { makeCity } = await server.ssrLoadModule("/src/map/generate.ts");
  for (const way of (rest[0] ?? "ring,open").split(",")) {
    const pictures = [];
    for (const size of SIZES) {
      for (const [k, seed] of SEEDS.entries()) {
        const { gates } = makeCity(townOf(size, seed, way)).islands[0].field;
        const g = gates[(k + 2) % gates.length];
        const far = Math.hypot(g.x, g.y);
        const at = { x: g.x - (g.x / far) * 60, y: g.y - (g.y / far) * 60 };
        pictures.push({ label: `${size} km, ${seed}`, image: await shot({ size, seed, way, ...at, height: 330 }, 420, 340) });
      }
    }
    await sheet(resolve(to, `gates-${way}.png`), `${NAMES[way]}: a gate of each town, 330 m high`, pictures, SEEDS.length);
  }
} else {
  const [title, json] = rest;
  const list = JSON.parse(json);
  const [w, h] = (process.env.SIZE ?? "760x560").split("x").map(Number);
  const pictures = [];
  for (const p of list) pictures.push({ label: p.label ?? NAMES[p.way], image: await shot(p, w, h) });
  await sheet(resolve(to), title, pictures, Number(process.env.COLUMNS_ ?? list.length));
}
await browser.close();
await server.close();
process.exit(0);
