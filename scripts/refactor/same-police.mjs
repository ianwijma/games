// Whether the police still do the same, look by look. For part F4 of the refactor of Crime or Die, that makes a list of what they drive and
// one of the kinds of police there are. It stays until the police, the helicopter and the army have a folder: parts X13, X14 and X15.
//
//   node --max-semi-space-size=64 scripts/refactor/same-police.mjs --base <folder> [--evenings 1] [--seconds 30] [--part 1/2] [--speed]
//
//   --base      Another checkout, with its own install: how it was.
//   --evenings  So many at every heat, for every strength, with one to four players.
//   --seconds   How long the police are after them. After that they go off for two seconds, and on again for five.
//   --part      Half of the evenings, for two processes side by side.
//   --at        Only the evenings at one place: street, bridge, shop, station or tank.
//   --speed     Only measures the police, in the bundle of the site: the old one, the old one once more, and the new one, in turns. On one
//               core: `taskset -c 9`.
//
// It plays in a real town with traffic and people, without a room and without pages. The first player is on foot, the second in a car, the
// third on foot and the fourth in a boat far out on the sea. By chance they run, drive, shoot, stand still, and do something wrong. A car
// of the police is wrecked now and then, one is stolen, somebody leaves and comes back, and the helicopter is shot at.
//
// Most evenings begin on a street. In some the first player is on the way to a bridge, and in others they go into a shop or a station with
// two officers behind them. At the bridge every kind of police is there in the end, one with somebody in the back, right before they go off.
// And in some the first player sits in a tank, with the army after them: for that take `--seconds 75`, or only the first squads come.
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
import { fork } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    evenings: { type: "string", default: "1" },
    seconds: { type: "string", default: "30" },
    part: { type: "string", default: "1/1" },
    at: { type: "string" },
    speed: { type: "boolean", default: false },
    // For the processes that `--speed` starts: the checkout that this one measures.
    time: { type: "string" },
  },
});
if (!values.base && !values.time) throw new Error("--base says which checkout to compare with");
const HEAD = resolve(import.meta.dirname, "../..");
const STEP = 1 / 60;
/** Steps of the town in one look of the police. */
const LOOK = 6;

const FILES = [
  ...["play/testpolice.ts", "play/testspot.ts", "play/world.ts", "drive/car.ts", "map/num.ts"],
  ...["drive/parked.ts", "drive/vehicles.ts", "map/generate.ts", "map/settings.ts"],
  ...["play/testshops.ts", "play/patrol.ts", "play/stationplan.ts", "people/folk.ts"],
  ...["traffic/flow.ts", "traffic/rides.ts", "shops/company.ts"],
];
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
  const all = {};
  for (const file of FILES) Object.assign(all, await server.ssrLoadModule(`/src/${file}`));
  return sideOf(all, () => server.close());
}
/**
 * The same as a player gets it, in one small piece. For `--speed`: what `opens` gives looks up every function of another file by its name, so a
 * file that is cut in ten would seem slower than it is.
 */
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
  return sideOf(Object.assign({}, ...FILES.map((_, k) => files[`file${k}`])), () => {});
}
function sideOf(all, close) {
  const city = all.makeCity({ ...all.defaults(), ...all.PLAIN });
  let [shops, under] = [null, null];
  return {
    ...all,
    city,
    /** Only made when an evening is there. */
    shops: () => (shops ??= all.freeShops(city, 6)),
    under: () => (under ??= all.makeCity({ ...all.defaults(), ...UNDER })),
    close,
  };
}
/** A city with stations below the street. */
const UNDER = {
  "transit-mix": "tram-and-express-and-metro",
  ...{ "downtown-place": "centre", "more-centres": "none" },
};

// --- Where an evening begins ---

/** Two officers who got out of their car, right behind somebody. */
function follows({ vehicleOf, lookOf, CREW, Patrol }, { me, town, police }, car, street) {
  const own = town.free(vehicleOf("patrol"), [240, 240, 240], 0.4, car.x, car.y, 0);
  own.aboard = [1, 2].map((k) => lookOf(CREW.officer, k));
  const unit = new Patrol(police);
  unit.adopt(own);
  police.units.push(unit);
  unit.leaveCar();
  for (const [k, w] of unit.onStreet.entries()) {
    Object.assign(w, { x: street.x + k * 0.8, y: street.y + k * 0.3 });
  }
  return () => unit.chase(police.fileOf(me));
}
/** For so many looks the first player does only this. */
const STAYS = 150;
const PLACES = {
  street: (side) => ({ ...side.policeTown(side.city, side.testSpot(side.city), true) }),
  /** In a tank, that stands still in the beginning: one of every squad takes a rocket launcher for it. */
  tank(side) {
    const own = side.policeTown(side.city, side.testSpot(side.city), true);
    own.seat("army-tank");
    const wish = { ...side.HANDS_OFF, run: false };
    return { ...own, wants: () => wish };
  },
  /** On foot, with a bridge ahead that they close. */
  bridge(side, seed) {
    const { ends } = side.policeTown(side.city).police.blocks;
    const end = ends[seed % ends.length];
    const spot = { x: end.x - end.dx * 180, y: end.y - end.dy * 180 };
    const wish = { ...side.HANDS_OFF, run: false };
    // They wait there until the end, or the police open it again.
    return { ...side.policeTown(side.city, spot, true), wants: () => wish, stays: Infinity };
  },
  /** Into a shop, and there they stand still for a while. */
  shop(side, seed) {
    const all = side.shops();
    const unit = all[seed % all.length];
    const own = side.policeTown(side.city, side.outside(unit, 2.2), true);
    const begins = follows(side, own, side.outside(unit, 14), side.outside(unit, 5));
    const { dir } = side.outside(unit, 0);
    const wish = { ...side.HANDS_OFF, run: false };
    const wants = (look) => (look < 12 ? { ...wish, push: 1, toward: dir } : wish);
    return { ...own, begins, wants };
  },
  /** On a platform below the street. */
  station(side, seed) {
    const city = side.under();
    const rides = side.Rides.of(city);
    const flow = new side.Flow(city, rides.street());
    const all = city.islands.flatMap(({ transit }, island) =>
      transit.stations
        .filter((s) => transit.lines[s.line]?.system !== "tram")
        .map((s) => ({ island, s })),
    );
    const { island, s } = all[(seed * 7) % all.length];
    Object.assign(flow, { hour: 14 });
    flow.advance(100, { x0: s.x - 60, y0: s.y - 60, x1: s.x + 60, y1: s.y + 60 });
    const me = new side.World(flow, s.x, s.y, side.parkedIn, undefined, rides);
    me.time = 100;
    const { travels, town, hero } = me;
    const { police } = town;
    const walk = travels.walkOf(island, s.stop);
    const plan = side.planOf(walk);
    while (!plan.ready) plan.explore(5000);
    const street = plan.spots[plan.exits[0]].out;
    Object.assign(hero, { x: street.x, y: street.y, h: 0, v: 0 });
    const own = { me, town, police, flow };
    const car = { x: street.x + 14, y: street.y };
    const chases = follows(side, own, car, { x: street.x + 3, y: street.y + 1 });
    const begins = () => {
      chases();
      const floor = s.floors.findIndex((f) => f.kind === "platform");
      const free = walk.onPlatform(s, floor, s.x, s.y);
      Object.assign(hero, { x: free.x, y: free.y, v: 0 });
      travels.now = { kind: "station", island, stop: s.stop, walk, at: free.at };
    };
    const wish = { ...side.HANDS_OFF, run: false };
    return { ...own, begins, wants: () => wish };
  },
};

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
function evening(side, { place, strength, heat, players, seed }) {
  const { World, parkedIn, vehicleOf, Rng, HANDS_OFF, hashText } = side;
  const { me, town, police, flow, begins, wants, stays = STAYS } = PLACES[place](side, seed);
  const spot = { x: me.hero.x, y: me.hero.y };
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
  tapes(town, "shootsAt outOfTraffic looseFrom remove earn bombards burst");

  let now = 100;
  const wishes = all.map(() => ({ ...HANDS_OFF, run: false }));
  const steps = () => {
    const { x, y } = me.hero;
    now += STEP;
    flow.advance(now, { x0: x - 60, y0: y - 45, x1: x + 60, y1: y + 45 });
    town.begin();
    for (const [k, who] of all.entries()) {
      if (!town.guests.includes(who)) continue;
      who.time += STEP;
      // As in a step of `World`: from one boat to another, onto a ship, and then they move.
      who.hopping.crosses();
      who.deck.getsAboard();
      who.move(wishes[k]);
    }
    town.step();
  };
  const some = (list) => list[rng.int(list.length)];
  let [gone, looked] = [null, 0];
  const acts = (off) => {
    for (const k of all.keys()) {
      if (rng.int(18) > 0) continue;
      const toward = rng.next() * Math.PI * 2;
      const push = some([0, 0.5, 1, 1]);
      const fire = rng.int(3) === 0;
      wishes[k] = { ...HANDS_OFF, run: rng.int(2) === 0, toward, push, fire, aim: toward };
    }
    if (wants && looked < stays) wishes[0] = wants(looked);
    looked++;
    if (off) return;
    const who = some(all);
    const { x, y } = who.hero;
    if (rng.int(40) === 0) police.crime(who, some(CRIMES), x, y);
    if (rng.int(90) === 0) police.heldUp(who, x, y);
    if (rng.int(60) === 0) police.accuse(who, heat);
    if (rng.int(70) === 0) police.reported({ x: x + rng.next() * 90, y }, rng.int(2) === 0);
    if (rng.int(80) === 0) {
      // A base from before part X14 has this on the town itself.
      if (town.hitAir) town.hitAir(30, who);
      else town.systems.helicopters.hit(30, who);
    }
    const own = police.units.filter((u) => u.car);
    if (own.length > 0 && rng.int(80) === 0) town.dent(some(own).car, 60, 3, 0, who);
    if (own.length > 0 && rng.int(120) === 0) police.stolen(some(own).car, who);
    const boats = police.cutters.all;
    if (boats.length > 0 && rng.int(50) === 0) town.dent(some(boats).car, 60, 3, 0, who);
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
    // A base from before part X13 has the spikes on the town itself.
    strips: (town.systems.desk ?? town).strips,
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
  begins?.();
  return {
    /** Who is missing now of all kinds of police comes too, and one of them has somebody in the back. */
    allOut() {
      const { x, y } = spot;
      if (!police.units.some((u) => u.foot)) {
        const unit = new side.Patrol(police);
        unit.foot = true;
        for (const k of [1, 2]) {
          const look = side.lookOf(side.CREW.officer, k);
          const w = flow.people.join(x + 20 + k, y, look, undefined, 900);
          if (w) unit.enlist(look, w);
        }
        police.units.push(unit);
      }
      const last = all[all.length - 1];
      let unit = police.units.find((u) => u.car && u.manned && !u.post && !u.army);
      if (!unit) {
        follows(side, { me, town, police }, { x: x + 30, y }, { x: x + 28, y: y + 3 });
        unit = police.units[police.units.length - 1];
      }
      if (unit.prisoners.length === 0) unit.takes(all[1] ?? last);
    },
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

/** At which heat, and with how many players. */
const EVENINGS = {
  street: { heats: [1, 2, 3, 4, 5, 6], with: [1, 2, 3, 4] },
  // With a boat out on the sea.
  bridge: { heats: [3, 4, 4, 5, 5], with: [4] },
  shop: { heats: [1, 2, 3, 5, 6], with: [1, 2] },
  station: { heats: [1, 2, 4, 6], with: [1] },
  tank: { heats: [6], with: [1, 2, 3] },
};
const PLAYED = Object.entries(EVENINGS)
  .filter(([place]) => values.at === undefined || values.at === place)
  .flatMap(([place, { heats, with: many }]) =>
    ["low", "normal", "high"].flatMap((strength, s) =>
      heats.flatMap((heat, h) =>
        many.flatMap((players) =>
          Array.from({ length: Number(values.evenings) }, (_, n) => {
            // Another bridge, shop or station every time.
            const seed = place === "street" ? n : n * 12 + s * heats.length + h;
            return { place, strength, heat, players, seed };
          }),
        ),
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
      if (k === seconds * 10 - 1 && how.place === "bridge") {
        for (const one of [was, is]) one.allOut();
      }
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
      const isHit = ([name, , , , , , damage]) => `${name}`.startsWith("patrol-boat") && damage > 0;
      counts("looks with a boat of theirs that was hit", other.cars.some(isHit) ? 1 : 0);
      counts("looks with a closed bridge", other.closed.some(([, units]) => units) ? 1 : 0);
      counts("looks with spikes", other.strips.length > 0 ? 1 : 0);
      counts("looks with two on foot", other.units.some((u) => u.foot) ? 1 : 0);
      const inside = other.units.flatMap((u) => u.officers.flatMap((o) => o.in ?? []));
      counts("looks with an officer in a shop", inside.some((id) => !head.isHall(id)) ? 1 : 0);
      counts("looks with an officer in a station", inside.some((id) => head.isHall(id)) ? 1 : 0);
      counts(
        "looks with somebody in the back",
        other.units.some((u) => u.prisoners.length) ? 1 : 0,
      );
      const army = other.units.filter((u) => u.army);
      const soldiers = army.flatMap((u) => u.officers);
      counts("looks with the army", army.length > 0 ? 1 : 0);
      counts("looks with soldiers on the street", soldiers.some((o) => o.w) ? 1 : 0);
      counts("looks with a tank of the army", army.some((u) => u.tank) ? 1 : 0);
      counts("looks with a medic who helps somebody", soldiers.some((o) => o.task) ? 1 : 0);
      const rockets = soldiers.some((o) => o.kind === "rocketeer");
      counts("looks with a rocket launcher", rockets ? 1 : 0);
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
        const back = other.units.some((u) => u.prisoners.length)
          ? ", with somebody in the back"
          : "";
        counts(`evenings where ${all} of 5 kinds were out when they went off${back}`);
      }
    }
  }
  console.log("The same.");
  for (const what of Object.keys(many).sort()) console.log(`  ${what}: ${many[what]}`);
  return true;
}

const sum = (list) => list.reduce((all, v) => all + v, 0);
/** What is busy beside this only makes a turn slower, and never faster. So of every turn the fastest quarter of its times counts. */
const fastest = (list) => {
  const best = [...list].sort((p, q) => p - q).slice(0, Math.ceil(list.length / 4));
  return sum(best) / best.length;
};
/**
 * What is measured, in microseconds: one look of the police, one step of the helicopter, and one step of the whole town with both in it. In
 * that last one the town also asks for every car whether it is theirs.
 */
const MEASURED = ["tick", "fly", "step"];
/** Seconds of an evening, and looks of the police in one turn of a process: about a tenth of a second of work. */
const [LASTS, TURN] = [25, 10];
/** Which evenings, and how many times each of them. */
const [SEEDS, TIMES] = [[0, 1], 16];
/** In a process of its own: it plays on for one turn every time somebody asks, and says how long that took. */
function takesTurns(side) {
  // The first one warms it up.
  const all = [0, ...Array.from({ length: TIMES }, () => SEEDS).flat()];
  const evenings = all.map((seed) => () => measured(side, seed));
  let now = evenings.shift()();
  process.on("message", () => {
    let turn = now.next();
    while (turn.done && evenings.length > 0) {
      now = evenings.shift()();
      turn = now.next();
    }
    process.send(turn.value ?? null);
  });
  process.send("ready");
}
/**
 * Two versions in one process disturb each other, so each has its own. They play the same evenings, one turn each and then the next one, so a
 * moment in which this machine is busy hits all of them. The old one plays twice: what that differs from itself says what a difference is
 * worth. More than 1%: then this says nothing.
 */
async function speed() {
  const sides = { was: values.base, again: values.base, is: HEAD };
  const names = Object.keys(sides);
  const all = {};
  for (const name of names) {
    const options = { execArgv: ["--max-semi-space-size=64"] };
    all[name] = fork(fileURLToPath(import.meta.url), ["--time", sides[name]], options);
    await once(all[name], "message");
  }
  const took = { was: [], again: [], is: [] };
  for (let n = 0; ; n++) {
    const turn = {};
    // Another one goes first every time.
    for (let k = 0; k < names.length; k++) {
      const name = names[(n + k) % names.length];
      const says = once(all[name], "message");
      all[name].send("go");
      [turn[name]] = await says;
    }
    if (names.some((name) => turn[name] === null)) break;
    // The first evening only warms them up.
    if (n * TURN >= LASTS * 10) for (const name of names) took[name].push(turn[name]);
  }
  for (const name of names) all[name].kill();
  const own = took.was.length / TIMES;
  if (!Number.isInteger(own)) throw new Error(`${took.was.length} turns are no ${TIMES} times`);
  console.log(`${own} turns of ${TURN} looks each, ${TIMES} times each of them`);
  for (const [k, what] of MEASURED.entries()) {
    /** Every turn once, with its own work in it: the fastest quarter of the times that it was played. */
    const [was, again, is] = names.map((name) => {
      const turns = Array.from({ length: own }, (_, n) =>
        took[name].filter((_, at) => at % own === n).map((turn) => turn[k]),
      );
      return sum(turns.map(fastest)) / own;
    });
    const more = (than) => `${((than / was - 1) * 100).toFixed(1)}%`;
    console.log(`${what}: ${was.toFixed(1)} µs was, ${is.toFixed(1)} is`);
    console.log(`  new against old: ${more(is)}`);
    console.log(`  old against old: ${more(again)}`);
  }
}
/** An evening at heat 5 and 6 with four players, where only the time of the police counts. It stops after every turn. */
function* measured(side, seed) {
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
  let [now, tick, fly, step] = [100, 0n, 0n, 0n];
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
  const steps = TURN * LOOK;
  // One step more, or the last turn would not say how long it took.
  for (let k = 0; k <= LASTS * 60; k++) {
    if (k > 0 && k % steps === 0) {
      yield [Number(tick) / TURN, Number(fly) / steps, Number(step) / steps].map((ns) => ns / 1000);
      [tick, fly, step] = [0n, 0n, 0n];
    }
    const { x, y } = me.hero;
    now += STEP;
    flow.advance(now, { x0: x - 60, y0: y - 45, x1: x + 60, y1: y + 45 });
    town.begin();
    for (const who of all) who.move(wish);
    const from = process.hrtime.bigint();
    town.step();
    step += process.hrtime.bigint() - from;
  }
}

if (values.time) takesTurns(await bundled(values.time));
else if (values.speed) await speed();
else {
  const [base, head] = [await opens(values.base), await opens(HEAD)];
  if (!compares(base, head)) process.exitCode = 1;
  for (const side of [base, head]) await side.close();
}
