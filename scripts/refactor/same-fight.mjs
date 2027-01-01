// Whether a fight is still the same, step by step, and as fast. For part X19 of the refactor of Crime or Die, that cuts `play/fight.ts`.
//
//   node --max-semi-space-size=64 scripts/refactor/same-fight.mjs --base <folder> [--evenings 4] [--speed]
//
//   --base      Another checkout, with its own install: how it was.
//   --evenings  So many, each with other dice.
//   --speed     Only measures it: the old one, the old one once more, and the new one, in turns. On one core: `taskset -c 9`.
//
// Thirty who play stand in one street, two by two, with friendly fire on, and sixty people and twenty cars around them. Each has every weapon, takes another
// one every two seconds, and holds the button, taps, aims, lets go and changes their mind by the dice of that evening. Some sit in a car, two
// drive a tank, and now and then the helicopter of the police flies over. Nobody runs out of health or bullets, or it would be over in a second.
//
// Both sides are the bundle as a player gets it. After every step it compares, as text: what each of them holds, aims at and sees, everybody on
// the street, every car, what flies and what burns. And what the town was asked in that step, in order: a blow on another player leaves nothing
// behind here, because their own page does that. It stops at the first difference.
import { fork } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    evenings: { type: "string", default: "4" },
    speed: { type: "boolean", default: false },
    // For the processes that `--speed` starts: the checkout that this one measures.
    time: { type: "string" },
  },
});
if (!values.base && !values.time) throw new Error("--base says which checkout to compare with");
const HEAD = resolve(import.meta.dirname, "../..");
const STEP = 1 / 60;
const [MANY, PEOPLE, CARS] = [30, 60, 20];
/** Seconds of an evening. */
const LASTS = 20;

const FILES = [
  ...["play/testpolice.ts", "play/testspot.ts", "play/world.ts", "drive/car.ts", "map/num.ts"],
  ...["drive/parked.ts", "drive/vehicles.ts", "map/generate.ts", "map/settings.ts"],
  ...["people/arms.ts", "people/folk.ts"],
];
async function bundled(root) {
  const src = join(resolve(root), "games/crime-or-die/src");
  const { build } = createRequire(join(resolve(root), "package.json"))("esbuild");
  const contents = FILES.map((file, k) => `export * as file${k} from "./${file}";`).join("\n");
  const made = await build({
    stdin: { contents, resolveDir: src, loader: "ts" },
    ...{ bundle: true, write: false, format: "esm", platform: "node", minify: true },
  });
  const code = Buffer.from(made.outputFiles[0].contents).toString("base64");
  const files = await import(`data:text/javascript;base64,${code}`);
  const all = Object.assign({}, ...FILES.map((_, k) => files[`file${k}`]));
  return { ...all, city: all.makeCity({ ...all.defaults(), ...all.PLAIN }) };
}

/** What a fight asks of the town: to whom, how much and which way. */
const ASKED = [
  ...["strike", "scald", "punch", "dent", "smash", "trample", "shootsInto", "bang", "flash"],
  ...["torch", "kindles"],
];
/** From now on everything that it asks is in this list too. */
function listens(town, all) {
  const asked = [];
  const text = (v) => {
    if (v === null || typeof v !== "object") return v ?? null;
    if (Array.isArray(v)) return v.map(text);
    const who = all.indexOf(v);
    if (who >= 0) return `p${who}`;
    return [v.id, v.key, v.x, v.y, v.h, v.dir, v.a, v.b, v.way].filter((one) => one !== undefined);
  };
  const hears = (of, what) => {
    const does = of[what];
    if (typeof does !== "function") throw new Error(`The town has no ${what}`);
    of[what] = (...given) => {
      asked.push([what, ...given.map(text)]);
      return does.apply(of, given);
    };
  };
  for (const what of ASKED) hears(town, what);
  // Whether it goes out of a window is always said there on the one side, and only when it does on the other.
  const { shells } = town.systems;
  const { shoots } = shells;
  shells.shoots = (by, arm, from, far, out = false) => {
    asked.push(["shoots", ...[by, arm, from, far, out].map(text)]);
    shoots.call(shells, by, arm, from, far, out);
  };
  return asked;
}

/**
 * One evening. After every step it gives how long the thirty took, in nanoseconds, and everything that somebody could see. `heard`: also what
 * the town was asked. Not when it is about the time.
 */
function* evening(side, seed, heard = false) {
  const { city, policeTown, testSpot, World, parkedIn, Rng, vehicleOf, lookOf, FOLK, ARMS } = side;
  const spot = testSpot(city);
  const { me, town, flow, police } = policeTown(city, spot);
  police.strength = "off";
  town.friendlyFire = true;
  const rng = new Rng(seed + 1, 77);
  const all = [me];
  while (all.length < MANY) {
    all.push(new World(flow, spot.x, spot.y, parkedIn, undefined, null, town));
  }
  // In pairs, so close that a fist or a bat reaches the other one.
  const at = all.map((_, k) => ({
    x: spot.x + (Math.floor((k % 10) / 2) - 2) * 8 + (k % 2) * 1.2 + rng.next() * 0.6,
    y: spot.y + (Math.floor(k / 10) - 1) * 3 + rng.next() * 0.6,
  }));
  const carry = ARMS.flatMap((a, n) => (a.mounted ? [] : [n]));
  for (const [k, who] of all.entries()) {
    Object.assign(who.vitals.endless, { health: true });
    who.fight.wear(ARMS.map((a) => (a.gun ? 50 : 0)));
    who.fight.never(true);
    if (k % 7 !== 3) continue;
    const tank = k % 14 === 3;
    const car = town.free(
      vehicleOf(tank ? "army-tank" : "merrow"),
      [90, 90, 90],
      0.4,
      at[k].x,
      at[k].y,
      rng.next() * 6,
    );
    car.driven = false;
    who.hero.car = car;
  }
  const own = new Set(all.flatMap(({ hero }) => (hero.car ? [hero.car] : [])));
  const wishes = all.map(() => ({}));
  const plain = FOLK.find((k) => k.name === "walker");
  const asked = heard ? listens(town, all) : [];
  let now = 100;
  for (let n = 0; n < LASTS * 60; n++) {
    now += STEP;
    flow.advance(now, { x0: spot.x - 60, y0: spot.y - 45, x1: spot.x + 60, y1: spot.y + 45 });
    town.begin();
    if (n % 60 === 0) {
      // Who fell makes room for somebody else, and so does a wreck.
      const { people } = flow;
      people.walkers = people.walkers.filter((w) => w.state !== "lie" && w.state !== "fly");
      while (people.walkers.length < PEOPLE) {
        const w = people.join(
          spot.x + rng.next() * 50 - 25,
          spot.y + rng.next() * 16 - 8,
          lookOf(plain, rng.int(9999)),
        );
        if (!w) break;
      }
      for (const car of [...town.loose]) if (car.damage >= 100 && !own.has(car)) town.remove(car);
      while (town.loose.length < CARS + own.size) {
        town.free(
          vehicleOf("merrow"),
          [90, 90, 90],
          0.4,
          spot.x + rng.next() * 60 - 30,
          spot.y + rng.next() * 20 - 10,
          rng.next() * 6,
        ).driven = false;
      }
      for (const car of own) Object.assign(car, { damage: 0, fuse: Number.POSITIVE_INFINITY });
      police.chopper.flying =
        n % 240 === 120 ? { x: spot.x + 9, y: spot.y + 3, h: 30, falls: null, whole: 1 } : null;
    }
    const friends = all.map(({ hero }, k) => {
      return {
        id: `p${k}`,
        name: `p${k}`,
        x: hero.x,
        y: hero.y,
        h: hero.h,
        shop: 0,
        state: hero.car ? "drive" : "stand",
      };
    });
    for (const [k, who] of all.entries()) {
      const { hero, fight } = who;
      // Thrown or pushed: they are back at once, or nobody would be left who shoots.
      Object.assign(hero, { down: 0, z: 0, vz: 0, vx: 0, vy: 0, swims: false });
      if (hero.car) Object.assign(hero.car, { x: at[k].x, y: at[k].y, vx: 0, vy: 0, spin: 0 });
      Object.assign(hero, at[k]);
      who.vitals.condition = "up";
      if (n % 60 === 0) who.near.look(hero.x, hero.y);
      who.friends = k % 7 === 3 ? [] : friends.filter((_, m) => m !== k);
      if ((n + k * 7) % 120 === 0) fight.take(carry[rng.int(carry.length)]);
      if ((n + k * 3) % 12 === 0) {
        const roll = rng.next();
        wishes[k] = {
          ...{
            ...side.HANDS_OFF,
            run: false,
            fire: roll < 0.75,
            tap: roll > 0.7,
            off: roll > 0.97,
          },
          aim: rng.next() < 0.2 ? null : rng.next() * Math.PI * 2,
          ...(rng.next() < 0.5 ? { exact: true, far: rng.next() * 20 } : { out: rng.next() }),
        };
      }
    }
    const from = process.hrtime.bigint();
    for (const [k, who] of all.entries()) who.fight.step(wishes[k]);
    const took = process.hrtime.bigint() - from;
    town.step();
    yield { took, sees: () => seen(all, town, flow, asked) };
    asked.length = 0;
    // A tap is there for one step.
    for (const [k, wish] of wishes.entries()) wishes[k] = { ...wish, tap: false };
  }
}
/** All that is the same on both sides when a fight is. */
function seen(all, town, flow, asked) {
  const { shells, fire, helicopters } = town.systems;
  const spot = ({ x, y, h }) => [x, y, h];
  return JSON.stringify({
    asked,
    fights: all.map(({ fight: f, hero, shake }) => [
      ...[
        f.armed,
        f.before,
        f.bullets,
        f.last,
        f.blow,
        f.blows,
        f.aims,
        f.looks,
        f.points,
        f.clicks,
      ],
      ...[
        f.rests,
        f.spun,
        f.rolled,
        f.kept,
        f.late,
        f.winds,
        f.lets,
        hero.dx,
        hero.dy,
        shake,
        f.leans,
      ],
      f.traces.map((t) => [
        t.arm,
        t.far,
        t.hard,
        t.first,
        t.since,
        t.dir,
        ...spot(t),
        t.car?.id ?? 0,
      ]),
      hero.car?.arm ?? null,
    ]),
    people: flow.people.walkers.map((w) => [
      w.x,
      w.y,
      w.state,
      w.bruises,
      w.vx,
      w.vy,
      all.indexOf(w.foe),
    ]),
    cars: town.loose.map((c) => [c.id, c.x, c.y, c.dir, c.damage, c.vx, c.vy, all.indexOf(c.by)]),
    flies: shells.all.map((s) => [
      s.what,
      ...spot(s),
      s.dir,
      s.far,
      s.gone,
      s.lies,
      s.shop,
      all.indexOf(s.by),
    ]),
    burns: shells.pools.map((p) => [...spot(p), p.left, p.shop, p.wide, all.indexOf(p.by)]),
    trees: fire.all.length,
    hit: helicopters.flying?.whole ?? null,
  });
}

/** How often each thing was there: a scene in which nobody shoots is always the same. */
const counted = new Map();
const counts = (what, n = 1) => counted.set(what, (counted.get(what) ?? 0) + n);
function compares(was, is) {
  for (let seed = 0; seed < Number(values.evenings); seed++) {
    const [a, b] = [evening(was, seed, true), evening(is, seed, true)];
    for (let n = 0; ; n++) {
      const [one, two] = [a.next(), b.next()];
      if (one.done || two.done) break;
      const [x, y] = [one.value.sees(), two.value.sees()];
      if (x !== y) {
        let k = 0;
        while (x[k] === y[k]) k++;
        const near = (text) => text.slice(Math.max(0, k - 120), k + 120);
        console.log(`NOT THE SAME: evening ${seed}, step ${n}\n  was ${near(x)}\n  is  ${near(y)}`);
        return false;
      }
      counts("steps");
      const { asked, fights, flies, burns, people } = JSON.parse(y);
      for (const [what] of asked) counts(`asked: ${what}`);
      counts("blows and shots", fights.filter((f) => f[4]?.landed && f[4].t < STEP * 1.5).length);
      counts(
        "bullets to see",
        fights.reduce((all, f) => all + f[21].filter((t) => t[4] > 0).length, 0) / 24,
      );
      counts("people who fly", people.filter((p) => p[2] === "fly").length);
      counts("things in the air", flies.length);
      counts("fires on the street", burns.length);
    }
  }
  console.log("The same.");
  for (const [what, n] of counted) console.log(`  ${what}: ${Math.round(n)}`);
  return true;
}

const sum = (list) => list.reduce((all, v) => all + v, 0);
/** What is busy beside this only makes a turn slower, and never faster. So of every turn the fastest quarter of its times counts. */
const fastest = (list) => {
  const best = [...list].sort((p, q) => p - q).slice(0, Math.ceil(list.length / 4));
  return sum(best) / best.length;
};
/** Steps in one turn of a process, and how many times each evening is played. */
const [TURN, TIMES] = [30, 24];
/** In a process of its own: it plays on for one turn every time somebody asks, and says how long a step of the thirty took, in microseconds. */
function takesTurns(side) {
  // The first two warm it up.
  const left = Array.from({ length: TIMES + 2 }, () => evening(side, 0));
  let now = left.shift();
  process.on("message", () => {
    let all = 0n;
    for (let n = 0; n < TURN; n++) {
      let { value, done } = now.next();
      if (done) {
        now = left.shift();
        if (!now) return process.send(null);
        ({ value, done } = now.next());
      }
      all += value.took;
    }
    process.send(Number(all) / TURN / 1000);
  });
  process.send("ready");
}
async function speed() {
  const sides = { was: values.base, again: values.base, is: HEAD };
  const names = Object.keys(sides);
  const all = {};
  for (const name of names) {
    const options = { execArgv: ["--max-semi-space-size=64"] };
    all[name] = fork(fileURLToPath(import.meta.url), ["--time", sides[name]], options);
    await once(all[name], "message");
  }
  const own = (LASTS * 60) / TURN;
  const took = { was: [], again: [], is: [] };
  for (let n = 0; n < own * (TIMES + 2); n++) {
    // Another one goes first every time.
    for (let k = 0; k < names.length; k++) {
      const name = names[(n + k) % names.length];
      const says = once(all[name], "message");
      all[name].send("go");
      const [turn] = await says;
      if (n >= own * 2) took[name].push(turn);
    }
  }
  for (const name of names) all[name].kill();
  const [was, again, is] = names.map((name) => {
    const turns = Array.from({ length: own }, (_, n) => took[name].filter((_, k) => k % own === n));
    return sum(turns.map(fastest)) / own;
  });
  const more = (than) => `${((than / was - 1) * 100).toFixed(1)}%`;
  console.log(`${own} turns of ${TURN} steps each, ${TIMES} times each of them`);
  console.log(`One step of ${MANY} who fight: ${was.toFixed(1)} µs was, ${is.toFixed(1)} is`);
  console.log(`  new against old: ${more(is)}`);
  console.log(`  old against old: ${more(again)}`);
}

if (values.time) takesTurns(await bundled(values.time));
else if (values.speed) await speed();
else if (!compares(await bundled(values.base), await bundled(HEAD))) process.exitCode = 1;
