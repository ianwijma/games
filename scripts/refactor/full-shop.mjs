// How long the people in a full mall, a full police station and a full hospital take, of two versions of Crime or Die. Written in part X22 of
// the refactor, that cut `shops/inside.ts` by subject. The example is `full-street.mjs`, and it works the same way.
//
//   taskset -c 5 node scripts/refactor/full-shop.mjs --base <another checkout with its own install> [--times 10]
//
//   --base   The old version. This checkout is the new one. `--base .` compares it with itself: how far old lies from old.
//   --times  How often each of them plays. They play in turns, and who is first changes every time.
//
// Each play is a process of its own, and the code is made into one file first, as players get it. Every step asks what a page asks of the
// shop that somebody is in: a step of everybody, the push, what still stands, and for sixty people of the street whether they are in here.
// It says what came out of each play too: another end is another game, and then it stops.
//
// Two numbers for each place: `calm`, and `alarm` in which something bangs, falls or hits somebody every second, and officers go after you.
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
import { Finder } from "./map/finder";
import { makeCity } from "./map/generate";
import { defaults } from "./map/settings";
import { civicsOf } from "./shops/civic";
import { levelsOf, roomOf } from "./shops/floors";
import { Inside } from "./shops/inside";
import { mallOf } from "./shops/mall";

const city = makeCity(defaults());
const malls = [...new Finder(city).everyHouse()].flatMap((h) => mallOf(city, h) ?? []);
const civics = civicsOf(city);
const isA = (what) => (u) => u.mall?.civic?.site.what === what;
/** The floor with the most people in it. */
const fullest = (units) => {
  const all = units.map((u) => [u, new Inside(u, roomOf(u)).people.length]);
  return all.sort((a, b) => b[1] - a[1])[0][0];
};
const places = {
  mall: fullest(malls.flatMap(levelsOf)),
  station: fullest(civics.filter(isA("police"))),
  hospital: fullest(civics.filter(isA("hospital"))),
};
const STEP = 1 / 30;

function play(unit, alarm) {
  const s = new Inside(unit, roomOf(unit), new Set());
  const spot = s.room.spots[s.room.spots.length >> 1] ?? { a: 5, b: 5 };
  const foe = { mine: true, threat: 2, spot: () => hero };
  const street = Array.from({ length: 60 }, (_, k) => s.toMap(k * 1.7 - 20, (k % 9) * 2 - 6));
  let hero = { a: spot.a, b: spot.b };
  let [now, count] = [1000, 0];
  const times = [];
  // Each time is that of ten seconds of the game: one alone is too short to measure.
  for (let part = 0; part < 26; part++) {
    const begun = performance.now();
    for (let k = 0; k < 300; k++) {
      now += STEP;
      if (alarm && k % 30 === 0) {
        const n = (part * 10 + k / 30) % s.people.length;
        const what = ["blow", "shot", "kill", "gun"][(k / 30) % 4];
        s.panic(hero, what, foe);
        if (k % 60 === 0) s.stagger(n, 1, 0.5, foe);
        else s.floor(n, 1, 0.5, false, false, foe);
        s.alert(hero, true);
      }
      if (alarm) {
        count += s.shoots(hero, STEP, 3).length + (s.strikes(hero, STEP, 1.4, 1.1, true) ? 1 : 0);
        if (s.holdsOn(hero)) count++;
      }
      s.step(STEP, hero, now, 14);
      const at = s.push({ a: hero.a + Math.cos(now) * 0.05, b: hero.b + Math.sin(now) * 0.05 }, 0.3);
      if (s.room.grid.isOpen(at.a, at.b)) hero = at;
      count += s.pieces.length % 7;
      for (const [x, y] of street) if (s.holds(s.toRoom(x, y))) count++;
      count += s.nerves.blows.splice(0).length + s.leavers().length + s.news().length;
    }
    // The first ones the code gets warm.
    if (part >= 6) times.push((performance.now() - begun) / 10);
  }
  times.sort((a, b) => a - b);
  const sum = s.people.reduce((all, p) => (all * 31 + p.a * 7 + p.b * 13) % 1e9, 7);
  return { ms: times[times.length >> 1], end: [s.people.length, count, sum].join(" ") };
}
for (const unit of Object.values(places)) play(unit, true);
export const out = Object.fromEntries(
  Object.entries(places).flatMap(([name, unit]) => [
    [name + ", calm", play(unit, false)],
    [name + ", alarm", play(unit, true)],
  ]),
);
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
  for (const what of Object.keys(plays.old[0])) {
    const ends = new Set([...plays.old, ...plays.new].map((p) => p[what].end));
    if (ends.size > 1) throw new Error(`Not the same game, ${what}: ${[...ends].join(" and ")}`);
    const [was, now] = [plays.old, plays.new].map((list) => list.map((p) => p[what].ms));
    // Every other play of the old one against the rest of them: what is no difference at all.
    const [odd, even] = [1, 0].map((n) => was.filter((_, k) => k % 2 === n));
    console.log(`${what}: ${[...ends][0].split(" ")[0]} people`);
    console.log(
      `  old ${middle(was).toFixed(3)} ms for a second of the game, new ${middle(now).toFixed(3)}: ${percent(middle(now), middle(was))}`,
    );
    console.log(`  the quickest of each: ${percent(Math.min(...now), Math.min(...was))}`);
    console.log(`  old against old: ${percent(middle(even), middle(odd))}`);
  }
}

if (values.one) await playOne(values.one);
else if (values.base) compare(resolve(values.base), Number(values.times));
else throw new Error("Which one is the old one? --base <checkout>");
