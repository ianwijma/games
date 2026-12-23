// The map generator from the command line: look around, take pictures and compare versions.
// Run `npm run map -w @games/crime-or-die -- help`.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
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
  crowd                How full every preset is, compared with the first one. 1.00 is just as full.
  link                 The same map as a link for the page, and as a command. Works both ways.
  check                Looks for mistakes on many maps: overlaps, things inside walls, empty land.
  browsers             Is the map the same in Chromium, Firefox and WebKit?
  settings [words]     Every setting with its range.
  guide                A web page about this tool, with a builder for commands and links.
  real <lat,lon>       A real place as a map, from OpenStreetMap. --km 2.4 is how wide, --stretch 1.3
                       makes it bigger than life, --name is what it is called. After it: x,y,height
                       for more pictures. The data is kept, so a second time asks nobody.
                       --km 150 is a whole island. --mountains 2 makes them twice as high.
                       --weather local, rain, storm, snow, sandstorm, fog or ash. --straight: no
                       hairpins.
  sketch <file>        A map saved on the drawing page. Also "zones" and "landmarks" (each one once),
                       "example" and "mountain".

Where
  street:downtown      A place by kind. "places" lists them all. Add #2 for the second one, #3…
  300,-200,180         Coordinates, as on the page: x, y and how many metres you see.
  all                  The whole map.

Which map
  --preset <name>      A built-in preset, or --preset-file <file> for an exported one.
  --link <link>        A link from the page, whole or from the "?". Its spot is used when you name
                       no place. You can also paste the link as a loose word.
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
  --seeds <n>          For check: how many maps. Default 20.
  --site <address>     For guide: the map page its links open.
`;

const HEIGHTS = { walker: 55, driver: 150, bird: 600 };
/** One picture for every sort of place in the guide. */
const GUIDE_PLACES = (
  "alley:poor-side bridge:suspension building:downtown coast:cliff corner:leisure-coast " +
  "design:strip-mall empty:waterfront island park:sports road:highway spot:gantry street:rich-side"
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
const OWN = (
  "as height size columns each only by out seeds site preset preset-file link km stretch name " +
  "mountains weather straight"
).split(" ");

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
  // Several of these can run at once, so each keeps its own prepared packages.
  cacheDir: join(tmpdir(), `crime-map-${process.pid}`),
  optimizeDeps: { noDiscovery: true, include: ["clipper-lib"] },
});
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
const [width, height] = String(flags.size ?? "640x400")
  .split("x")
  .map(Number);
const eyes = Number(flags.height) || HEIGHTS[flags.as ?? "walker"] || fail(`Who is "${flags.as}"?`);
const outDir = join(homedir(), ".cache", "crime-map");

function outFile(name) {
  const wanted = flags.out && String(flags.out);
  const path = wanted?.endsWith(".png") ? wanted : join(wanted ?? outDir, `${name}.png`);
  const file = isAbsolute(path) ? path : resolve(process.env.INIT_CWD ?? process.cwd(), path);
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
  page.evaluate(([s, w, h]) => window.cod.load(s, w, h), [settings, width, height]);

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
            ? `${s.value} (${s.options.map((o) => o.value).join(", ")})`
            : String(s.value);
      console.log(`--${s.name.padEnd(32)} ${s.group}: ${s.label}. ${range}`);
    }
  },

  info() {
    const start = performance.now();
    const city = cod.makeCity(settings);
    const ms = performance.now() - start;
    const sum = (pick) => city.islands.reduce((n, i) => n + pick(i), 0);
    console.log(`code ${city.code}, made in ${ms.toFixed(0)} ms`);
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
    for (const [name, kind] of Object.entries(cod.SPOT)) {
      const n = sum((i) => i.spotKind.filter((k) => k === kind).length);
      if (n > 0) console.log(`  ${name.padEnd(14)} ${n}`);
    }
    console.log(linkTo({ x: 0, y: 0, height: 0 }));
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
    const changed = Object.entries(settings).filter(([k, v]) => v !== cod.findSetting(k).value);
    const c = spot ?? { x: 0, y: 0, height: 0 };
    console.log(`Page      /crime-or-die/map/${linkTo(c)}`);
    const quote = (v) => (/^[\w.-]+$/.test(String(v)) ? v : `"${v}"`);
    const words = changed.map(
      ([k, v]) => `--${k} ${v === true ? "yes" : v === false ? "no" : quote(v)}`,
    );
    console.log(`Command   npm run map -w @games/crime-or-die -- tour ${words.join(" ")}`);
  },

  places() {
    const places = cod.allPlaces(cod.makeCity(settings));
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
        console.log(
          `${rest[0]}#${i + 1}  ${Math.round(c.x)},${Math.round(c.y)},${Math.round(c.height)}  ${linkTo(c)}`,
        );
      });
  },

  async shot() {
    const places = cod.allPlaces(cod.makeCity(settings));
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
    const pictures = tourPictures(cod.allPlaces(cod.makeCity(settings)));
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
    let slowest = 0;
    for (let i = 0; i < count; i++) {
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
      generator: cod.GENERATOR_VERSION,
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

  async real() {
    const [lat, lon] = (rest[0] ?? fail("Where? real 52.3702,4.8952")).split(",").map(Number);
    const width = Number(flags.km ?? 2.4) * 1000;
    const name = String(flags.name ?? "Real place");
    // A whole island becomes 9 km of map, a neighbourhood is a bit bigger than life.
    const stretch = Number(flags.stretch ?? Math.min(1.3, 9000 / width));
    const place = { name, lat, lon, width, height: width, stretch };
    const kept = (what) => join(outDir, "osm", `${lat},${lon},${width}-${what}.json`);
    mkdirSync(join(outDir, "osm"), { recursive: true });
    const getMap = async () => {
      // Node gives up on an address after a quarter of a second, too soon for the other side of
      // the world.
      setDefaultAutoSelectFamilyAttemptTimeout(5000);
      let why = "";
      for (const server of ["overpass-api.de", "overpass.private.coffee"]) {
        const answer = await fetch(`https://${server}/api/interpreter`, {
          method: "POST",
          headers: { "User-Agent": "map-import-prototype/0.1" },
          body: new URLSearchParams({ data: cod.question(place) }),
          signal: AbortSignal.timeout(75_000),
        }).catch((e) => ({ ok: false, status: 0, text: () => String(e) }));
        const text = await answer.text();
        const remark = text.slice(-600).match(/"remark": "([^"]*)/)?.[1];
        if (answer.ok && text.startsWith("{") && !remark) return writeFileSync(kept("map5"), text);
        why += `${server}: ${answer.status} ${remark ?? text.slice(0, 200)}\n`;
      }
      fail(why);
    };
    const getLand = async () => {
      const { browser, page } = await openPage();
      const land = await page.evaluate((p) => window.cod.land(p), place);
      await browser.close();
      writeFileSync(kept("land"), JSON.stringify(land));
    };
    await Promise.all([
      existsSync(kept("map5")) || getMap(),
      existsSync(kept("land")) || getLand(),
    ]);
    const [map, land] = ["map5", "land"].map((w) => JSON.parse(readFileSync(kept(w), "utf8")));
    const high = land.heights.reduce((most, h) => Math.max(most, h), 0);
    const weather = land.climate.map((c) => `${c.warm}°/${c.rain}mm`);
    console.log(`  highest ${Math.round(high)} m, weather ${weather.join(" ")}`);
    // Real roads have their own hairpins. On the map of an island they are too small to see.
    if (!cod.isRegion(place)) flags.straight = true;
    await showSketch(cod.sketchOf(place, map, land));
  },

  async sketch() {
    const own = {
      zones: cod.ZONE_SAMPLES,
      landmarks: cod.LANDMARK_SAMPLES,
      example: cod.EXAMPLE,
      mountain: cod.MOUNTAIN,
    };
    const what = rest[0] ?? fail(`Which one? ${Object.keys(own).join(", ")} or a saved file`);
    const file = resolve(process.env.INIT_CWD ?? process.cwd(), what);
    const sketch = own[what] ?? cod.readSketch(existsSync(file) ? readFileSync(file, "utf8") : "");
    await showSketch(sketch ?? fail(`${what} is not a saved map.`));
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

/** Makes the city of a sketch, tells about it and takes pictures of the places after the first word. */
async function showSketch(sketch) {
  const s = { ...settings, ...cod.SKETCH_DEFAULTS, ...changedSettings() };
  const options = {
    ...cod.SKETCH_OPTIONS,
    mountains: Number(flags.mountains ?? 1),
    windingRoads: flags.straight === undefined,
  };
  const start = performance.now();
  const { city, report } = cod.makeSketchCity(sketch, s, options);
  const ms = performance.now() - start;
  const [island] = city.islands;
  console.log(
    `${sketch.name}: ${city.code}, ${island.buildingKind.length} buildings, ${JSON.stringify(report)}, ` +
      `${sketch.roads.length} roads, sketch ${Math.round(cod.writeSketch(sketch).length / 1024)} KB, ` +
      `made ${Math.round(ms)} ms`,
  );
  const zones = cod.ZONES.map((zone, z) => [
    zone,
    island.blocks.kind.filter((k) => k === z).length,
  ]);
  console.log(
    `  blocks: ${zones
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([zone, n]) => `${zone} ${n}`)
      .join(", ")}`,
  );
  for (const f of cod.inspect(city)) console.log(`  ${f.count} ${f.what} at ${f.x},${f.y}`);
  const { browser, page } = await openPage();
  const [w, h] = flags.size ? [width, height] : [900, 900];
  const code = await page.evaluate(
    ([k, s, o, w, h, sky]) => window.cod.loadSketch(k, s, o, w, h, sky),
    [sketch, s, options, w, h, String(flags.weather ?? "clear")],
  );
  if (code !== city.code) console.log(`  the browser made another map: ${code}`);
  for (const where of ["0,0,0", ...rest.slice(1)]) {
    const [x, y, high] = where.split(",").map(Number);
    const image = await page.evaluate((c) => window.cod.single(c), { x, y, height: high });
    write(
      `sketch-${sketch.name}-${high === 0 ? "all" : where}`.replace(/[^a-z0-9-]+/gi, "-"),
      image,
    );
  }
  await browser.close();
}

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
  rmSync(server.config.cacheDir, { recursive: true, force: true });
}
