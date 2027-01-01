// How long one second of a full city takes, of two versions of Crime or Die: as many cars and people as there can be, around one spot
// downtown. Written in part Q3 of the refactor, for the sections that go out of `traffic/people.ts` and `traffic/flow.ts`.
//
//   taskset -c 5 node scripts/refactor/full-street.mjs --base <another checkout with its own install> [--times 10] [--names]
//
//   --base   The old version. This checkout is the new one. `--base .` compares it with itself: how far old lies from old.
//   --times  How often each of them plays. They play in turns, and who is first changes every time.
//
// **Each play is a process of its own:** two versions in one process disturb each other by more than what is looked for here. The code is
// made into one file first, as players get it. It says what came out of each play too: another end is another game, and then it stops.
//
// Two numbers: `calm` is a street where nobody does anything, and `alarm` one where something bangs every second and some are hit.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    one: { type: "string" },
    times: { type: "string", default: "10" },
  },
});
const HERE = resolve(import.meta.dirname, "../..");

/** What runs in the checkout itself, with its own code. */
const ENTRY = `
import { makeCity } from "./map/generate";
import { defaults } from "./map/settings";
import { PLAIN, testSpot } from "./play/testspot";
import { Flow } from "./traffic/flow";
import { Rides } from "./traffic/rides";

const city = makeCity({ ...defaults(), ...PLAIN });
const { x, y } = testSpot(city);
const FAR = 330;
function play(alarm) {
  const flow = new Flow(city, Rides.of(city).street());
  Object.assign(flow, { cars: 260, walkers: 260, hour: 17.5 });
  const view = { x0: x - FAR, y0: y - FAR, x1: x + FAR, y1: y + FAR };
  let now = 100;
  const seconds = [];
  flow.advance(now, view);
  for (let s = 0; s < 26; s++) {
    if (alarm) {
      const { people } = flow;
      people.alarm(x + (s % 5) * 40 - 80, y + (s % 3) * 40 - 40, 60, 2, "shot");
      for (let k = 0; k < 12; k++) people.hit(people.walkers[(s * 97 + k * 31) % people.walkers.length], 6, 3);
    }
    const begun = performance.now();
    for (let k = 0; k < 10; k++) flow.advance((now += 0.1), view);
    // The first seconds the code gets warm.
    if (s >= 6) seconds.push(performance.now() - begun);
  }
  const { bodies, people: { walkers } } = flow;
  const sum = [...bodies, ...walkers].reduce((all, o) => (all * 31 + o.x * 7 + o.y * 13) % 1e9, 7);
  seconds.sort((a, b) => a - b);
  return { ms: seconds[seconds.length >> 1], end: [bodies.length, walkers.length, sum].join(" ") };
}
play(false);
export const out = { calm: play(false), alarm: play(true) };
`;

async function playOne(root) {
  const src = join(resolve(root), "games/crime-or-die/src");
  const { build } = createRequire(join(resolve(root), "package.json"))("esbuild");
  const made = await build({
    stdin: { contents: ENTRY, resolveDir: src, loader: "ts" },
    ...{ bundle: true, write: false, format: "esm", platform: "node", minify: true },
  });
  const code = Buffer.from(made.outputFiles[0].contents).toString("base64");
  const { out } = await import(`data:text/javascript;base64,${code}`);
  console.log(JSON.stringify(out));
}

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const percent = (now, was) => `${((now / was - 1) * 100).toFixed(1)}%`;

function compare(base, times) {
  const plays = { old: [], new: [] };
  const play = (name, root) => {
    const args = ["--max-semi-space-size=64", fileURLToPath(import.meta.url), "--one", root];
    plays[name].push(JSON.parse(execFileSync(process.execPath, args, { encoding: "utf8" })));
  };
  for (let k = 0; k < times; k++) {
    const both = [
      ["old", base],
      ["new", HERE],
    ];
    for (const [name, root] of k % 2 ? both.reverse() : both) play(name, root);
  }
  for (const what of ["calm", "alarm"]) {
    const ends = new Set([...plays.old, ...plays.new].map((p) => p[what].end));
    if (ends.size > 1) throw new Error(`Not the same game, ${what}: ${[...ends].join(" and ")}`);
    const [was, now] = [plays.old, plays.new].map((list) => list.map((p) => p[what].ms));
    // Every other play of the old one against the rest of them: what is no difference at all.
    const [odd, even] = [1, 0].map((n) => was.filter((_, k) => k % 2 === n));
    const list = (ms) => ms.map((v) => v.toFixed(1)).join(" ");
    console.log(`${what}: ${[...ends][0].split(" ").slice(0, 2).join(" cars and ")} people`);
    console.log(`  old ${middle(was).toFixed(2)} ms for a second of the game   (${list(was)})`);
    console.log(
      `  new ${middle(now).toFixed(2)} ms: ${percent(middle(now), middle(was))}   (${list(now)})`,
    );
    console.log(`  the quickest of each: ${percent(Math.min(...now), Math.min(...was))}`);
    console.log(`  old against old: ${percent(middle(even), middle(odd))}`);
  }
}

if (values.one) await playOne(values.one);
else if (values.base) compare(resolve(values.base), Number(values.times));
else throw new Error("Which one is the old one? --base <checkout>");
