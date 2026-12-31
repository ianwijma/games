// SCRATCH, part K5. Never in a pull request. Plants the mistakes on the side of a page that `plant.mjs` does not know:
//
//   town     an override of `Mirror` does what the town of the host does
//   late     an answer from what is known is the one of a quarter of a second ago
//   twice    a report goes up twice
//   number   a report is sent, but its number is kept one too low
//   old      one thing of a message is the one of the message before
//   swap     two calls in a row change places, in `step` and in every other method
//   double   a line of `step` runs twice
//
//   node --max-semi-space-size=64 scripts/refactor/plant-page.mjs [--only town,swap] [--part 1/3] [--most 8] [--list] [--plain]
//
// As in plant.mjs all mistakes are in one copy of the file in memory, each behind a question, and no file is changed.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import ts from "typescript";

const GAME = join(import.meta.dirname, "../../games/crime-or-die");
const FILE = join(GAME, "src/room/mirror.ts");
const CHECKS = 40;

const ANSWERS = new Set(
  (
    "driverOf hasPassenger hasSeat crewed hasSiren holdsOthers isHeld reels hosesFor flying bags jobOf raceOf tableOf " +
    "watched barred forces numbered tellsWhere cameFrom"
  ).split(" "),
);
const NUMBERED = "sell pay lose bank bag rise bet in out along off sit grab".split(" ");
const REPORTS = (
  "along pull boards in hit ram run push punch dent seat launch inside leaves torch light kindle scald strike shove smash cart " +
  "glass panel unbox drop hook sell stock air mend pay spend better garage lose end stats bank bag grab rob yield wanted caught " +
  "paint job moor race gate holdup till door search sit rise bet dice cough help look jump off out batter"
).split(" ");
const NEWS = (
  "money table watched barred job locked race missing jets hoses bodies walkers car along rafts oil cars cranes load trailers " +
  "fires drops bags pools strips closed air law ups"
).split(" ");

/** `Mirror.step` as a row of calls, in the order of today. */
const STEP = [
  ["trade", "this.trade();"],
  [
    "wheel",
    `const car = this.me?.hero.car ?? null;
     if (this.wheel && this.wheel !== car) this.left(this.wheel);
     this.wheel = car;`,
  ],
  [
    "beside",
    `const car = this.me?.hero.car ?? null;
     const rides = this.me?.hero.rides ?? null;
     if (this.beside && !rides && this.beside !== car) this.joined = this.send(["off"]);
     this.beside = rides;`,
  ],
  [
    "had",
    `const holds = this.me?.machines.holds ?? null;
     const had = this.had && this.cars.get(this.had);
     if (this.had !== holds && had) {
       had.held = false;
       this.hand(had, FALLS);
     }
     this.had = holds;`,
  ],
  [
    "roll",
    `const car = this.me?.hero.car ?? null;
     for (const [c, f] of [...this.cars]) {
       if (c !== car && f.own > this.shownAt && !this.isHeld(c)) this.roll(c);
     }`,
  ],
  ["shells", "this.shells.step(false);"],
  ["floatOn", "this.floatOn();"],
  ["oil", "this.spills.oil.step(STEP, false);"],
  ["follows", "this.depths.follows();"],
  ["drags", "this.ships.drags([], this.sacks);"],
  ["dirty", "this.dirty();"],
  [
    "effects",
    `for (let i = this.effects.length - 1; i >= 0; i--) {
       const e = this.effects[i];
       if (e && this.now - e.since > lastsFor(e)) this.effects.splice(i, 1);
     }`,
  ],
];

function planted(text) {
  const tree = ts.createSourceFile("mirror.ts", text, ts.ScriptTarget.ESNext, true);
  const all = [];
  const adds = (kind, what) => all.push({ kind, what }) - 1;
  const mirror = tree.statements.find((s) => ts.isClassDeclaration(s) && s.name.text === "Mirror");
  const edits = [];
  const put = (from, to, by) => edits.push([from, to, by]);

  // Two calls in a row that change places: every run of statements that only do something.
  const swaps = (name, body) => {
    let run = [];
    const ends = () => {
      if (run.length > 1) {
        const first = all.length;
        for (let k = 0; k + 1 < run.length; k++) {
          const [a, b] = [run[k], run[k + 1]].map((s) => s.getText().replace(/\s+/g, " ").slice(0, 50));
          adds("swap", `${name}: ${a}  <->  ${b}`);
        }
        const parts = run.map((s) => `() => { ${s.getText()} }`).join(",\n");
        put(run[0].getStart(), run.at(-1).end, `for (const go of bad.swapped(${first}, [${parts}])) go();`);
      }
      run = [];
    };
    for (const s of body.statements) {
      if (ts.isExpressionStatement(s)) run.push(s);
      else ends();
    }
    ends();
  };

  for (const m of mirror.members) {
    const name = m.name?.getText();
    if (!name || !m.body) continue;
    const isOverride = m.modifiers?.some((x) => x.kind === ts.SyntaxKind.OverrideKeyword);
    const isGetter = ts.isGetAccessor(m);
    const inside = m.body.getStart() + 1;
    if (name === "step") {
      const first = all.length;
      for (let k = 0; k + 1 < STEP.length; k++) adds("swap", `step: ${STEP[k][0]} <-> ${STEP[k + 1][0]}`);
      const doubles = STEP.map(([what]) => adds("double", `step: ${what}`));
      const own = adds("town", "step");
      const parts = STEP.map(([, code]) => `() => { ${code} }`).join(",\n");
      put(
        m.body.getStart(),
        m.body.end,
        `{ if (bad(${own})) return super.step();
           for (const go of bad.doubled(${doubles[0]}, bad.swapped(${first}, [${parts}]))) go(); }`,
      );
      continue;
    }
    if (name === "send") {
      const [twice, low] = [{}, {}];
      for (const r of REPORTS) twice[r] = adds("twice", r);
      for (const r of NUMBERED) low[r] = adds("number", r);
      put(inside, inside, ` const twice = (${JSON.stringify(twice)} as any)[r[0]]; if (twice !== undefined && bad(twice)) this.reports.push(r);`);
      const last = m.body.statements.at(-1);
      put(
        last.getStart(),
        last.end,
        `const low = (${JSON.stringify(low)} as any)[r[0]];
         return this.first + this.reports.length - 1 - (low !== undefined && bad(low) ? 1 : 0);`,
      );
      continue;
    }
    if (name === "hear") {
      const old = {};
      for (const n of NEWS) old[n] = adds("old", n);
      put(inside, inside, ` near = bad.old(this, near, ${JSON.stringify(old)});`);
      swaps(name, m.body);
      continue;
    }
    if (isOverride) {
      const k = adds("town", name);
      const town = isGetter ? `super.${name}` : `(super.${name} as any)(...arguments)`;
      put(inside, inside, ` if (bad(${k})) return ${town} as any;`);
    }
    if (isOverride && ANSWERS.has(name)) {
      const k = adds("late", name);
      const get = isGetter ? "get " : "";
      const call = isGetter ? `this.${name}__own` : `(this.${name}__own as any)(...given)`;
      put(
        m.getStart(),
        m.getStart(),
        `${get}${name}(${isGetter ? "" : "...given: any[]"}): any { return bad.late(${k}, this, "${name}", ${isGetter ? "[]" : "given"}, ${call}); }\n  `,
      );
      put(m.name.getStart(), m.name.end, `${name}__own`);
    }
    swaps(name, m.body);
  }
  let out = text;
  // Of two on the same spot the last one goes in first, so they come out in the order they were given.
  const sorted = edits.map((e, n) => [...e, n]).sort((a, b) => b[0] - a[0] || b[3] - a[3]);
  for (const [from, to, by] of sorted) out = out.slice(0, from) + by + out.slice(to);
  return { code: ASKS + out, all };
}

/** All that a mistake remembers is out here, so no fingerprint sees it. */
const ASKS = `
const pagePlant: any = ((globalThis as any).pagePlant ??= { on: Number(process.env.PLANT ?? -1), met: new Map() });
function bad(k: number): boolean {
  if (pagePlant.on < 0) pagePlant.met.set(k, (pagePlant.met.get(k) ?? 0) + 1);
  return pagePlant.on === k;
}
bad.swapped = (first: number, parts: any[]): any[] => {
  for (let k = 0; k + 1 < parts.length; k++) {
    if (!bad(first + k)) continue;
    const all = [...parts];
    [all[k], all[k + 1]] = [all[k + 1], all[k]];
    return all;
  }
  return parts;
};
bad.doubled = (first: number, parts: any[]): any[] => parts.flatMap((p, k) => (bad(first + k) ? [p, p] : [p]));
const lateBy = new WeakMap<object, Map<string, [number, any][]>>();
bad.late = (k: number, mirror: any, name: string, given: any[], is: any): any => {
  if (pagePlant.on >= 0 && pagePlant.on !== k) return is;
  let all = lateBy.get(mirror);
  if (!all) lateBy.set(mirror, (all = new Map()));
  const key = [name, ...given.map((g) => g?.id ?? g?.key ?? (typeof g === "object" ? "" : g))].join(" ");
  let list = all.get(key);
  if (!list) all.set(key, (list = []));
  list.push([mirror.now, is]);
  while (list.length > 1 && (list[1] as any)[0] <= mirror.now - 0.25) list.shift();
  const before = (list[0] as any)[1];
  if (pagePlant.on === k) return before;
  // Only a scene in which that is another answer can see it.
  if (!Object.is(before, is)) bad(k);
  return is;
};
const oldOf = new WeakMap<object, any>();
bad.old = (mirror: any, near: any, names: Record<string, number>): any => {
  let out = near;
  const before = oldOf.get(mirror);
  oldOf.set(mirror, near);
  if (!before) return near;
  const text = (v: any) => (pagePlant.on < 0 ? JSON.stringify(v) : "");
  for (const name in names) {
    const k = names[name] as number;
    if (pagePlant.on === k) out = { ...near, [name]: before[name] };
    else if (pagePlant.on < 0 && text(before[name]) !== text(near[name])) bad(k);
  }
  return out;
};
`;

/** Puts that code in the place of the file, for whoever loads it through Vite. */
export const plantingPage = () => ({
  name: "plant-page",
  enforce: "pre",
  transform: (_, id) =>
    id.split("?")[0] === FILE
      ? { code: planted(readFileSync(FILE, "utf8")).code, map: null }
      : undefined,
});

/** The first test that fails with this mistake, or nothing. */
function testsSee(k, tests) {
  const env = { ...process.env, PLANT: String(k), NO_COLOR: "1" };
  const config = join(import.meta.dirname, "plant-page-tests.config.mjs");
  const args = ["vitest", "run", "--config", config, "--root", GAME, "--maxWorkers=1", "--bail=1"];
  const ran = spawnSync("npx", [...args, "--reporter=default", ...tests], {
    ...{ cwd: GAME, env, encoding: "utf8", maxBuffer: 1 << 28 },
  });
  if (ran.status === 0) return undefined;
  const found = / FAIL +(.*)/.exec(ran.stdout + ran.stderr);
  if (!found) throw new Error(`The tests did not run: ${ran.stdout.slice(-500)}${ran.stderr.slice(-1500)}`);
  return `test: ${found[1]}`;
}

async function main() {
const { values } = parseArgs({
  options: {
    only: { type: "string" },
    // Only these numbers, and then only the tests: `--these 4,8 --tests src/room/reports.test.ts`.
    these: { type: "string" },
    tests: { type: "string" },
    scenes: { type: "string" },
    most: { type: "string", default: "8" },
    part: { type: "string", default: "1/1" },
    list: { type: "boolean", default: false },
    plain: { type: "boolean", default: false },
  },
});
const { all } = planted(readFileSync(FILE, "utf8"));
const only = values.only?.split(",");
const [part, parts] = values.part.split("/").map(Number);
const chosen = values.these?.split(",").map(Number);
const mine = [...all.keys()]
  .filter((k) => (!only || only.includes(all[k].kind)) && (!chosen || chosen.includes(k)))
  .filter((_, n) => n % parts === part - 1);
const say = (k) => `${String(k).padStart(4)}  ${all[k].kind.padEnd(7)} ${all[k].what}`;
if (values.list) {
  for (const k of mine) console.log(say(k));
  return;
}
if (values.tests) {
  const tests = values.tests.split(",");
  if (testsSee(-1, tests)) throw new Error("These tests are red without a mistake");
  const these = values.these ? values.these.split(",").map(Number) : mine;
  for (const k of these) {
    const by = testsSee(k, tests);
    console.log(`${by ? "seen   " : "MISSED "} ${say(k)}  ${by ? `(${by})` : ""}`);
  }
  return;
}

const { createServer } = await import(
  pathToFileURL(createRequire(join(GAME, "package.json")).resolve("vite")).href
);
const serve = (plugins) =>
  createServer({
    ...{ root: GAME, configFile: false, logLevel: "error", appType: "custom" },
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true },
    plugins,
  });
const server = await serve([plantingPage()]);
const switched = { on: -1, met: new Map() };
globalThis.pagePlant = switched;
const game = await server.ssrLoadModule("/src/scenes/all.ts");
const wanted = values.scenes?.split(",");
const scenes = game.ALL.filter((s) => !wanted || wanted.some((w) => s.name.startsWith(w)));
const filmOf = async ({ ALL, play }, scene, on) => {
  await new Promise((done) => setImmediate(done));
  Object.assign(switched, { on, met: new Map() });
  const { prints, failed } = play(ALL.find((s) => s.name === scene.name));
  return { film: JSON.stringify([prints, failed]), met: switched.met, failed };
};
const own = new Map();
for (const scene of scenes) {
  const { film, met, failed } = await filmOf(game, scene, -1);
  if (failed) throw new Error(`${scene.name} does not play without a mistake: ${failed}`);
  own.set(scene, { film, met });
}
console.log(`${mine.length} mistakes, ${scenes.length} scenes`);
if (values.plain) {
  // Without a mistake the code with all questions in it is the game itself.
  const plain = await serve([]);
  const real = await plain.ssrLoadModule("/src/scenes/all.ts");
  for (const scene of scenes) {
    const { film } = await filmOf(real, scene, -1);
    console.log(`${film === own.get(scene).film ? "the same " : "DIFFERENT"}  ${scene.name}`);
  }
  await plain.close();
}
const played = new Set();
const mustBeClean = async (last) => {
  for (const scene of played) {
    if ((await filmOf(game, scene, -1)).film === own.get(scene).film) continue;
    throw new Error(`${scene.name} is not what it was, without a mistake. Do not trust: ${last}`);
  }
  played.clear();
};
let front = null;
let missed = 0;
for (const [n, k] of mine.entries()) {
  if (n > 0 && n % CHECKS === 0) await mustBeClean(`${n - CHECKS} to ${n}`);
  const reach = scenes
    .filter((s) => own.get(s).met.has(k))
    .sort((a, b) => own.get(b).met.get(k) - own.get(a).met.get(k));
  if (reach.includes(front)) reach.unshift(...reach.splice(reach.indexOf(front), 1));
  let seen = null;
  const tried = reach.slice(0, Number(values.most));
  for (const scene of tried) {
    played.add(scene);
    if ((await filmOf(game, scene, k)).film === own.get(scene).film) continue;
    seen = scene;
    break;
  }
  if (seen) front = seen;
  else missed++;
  const how = reach.length === 0 ? "no scene gets there" : `the same in ${tried.length} of ${reach.length}`;
  console.log(seen ? `seen    ${say(k)}  (${seen.name})` : `MISSED  ${say(k)}  (${how})`);
}
await mustBeClean("the last ones");
console.log(`Without a mistake every scene is still the same. ${mine.length - missed} of ${mine.length} seen, missed ${missed}.`);
await server.close();
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
