// Whether the police still do the same, look by look. For part F4 of the refactor of Crime or Die, that makes a list of what they drive and
// one of the kinds of police there are. It stays until the police, the helicopter and the army have a folder: parts X13, X14 and X15.
//
//   node --max-semi-space-size=64 scripts/refactor/same-police.mjs --base <folder> [--evenings 1] [--seconds 30] [--part 1/2] [--speed]
//
//   --base      Another checkout, with its own install: how it was.
//   --evenings  So many at every heat, for every strength, with one to four players.
//   --seconds   How long the police are after them. After that they go off for two seconds, and on again for five.
//   --part      Half of the evenings, for two processes side by side.
//   --speed     Only measures the police of both sides, in turns.
//
// It plays in a real town with traffic and people, without a room and without pages. The first player is on foot, the second in a car, the
// third on foot and the fourth in a boat far out on the sea. By chance they run, drive, shoot, stand still, and do something wrong. A car
// of the police is wrecked now and then, one is stolen, somebody leaves and comes back, and the helicopter is shot at.
//
// Both sides play in this process, one look at a time, and what somebody does follows from the dice of the evening and from what stands in
// their own town. After every look it compares, as text, so with the order of all lists:
//
//   - all that the police know about each player, every car with its officers, the boats, the helicopter, the bridges and the spikes
//   - all loose cars and everybody on the street, in their order
//   - how often the police threw their dice
//   - what they asked the town in between, in its order, and with what
//
// It stops at the first difference.
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    evenings: { type: "string", default: "1" },
    seconds: { type: "string", default: "30" },
    part: { type: "string", default: "1/1" },
    speed: { type: "boolean", default: false },
  },
});
if (!values.base) throw new Error("--base says which checkout to compare with");
const HEAD = resolve(import.meta.dirname, "../..");
const STEP = 1 / 60;
/** Steps of the town in one look of the police. */
const LOOK = 6;

/** The files of the game in one checkout. */
async function opens(root) {
  const game = join(resolve(root), "games/crime-or-die");
  const need = createRequire(join(game, "package.json"));
  const { createServer } = await import(pathToFileURL(need.resolve("vite")).href);
  const server = await createServer({
    ...{ root: game, configFile: false, logLevel: "error", appType: "custom" },
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  const files = [
    ...["play/testpolice.ts", "play/testspot.ts", "play/world.ts", "drive/car.ts", "map/num.ts"],
    ...["drive/parked.ts", "drive/vehicles.ts", "map/generate.ts", "map/settings.ts"],
  ];
  const all = {};
  for (const file of files) Object.assign(all, await server.ssrLoadModule(`/src/${file}`));
  const city = all.makeCity({ ...all.defaults(), ...all.PLAIN });
  return { ...all, city, close: () => server.close() };
}

/** Far out on the water, with nothing else round it. */
function seaIn({ ground }, { x, y }) {
  for (let far = 400; far < 8000; far += 80) {
    for (let k = 0; k < 16; k++) {
      const way = (k / 16) * Math.PI * 2;
      const at = { x: x + Math.cos(way) * far, y: y + Math.sin(way) * far };
      const around = [-160, -80, 0, 80, 160];
      if (around.every((a) => around.every((b) => ground.wet(at.x + a, at.y + b)))) return at;
    }
  }
  throw new Error("There is no sea");
}

const CRIMES = ["theft", "jacking", "blow", "shots", "blast", "wreck"];

/** One evening on one side. */
function evening(side, { strength, heat, players, seed }) {
  const { city, policeTown, testSpot, World, parkedIn, vehicleOf, Rng, HANDS_OFF, hashText } = side;
  const spot = testSpot(city);
  const { me, town, police, flow } = policeTown(city, spot, true);
  const rng = new Rng(seed, hashText(`${strength} ${heat} ${players}`), 11);
  police.strength = strength;
  Object.assign(flow, { cars: 30, walkers: 50 });
  const all = [me];
  for (let k = 1; k < players; k++) {
    all.push(new World(flow, spot.x + k * 3, spot.y, parkedIn, undefined, null, town));
  }
  const drives = (who, name, at) => {
    const car = town.free(vehicleOf(name), [214, 70, 58], 0.4, at.x, at.y, 0);
    car.driven = false;
    who.hero.car = car;
    Object.assign(who.hero, { x: at.x, y: at.y });
  };
  if (all[1]) drives(all[1], "merrow", spot);
  if (all[3]) drives(all[3], "splashback", seaIn(town, spot));
  for (const who of all) Object.assign(who.vitals.endless, { health: true });

  const tape = [];
  const idOf = (what) => {
    if (what === null || typeof what !== "object") return what;
    const n = all.indexOf(what);
    if (n >= 0) return `player ${n}`;
    if (what.vehicle) return `${what.vehicle.name} ${what.id}`;
    if (what.kind?.name) return `${what.kind.name} ${what.id}`;
    if (what.who) return `file ${idOf(what.who)}`;
    return "x" in what ? [what.x, what.y] : "…";
  };
  /** Writes down each call, and lets it happen. */
  const tapes = (of, names) => {
    for (const name of names.split(" ")) {
      const does = of[name];
      if (typeof does !== "function") throw new Error(`There is no ${name}`);
      of[name] = function (...given) {
        const gives = does.apply(this, given);
        tape.push([name, ...given.map(idOf), idOf(gives)]);
        return gives;
      };
    }
  };
  tapes(flow, "dispatch");
  tapes(flow.people, "join leave serves phones hangUp");
  tapes(town, "shootsAt outOfTraffic looseFrom patrolCar remove earn bombards burst");

  let now = 100;
  const wishes = all.map(() => ({ ...HANDS_OFF, run: false }));
  const steps = () => {
    const { x, y } = me.hero;
    now += STEP;
    flow.advance(now, { x0: x - 60, y0: y - 45, x1: x + 60, y1: y + 45 });
    town.begin();
    for (const [k, who] of all.entries()) {
      if (!town.guests.includes(who)) continue;
      who.deck.crosses();
      who.visits.getsAboard();
      who.move(wishes[k]);
    }
    town.step();
  };
  const some = (list) => list[rng.int(list.length)];
  let gone = null;
  const acts = (off) => {
    for (const k of all.keys()) {
      if (rng.int(18) > 0) continue;
      const toward = rng.next() * Math.PI * 2;
      const push = some([0, 0.5, 1, 1]);
      const fire = rng.int(3) === 0;
      wishes[k] = { ...HANDS_OFF, run: rng.int(2) === 0, toward, push, fire, aim: toward };
    }
    if (off) return;
    const who = some(all);
    const { x, y } = who.hero;
    if (rng.int(40) === 0) police.crime(who, some(CRIMES), x, y);
    if (rng.int(90) === 0) police.heldUp(who, x, y);
    if (rng.int(60) === 0) police.accuse(who, heat);
    if (rng.int(70) === 0) police.reported({ x: x + rng.next() * 90, y }, rng.int(2) === 0);
    if (rng.int(80) === 0) town.hitAir(30, who);
    const own = police.units.filter((u) => u.car);
    if (own.length > 0 && rng.int(80) === 0) town.dent(some(own).car, 60, 3, 0, who);
    if (own.length > 0 && rng.int(120) === 0) police.stolen(some(own).car, who);
    if (gone && rng.int(12) === 0) {
      town.guests.push(gone);
      gone = null;
    } else if (!gone && all.length > 1 && rng.int(150) === 0) {
      gone = some(all.slice(1));
      town.guests.splice(town.guests.indexOf(gone), 1);
    }
  };

  const fileOf = (f) => ({
    ...f,
    ...{ who: idOf(f.who), car: idOf(f.car), inside: f.inside?.id, crumbs: f.crumbs.length },
    ...{
      rammer: police.units.indexOf(f.rammer),
      did: [...f.did],
      guns: [...f.guns].map(([w, t]) => [idOf(w), t]),
    },
  });
  const unitOf = (u) => ({
    ...{ name: u.name, spot: idOf(u.spot), army: u.army, tank: u.tank, foot: u.foot },
    ...{
      gone: u.gone,
      post: u.post,
      place: u.place,
      siren: u.siren,
      wish: u.wish,
      foe: idOf(u.foe),
    },
    ...{ file: idOf(u.file), prisoners: u.prisoners.map(idOf), crumb: u.crumb },
    officers: u.officers.map((o) => ({
      ...{ kind: o.look.kind.name, w: idOf(o.w), puff: o.puff, aims: o.aims, shot: o.shot },
      ...{
        crumb: o.crumb,
        there: o.there,
        in: o.floor?.id,
        looked: o.looked,
        to: o.to,
        task: idOf(o.task),
      },
    })),
  });
  const stands = () => ({
    dice: police.thrown,
    files: [...police.files.values()].map(fileOf),
    units: police.units.map(unitOf),
    boats: police.cutters.all.map((c) => [idOf(c.car), c.wish, idOf(c.file), c.gone]),
    air: police.chopper.flying,
    closed: police.blocks.closed.map((c) => [c.mouth, c.units?.length]),
    strips: town.strips,
    known: [[...police.known].map(([c, t]) => [idOf(c), t]), [...police.faces.values()]],
    asks: [police.calls.length, police.jobs, police.sought.size, police.raids.size],
    cars: town.loose.map((c) => [
      ...[idOf(c), c.x, c.y, c.dir, c.vx, c.vy, c.damage, c.arm, c.driven, idOf(c.by)],
      ...[c.aboard.map((l) => l.kind.name), police.has(c), police.owns(c), police.wishOf(c)],
    ]),
    people: flow.people.walkers.map((w) => [idOf(w), w.x, w.y, w.low, w.state, w.duty, w.v]),
    players: all.map(({ hero, law, score }) => [
      hero.x,
      hero.y,
      hero.down,
      idOf(hero.car),
      law,
      score,
    ]),
    tape: tape.splice(0),
  });
  for (const who of all) police.accuse(who, heat);
  return {
    look(off = false) {
      acts(off);
      for (let k = 0; k < LOOK; k++) steps();
      return stands();
    },
    turns: (strength) => {
      police.strength = strength;
    },
  };
}

/** Also what `JSON` leaves out: without an end, and no number at all. */
const text = (what) =>
  JSON.stringify(what, (_, v) => (typeof v === "number" && !Number.isFinite(v) ? `${v}` : v));

const PLAYED = ["low", "normal", "high"].flatMap((strength) =>
  [1, 2, 3, 4, 5, 6].flatMap((heat) =>
    [1, 2, 3, 4].flatMap((players) =>
      Array.from({ length: Number(values.evenings) }, (_, seed) => ({
        strength,
        heat,
        players,
        seed,
      })),
    ),
  ),
);

function compares(base, head) {
  const [part, parts] = values.part.split("/").map(Number);
  const many = {};
  const counts = (what, n = 1) => {
    many[what] = (many[what] ?? 0) + n;
  };
  for (const [n, how] of PLAYED.entries()) {
    if (n % parts !== part - 1) continue;
    const [was, is] = [base, head].map((side) => evening(side, how));
    const seconds = Number(values.seconds);
    for (let k = 0; k < (seconds + 7) * 10; k++) {
      const off = k >= seconds * 10 && k < (seconds + 2) * 10;
      if (k === seconds * 10) for (const one of [was, is]) one.turns("off");
      if (k === (seconds + 2) * 10) for (const one of [was, is]) one.turns(how.strength);
      const [one, other] = [was.look(off), is.look(off)];
      const [a, b] = [text(one), text(other)];
      if (a !== b) {
        const at = [...a].findIndex((c, i) => c !== b[i]);
        console.log(`NOT THE SAME: ${text(how)}, look ${k}${off ? ", they are off" : ""}`);
        console.log(`  it was  … ${a.slice(Math.max(0, at - 200), at + 160)}`);
        console.log(`  it is   … ${b.slice(Math.max(0, at - 200), at + 160)}`);
        return false;
      }
      counts("looks");
      counts("looks with a helicopter", other.air ? 1 : 0);
      counts("looks with a boat", other.boats.length > 0 ? 1 : 0);
      counts("looks with a closed bridge", other.closed.some(([, units]) => units) ? 1 : 0);
      counts("looks with spikes", other.strips.length > 0 ? 1 : 0);
      counts("looks with two on foot", other.units.some((u) => u.foot) ? 1 : 0);
      counts(
        "looks with somebody in the back",
        other.units.some((u) => u.prisoners.length) ? 1 : 0,
      );
      for (const [what, name] of other.tape) {
        counts(`asked ${what}`);
        if (what === "dispatch") counts(`sent ${name}`);
      }
      if (k === seconds * 10 - 1) {
        counts("dice", other.dice);
        const all = [
          ...[other.air, other.boats.length, other.units.some((u) => u.foot)],
          ...[other.units.some((u) => !u.foot), other.closed.some(([, units]) => units)],
        ].filter(Boolean).length;
        counts(`evenings where ${all} of 5 kinds were out when they went off`);
      }
    }
  }
  console.log("The same.");
  for (const what of Object.keys(many).sort()) console.log(`  ${what}: ${many[what]}`);
  return true;
}

/** Microseconds for one look of the police and for one step of the helicopter, with everybody out. The middle of many turns. */
function speed(base, head) {
  const took = { base: { tick: [], fly: [] }, head: { tick: [], fly: [] } };
  for (let turn = 0; turn < 20; turn++) {
    for (const [name, side] of [
      ["base", base],
      ["head", head],
    ]) {
      const of = turn < 2 ? { tick: [], fly: [] } : took[name];
      const { police, plays } = measured(side, turn % 6);
      const [tick, fly] = plays(police);
      of.tick.push(tick);
      of.fly.push(fly);
    }
  }
  const middle = (list) => [...list].sort((p, q) => p - q)[Math.floor(list.length / 2)];
  for (const what of ["tick", "fly"]) {
    const [was, is] = [took.base[what], took.head[what]];
    // How far the base lies from itself says what a difference is worth.
    const halves = [was.filter((_, k) => k % 2 === 0), was.filter((_, k) => k % 2 === 1)].map(
      middle,
    );
    const off = (Math.abs(halves[0] - halves[1]) / middle(was)) * 100;
    const more = (middle(is) / middle(was) - 1) * 100;
    console.log(
      `${what}: ${middle(was).toFixed(2)} µs was, ${middle(is).toFixed(2)} is: ${more.toFixed(1)}%. The base differs ${off.toFixed(1)}% from itself`,
    );
  }
}
/** An evening at heat 5 and 6 with four players, where only the time of the police counts. */
function measured(side, seed) {
  const { city, policeTown, testSpot, World, parkedIn } = side;
  const spot = testSpot(city);
  const { me, police, town, flow } = policeTown(city, spot, true);
  police.strength = "high";
  const all = [me];
  for (let k = 1; k < 4; k++) {
    all.push(new World(flow, spot.x + k * 3, spot.y, parkedIn, undefined, null, town));
  }
  for (const [k, who] of all.entries()) {
    Object.assign(who.vitals.endless, { health: true });
    police.accuse(who, 4 + ((k + seed) % 3));
  }
  const plays = () => {
    let [now, tick, fly] = [100, 0n, 0n];
    const wish = { ...side.HANDS_OFF, run: false };
    const [ticks, flies] = [police.tick, police.fly];
    police.tick = function () {
      const from = process.hrtime.bigint();
      ticks.call(this);
      tick += process.hrtime.bigint() - from;
    };
    police.fly = function (dt) {
      const from = process.hrtime.bigint();
      flies.call(this, dt);
      fly += process.hrtime.bigint() - from;
    };
    const steps = 25 * 60;
    for (let k = 0; k < steps; k++) {
      const { x, y } = me.hero;
      now += STEP;
      flow.advance(now, { x0: x - 60, y0: y - 45, x1: x + 60, y1: y + 45 });
      town.begin();
      for (const who of all) who.move(wish);
      town.step();
    }
    return [Number(tick) / (steps / LOOK) / 1000, Number(fly) / steps / 1000];
  };
  return { police, plays };
}

const [base, head] = [await opens(values.base), await opens(HEAD)];
if (values.speed) speed(base, head);
else if (!compares(base, head)) process.exitCode = 1;
for (const side of [base, head]) await side.close();
