// The map generator from the command line: look around, take pictures and compare versions.
// Run `npm run map -w @games/crime-or-die -- help`.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const HELP = `The Crime or Die map generator, without the site.

  npm run map -w @games/crime-or-die -- <command> [what] [options]

Commands
  shot <where>...      One picture per place. No place: the whole map.
  tour                 Pictures of every sort of place, glued into sheets. Start here.
  save <name>          Keeps the pictures of a tour, to compare with later.
  compare <name>       The saved pictures next to the same spots now.
  places [kind]        What there is to see, or the places of one kind with their links.
  info                 The map in numbers.
  presets              Every preset as a whole map, glued into sheets.
  score                How good the map is to play on, rule by rule. --seeds 20: the mean of 20 maps.
  crowd                How full every preset is, compared with the first one. 1.00 is just as full.
  link                 The same map as a link for the page, and as a command. Works both ways.
  check                Looks for mistakes on many maps: overlaps, things inside walls, empty land.
  browsers             Is the map the same in Chromium, Firefox and WebKit?
  level save <file>    Keeps this map as a level file, that never changes. --name: what it is called.
  level info <file>    What is in a level file, and whether its settings still give the same map.
  settings [words]     Every setting with its range.
  guide                A web page about this tool, with a builder for commands and links.

Where
  street:downtown      A place by kind. "places" lists them all. Add #2 for the second one, #3…
  300,-200,180         Coordinates, as on the page: x, y and how many metres you see.
  all                  The whole map.

Which map
  --preset <name>      A built-in preset, or --preset-file <file> for an exported one.
  --link <link>        A link from the page, whole or from the "?". Its spot is used when you name
                       no place. You can also paste the link as a loose word.
  --level <file>       The map in a level file: for shot, tour, places, info and score.
  --<setting> <value>  Any setting by its full name, the same name as in the link:
                       ?island-count=4&time-of-day=12 is --island-count 4 --time-of-day 12.

Pictures
  --as <who>           walker (55 m), driver (150 m) or bird (600 m). Default: walker.
  --height <metres>    Exactly this much from top to bottom.
  --size <w>x<h>       Of one picture. Default 640x400.
  --columns <n>        In a sheet. Default 3.
  --each <n>           How many places of each kind in a tour. Default 1.
  --only <words>       A tour of only these kinds: --only alley,park
  --by kind            For compare: the same kind of place, not the same spot.
  --out <file or dir>  Default: ~/.cache/crime-map
  --seeds <n>          For check and score: how many maps. Default 20, and 1 for score.
  --from <n>           For check: start at this map, to run several parts side by side. Default 0.
  --site <address>     For guide: the map page its links open.
`;

const HEIGHTS = { walker: 55, driver: 150, bird: 600 };
/** One picture for every sort of place in the guide. */
const GUIDE_PLACES = (
  "alley:poor-side bridge:suspension building:downtown coast:cliff corner:leisure-coast " +
  "design:strip-mall empty:waterfront island park:sports road:highway spot:gantry street:rich-side " +
  "stop:express stop:bus-station park:farmland place:bank airport"
).split(" ");
const here = dirname(fileURLToPath(import.meta.url));
/** "--name value" pairs and loose words. Every option takes a value, so -300,20,55 stays a word. */
const flags = {};
const words = [];
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (/^(https?:|\?)/.test(args[i])) flags.link = args[i];
  else if (!args[i].startsWith("--")) words.push(args[i]);
  else if (args[i + 1] === undefined || args[i + 1].startsWith("--"))
    flags[args[i].slice(2)] = true;
  else flags[args[i].slice(2)] = args[++i];
}
const [command = "help", ...rest] = words;
const OWN =
  "as height size columns each only by out seeds from site preset preset-file link level name".split(
    " ",
  );
/** The commands that can look at a level. The others make maps of their own. */
const WITH_LEVEL = ["shot", "tour", "places", "info", "score"];

function fail(why) {
  console.error(why);
  process.exit(1);
}

const server = await createServer({
  root: resolve(here, ".."),
  configFile: false,
  logLevel: "error",
  appType: "mpa",
  server: { port: 0, host: "127.0.0.1", hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
// As the site on your own machine calls itself, so that one knows our links for its own: `apps/web/src/release.ts`.
const { version } = JSON.parse(readFileSync(resolve(here, "../../../package.json"), "utf8"));
process.env.NEXT_PUBLIC_RELEASE ||= `${version}-dev`;
const cod = await server.ssrLoadModule("/cli/node.ts");

function readSettings() {
  let settings = cod.defaults();
  let spot = null;
  if (flags.link) {
    const link = String(flags.link);
    settings = cod.fromQuery(link.slice(link.indexOf("?"))).settings;
    if (settings["view-height"] > 0) {
      spot = { x: settings["view-x"], y: settings["view-y"], height: settings["view-height"] };
    }
  }
  if (flags.preset) {
    const wanted = String(flags.preset).toLowerCase();
    const preset = cod.PRESETS.find((p) => p.name.toLowerCase() === wanted);
    if (!preset)
      fail(`No preset "${flags.preset}". There is: ${cod.PRESETS.map((p) => p.name).join(", ")}`);
    Object.assign(settings, preset.settings);
  }
  if (flags["preset-file"]) {
    const file = JSON.parse(readFileSync(String(flags["preset-file"]), "utf8"));
    for (const [name, value] of Object.entries(file.settings ?? {})) {
      const s = cod.findSetting(name);
      if (s) settings[name] = cod.tidy(s, value);
    }
  }
  for (const [name, value] of Object.entries(flags)) {
    if (OWN.includes(name)) continue;
    const s = cod.findSetting(name);
    if (!s) fail(`No option or setting called --${name}. Try "settings ${name.split("-")[0]}".`);
    settings[name] = cod.tidy(s, value === true ? "yes" : value);
  }
  return { settings, spot };
}

const { settings, spot } = readSettings();
/** A path as it was typed: npm starts this script in the folder of the game. */
const fromHere = (path) => resolve(process.env.INIT_CWD ?? process.cwd(), String(path));
/** Only what decides the map. */
const mapPart = (all) => Object.fromEntries(cod.MAP_SETTINGS.map((s) => [s.name, all[s.name]]));

async function readLevel(file) {
  const path = fromHere(file);
  if (!existsSync(path)) fail(`There is no file ${path}`);
  const bytes = readFileSync(path);
  try {
    return { ...(await cod.openLevel(bytes)), bytes };
  } catch (error) {
    return fail(`${path}\n${error.message}`);
  }
}
async function givenLevel() {
  if (flags.level === undefined) return null;
  if (!WITH_LEVEL.includes(command)) {
    fail(`"${command}" does not take a level. These do: ${WITH_LEVEL.join(", ")}.`);
  }
  if (flags.level === true) fail("Which file? --level my-city.codmap");
  const map = cod.MAP_SETTINGS.map((s) => s.name);
  const other = [...map, "preset", "preset-file", "link", "seeds"].filter((name) => name in flags);
  if (other.length > 0) fail(`A level is one finished map. Leave out --${other.join(", --")}.`);
  return readLevel(flags.level);
}
const level = await givenLevel();
if (level) Object.assign(settings, mapPart(level.settings));
/** The map that all of this is about. */
const theCity = () => level?.city ?? cod.makeCity(settings);
const [width, height] = String(flags.size ?? "640x400")
  .split("x")
  .map(Number);
const eyes = Number(flags.height) || HEIGHTS[flags.as ?? "walker"] || fail(`Who is "${flags.as}"?`);
const outDir = join(homedir(), ".cache", "crime-map");

function outFile(name) {
  const wanted = flags.out && String(flags.out);
  const file = fromHere(wanted?.endsWith(".png") ? wanted : join(wanted ?? outDir, `${name}.png`));
  mkdirSync(dirname(file), { recursive: true });
  return file;
}
function write(name, image) {
  const file = outFile(name);
  writeFileSync(file, Buffer.from(image.split(",")[1], "base64"));
  console.log(file);
}
const linkTo = (c) =>
  cod.toQuery(
    {
      ...settings,
      "view-x": Math.round(c.x),
      "view-y": Math.round(c.y),
      "view-height": Math.round(c.height),
    },
    { changedOnly: true },
  );
/** What differs from the normal settings, the way you type it. */
function asOptions(all) {
  const quote = (v) => (/^[\w.-]+$/.test(String(v)) ? v : `"${v}"`);
  return Object.entries(all)
    .filter(([name, v]) => v !== cod.findSetting(name).value)
    .map(([name, v]) => `--${name} ${v === true ? "yes" : v === false ? "no" : quote(v)}`)
    .join(" ");
}
const label = (kind, c) =>
  `${kind}   ${Math.round(c.x)}, ${Math.round(c.y)}, ${Math.round(c.height)}`;

/** Finds the browsers Playwright downloaded before, also when its own version moved on. */
function browserPath(name) {
  const home = join(homedir(), ".cache", "ms-playwright");
  const inside = {
    chromium: "chrome-linux64/chrome",
    firefox: "firefox/firefox",
    webkit: "pw_run.sh",
  };
  const dirs = existsSync(home) ? readdirSync(home).filter((d) => d.startsWith(`${name}-`)) : [];
  return dirs
    .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
    .map((d) => join(home, d, inside[name]))
    .find(existsSync);
}
async function openPage(name = "chromium") {
  const playwright = await import("playwright");
  // Drawn by the processor. A virtual machine that lends out its graphics card can hang on this.
  const args = ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"];
  const browser = await playwright[name].launch({
    executablePath: browserPath(name),
    args: name === "chromium" ? args : [],
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on("pageerror", (e) => console.error(String(e)));
  page.on("console", (m) => m.type() === "error" && console.error(m.text()));
  if (!server.httpServer?.listening) await server.listen();
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/cli/page.html`);
  await page.waitForFunction(() => window.cod);
  return { browser, page };
}
const load = (page) =>
  level
    ? page.evaluate(
        ([file, s, w, h]) => window.cod.open(file, s, w, h),
        [level.bytes.toString("base64"), settings, width, height],
      )
    : page.evaluate(([s, w, h]) => window.cod.load(s, w, h), [settings, width, height]);

/** "street:downtown#2", "300,-200,180" or "all" as a camera with a label. */
function whereIs(text, places) {
  if (text === "all") return { label: "all", camera: { x: 0, y: 0, height: 0 } };
  const numbers = text.split(",").map(Number);
  if (numbers.length >= 2 && numbers.every(Number.isFinite)) {
    const camera = { x: numbers[0], y: numbers[1], height: numbers[2] || eyes };
    return { label: label("", camera).trim(), camera };
  }
  const [kind, nth = "1"] = text.split("#");
  const found = cod.placesLike(places, kind)[Number(nth) - 1];
  if (!found) fail(`No ${text} on this map. "places" shows what there is.`);
  const own = flags.height || flags.as ? undefined : found.height;
  const camera = { x: found.x, y: found.y, height: own ?? eyes };
  return { label: label(found.kind, camera), camera };
}

function tourPictures(places) {
  const only = flags.only && String(flags.only).split(",");
  const each = Number(flags.each ?? 1);
  const kinds = only
    ? [...new Set(places.map((p) => p.kind))].filter((k) => only.some((w) => k.includes(w))).sort()
    : cod.TOUR;
  return kinds.flatMap((kind) =>
    cod
      .placesLike(places, kind)
      .slice(0, each)
      .map((_, i) => whereIs(`${kind}#${i + 1}`, places)),
  );
}

const commands = {
  help: () => console.log(HELP),

  settings() {
    for (const s of cod.ALL_SETTINGS) {
      const text = `${s.name} ${s.label} ${s.group}`.toLowerCase();
      if (!rest.every((w) => text.includes(w.toLowerCase()))) continue;
      const range =
        s.kind === "number"
          ? `${s.value} ${s.unit ?? ""} (${s.low} to ${s.high}, at most ${s.max})`
          : s.kind === "choice"
            ? `${s.value} (${[...s.options.map((o) => o.value), ...(s.more ? [`${s.more.example}…`] : [])].join(", ")})`
            : String(s.value);
      console.log(`--${s.name.padEnd(32)} ${s.group}: ${s.label}. ${range}`);
    }
  },

  info() {
    const start = performance.now();
    const city = theCity();
    const ms = performance.now() - start;
    const sum = (pick) => city.islands.reduce((n, i) => n + pick(i), 0);
    const from = level ? `from the level ${level.name}` : `made in ${ms.toFixed(0)} ms`;
    console.log(`code ${city.code}, ${from}`);
    console.log(`${city.islands.length} islands, ${city.bridges.length} bridges`);
    console.log(
      `${sum((i) => i.blocks.kind.length)} blocks, ${sum((i) => i.lots.kind.length)} lots`,
    );
    cod.ZONES.forEach((zone, z) => {
      const n = sum((i) => i.buildingZone.filter((k) => k === z).length);
      if (n === 0) return;
      const designs = cod.DESIGNS.map(({ name }, d) => ({
        name,
        n: sum((i) => i.buildingKind.filter((k, b) => k === d && i.buildingZone[b] === z).length),
      }));
      const top = designs.filter((d) => d.n > 0).sort((a, b) => b.n - a.n);
      const list = top.map((d) => `${d.name} ${Math.round((d.n / n) * 100)}%`).join(", ");
      console.log(`  ${zone.padEnd(14)} ${n} buildings: ${list}`);
    });
    console.log(`  bridges: ${city.bridges.map((b) => b.kind).join(", ")}`);
    for (const system of cod.SYSTEMS) {
      const lines = sum((i) => i.transit.lines.filter((l) => l.system === system).length);
      const stops = sum((i) => i.transit.stops.filter((s) => s.system === system).length);
      if (lines > 0) console.log(`  ${system.padEnd(14)} ${lines} lines, ${stops} stops`);
    }
    for (const [name, kind] of Object.entries(cod.SPOT)) {
      const n = sum((i) => i.spotKind.filter((k) => k === kind).length);
      if (n > 0) console.log(`  ${name.padEnd(14)} ${n}`);
    }
    // A link makes a map from settings, and a level does not follow those.
    if (!level) console.log(linkTo({ x: 0, y: 0, height: 0 }));
  },

  score() {
    const count = Number(flags.seeds ?? 1);
    const from = Number(flags.from ?? 0);
    const all = [];
    let slowest = 0;
    for (let i = from; i < from + count; i++) {
      const s = count > 1 ? { ...settings, seed: `score-${i}` } : settings;
      const city = count > 1 ? cod.makeCity(s) : theCity();
      const start = performance.now();
      all.push(cod.scoreMap(city, s));
      slowest = Math.max(slowest, performance.now() - start);
    }
    const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
    const totals = all.map((a) => a.total);
    console.log(
      count > 1
        ? `${count} maps: ${Math.round(mean(totals))} of 100, from ${Math.min(...totals)} to ${Math.max(...totals)}. Slowest ${Math.round(slowest)} ms`
        : `${totals[0]} of 100, worked out in ${Math.round(slowest)} ms`,
    );
    const names = [...new Set(all.flatMap((a) => a.checks.map((c) => c.name)))];
    for (const name of names) {
      const own = all.flatMap((a) => a.checks.filter((c) => c.name === name));
      const [first] = own;
      const part = `${Math.round(mean(own.map((c) => c.score)) * 100)}%`;
      const kind = first.must ? "must" : `×${first.weight}`;
      const found = own.slice(0, 6).map((c) => c.found);
      const worst = own.find((c) => c.spots.length > 0)?.spots[0];
      const where =
        count === 1 && worst ? `  ${Math.round(worst.x)},${Math.round(worst.y)},400` : "";
      console.log(
        `${part.padStart(5)} ${kind.padEnd(5)} ${name.padEnd(36)} ${found.join(" | ")}  (${first.wanted})${where}`,
      );
    }
  },

  crowd() {
    const kinds = ["street-lamps", "garden-trees", "park-trees"];
    const roomOf = (s) => {
      const { lines } = cod.measure(cod.makeCity(s).islands);
      return kinds.map((name) => lines[cod.THINGS.findIndex((t) => t.setting === name)].all);
    };
    const normal = roomOf(cod.defaults());
    console.log("How full it is, and between brackets the numbers for crowd() that make it 1.00");
    for (const p of cod.PRESETS) {
      const s = { ...cod.defaults(), ...p.settings };
      const room = roomOf(s);
      const parts = kinds.map((name, k) => {
        const land = room[k] / normal[k];
        const full = s[name] / cod.defaults()[name] / land;
        return `${name} ${full.toFixed(2)} (${land.toFixed(2)})`;
      });
      console.log(`${p.name.padEnd(24)} ${parts.join("  ")}`);
    }
  },

  async presets() {
    const { browser, page } = await openPage();
    const pictures = [];
    for (const p of cod.PRESETS) {
      const s = { ...cod.defaults(), ...p.settings, ...changedSettings() };
      const code = await page.evaluate(([s, w, h]) => window.cod.load(s, w, h), [s, width, height]);
      const image = await page.evaluate((c) => window.cod.single(c), { x: 0, y: 0, height: 0 });
      pictures.push({ label: `${p.name}   ${p.like ? `like ${p.like}` : ""}   ${code}`, image });
    }
    const columns = Number(flags.columns ?? 4);
    for (let i = 0; i * columns * 3 < pictures.length; i++) {
      const part = pictures.slice(i * columns * 3, (i + 1) * columns * 3);
      const image = await page.evaluate(
        ([t, p, c]) => window.cod.sheet(t, p, c),
        ["Presets", part, columns],
      );
      write(`presets-${i + 1}`, image);
    }
    await browser.close();
  },

  link() {
    const c = spot ?? { x: 0, y: 0, height: 0 };
    console.log(`Page      /crime-or-die/map/${linkTo(c)}`);
    console.log(`Command   npm run map -w @games/crime-or-die -- tour ${asOptions(settings)}`);
  },

  async level() {
    const [what, file] = rest;
    if (!["save", "info"].includes(what) || !file) fail("level save <file>, or level info <file>");
    const size = (bytes) => `${(bytes.length / 1e6).toFixed(2)} MB`;
    if (what === "save") {
      const path = fromHere(file.endsWith(".codmap") ? file : `${file}.codmap`);
      const name = String(flags.name ?? basename(path, ".codmap"));
      const city = cod.makeCity(settings);
      const bytes = await cod.packLevel(city, { name, settings: mapPart(settings) });
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, bytes);
      console.log(`${name}, code ${city.code}, ${size(bytes)}\n${path}`);
      return;
    }
    const start = performance.now();
    const { name, code, maker, city, bytes, ...saved } = await readLevel(file);
    const nameOf = ({ generator, release }) => release ?? `generator ${generator}`;
    const ms = performance.now() - start;
    const buildings = city.islands.reduce((n, i) => n + i.buildingKind.length, 0);
    const now = cod.makeCity({ ...cod.defaults(), ...saved.settings }).code;
    console.log(`${name}, code ${code}, ${size(bytes)}, opened in ${ms.toFixed(0)} ms`);
    console.log(`${city.islands.length} islands, ${buildings} buildings`);
    console.log(`Made by ${nameOf(maker)}. This is ${nameOf(cod.MAKER)}.`);
    console.log(`Its settings ${now === code ? "still give the same map" : `now give ${now}`}.`);
    console.log(`Settings  ${asOptions(saved.settings) || "all as normal"}`);
  },

  places() {
    const places = cod.allPlaces(theCity());
    if (rest.length === 0) {
      const count = new Map();
      for (const p of places) count.set(p.kind, (count.get(p.kind) ?? 0) + 1);
      for (const [kind, n] of [...count].sort()) console.log(`${String(n).padStart(6)}  ${kind}`);
      return;
    }
    cod
      .placesLike(places, rest[0])
      .slice(0, Number(flags.each ?? 5))
      .forEach((p, i) => {
        const c = { x: p.x, y: p.y, height: p.height ?? eyes };
        const where = `${Math.round(c.x)},${Math.round(c.y)},${Math.round(c.height)}`;
        console.log(`${rest[0]}#${i + 1}  ${where}${level ? "" : `  ${linkTo(c)}`}`);
      });
  },

  async shot() {
    const places = cod.allPlaces(theCity());
    const wanted = rest.length > 0 ? rest.map((w) => whereIs(w, places)) : [];
    if (wanted.length === 0) {
      wanted.push(spot ? { label: "spot", camera: spot } : whereIs("all", places));
    }
    const { browser, page } = await openPage();
    await load(page);
    for (const [i, { label: name, camera }] of wanted.entries()) {
      const image = await page.evaluate((c) => window.cod.single(c), camera);
      const file = (rest[i] ?? name).replace(/[^a-z0-9-]+/gi, "-").replace(/^-|-$/g, "");
      write(`shot-${file}`, image);
    }
    await browser.close();
  },

  async tour() {
    const pictures = tourPictures(cod.allPlaces(theCity()));
    const { browser, page } = await openPage();
    const code = await load(page);
    const columns = Number(flags.columns ?? 3);
    const perSheet = columns * 3;
    for (let i = 0; i * perSheet < pictures.length; i++) {
      const part = pictures.slice(i * perSheet, (i + 1) * perSheet);
      const title = `Tour of ${code}, ${flags.as ?? "walker"}`;
      const image = await page.evaluate(
        ([t, p, c]) => window.cod.sheet(t, p, c),
        [title, part, columns],
      );
      write(`tour-${flags.as ?? "walker"}-${i + 1}`, image);
    }
    await browser.close();
  },

  async save() {
    const name = rest[0] ?? fail("Give it a name: save before");
    const pictures = tourPictures(cod.allPlaces(cod.makeCity(settings)));
    const { browser, page } = await openPage();
    const code = await load(page);
    for (const p of pictures) p.image = await page.evaluate((c) => window.cod.single(c), p.camera);
    const file = join(outDir, "saved", `${name}.json`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ code, settings, width, height, pictures }));
    console.log(`${pictures.length} pictures of ${code} kept as "${name}"`);
    await browser.close();
  },

  async compare() {
    const name = rest[0] ?? fail("Compare with what? compare before");
    const file = join(outDir, "saved", `${name}.json`);
    if (!existsSync(file)) fail(`Nothing saved as "${name}". Use "save ${name}" first.`);
    const saved = JSON.parse(readFileSync(file, "utf8"));
    const { browser, page } = await openPage();
    const code = await page.evaluate(
      ([s, w, h]) => window.cod.load(s, w, h),
      // Settings that are newer than the saved pictures get their defaults.
      [
        flags.by === "kind"
          ? settings
          : { ...cod.defaults(), ...saved.settings, ...changedSettings() },
        saved.width,
        saved.height,
      ],
    );
    const only = flags.only && String(flags.only).split(",");
    const kept = saved.pictures.filter((p) => !only || only.some((w) => p.label.includes(w)));
    // On a map that changed a lot the same spot is something else: then compare kind with kind.
    const now = flags.by === "kind" ? cod.allPlaces(cod.makeCity(settings)) : null;
    const kindOf = (p) => p.label.split(" ")[0];
    const pairs = kept.flatMap((p, i) => {
      const nth = kept.slice(0, i + 1).filter((q) => kindOf(q) === kindOf(p)).length;
      const camera = now ? whereIs(`${kindOf(p)}#${nth}`, now).camera : p.camera;
      return [
        { ...p, label: `Before: ${p.label}` },
        { camera, label: "After" },
      ];
    });
    const columns = Number(flags.columns ?? 2) * 2;
    const perSheet = columns * 3;
    const title = `${name}: ${saved.code} and now ${code}`;
    for (let i = 0; i * perSheet < pairs.length; i++) {
      const part = pairs.slice(i * perSheet, (i + 1) * perSheet);
      const image = await page.evaluate(
        ([t, p, c]) => window.cod.sheet(t, p, c),
        [title, part, columns],
      );
      write(`compare-${name}-${i + 1}`, image);
    }
    await browser.close();
  },

  check() {
    const total = new Map();
    const count = Number(flags.seeds ?? 20);
    const from = Number(flags.from ?? 0);
    let slowest = 0;
    for (let i = from; i < from + count; i++) {
      const preset = cod.PRESETS[i % cod.PRESETS.length];
      const s = flags.preset || flags.link ? settings : { ...settings, ...preset.settings };
      const start = performance.now();
      const city = cod.makeCity({ ...s, seed: `check-${i}` });
      slowest = Math.max(slowest, performance.now() - start);
      for (const f of cod.inspect(city)) {
        const t = total.get(f.what) ?? { count: 0, maps: 0, first: "" };
        t.count += f.count;
        t.maps++;
        t.first ||= `--preset "${preset.name}" --seed check-${i} ${f.x},${f.y},120`;
        total.set(f.what, t);
      }
    }
    for (const [what, t] of [...total].sort((a, b) => b[1].count - a[1].count)) {
      console.log(
        `${String(t.count).padStart(6)}  on ${t.maps} maps  ${what}\n          shot ${t.first}`,
      );
    }
    console.log(
      `${count} maps, slowest ${slowest.toFixed(0)} ms${total.size === 0 ? ", nothing wrong" : ""}`,
    );
  },

  /** The page is `guide.html` with the real settings, presets, places and pictures filled in. */
  async guide() {
    const dir = resolve(String(flags.out ?? join(outDir, "guide")));
    mkdirSync(dir, { recursive: true });
    const places = cod.allPlaces(cod.makeCity(settings));
    const count = new Map();
    for (const { kind } of places) count.set(kind, (count.get(kind) ?? 0) + 1);
    const { browser, page } = await openPage();
    await load(page);
    const pictures = [];
    const take = async (name, camera, more) => {
      const image = await page.evaluate((c) => window.cod.single(c), camera);
      const file = `${name.replace(/[^a-z0-9]+/gi, "-")}.png`;
      writeFileSync(join(dir, file), Buffer.from(image.split(",")[1], "base64"));
      pictures.push({ file, height: camera.height, ...more });
    };
    const [street] = cod.placesLike(places, "street:waterfront");
    for (const [who, height] of Object.entries(HEIGHTS)) {
      await take(who, { x: street.x, y: street.y, height }, { who });
    }
    for (const kind of GUIDE_PLACES) {
      const { camera } = whereIs(count.has(kind) ? kind : kind.split(":")[0], places);
      await take(kind, camera, { kind });
    }
    await browser.close();
    /** The lines of one part of the help text: what you type and what it does. */
    const part = (title) =>
      HELP.split(`\n${title}\n`)[1]
        .split("\n\n")[0]
        .split("\n")
        .map((line) => line.trim().split(/ {2,}/))
        .filter(([, what]) => what);
    const data = {
      maker: cod.MAKER,
      site: String(flags.site ?? "http://localhost:3000/crime-or-die/map/"),
      heights: HEIGHTS,
      settings: cod.ALL_SETTINGS.filter((s) => s.group !== "View"),
      presets: cod.PRESETS,
      commands: part("Commands").map(([typed, what]) => {
        const [name, ...takes] = typed.split(" ");
        return { name, takes: takes.join(" "), what };
      }),
      options: part("Pictures").map(([name, what]) => ({ name, what })),
      kinds: [...count].sort().map(([kind, n]) => ({ kind, n })),
      pictures,
    };
    const json = JSON.stringify(data).replaceAll("<", "\\u003c");
    const html = readFileSync(join(here, "guide.html"), "utf8");
    writeFileSync(
      join(dir, "index.html"),
      html.replace('"GUIDE_DATA"', () => json),
    );
    console.log(join(dir, "index.html"));
  },

  async browsers() {
    const codes = {};
    for (const name of ["chromium", "firefox", "webkit"]) {
      const { browser, page } = await openPage(name);
      codes[name] = await load(page);
      await browser.close();
    }
    console.log(
      Object.entries(codes)
        .map(([n, c]) => `${n} ${c}`)
        .join(", "),
    );
    if (new Set(Object.values(codes)).size > 1) fail("The maps are different!");
    console.log("The same map everywhere.");
  },
};

/** Only the settings given on the command line. */
function changedSettings() {
  return Object.fromEntries(
    Object.keys(flags)
      .filter((k) => cod.findSetting(k))
      .map((k) => [k, settings[k]]),
  );
}

try {
  await (commands[command] ?? (() => fail(`No command "${command}".\n\n${HELP}`)))();
} finally {
  await server.close();
}
