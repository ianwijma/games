// Whether the map maker still makes the same cities, to the last byte. For part Q2 of the refactor of Crime or Die, that cuts the big files
// of `map/`.
//
//   node scripts/refactor/same-cities.mjs --base <folder> [--dice 110]   both sides, all cities
//   node scripts/refactor/same-cities.mjs --bites                        does it see a mistake? Plants one at a time, here
//   node scripts/refactor/same-cities.mjs --misses lots --misses quays   what code of these files and folders do its cities never run?
//   taskset -c 3 node scripts/refactor/same-cities.mjs --base <folder> --time 8
//
//   --base   Another checkout, with its own install: how it was.
//   --dice   How many cities with settings by dice, on top of all presets and a few by hand.
//   --only   Only the cities whose name begins with this, to try something: "Dusk City", "dice 7".
//   --time   So many turns of each side, each in a process of its own, and how long a city takes. It compares nothing.
//            The default city, or with `--only` the first one with that name.
//
// The code of a city does not eat everything: not the kind of a shore, the labels, the exits of a station or the harbours of `quays.ts`.
// **This takes every field there is:** of the finished city, and of the whole city that `withQuays` gives back. Lists of numbers by their
// bytes, so -0 is not 0, and of every object its fields and their order. It stops at anything that it does not know, such as a function in
// a city.
//
// It also compares what every file of `map/` exports, by name: so the words and the order of the settings, which no city has in it. Of a
// function only that it is one. It does not matter in which file a name is, and a new name is only told.
//
// Each side is made into one program first, as the site does it, in memory. So it is that code which plays, and not one import at a time.
// **What it does not see:** whether two things in a city are the same object, and code that none of these cities comes by: `--misses`.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, realpathSync } from "node:fs";
import { Session } from "node:inspector/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { runInThisContext } from "node:vm";

const ROOT = resolve(import.meta.dirname, "../..");
const { values } = parseArgs({
  options: {
    base: { type: "string" },
    dice: { type: "string", default: "110" },
    bites: { type: "boolean", default: false },
    misses: { type: "string", multiple: true },
    only: { type: "string", default: "" },
    time: { type: "string" },
    // For the processes that this one starts: which checkout makes its cities, and which one is timed.
    make: { type: "string" },
    clock: { type: "string" },
  },
});

// --- One side ---

const mapOf = (root) => join(root, "games/crime-or-die/src/map");
/** Every file of the map maker that is no test. */
const filesOf = (root) =>
  readdirSync(mapOf(root), { recursive: true })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .filter((file) => !/^testing[\\/]|^testpins\.ts$|^index\.ts$/.test(file))
    .sort();

/** The map maker of a checkout as one program. `all`: with what every file exports. `plant`: a mistake, `[text, other text]`. */
async function programOf(root, { all = false, plant } = {}) {
  const game = join(root, "games/crime-or-die");
  const need = createRequire(join(game, "package.json"));
  const { build } = await import(pathToFileURL(need.resolve("vite")).href);
  const from = (file) => JSON.stringify(join(mapOf(root), file));
  const entry = [
    `export { makeCity } from ${from("generate.ts")};`,
    `export { withQuays, quaysOf, piersOf, ferriesOf } from ${from("quays.ts")};`,
    `export { defaults, MAP_SETTINGS } from ${from("settings.ts")};`,
    `export { PRESETS } from ${from("presets.ts")};`,
    `export { fromQuery } from ${from("link.ts")};`,
    `export { RAISED } from ${from("viaducts.ts")};`,
    ...(all ? filesOf(root).map((file, n) => `import * as f${n} from ${from(file)};`) : []),
    `export const files = [${all ? filesOf(root).map((_, n) => `f${n}`) : ""}];`,
  ].join("\n");
  let planted = 0;
  const own = {
    name: "same-cities",
    enforce: "pre",
    resolveId: (id) => (id === "virtual:cities" ? "\0cities" : null),
    load: (id) => (id === "\0cities" ? entry : null),
    transform(code, id) {
      if (!plant || !id.startsWith(mapOf(root)) || !code.includes(plant[0])) return null;
      planted += code.split(plant[0]).length - 1;
      return { code: code.replace(plant[0], () => plant[1]), map: null };
    },
  };
  const made = await build({
    ...{ root: game, configFile: false, logLevel: "error", plugins: [own] },
    build: {
      ...{ write: false, minify: false, target: "esnext", ssr: true },
      rollupOptions: { input: "virtual:cities", output: { format: "cjs" } },
    },
  });
  if (plant && planted !== 1) throw new Error(`${planted} times in map/: ${plant[0]}`);
  const chunks = [made].flat().flatMap(({ output }) => output);
  if (chunks.length !== 1) throw new Error(`${chunks.length} files instead of one`);
  const out = { text: chunks[0].code };
  runInThisContext(`((exports) => {${chunks[0].code}\n})`, { filename: "cities.js" })(out);
  return out;
}

/** Dice of this program itself, so both sides get the same settings whatever happens to those of the game. */
function diceOf(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
/** More than this only takes longer. */
const MOST = { "island-count": 4, "hub-size": 7, "island-size-min": 4, "island-size-max": 5 };
/** Settings by dice: a third of them another value, each within its slider. */
function rolled(k, { defaults, MAP_SETTINGS, RAISED }) {
  const next = diceOf(k * 7919 + 17);
  const settings = { ...defaults(), seed: `same-${k}` };
  for (const s of MAP_SETTINGS) {
    // These three are thrown for every setting, so one that is new or gone does not move the others.
    const [changes, roll] = [next() < 0.33, next()];
    if (!changes || s.kind === "text") continue;
    if (s.kind === "toggle") settings[s.name] = roll < 0.5;
    if (s.kind === "choice")
      settings[s.name] = s.options[Math.floor(roll * s.options.length)].value;
    if (s.kind === "number") {
      const high = Math.min(s.high, MOST[s.name] ?? s.high);
      const steps = Math.floor((high - s.low) / s.step);
      settings[s.name] = Number((s.low + Math.round(roll * steps) * s.step).toFixed(6));
    }
  }
  // Highways on legs are switched off and have no setting, but their code is there.
  return k % 8 === 0 ? { ...settings, ...RAISED } : settings;
}
function* citiesOf(program) {
  for (const one of allCities(program)) if (one[0].startsWith(values.only)) yield one;
}
function* allCities(program) {
  const { defaults, PRESETS, RAISED, fromQuery } = program;
  for (const { name, settings } of PRESETS) yield [name, { ...defaults(), ...settings }];
  const without = { "nature-island": false, "boat-islands": "none", "prison-island": false };
  yield ["without islands that have no bridge", { ...defaults(), ...without }];
  yield ["of generator 12", fromQuery("?generator=12").settings];
  yield ["with highways on legs", { ...defaults(), ...RAISED }];
  // Bigger than the sliders go, and a link can still ask for it. What only looks nearby can miss something there, and nowhere else.
  for (const km of [4, 8, 12]) {
    yield [`wild island of ${km} km`, { ...defaults(), "nature-island-size": km }];
  }
  yield ["main island of 12 km", { ...defaults(), "hub-size": 12, airports: 3 }];
  // So close together that the hills of more than two islands reach the same spot, and the map bends a lot.
  const close = { "island-count": 24, "water-between": 60, hilliness: "hilly" };
  const bends = { "hill-road-bend": 180, "road-bend": 200 };
  yield ["24 islands close together", { ...defaults(), ...close, ...bends }];
  for (let k = 1; k <= Number(values.dice); k++) yield [`dice ${k}`, rolled(k, program)];
}

/** A code for every field, by its path. Of a list all in one: `islands[0].transit.stops[].name`. */
class Fields {
  hashes = new Map();
  constructor(functions = false) {
    this.functions = functions;
  }
  at(path) {
    let own = this.hashes.get(path);
    if (!own) {
      own = createHash("sha1");
      this.hashes.set(path, own);
    }
    return own;
  }
  eat(path, value) {
    const own = this.at(path);
    if (value === null || value === undefined || typeof value === "boolean") {
      own.update(`${value};`);
    } else if (typeof value === "number") {
      own.update("n").update(new Uint8Array(Float64Array.of(value).buffer));
    } else if (typeof value === "string") {
      own.update(`s${value.length}:${value}`);
    } else if (ArrayBuffer.isView(value)) {
      own.update(`${value.constructor.name} ${value.length}:`);
      own.update(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
    } else if (Array.isArray(value)) {
      own.update(`[${value.length}]`);
      // Each island by itself, so a difference says which one.
      value.forEach((one, k) => {
        this.eat(path === "islands" ? `islands[${k}]` : `${path}[]`, one);
      });
    } else if (value instanceof Map || value instanceof Set) {
      own.update(`${value.constructor.name} ${value.size}:`);
      for (const one of value) this.eat(`${path}{}`, one);
    } else if (typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
      const names = Object.keys(value);
      own.update(`{${names.join()}}`);
      for (const name of names) this.eat(path ? `${path}.${name}` : name, value[name]);
    } else if (this.functions) {
      own.update(typeof value === "function" ? "function" : `${value.constructor?.name} ${value}`);
    } else {
      throw new Error(`${path} is something that this program does not know`);
    }
  }
  codes() {
    return Object.fromEntries(
      [...this.hashes].map(([path, own]) => [path, own.digest("base64").slice(0, 12)]),
    );
  }
}
function fieldsOf({ makeCity, withQuays, quaysOf, piersOf, ferriesOf }, settings) {
  const city = makeCity(settings);
  const fields = new Fields();
  fields.eat("", city);
  const whole = withQuays(city);
  fields.eat("quays.ts: quays", quaysOf(whole));
  fields.eat("quays.ts: piers", piersOf(whole));
  fields.eat("quays.ts: ferries", ferriesOf(whole));
  // All of the city that it gives back, also what it should only hand on.
  const { islands, ...rest } = whole;
  fields.eat("quays.ts: city", rest);
  islands.forEach((island, n) => {
    fields.eat(`quays.ts: island ${n}`, island);
  });
  // And it left the city itself alone.
  const after = new Fields();
  after.eat("", city);
  const own = fields.codes();
  for (const [path, code] of Object.entries(after.codes())) {
    if (own[path] !== code) own[`changed by quays.ts: ${path}`] = code;
  }
  return own;
}
/** By name what the files of `map/` export. Two files with one name: both, whatever the order. */
function exportsOf({ files }) {
  const names = {};
  for (const file of files) {
    for (const [name, value] of Object.entries(file)) {
      const fields = new Fields(true);
      fields.eat(name, value);
      const code = createHash("sha1").update(JSON.stringify(fields.codes())).digest("base64");
      names[name] = [...new Set([...(names[name] ?? []), code.slice(0, 12)])].sort();
    }
  }
  return Object.fromEntries(Object.entries(names).map(([name, all]) => [name, all.join()]));
}

// --- Both sides ---

/** Starts this program for one side, and gives every line that it says. */
async function* linesOf(...args) {
  const node = ["--max-old-space-size=2500", "--max-semi-space-size=32"];
  const child = spawn(process.execPath, [...node, import.meta.filename, ...args], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  const ends = new Promise((done) => child.on("close", done));
  let text = "";
  for await (const part of child.stdout.setEncoding("utf8")) {
    const lines = (text + part).split("\n");
    text = lines.pop();
    for (const line of lines) if (line.startsWith("{")) yield JSON.parse(line);
  }
  const status = await ends;
  if (status !== 0) throw new Error(`${args.join(" ")} ended with ${status}`);
}
const othersOf = (was, is) =>
  [...new Set([...Object.keys(was), ...Object.keys(is)])].filter((name) => was[name] !== is[name]);

/** Stops when the base is this checkout, or another one of the same commit without a change in either: that is always the same. */
function checkSides(base) {
  const roots = [realpathSync(base), realpathSync(ROOT)];
  const git = (root, ...what) =>
    execFileSync("git", ["-C", root, ...what], { encoding: "utf8" }).trim();
  const [was, is] = roots.map((root) => realpathSync(git(root, "rev-parse", "--show-toplevel")));
  if (was === is) throw new Error(`The base is this checkout itself: ${is}`);
  const commits = roots.map((root) => git(root, "rev-parse", "HEAD"));
  const isClean = roots.every((root) => git(root, "status", "--porcelain", "--", "games") === "");
  if (commits[0] === commits[1] && isClean)
    throw new Error(`Both sides are ${commits[0]}, and nothing is changed in either`);
}

async function compares(base) {
  const [old, now] = [resolve(base), ROOT].map((root) =>
    linesOf("--make", root, "--dice", values.dice, "--only", values.only),
  );
  let [many, others, fields] = [0, 0, 0];
  for (;;) {
    const [was, is] = (await Promise.all([old.next(), now.next()])).map(({ value }) => value);
    if (!was && !is) break;
    if (was?.name !== is?.name) throw new Error(`${was?.name} is ${is?.name} here`);
    if (is.name === "exports") {
      const isNew = (name) => was.codes[name] === undefined;
      const all = othersOf(was.codes, is.codes);
      const fresh = all.filter(isNew);
      if (fresh.length > 0) console.log(`New names: ${fresh.join(", ")}`);
      // What was there has to be there still. Another file may have got a name that is in use already.
      const isGone = (name) => {
        const own = is.codes[name]?.split(",") ?? [];
        return was.codes[name].split(",").some((code) => !own.includes(code));
      };
      const wrong = all.filter((name) => !isNew(name) && isGone(name));
      if (wrong.length > 0) {
        console.log(`NOT THE SAME, what map/ exports: ${wrong.join(", ")}`);
        others++;
      }
      console.log(`${Object.keys(was.codes).length} names that map/ exports`);
      continue;
    }
    many++;
    fields += Object.keys(is.codes).length;
    const wrong = othersOf(was.codes, is.codes);
    if (wrong.length === 0) continue;
    others++;
    const more = wrong.length > 12 ? ` and ${wrong.length - 12} more` : "";
    console.log(`NOT THE SAME: ${is.name}: ${wrong.slice(0, 12).join(", ")}${more}`);
  }
  if (many === 0) throw new Error("No cities");
  if (others > 0) {
    console.log(`${others} are not the same`);
    process.exitCode = 1;
  } else console.log(`The same: ${many} cities, ${fields} codes of fields`);
}

// --- Does it bite ---

/** Mistakes in what the code of a city does not eat. When a text moved to another file it is still found, as long as it is there once. */
const PLANTS = [
  [
    "the city with its harbours",
    "const whole: City = { ...city, islands };",
    "const whole: City = { ...city, islands, pavement: city.pavement + 1 };",
  ],
  [
    "an island with its harbours",
    "      later,\n      paths: joinedPaths(",
    "      later,\n      station: island.station + 1,\n      paths: joinedPaths(",
  ],
  ["the wall at the shore", "drop[i] = 3.5;", "drop[i] = 3.6;"],
  [
    "a label",
    "labels.push({ text: name, sub: about, x, y, big: false });",
    "labels.push({ text: name, x, y, big: false });",
  ],
  ["the paths of a lot", "lotPaths.push(firstPath, ", "lotPaths.push(firstPath + 1, "],
  ["an airfield", "airfields: extras.airfields,", "airfields: extras.airfields.slice(1),"],
  ["a walk on the nature island", "walks: paths.map(", "walks: paths.slice(1).map("],
  ["whom an exit serves", "k.serves = used.get(index) ?? k.serves;", "k.serves = 1;"],
  ["the letter of an exit", 'k.exit = "ABCDEFGH"[i] ?? "";', 'k.exit = "BACDEFGH"[i] ?? "";'],
  ["the dice of a stop", "s.dice = rng.next();", "s.dice = 1 - rng.next();"],
  ["how often a bus comes", 'bus: of("bus") }', 'bus: of("bus") + 1 }'],
  ["a kiosk in a harbour", 'h.put("kiosk", 11, 26, 0, -1);', 'h.put("kiosk", 11, 26, 0, 1);'],
  ["where you wait for a ferry", "h.right * -11.5", "h.right * -11.4"],
  ["how long a pier is", "const PIER = [22, 30] as const;", "const PIER = [22, 31] as const;"],
  ["the name of a setting", 'label: "Seed"', 'label: "Sead"'],
];
async function bites() {
  const codesOf = async (plant) => {
    const program = await programOf(ROOT, { all: true, plant });
    return { ...fieldsOf(program, program.defaults()), ...exportsOf(program) };
  };
  const clean = await codesOf();
  if (othersOf(clean, await codesOf()).length > 0) throw new Error("Not the same twice");
  let missed = 0;
  for (const [what, ...plant] of PLANTS) {
    const wrong = othersOf(clean, await codesOf(plant));
    if (wrong.length === 0) missed++;
    const sees = wrong.length === 0 ? "MISSED" : wrong.slice(0, 4).join(", ");
    const code = wrong.includes("code") ? "another" : "the same";
    console.log(`${what}: ${sees}${wrong.length > 4 ? ", …" : ""}. The code of the city: ${code}`);
  }
  console.log(`${PLANTS.length - missed} of ${PLANTS.length} seen`);
  if (missed > 0) process.exitCode = 1;
}

// --- What no city comes by ---

/** The code of these files and their folders that none of the cities runs, as it stands in the program that was made of it. */
async function misses(names) {
  const session = new Session();
  session.connect();
  await session.post("Profiler.enable");
  await session.post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  const program = await programOf(ROOT);
  for (const [, settings] of citiesOf(program)) {
    fieldsOf(program, settings);
    await new Promise((done) => setImmediate(done));
  }
  const { result } = await session.post("Profiler.takePreciseCoverage");
  const { functions } = result.find(({ url }) => url === "cities.js");
  // What is inside goes before what is round it.
  const ranges = functions.flatMap((f) => f.ranges);
  ranges.sort((a, b) => b.endOffset - b.startOffset - (a.endOffset - a.startOffset));
  const shift = "((exports) => {".length;
  const ran = new Uint8Array(program.text.length).fill(1);
  for (const { startOffset, endOffset, count } of ranges) {
    ran.fill(count > 0 ? 1 : 0, Math.max(0, startOffset - shift), Math.max(0, endOffset - shift));
  }
  let [at, file, never, looked] = [0, "", 0, 0];
  const found = new Set();
  for (const line of program.text.split("\n")) {
    const from = at;
    at += line.length + 1;
    // The line that the bundler writes above the code of each file.
    file = /^\s*\/\/(?:#region)? (\S+\.\w+)$/.exec(line)?.[1] ?? file;
    const own = file.split("src/map/")[1];
    const name = own && names.find((one) => own === `${one}.ts` || own.startsWith(`${one}/`));
    if (!name || /^\s*(\/?\*|\/\/)/.test(line)) continue;
    found.add(name);
    looked++;
    // Brackets are no code.
    if (![...line].some((c, k) => /\w/.test(c) && !ran[from + k])) continue;
    never++;
    console.log(`${own}: ${line.trim()}`);
  }
  const gone = names.filter((name) => !found.has(name));
  if (gone.length > 0) throw new Error(`Not in the program: ${gone.join(", ")}`);
  console.log(`${never} of ${looked} lines that no city comes by`);
}

// --- How long it takes ---

/** Whatever else runs on the machine only makes it slower, so the quickest turn is the truest. */
const quickest = (all) => Math.min(...all);
async function clocks(root) {
  const program = await programOf(root);
  const { makeCity, withQuays, defaults } = program;
  const settings = values.only ? citiesOf(program).next().value?.[1] : defaults();
  if (!settings) throw new Error(`No city begins with ${values.only}`);
  const [city, quays] = [[], []];
  let [first, spent] = [0, 0];
  for (let k = 0; k < 8; k++) {
    const start = performance.now();
    const made = makeCity(settings);
    const half = performance.now();
    withQuays(made);
    const end = performance.now();
    if (k === 0) first = end - start;
    spent += end - start;
    // The first three are to get warm. With a slow city there is only time for one of those, and for one that counts.
    const isSlow = spent > 20_000;
    if (k === 0 || (k < 3 && !isSlow)) continue;
    city.push(half - start);
    quays.push(end - half);
    if (isSlow) break;
  }
  console.log(JSON.stringify({ first, city: quickest(city), quays: quickest(quays) }));
}
async function times(base, turns) {
  const all = { old: [], now: [] };
  const roots = { old: resolve(base), now: ROOT };
  for (let k = 0; k < turns; k++) {
    for (const side of k % 2 === 0 ? ["old", "now"] : ["now", "old"]) {
      const which = ["--dice", values.dice, "--only", values.only];
      const lines = linesOf("--clock", roots[side], ...which);
      for await (const line of lines) all[side].push(line);
    }
  }
  // `first` is both together, in a process that has made none before: what somebody waits for who opens the page.
  for (const what of ["first", "city", "quays"]) {
    const of = (side) => all[side].map((one) => one[what]);
    const [old, now] = [quickest(of("old")), quickest(of("now"))];
    const part = (a, b) => `${(((b - a) / a) * 100).toFixed(1)}%`;
    const halves = [0, 1].map((n) => quickest(of("old").filter((_, k) => k % 2 === n)));
    console.log(
      `${what}: ${old.toFixed(0)} ms before, ${now.toFixed(0)} ms now: ${part(old, now)}. Before against itself: ${part(...halves)}`,
    );
  }
}

if (values.make) {
  const program = await programOf(values.make, { all: true });
  console.log(JSON.stringify({ name: "exports", codes: exportsOf(program) }));
  for (const [name, settings] of citiesOf(program)) {
    console.log(JSON.stringify({ name, codes: fieldsOf(program, settings) }));
    // Without a pause every city stays in memory.
    await new Promise((done) => setImmediate(done));
  }
} else if (values.clock) await clocks(values.clock);
else if (values.bites) await bites();
else if (values.misses) await misses(values.misses);
else if (!values.base) throw new Error("Which checkout is the base?");
else {
  checkSides(values.base);
  if (values.time) await times(values.base, Number(values.time));
  else await compares(values.base);
}
