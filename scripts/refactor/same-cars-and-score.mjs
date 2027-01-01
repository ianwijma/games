// Part Q5 of the refactor of Crime or Die: are the vehicles and the scores of a map still what they were, to the last bit?
//
//   node scripts/refactor/same-cars-and-score.mjs --base <folder>           old next to new, in one program
//   node scripts/refactor/same-cars-and-score.mjs --base <folder> --bites   plants one mistake at a time here: does it see each?
//
//   --base   Another checkout, with its own install: how it was.
//
// Of the vehicles: everything that the old `drive/vehicles.ts` exports, by name, wherever it is now. Lists with every field in its order, and
// of each function what it answers over a grid of all vehicles, zones, hours and dice. Of the score: the whole answer of `scoreMap`, with
// every spot and every word, for all presets, 100 seeds and the settings that break a rule. Both sides get the same city.
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { runInThisContext } from "node:vm";

const ROOT = resolve(import.meta.dirname, "../..");
const { values } = parseArgs({
  options: { base: { type: "string" }, bites: { type: "boolean", default: false } },
});
if (!values.base) throw new Error("--base: another checkout");
const srcOf = (root) => join(root, "games/crime-or-die/src");
const SRC = srcOf(ROOT);

/** Both sides as one program, as the site builds it. `plant`: a mistake on the new side, `[file, text, other text]`. */
async function programOf(plant) {
  const game = join(ROOT, "games/crime-or-die");
  const need = createRequire(join(game, "package.json"));
  const { build } = await import(pathToFileURL(need.resolve("vite")).href);
  const was = (file) => JSON.stringify(join(srcOf(resolve(values.base)), file));
  const now = (file) => JSON.stringify(join(SRC, file));
  const parts = readdirSync(join(SRC, "drive/vehicles"));
  const entry = [
    `export * as oldCars from ${was("drive/vehicles.ts")};`,
    `import * as cars from ${now("drive/vehicles.ts")};`,
    ...parts.map((file, n) => `import * as p${n} from ${now(`drive/vehicles/${file}`)};`),
    `export const newCars = Object.assign({}, ${parts.map((_, n) => `p${n}`).join(", ")}, cars);`,
    `export { scoreMap as oldScore } from ${was("score/score.ts")};`,
    `export { scoreMap as newScore } from ${now("score/score.ts")};`,
    `export { makeCity } from ${now("map/generate.ts")};`,
    `export { defaults, ZONES } from ${now("map/settings.ts")};`,
    `export { PRESETS } from ${now("map/presets.ts")};`,
  ].join("\n");
  let planted = 0;
  const own = {
    name: "same-cars-and-score",
    enforce: "pre",
    resolveId: (id) => (id === "virtual:both" ? "\0both" : null),
    load: (id) => (id === "\0both" ? entry : null),
    transform(code, id) {
      if (!plant || id !== join(SRC, plant[0])) return null;
      planted += code.split(plant[1]).length - 1;
      return { code: code.replace(plant[1], () => plant[2]), map: null };
    },
  };
  const made = await build({
    ...{ root: game, configFile: false, logLevel: "error", plugins: [own] },
    build: {
      ...{ write: false, minify: false, target: "esnext", ssr: true },
      rollupOptions: { input: "virtual:both", output: { format: "cjs" } },
    },
  });
  if (plant && planted !== 1) throw new Error(`${planted} times in ${plant[0]}: ${plant[1]}`);
  const chunks = [made].flat().flatMap(({ output }) => output);
  if (chunks.length !== 1) throw new Error(`${chunks.length} files instead of one`);
  const out = {};
  runInThisContext(`((exports) => {${chunks[0].code}\n})`, { filename: "both.js" })(out);
  return out;
}

/**
 * A value as text: every number in full, and the fields in their order. `serialize` of Node does not do: it writes the same 1 in two ways,
 * by how the machine happens to keep it.
 */
function textOf(value) {
  if (typeof value === "number") return Object.is(value, -0) ? "-0" : String(value);
  if (typeof value === "string") return JSON.stringify(value);
  if (value === null || value === undefined || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return `[${value.map(textOf).join()}]`;
  if (value instanceof Set) return `set${textOf([...value])}`;
  if (Object.getPrototypeOf(value) !== Object.prototype && typeof value !== "function") {
    throw new Error(`Nobody knows how to compare ${value}`);
  }
  if (typeof value === "function") throw new Error("A function is no value");
  return `{${Object.entries(value).map(([name, one]) => `${name}:${textOf(one)}`)}}`;
}
const codeOf = (value) => createHash("sha1").update(textOf(value)).digest("hex");
const DICE = Array.from({ length: 97 }, (_, n) => n / 96);

/** What a function of the vehicles answers. One that is not in here stops the program. */
const ASKED = {
  paintOf: (f) => DICE.flatMap((d) => [0, 1, 2, 3, 4].map((level) => f(d, level))),
  boxPaint: (f) => DICE.flatMap((d) => [0, 1, 2, 3].map((level) => f(d, level))),
  loadOf: (f) => DICE.map((d) => f(d)),
  diceForLoad: (f) => [0, 1, 2, 3, 4, 5, 6].map((paint) => f(paint)),
  mooredBy: (f) => DICE.map((d) => f(d)),
  isCargo: (f, { FLEET }) => FLEET.map((v) => f(v)),
  isSki: (f, { FLEET }) => FLEET.map((v) => f(v)),
  isBoat: (f, { FLEET }) => FLEET.map((vehicle) => f({ vehicle })),
  seatsIn: (f, { FLEET }) => FLEET.map((v) => f(v)),
  vehicleOf: (f, { FLEET }) => FLEET.map((v) => f(v.name)),
  pick: (f) => DICE.map((d) => f([3, 0, 5, 1], (n) => n, d) ?? "nothing"),
  colourOf: (f, { FLEET }) => FLEET.flatMap((v) => DICE.map((d) => f(v, d))),
  trailerOf: (f, { FLEET }, zones) =>
    FLEET.flatMap((v) => zones.flatMap((zone) => DICE.map((d) => f(v, zone, d)))),
  trafficIn: (f, _, zones) =>
    zones.flatMap((zone) =>
      [3, 5, 7, 9, 17, 30].flatMap((most) =>
        [2, 7, 12, 19, 23].flatMap((hour) =>
          DICE.flatMap((a, k) =>
            [0, 31, 62].map((b) => f(zone, most, hour, [a, DICE[(k + b) % 97]])),
          ),
        ),
      ),
    ),
};

function carsOf({ oldCars, newCars, ZONES }) {
  const wrong = [];
  const zones = [...ZONES, "highway"];
  const names = Object.keys(oldCars);
  for (const name of names) {
    if (!(name in newCars)) {
      wrong.push(`${name} is gone`);
      continue;
    }
    const isAsked = typeof oldCars[name] === "function";
    if (isAsked && !ASKED[name]) throw new Error(`Nobody asks ${name}`);
    const [was, now] = [oldCars, newCars].map((side) =>
      codeOf(isAsked ? ASKED[name](side[name], side, zones) : side[name]),
    );
    if (was !== now) wrong.push(`${name} is another one`);
  }
  return { wrong, count: names.length };
}

/** Settings that break a rule, from `score.test.ts`. */
const WORSE = [
  { "bridges-per-link": 0 },
  { jumps: 0.5 },
  { "suburbs-block-length": 900, "downtown-block-length": 700 },
  { "road-bend": 0, "road-angle": 0, "main-road-plan": "main-street", "island-count": 1 },
  { "transit-mix": "metro", "bus-lines": 1 },
  { "industry-block-depth": 700, "industry-block-length": 700, "big-block-size": 1200 },
  { jumps: 0, "bank-density": 0, "transit-mix": "none", "bus-lines": 0, railway: false },
  { "district-themes": 0, "emergency-services": 0, stores: 0 },
];

function settingsOf({ PRESETS, defaults }, seeds) {
  return [
    ...PRESETS.map(({ name, settings }) => [name, { ...defaults(), ...settings }]),
    ...WORSE.map((more, k) => [`worse ${k}`, { ...defaults(), ...more }]),
    ...Array.from({ length: seeds }, (_, k) => [`seed ${k}`, { ...defaults(), seed: `same-${k}` }]),
  ];
}
function scoresOf(program, cities) {
  const wrong = [];
  let checks = 0;
  for (const [name, settings, city] of cities) {
    const [was, now] = [program.oldScore, program.newScore].map((ask) => ask(city, settings));
    checks += was.checks.length;
    if (codeOf(was) === codeOf(now)) continue;
    const at = was.checks.findIndex((c, k) => codeOf(c) !== codeOf(now.checks[k]));
    wrong.push(`${name}: ${was.checks[at]?.name ?? "the total"} is another one`);
  }
  return { wrong, checks };
}

const BITES = [
  ["drive/vehicles.ts", "...CARS, ...WORKING", "...WORKING, ...CARS"],
  ["drive/vehicles.ts", "...SHIPS, ...RACERS", "...RACERS, ...SHIPS"],
  ["drive/vehicles/cars.ts", "[4.7, 1.85, 1.6]", "[4.7, 1.85, 1.61]"],
  ["drive/vehicles/working.ts", '"Hookjaw"', '"Hookjaws"'],
  ["drive/vehicles/biketotank.ts", "{ pink: 1 }", "{ cream: 1 }"],
  ["drive/vehicles/boats.ts", "amber: 10, sky: 9", "sky: 9, amber: 10"],
  ["drive/vehicles/drives.ts", "drive(230, 1.45", "drive(231, 1.45"],
  ["drive/vehicles/kind.ts", "axle: 7.7", "axle: 7.8"],
  ["drive/vehicles/kind.ts", "olive: [94, 104, 62]", "olive: [94, 104, 63]"],
  ["score/common.ts", "low / 2", "low / 3"],
  ["score/common.ts", "out.length >= 60", "out.length >= 59"],
  ["score/common.ts", "sorted.length / 2", "sorted.length / 2.1"],
  ["score/musts.ts", "share < 4", "share < 40"],
  ["score/musts.ts", "if (cost[k] === Infinity)", "if (cost[k] !== Infinity)"],
  ["score/roads.ts", "straight > 0.85", "straight > 0.9"],
  ["score/roads.ts", "const LONG = 600", "const LONG = 640"],
  ["score/land.ts", "deep < 150", "deep < 140"],
  ["score/land.ts", "far(o, s) < 350", "far(o, s) < 450"],
  ["score/places.ts", "=== ROAD.highway ? 35", "=== ROAD.highway ? 34"],
  ["score/places.ts", "o.metres * 0.6", "o.metres * 0.7"],
  ["score/score.ts", "1400 / Math.sqrt(density)", "1401 / Math.sqrt(density)"],
  ["score/score.ts", "wide * 2.2", "wide * 2.3"],
];

const program = await programOf();
const cities = settingsOf(program, values.bites ? 6 : 100).map(([name, settings]) => [
  ...[name, settings],
  program.makeCity(settings),
]);
const judged = (one) => {
  const [cars, scores] = [carsOf(one), scoresOf(one, cities)];
  return { ...cars, checks: scores.checks, wrong: [...cars.wrong, ...scores.wrong] };
};
const { wrong, count, checks } = judged(program);
if (wrong.length > 0) {
  console.error([`NOT THE SAME: ${wrong.length}`, ...wrong.slice(0, 40)].join("\n"));
  process.exit(1);
}
console.log(
  `The same: ${count} names of the vehicles, and ${checks} checks of ${cities.length} cities.`,
);
if (values.bites) {
  let missed = 0;
  for (const plant of BITES) {
    const seen = judged(await programOf(plant)).wrong;
    if (seen.length === 0) missed++;
    console.log(
      `${seen.length > 0 ? "seen  " : "MISSED"} ${plant[0]}: ${plant[2]}. ${seen[0] ?? ""}`,
    );
  }
  console.log(`${BITES.length - missed} of ${BITES.length} seen.`);
}
