/**
 * For tests: fixed moments of the game, each with as much in it as fits, so that everything that draws something has something
 * to draw. Most of it is put there by hand: this is about how it looks, and not about how it came about.
 *
 * Something new that is drawn while somebody plays belongs in one of these. Then `frames.test.ts` guards its place. A new world goes
 * at the end of its list: the traffic of all of them throws the same dice, so one in the middle changes those behind it.
 */
import { giveHeft } from "../drive/heft";
import { vehicleOf } from "../drive/vehicles";
import { NO_SIGHT } from "../features/jobs/rules-consts";
import type { Settings } from "../map/settings";
import { type City, SPOT, SPOT_STRIDE, WATER_STRIDE } from "../map/types";
import { ARMS, numberOfArm } from "../people/arms";
import { CREW, lookOf } from "../people/folk";
import type { Look } from "../people/look";
import { bitesAt } from "../play/bites";
import type { Effect } from "../play/effects";
import { noGarage } from "../play/garage";
import type { Loose } from "../play/loose";
import { Patrol } from "../play/patrol";
import { testShore } from "../play/testshore";
import { testSpot } from "../play/testspot";
import { SHIP } from "../play/vessel";
import type { World } from "../play/world";
import { frontKey } from "../shops/pieces";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf } from "../shops/units";
import { herdsOf } from "../traffic/herds";
import { planesAt } from "../traffic/planes";
import type { Other } from "./other";
import type { Picture, Studio } from "./testview";

type Spot = { x: number; y: number };
export type Stage = ReturnType<Studio["play"]>;
const RED = [200, 60, 60] as const;
/** Nothing in the street that this is not about. */
const NOBODY = { "show-cars": false };
/** Every weapon, with bullets. */
const GEAR = ARMS.map(() => 50);
const SMG = numberOfArm("smg");
/** Metres round whoever plays, for a world that is only about them. */
const CLOSE = 3;

/** Another player, who does nothing yet. */
export const friend = (n: number, x: number, y: number, more: Partial<Other> = {}): Other => ({
  ...{ id: `p${n}`, name: `Friend ${n}`, colour: [240, 80 + n * 10, 200], top: null, hair: null },
  ...{ legs: null, x, y, z: 0, h: 0, dir: 0, v: 0, steps: 0, state: "stand", burns: false },
  ...{ health: 100, left: 0, arm: 0, blow: null, shop: 0, car: 0 },
  ...more,
});
/** Says what a player sees, whatever the game works out for it or puts there later. */
export function shows(me: World, sees: Partial<Record<keyof World, unknown>>) {
  for (const [name, value] of Object.entries(sees)) {
    Object.defineProperty(me, name, { get: () => value, set: () => {} });
  }
}
/** Puts cars somewhere, counted from a spot. */
export const parking =
  ({ town }: Stage, from: Spot) =>
  (name: string, x: number, y: number, dir = 0, more: Partial<Loose> = {}): Loose => {
    const car = town.free(vehicleOf(name), RED, 0.4, from.x + x, from.y + y, dir);
    return Object.assign(car, { driven: false }, more);
  };

/** Cars in every state, what they leave behind, and fire. */
function crash(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  const set = s.play(x, y, { ...NOBODY, "time-of-day": 21 });
  const { me, town } = set;
  s.run(1);
  const car = parking(set, { x, y });
  const { mess } = town;
  mess.wreckage(x + 4, y - 2, 0);
  mess.splash(x + 2, y + 1, 3, 0);
  mess.shatter(x - 3, y + 2, 3, 0, "hedge");
  mess.shatter(x - 3, y - 2, 3, 0, "picket");
  mess.shatter(x - 5, y - 2, 3, 0, "wire");
  mess.smack(x - 6, y + 3, 1, 0, 1, 0.5, 0);
  s.run(0.4);
  mess.topple(x - 2, y + 4, 3, 1);
  mess.ping(x + 1, y - 3, 0);
  mess.ignite(me.hero, 5);

  const patrol = car("patrol", 8, 4, 0.2, { flat: true, vx: 4 });
  const unit = new Patrol(town.police);
  unit.adopt(patrol);
  s.pretend(town, "hasSiren", (c) => c === patrol);
  car("merrow", 7, -4, 2, { damage: 90, fuse: 3 });
  car("tamsin", 0, -6, 0.4, { damage: 100, fuse: -9 });
  car("pipkin", -8, -5, 1, { damage: 70, burst: true });
  giveHeft(car("tamsin", -3, 6, 0.4), [Math.cos(0.8), Math.sin(0.8), 0, 0]);
  const bike = car("zizzer", 3, 3, 1);
  s.view.others = [
    friend(1, bike.x, bike.y, { state: "drive", car: bike.id, top: [40, 200, 90] }),
    friend(2, bike.x, bike.y, { state: "along", car: bike.id, leans: true, arm: SMG }),
  ];
  // One trailer behind its lorry, and one that nobody pulls.
  const lorry = car("goliard", 11, 0, Math.PI / 2);
  for (const [id, kind] of [
    [900, "low"],
    [901, "tank"],
  ] as const) {
    town.leaveAgain({ id, kind, x: x - 10, y, dir: 1.4 });
  }
  lorry.trailer = town.trailers.shift() ?? null;

  const burns = { x: x + 5, y: y + 6, h: 0, high: 2, size: 2, since: town.now, left: 9, water: 9 };
  town.systems.fire.all.push({ ...burns, tree: { x: burns.x, y: burns.y } as never, car: null });
  shows(me, { jet: { x: x + 9, y: y + 6, tx: x + 5, ty: y + 6 } });
  const now = (kind: Effect["kind"], dx: number, dy: number, ago: number, size = 1) =>
    town.effects.push({ kind, x: x + dx, y: y + dy, since: town.now - ago, size });
  now("blast", 1, 5, 0.3, 5);
  now("money", 1, 1, 0.4);
  now("glass", -1, 1, 0.3);
  now("party", -4, 0, 0.5, 2);
  now("shout", 0, 2, 0.4);
  return s.shoot();
}

/** Everything that flies or burns because somebody wants it to, and other players in every pose. */
function fight(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  const set = s.play(x, y, { ...NOBODY, "time-of-day": 21 });
  const { me, town, flow } = set;
  s.run(1);
  const car = parking(set, { x, y });
  const pool = { h: 0, left: 5, by: null, shop: 0, wide: 2.6 };
  town.systems.shells.pools.push(
    { ...pool, x: x + 6, y: y - 5 },
    { ...pool, x: x - 8, y: y + 6, behind: "wall", out: 1 },
    { ...pool, x: x - 9, y: y + 6, h: 6, behind: "roof", out: 1 },
    { ...pool, x: x - 9, y: y + 7, behind: "smoke" },
  );
  for (const [k, what] of (["cash", "health", "pistol"] as const).entries()) {
    town.systems.finds.drop(what, { x: x - 4 - k * 2, y: y - 4, h: 0 }, { much: 50 });
  }
  for (const [k, arm] of (["rocket", "grenade", "molotov", "teddy"] as const).entries()) {
    const from = { x: x + 1, y: y - 6 - k, h: 0, dir: 0.4 };
    town.systems.shells.launch(null, numberOfArm(arm), from, 12, me.near, 0);
  }
  for (const shell of town.systems.shells.all) shell.gone = 4;
  town.systems.desk.strips.push(
    { id: 1, x: x + 8, y: y + 5, dir: 0, long: 3, out: true },
    { id: 2, x: x + 6, y: y + 5, dir: 0, long: 2, out: false },
  );
  town.police.chopper.flying = {
    ...{ x: x + 3, y: y + 2, lx: x + 3, ly: y + 2, gx: x, gy: y + 4, h: 9, dir: 0.5 },
    ...{ sees: true, whole: 0.5, falls: false, army: true, gun: "fires" },
  };
  const joins = (look: Look, dx: number, dy: number, state: "fight" | "work") => {
    const w = flow.people.join(x + dx, y + dy, look);
    if (!w) throw new Error("no street");
    Object.assign(w, { state, left: 1e9, dx: 1, dy: 0 });
  };
  joins(lookOf(CREW.sharpshooter, 3), -7, 2, "fight");
  joins(lookOf(CREW.firefighter, 3), -3, 7, "work");
  const hose = {
    line: [
      { x: x - 7, y: y + 7 },
      { x: x - 3, y: y + 7 },
    ],
    spray: { x: x + 1, y: y + 7 },
  };
  Object.defineProperty(town.systems.fire, "hosesFor", { value: () => [hose] });
  const sits = car("merrow", 10, -2, 1);
  car("army-tank", 13, 3, 3, { locks: true, arm: 0.3 });
  const trace = { x: x - 5, y: y - 2, h: 0, dir: 0.5, arm: 1, far: 9, car: null, hard: false };
  me.fight.traces.push({ ...trace, first: true, since: town.now - 0.01 });
  const flamer = numberOfArm("flamer");
  me.fight.wear(GEAR);
  me.fight.armed = flamer;
  me.fight.blow = { t: 0.01, dir: 0.3, side: 1, landed: true };
  s.wish({ aim: 0.3 });
  const blow = { part: 0.4, side: 1 as const };
  s.view.others = [
    friend(1, sits.x, sits.y, { state: "drive", car: sits.id, leans: true, arm: 1, blow }),
    friend(2, x - 2, y - 2, { arm: flamer, blow, burns: true, helmet: true }),
    friend(3, x - 4, y + 1, { state: "down", hair: [90, 20, 20] }),
    friend(4, x + 5, y + 1, { state: "bin" }),
    friend(5, x + 3, y - 2, { state: "hauls", flashy: true }),
    friend(6, x + 3, y - 4, { state: "gown", flashy: true, legs: [10, 20, 30] }),
    friend(7, x - 6, y, { state: "ride" }),
  ];
  return s.shoot();
}

/** Who has a job, what a job puts in the street, and who buys cars. At the mat of a chop shop. */
function job(s: Studio): Picture {
  const pad = s.known.dealers.all.find((p) => p.what === "chop");
  if (!pad) throw new Error("no chop shop");
  const { x, y } = pad;
  const set = s.play(x + 3, y + 3, { ...NOBODY, "time-of-day": 23 });
  const { me, town } = set;
  s.run(1);
  const car = parking(set, pad);
  town.systems.dealers.cubes.push({ x: x + 6, y, colour: RED, turn: 0.3 });
  town.mess.splash(x + 2, y + 2, 3, 0);
  const wanted = car("merrow", 0, 6, 0, { from: "wanted:1" });
  car("tamsin", -5, 6, 0, { from: "aimed" });
  const hit = { text: 0, pays: 9, until: 0, state: "open", x, y: y - 6 };
  const courier = { x: x + 8, y: y + 4, dx: 1, dy: 0, look: lookOf(CREW.courier, 4) };
  shows(me, {
    givers: [{ id: "slow-money", name: "Someone", ...courier }],
    wanted: [{ name: wanted.vehicle.name }],
    hits: [
      { ...hit, kind: "wreck", key: "aimed" },
      { ...hit, kind: "parcel" },
      { ...hit, kind: "store", x: x - 6 },
    ],
    job: {
      ...NO_SIGHT,
      ...{ carries: true, lies: [[x + 5, y + 6]], piles: [[x + 7, y - 3, 5]] },
      ...{ cone: [x - 6, y - 3, 0.3, true], marks: [["door", x - 3, y + 1]] },
    },
  });
  return s.shoot();
}

/** A race of boats, from the wheel of one, with all that floats and sinks. */
function race(s: Studio): Picture {
  const { course } = s.known.town.systems.races;
  if (!course) throw new Error("no race");
  const { start, dx, dy } = course;
  const { x, y } = start;
  const set = s.play(x, y, { ...NOBODY, "time-of-day": 22 });
  const { hero, town } = set;
  const car = parking(set, start);
  const h = -1.1;
  const boat = car("tunnel-vision", 0, 0, Math.atan2(dy, dx), { h });
  hero.car = boat;
  s.run(0.3);
  Object.assign(boat, { vx: dx * 9, vy: dy * 9 });
  car("bobber", 5, 9, 1, { h, driven: true, mates: 1 });
  car("bobber", -9, 3, 1, { h, damage: 100, fuse: -9, sunk: 0.3 });
  // One of the police, and a ferry that somebody took.
  const law = car("patrol-boat", 11, 3, 1, { h });
  const unit = new Patrol(town.police);
  unit.adopt(law);
  car("godmother", 0, -30, 0, { h });
  const mate = car("sea-ya", -3, -9, 2, { h });
  car("steelbox1", -12, -9, 2, { h });
  car("tamsin", 12, -6, 2, { h, sunk: 0.4 });
  town.leaveAgain({ id: 901, kind: "low", x: x + 12, y: y + 8, dir: 1.4 });
  Object.assign(town.trailers[0] as object, { sunk: 0.4 });
  const falls = { kind: "plunge", y: y - 5, h: -1 } as const;
  town.effects.push(
    { ...falls, x: x + 4, since: town.now - 0.3, size: 1 },
    { ...falls, x: x + 6, since: town.now - 3, size: 2.4 },
  );
  s.view.others = [
    friend(1, mate.x, mate.y, { state: "drive", car: mate.id }),
    friend(2, mate.x, mate.y, { state: "along", car: mate.id }),
    friend(3, x + 8, y + 5, { state: "swim", h }),
  ];
  town.systems.oil.spill(x + 8, y + 2, 3);
  const lit = town.systems.oil.spill(x - 8, y - 3, 3);
  s.run(0.3);
  lit.lit = 1;
  s.pretend(town.police, "has", (c) => c === law);
  const hit = { text: 0, pays: 9, until: 0, state: "open", kind: "parcel", x: x + 5, y: y - 2 };
  const raids = [[mate.id, 2]];
  shows(set.me, { hits: [hit], job: { ...NO_SIGHT, marks: [], raids } });
  return s.shoot();
}
/** Along in a boat at night, with a friend at the wheel and one who shoots. */
function along(s: Studio): Picture {
  const { course } = s.known.town.systems.races;
  if (!course) throw new Error("no race");
  const { x, y } = course.start;
  const set = s.play(x, y, { ...NOBODY, "time-of-day": 22, weather: "rain" });
  const car = parking(set, course.start);
  const h = -1.1;
  const boat = car("sea-ya", 0, 0, 0.4, { h });
  // One with a flag.
  car("liquid-asset", 0, 14, 0, { h });
  set.hero.rides = boat;
  s.run(0.1);
  const blow = { part: 0.4, side: 1 as const };
  const flamer = numberOfArm("flamer");
  s.view.others = [
    friend(1, x, y, { state: "drive", car: boat.id }),
    friend(2, x, y, { state: "along", car: boat.id, leans: true, arm: flamer, blow }),
  ];
  return s.shoot(5);
}

/** Breaks the front of a shop, and so many pieces of its walls. */
export function opens({ town: { stands } }: Stage, u: Unit, many: number) {
  stands.take(frontKey(u), u.x, u.y);
  const walls = stands.roomIn(u).pieces.filter((p) => p.wall);
  for (const p of walls.slice(0, many)) stands.take(p.key, u.x, u.y);
}
/** In a shop, at a till they hold up, with friends. Outside other shops are open, and there are bites out of houses. */
function shop(s: Studio): Picture {
  const unit = s.known.open.find((u) => u.kind.id === "burger" && !u.mall);
  if (!unit) throw new Error("no shop");
  const set = s.play(unit.x, unit.y, { ...NOBODY, "time-of-day": 20, weather: "rain" });
  const { me, hero, town, flow } = set;
  s.run(0.1);
  [hero.x, hero.y] = onMapOf(unit, unit.wide / 2, 3);
  s.run(0.3);
  const { inside } = me;
  const [till] = inside?.room.tills ?? [];
  if (!inside || !till) throw new Error("no till");
  const [x, y] = inside.toMap(till.pay.a, till.pay.b);
  Object.assign(hero, { x, y });
  me.fight.wear(GEAR);
  me.fight.armed = numberOfArm("pistol");
  s.run(0.5);
  const [clerk] = inside.people;
  if (!clerk) throw new Error("nobody works there");
  me.holdup = { shop: inside, till: unit, clerk, much: 90, part: 0.1 };
  s.wish({ help: true });
  s.run(0.2);
  if (!me.holdup) throw new Error("nobody holds up anything");
  const { stands } = town;
  const round = [...flow.finder.housesIn(x - 60, y - 60, x + 60, y + 60)];
  const next = round.flatMap((h) => stands.unitsOf(h)).filter((u) => u.key !== unit.key && !u.mall);
  for (const u of next.slice(0, 3)) opens(set, u, 6);
  // Of one that is shut only a window is out.
  for (const u of me.shops.values()) {
    const pane = stands.roomIn(u.unit).pieces.find((p) => p.outer && p.pane);
    if (pane) stands.take(pane.key, u.unit.x, u.unit.y);
  }
  town.systems.drivein.fronts = true;
  const plain = round.filter((h) => stands.unitsOf(h).length === 0 && !stands.garages.of(h));
  for (const h of plain) {
    const front = [h.x + (h.uy * h.depth) / 2, h.y - (h.ux * h.depth) / 2] as const;
    for (const name of bitesAt(h, stands.blocksOf(h), [front], 1, null)) {
      stands.take(name, ...front);
    }
  }
  const { shop: id } = me;
  s.view.others = [
    friend(1, x + 1, y, { shop: id, state: "bunk" }),
    friend(2, x, y + 1, { shop: id, state: "down", burns: true }),
    friend(3, x - 1, y),
    friend(4, x + 1, y + 1, {
      ...{ shop: id, arm: numberOfArm("flamer"), blow: { part: 0.4, side: 1 } },
    }),
  ];
  town.systems.finds.drop("cash", { x: x + 1, y: y + 1, h: 0 }, { much: 50, shop: id });
  town.mess.splash(x, y, 3, 0);
  s.run(0.05);
  const line = [
    { x: x - 2, y },
    { x: x + 2, y: y + 1 },
  ];
  s.pretend(town.systems.fire, "hosesFor", () => [{ line, spray: null }]);
  // It lights up the street, and not the shop.
  const [ox, oy] = onMapOf(unit, unit.wide / 2, -6);
  town.effects.push({ kind: "blast", x: ox, y: oy, since: town.now - 0.1, size: 6 });
  return s.shoot(5);
}
/** In a shop that somebody drove into: it is open to the street, and so is the wall to the one next door. */
function through(s: Studio): Picture {
  const { open } = s.known;
  // Half a metre through its right wall, three metres in, somebody stands in the next one.
  const isBeside = (u: Unit, o: Unit) => {
    const { a, b } = inUnit(o, ...onMapOf(u, u.wide + 0.5, 3));
    return o !== u && o.house === u.house && a > 0 && a < o.wide && b > 0 && b < o.deep;
  };
  const unit = open.find((u) => !u.mall && u.wide < 9 && open.some((o) => isBeside(u, o)));
  if (!unit) throw new Error("no two shops in one house");
  const set = s.play(unit.x, unit.y, { ...NOBODY, "time-of-day": 20 });
  const { hero, me } = set;
  for (const u of open.filter((o) => o.house === unit.house)) opens(set, u, 99);
  s.run(0.1);
  [hero.x, hero.y] = onMapOf(unit, unit.wide / 2, 3);
  s.run(0.6);
  if (!me.inside?.open) throw new Error("not in an open shop");
  // A car in there, that lies on its side.
  const [x, y] = onMapOf(unit, unit.wide / 2 + 1, 4);
  giveHeft(parking(set, { x, y })("pipkin", 0, 0), [Math.cos(0.8), Math.sin(0.8), 0, 0]);
  return s.shoot(CLOSE);
}

/** On a platform of the metro, with people there, and a friend. */
function metro(s: Studio, city: City): Picture {
  return station(s, city, "metro", 17);
}
/** The same high over the street, when the lamps are on. */
function express(s: Studio, city: City): Picture {
  return station(s, city, "express", 22);
}
function station(s: Studio, city: City, system: string, hour: number): Picture {
  const [found] = city.islands.flatMap(({ transit: t }, island) =>
    t.stations.filter((o) => t.lines[o.line]?.system === system).map((o) => ({ island, o })),
  );
  if (!found) throw new Error(`no station of the ${system}`);
  const { island, o } = found;
  const { me, hero, town } = s.play(o.x, o.y, { "time-of-day": hour });
  const { travels } = me;
  if (!travels) throw new Error("no trains");
  const walk = travels.walkOf(island, o.stop);
  const floor = o.floors.findIndex((f) => f.kind === "platform");
  const free = walk.onPlatform(o, floor, o.x, o.y);
  Object.assign(hero, { x: free.x, y: free.y });
  travels.now = { kind: "station", island, stop: o.stop, walk, at: free.at };
  s.run(3);
  const { x, y, h } = hero;
  const { mess } = town;
  mess.splash(x, y, 3, 0);
  town.effects.push({ kind: "money", x, y, h, since: town.now - 0.3, size: 1, place: mess.place });
  town.systems.finds.drop("cash", { x: x + 1, y, h }, { much: 50, shop: me.shop });
  s.view.others = [friend(1, x + 2, y, { state: "station", h, shop: me.shop })];
  // What flies and burns there, and an officer who came down after them.
  const { shop: hall, flow, fight: own } = me;
  town.systems.shells.pools.push({ x: x + 3, y, h, left: 5, by: null, shop: hall, wide: 2.6 });
  town.systems.shells.launch(
    null,
    numberOfArm("rocket"),
    { x: x - 2, y, h, dir: 0 },
    9,
    me.near,
    hall,
  );
  const trace = { x: x - 1, y, h, dir: 0.5, arm: 1, far: 5, car: null, hard: false };
  own.traces.push({ ...trace, first: true, since: town.now - 0.01 });
  const officer = flow.people.join(o.x, o.y, lookOf(CREW.officer, 2));
  if (!officer) throw new Error("no street over the station");
  const at = { x: x - 2, y, px: x - 2, py: y, low: h };
  shows(me, { raiders: [Object.assign(officer, { ...at, state: "stand" })] });
  return s.shoot(system === "metro" ? 5 : CLOSE);
}

/** A pier with a hole in it, and a piece of it that floats away. Somebody swims there. */
function pier(s: Studio): Picture {
  const { planks } = s.known.town.ground;
  // One that has a whole piece of the pier behind it.
  const found = [...planks.all].find((p) => {
    planks.tell(p.key, true);
    const [part, ...more] = planks.loosenedBy(p);
    planks.tell(p.key, false);
    return more.length === 0 && part && part.length > 4 && part.length < 12;
  });
  if (!found) throw new Error("no pier");
  const { hero, town } = s.play(found.x, found.y, NOBODY);
  Object.assign(hero, { x: found.x + 2, y: found.y, swims: true, h: -1.1 });
  const own = town.ground.planks;
  own.tell(found.key, true);
  s.run(0.3);
  const loose = own.loosenedBy(found)[0] ?? [];
  town.systems.rafts.launch(loose);
  for (const p of loose) own.tell(p.key, true);
  town.systems.oil.spill(found.x + 5, found.y, 3).lit = 1;
  return s.shoot();
}

/** The deck of a container ship that burns, with rivals on their way there. */
function ship(s: Studio): Picture {
  const { flow } = s.play(0, 0);
  const [r] = flow.rounds.ships(s.now);
  if (!r) throw new Error("no ship sails here");
  const set = s.play(r.x, r.y, { ...NOBODY, "time-of-day": 22 });
  const { me, town, hero } = set;
  Object.assign(hero, { h: SHIP.deck, z: 0 });
  s.run(0.6);
  const [own] = town.systems.ships.all;
  if (!own) throw new Error("no ship");
  const big = own.car as Loose;
  const [x, y] = own.toMap(0, 24);
  const boat = parking(set, { x, y })("sea-ya", 0, 0, 0, { h: -1.1 });
  const marks = ["door", "drop"].map((what) => [what, x, y]);
  shows(me, { job: { ...NO_SIGHT, ship: [big.id, 3], raids: [[boat.id, 2]], marks } });
  big.damage = 92;
  s.run(3);
  return s.shoot(8);
}
/** The same ship later: in two halves that go down. */
function halves(s: Studio): Picture {
  ship(s);
  const [own] = s.known.town.systems.ships.all;
  if (!own) throw new Error("no ship");
  Object.assign(own.car, { damage: 100, fuse: -9, sunk: 0.5 });
  Object.assign(s.known.hero, { h: -1.1, swims: true });
  return s.shoot(6);
}

/** In a safehouse at the water, with what they keep in the garage. */
function den(s: Studio): Picture {
  const [door] = s.known.town.waterDoors;
  if (!door) throw new Error("no safehouse by the water");
  const { me, town } = s.play(door.unit.x, door.unit.y, NOBODY);
  const places = [...noGarage()];
  places[0] = { name: "merrow", colour: RED, stands: "in" } as (typeof places)[0];
  town.garage = { places, day: false };
  me.comeHome(door.unit, 0);
  s.run(0.5);
  return s.shoot(6);
}
/** Before the door of that safehouse at the water. */
function hatch(s: Studio): Picture {
  const [door] = s.known.town.waterDoors;
  if (!door) throw new Error("no safehouse by the water");
  const { x, y } = door;
  const { me } = s.play(x - door.dx * 3, y - door.dy * 3, NOBODY);
  s.run(0.1);
  shows(me, { job: { ...NO_SIGHT, marks: [], lies: [[x, y]] } });
  return s.shoot(5);
}
/** In a car park building, between two floors, where the rain outside makes nothing wet. */
function garage(s: Studio): Picture {
  const [g] = s.known.garages.all;
  if (!g) throw new Error("no car park");
  const [x, y] = g.toMap(g.door[0] + 5, 6);
  const set = s.play(x, y, { ...NOBODY, weather: "rain" });
  s.run(0.3);
  const h = g.storey;
  Object.assign(set.hero, { x, y, h });
  s.run(0.1);
  // One stands beside them, on its side.
  const car = parking(set, { x, y })("tamsin", 2, 0, 0, { h });
  giveHeft(car, [Math.cos(0.8), Math.sin(0.8), 0, 0]);
  return s.shoot(CLOSE);
}
/** At the wheel, and out of the window with a gun. */
function wheel(s: Studio, city: City): Picture {
  const spot = testSpot(city);
  const set = s.play(spot.x, spot.y, NOBODY);
  const { me, hero } = set;
  hero.car = parking(set, spot)("merrow", 0, 0);
  s.run(0.3);
  me.fight.wear(GEAR);
  me.fight.armed = 1;
  s.wish({ aim: 1 });
  Object.defineProperty(me.fight, "leans", { value: 1 });
  return s.shoot(CLOSE);
}
/** In the cab of a crane. */
function crane(s: Studio): Picture {
  return inCrane(s, 20);
}
/** Which one: nobody ever climbs out of it again. */
function inCrane(s: Studio, n: number): Picture {
  const own = s.known.flow.works.machines.filter((m) => m.what === "crane")[n];
  if (!own) throw new Error("no crane");
  const { me } = s.play(own.x - 3.4 * own.dy, own.y + 3.4 * own.dx, NOBODY);
  s.run(0.1);
  if (!me.use() || !me.machines.run) throw new Error("not in the crane");
  s.run(0.1);
  return s.shoot(CLOSE);
}
/** In a big bin. */
function bin(s: Studio, city: City): Picture {
  for (const { spots, spotKind } of city.islands) {
    for (const [k, kind] of spotKind.entries()) {
      if (kind !== SPOT.dumpster) continue;
      const own = spots.subarray(k * SPOT_STRIDE, (k + 1) * SPOT_STRIDE);
      const [x = 0, y = 0, dx = 1, dy = 0, h = 0] = own;
      if (h > 0.5) continue;
      const spot = { x: x + dy * 1.3, y: y - dx * 1.3 };
      const { me, hero } = s.play(spot.x, spot.y, NOBODY);
      s.run(0.1);
      Object.assign(hero, { ...spot, h: 0 });
      if (!me.hideout.here()) continue;
      me.hideout.climbsIn();
      s.run(0.1);
      if (me.binned) return s.shoot(CLOSE);
    }
  }
  throw new Error("no bin with room beside it");
}
/** In a bed of a hospital, where somebody patches them up. */
function bed(s: Studio): Picture {
  const [unit] = s.known.hospitals;
  if (!unit) throw new Error("no hospital");
  const { me } = s.play(unit.x, unit.y, NOBODY);
  me.comeHome(unit, 0);
  me.vitals.health = 40;
  const { inside } = me;
  const own = inside?.room.halls?.care?.beds.find((b) => b.mends);
  if (!inside || !own) throw new Error("no bed");
  me.inBed = { shop: inside, bed: own, t: 0, mends: 40 };
  s.run(0.5);
  return s.shoot(CLOSE);
}

/** Nobody does anything: a street in ordinary traffic on a wet night. One car pulls a trailer, and one is on its way to somebody. */
function traffic(s: Studio, city: City): Picture {
  const spot = testSpot(city);
  const look = { traffic: 60, walkers: 60, "time-of-day": 21, weather: "rain" };
  const { hero, flow } = s.play(spot.x, spot.y, look);
  s.run(2);
  const far = (b: Spot) => Math.hypot(b.x - hero.x, b.y - hero.y);
  const [one, other] = flow.bodies.filter((b) => b.car).sort((a, b) => far(a) - far(b));
  if (!one || !other) throw new Error("no traffic");
  one.trailer = "box";
  Object.assign(other, { stop: other.s + 50 });
  Object.assign(hero, { x: one.x + 3, y: one.y + 3 });
  Object.assign(s.view.camera, { x: one.x, y: one.y });
  return s.shoot(5);
}
/** Round a fountain, with one of everything that goes about by itself: what is far apart on the map stands together here. */
function square(s: Studio, city: City): Picture {
  const { flow } = s.known;
  const all = city.islands.flatMap(({ spots, spotKind }) =>
    [...spotKind].flatMap((kind, k) =>
      kind === SPOT.fountain
        ? [[spots[k * SPOT_STRIDE] ?? 0, spots[k * SPOT_STRIDE + 1] ?? 0]]
        : [],
    ),
  );
  const [x = 0, y = 0] =
    all.find(([fx = 0, fy = 0]) => flow.people.join(fx, fy, lookOf(CREW.driver, 1))) ?? [];
  const { town } = s.play(x + 4, y, { walkers: 1, "time-of-day": 21 });
  s.run(0.3);
  const area = [-1e5, -1e5, 1e5, 1e5] as const;
  const [ferry] = flow.ferries.all(s.now);
  const lorry = flow.works.haulers(s.now, ...area).find((h) => h.trailer);
  const welder = flow.works.crew.find((c) => c.who === "welder");
  const tractor = flow.rounds.at(s.now, ...area).find((r) => r.tractor);
  const cart = flow.carts.closest("cart-hotdog", x, y) ?? flow.carts.near(...area)[0];
  if (!ferry || !lorry?.trailer || !tractor || !cart || !welder) throw new Error("not all of it");
  s.pretend(flow.ferries, "all", () => [{ ...ferry, x: x + 24, y }]);
  const pulls = { ...lorry.trailer, x: x + 6, y: y - 12 };
  s.pretend(flow.works, "haulers", () => [{ ...lorry, x: x + 6, y: y - 6, trailer: pulls }]);
  s.pretend(flow.works, "near", () => ({
    machines: [],
    // With this number they are at work now, and do not look at it.
    crew: [{ ...welder, id: 0, x: x + 8, y: y + 2 }],
  }));
  s.pretend(flow.people, "at", (() => ({})) as never);
  s.pretend(flow.rounds, "at", () => [{ ...tractor, x: x - 6, y }]);
  s.pretend(flow.rounds, "left", [{ ...tractor, x: x - 6, y: y + 5 }] as never);
  s.pretend(flow.carts, "near", () => [{ ...cart, x: x + 7, y: y - 2 }]);
  const dogs = { x: x + 5, y: y + 3, h: 0, vx: 2, vy: 0, many: 2, dice: 0.3 };
  town.strays.loosen(dogs, town.now);
  const joins = (n: number, dx: number, dy: number) => {
    const w = flow.people.join(x + dx, y + dy, lookOf(CREW.driver, n));
    if (!w) throw new Error("no pavement");
    return w;
  };
  const [calls, falls] = [joins(1, 5, -3), joins(2, 7, 4)];
  flow.people.hit(falls, 5, 2);
  s.run(0.2);
  flow.people.phones(calls, { x, y });
  return s.shoot(6);
}
/**
 * Under a bridge between two islands: whoever swims there, and a boat that somebody sees through the deck. Beside it lie the wake of
 * another boat and a hole in a pier: all that is painted over the sea in one picture, because there only the order says what is on top.
 */
function bridge(s: Studio, city: City): Picture {
  const { flow, town } = s.known;
  const { ground } = town;
  const lines = city.bridges.map(({ line }) => line);
  const middles = lines.flatMap((l) =>
    Array.from({ length: l.length / 3 - 1 }, (_, k) => {
      const at = (n: number) => ((l[k * 3 + n] ?? 0) + (l[k * 3 + 3 + n] ?? 0)) / 2;
      return { x: at(0), y: at(1) };
    }),
  );
  const spot = middles.find(({ x, y }) => ground.wet(x, y) && flow.decks.over(x, y));
  const deck = spot && flow.decks.over(spot.x, spot.y);
  if (!spot || !deck) throw new Error("no bridge over water");
  const { x, y } = spot;
  const { dx, dy, half } = deck;
  const set = s.play(x, y, { ...NOBODY, "time-of-day": 22 });
  const swims = { x, y, h: -1.1, swims: true };
  Object.assign(set.hero, swims);
  const car = parking(set, spot);
  const { h } = swims;
  const away = half + 4;
  // One sails along the bridge, and one has its bow under it.
  car("tunnel-vision", -dy * away, dx * away, Math.atan2(dy, dx), { h, vx: dx * 14, vy: dy * 14 });
  s.run(0.8);
  car("bobber", dx * 4, dy * 4, 0, { h });
  car("sea-ya", dy * (half + 3), -dx * (half + 3), Math.atan2(dx, -dy), { h });
  const [plank] = ground.planks.all;
  const gone = { ...plank, x: x + dy * away, y: y - dx * away, joins: [] };
  const torn = Object.create(ground.planks, { holes: { value: new Map([["here", gone]]) } });
  s.pretend(set.town.ground, "torn", torn);
  s.view.others = [friend(1, x + dx * 2, y + dy * 2, { state: "swim", h })];
  Object.assign(set.hero, swims);
  return s.shoot(8);
}
/** Down in a storm drain, beside a car on its side. */
function drain(s: Studio, city: City): Picture {
  for (const { line, kind } of city.islands.flatMap((i) => i.waters)) {
    if (kind !== "channel") continue;
    const { flow, town } = s.known;
    for (let k = 0; k + 1 < line.length; k += WATER_STRIDE) {
      const [x = 0, y = 0] = [line[k], line[k + 1]];
      const low = flow.hollows.at(x, y);
      if (!low || low.z > -2 || town.ground.wet(x, y)) continue;
      const set = s.play(x, y, { ...NOBODY, "time-of-day": 22 });
      const h = low.z;
      Object.assign(set.hero, { x, y, h });
      const car = parking(set, { x, y });
      car("merrow", 4, 0, 0, { h });
      giveHeft(car("tamsin", -4, 0, 0, { h }), [Math.cos(0.8), Math.sin(0.8), 0, 0]);
      return s.shoot(8);
    }
  }
  throw new Error("no storm drain");
}
/** Up the stairs out of the metro: that fades away, and the street comes back, where it rains. */
function stairs(s: Studio, city: City): Picture {
  metro(s, city);
  const { travels, hero } = s.known;
  if (!travels) throw new Error("no trains");
  s.view.look = { ...s.view.look, weather: "rain" };
  travels.now = null;
  hero.h = 0;
  s.run(0.2);
  return s.shoot(0);
}
/** From the platform to the halls over it: the new floor comes over the old one. */
function escalator(s: Studio, city: City): Picture {
  metro(s, city);
  const { travels } = s.known;
  if (!travels) throw new Error("no trains");
  const { level } = travels;
  s.pretend(travels, "level", { ...level, value: "metro" } as typeof level);
  s.run(0.2);
  return s.shoot(0);
}
/** In a tram: only an arrow shows them. */
function tram(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  const { me } = s.play(x, y, NOBODY);
  s.run(0.2);
  shows(me, { aboard: true });
  return s.shoot(CLOSE);
}
/** On the beach, in a storm. */
function shore(s: Studio, city: City): Picture {
  const at = testShore(city, s.known.town.ground);
  s.play(at.x, at.y, { weather: "storm" });
  s.run(0.5);
  return s.shoot();
}

/**
 * One of everything that `play.ts` draws in the street, all in one picture: only there you see which of two comes first. The other
 * worlds see that too for most neighbours, but the notes of a till and the spikes of the police are together only here. It is beside
 * an elevated station, because the people up there cannot be put anywhere else. Whoever adds a drawer puts something of it in here.
 */
function everything(s: Studio, city: City): Picture {
  const [o] = city.islands.flatMap(({ transit: t }) =>
    t.stations.filter(({ line: n }) => t.lines[n]?.system === "express"),
  );
  const [door] = s.known.town.waterDoors;
  const { course } = s.known.town.systems.races;
  if (!o || !door || !course) throw new Error("not all of it");
  // Beside it: right below it they are in the station, and see nothing of the street.
  const [x, y] = [o.x + 8, o.y];
  const set = s.play(x, y, { ...NOBODY, "time-of-day": 22 });
  const { me, town } = set;
  s.run(3);
  if (me.away) throw new Error("they are in the station");
  if (!me.halls.some((h) => h.people.length > 0)) throw new Error("nobody waits for a train");
  const car = parking(set, { x, y });
  s.pretend(town, "waterDoors", [{ ...door, x: x - 4, y: y + 4 }]);
  s.pretend(town.systems.races, "course", { ...course, start: { x: x + 9, y: y + 9 } });
  town.mess.splash(x + 2, y + 2, 3, 0);
  town.systems.dealers.cubes.push({ x: x + 6, y, colour: RED, turn: 0.3 });
  car("merrow", 0, 6, 0, { from: "wanted:1" });
  car("army-tank", 13, 3, 3, { locks: true, arm: 0.3 });
  const burns = { x: x + 4, y: y + 5, h: 0, high: 2, size: 2, since: town.now, left: 9, water: 9 };
  town.systems.fire.all.push({ ...burns, tree: { x: burns.x, y: burns.y } as never, car: null });
  town.leaveAgain({ id: 900, kind: "low", x: x - 7, y: y - 1, dir: 1.4 });
  town.effects.push({ kind: "money", x: x + 1, y: y + 1, since: town.now - 0.4, size: 1 });
  town.systems.finds.drop("cash", { x: x - 4, y: y - 4, h: 0 }, { much: 50 });
  const pool = { h: 0, left: 5, by: null, shop: 0, wide: 2.6 };
  town.systems.shells.pools.push({ ...pool, x: x + 6, y: y - 5 });
  const from = { x: x + 1, y: y - 6, h: 0, dir: 0.4 };
  town.systems.shells.launch(null, numberOfArm("rocket"), from, 12, me.near, 0);
  town.systems.desk.strips.push({ id: 1, x: x + 6, y: y + 2, dir: 0, long: 3, out: true });
  town.police.chopper.flying = {
    ...{ x: x + 3, y: y + 2, lx: x + 3, ly: y + 2, gx: x, gy: y + 4, h: 9, dir: 0.5 },
    ...{ sees: true, whole: 0.5, falls: false, army: true, gun: "fires" },
  };
  const line = [
    { x: x - 7, y: y + 3 },
    { x: x - 3, y: y + 3 },
  ];
  s.pretend(town.systems.fire, "hosesFor", () => [{ line, spray: null }]);
  const trace = { x: x - 5, y: y - 2, h: 0, dir: 0.5, arm: 1, far: 9, car: null, hard: false };
  me.fight.traces.push({ ...trace, first: true, since: town.now - 0.01 });
  const courier = { x: x + 5, y: y - 2, dx: 1, dy: 0, look: lookOf(CREW.courier, 4) };
  const hit = { text: 0, pays: 9, until: 0, state: "open", kind: "parcel", x, y: y - 6 };
  // As far as this picture goes, they hold up somebody in the street.
  const shop = { toMap: (a: number, b: number) => [x + a, y + b] };
  shows(me, {
    jet: { x: x + 9, y: y + 5, tx: x + 4, ty: y + 5 },
    givers: [{ id: "slow-money", name: "Someone", ...courier }],
    wanted: [{ name: "merrow" }],
    hits: [hit],
    job: { ...NO_SIGHT, marks: [], lies: [[x - 2, y - 2]] },
    holdup: { shop, clerk: { a: 2, b: 1 } },
  });
  s.view.others = [friend(1, x + 3, y - 2)];
  // Of all of them there is something in this circle.
  return s.shoot(8);
}

/** At the wheel of this, with a gun and an aim. `leans`: out of which side, or null when they cannot shoot now. */
function aiming(s: Studio, city: City, name: string, leans: number | null): Picture {
  const spot = testSpot(city);
  const set = s.play(spot.x, spot.y, NOBODY);
  const { me, hero } = set;
  hero.car = parking(set, spot)(name, 0, 0);
  s.run(0.3);
  me.fight.wear(GEAR);
  me.fight.armed = 1;
  Object.defineProperty(me.fight, "leans", { value: leans });
  Object.defineProperty(me.fight, "aims", { get: () => 1, set: () => {} });
  return s.shoot(CLOSE);
}
/** Nobody leans out of a tank. */
function turret(s: Studio, city: City): Picture {
  return aiming(s, city, "army-tank", 1);
}
/** Who cannot shoot does not see where it would go. */
function unready(s: Studio, city: City): Picture {
  return aiming(s, city, "merrow", null);
}
/** They shoot from the last seat of a boat, with a friend at the wheel and one beside them. */
function lastSeat(s: Studio): Picture {
  const { course } = s.known.town.systems.races;
  if (!course) throw new Error("no race");
  const { x, y } = course.start;
  const set = s.play(x, y, NOBODY);
  const boat = parking(set, course.start)("sea-ya", 0, 0, 0.4, { h: -1.1 });
  set.hero.rides = boat;
  s.run(0.1);
  set.me.fight.wear(GEAR);
  set.me.fight.armed = 1;
  Object.defineProperty(set.me.fight, "leans", { value: 1 });
  s.view.others = [
    friend(1, x, y, { state: "drive", car: boat.id }),
    friend(2, x, y, { state: "along", car: boat.id }),
  ];
  return s.shoot(5);
}
/** In the cab of a crane that has a car on its hook: the ring on the ground is wider. */
function hook(s: Studio): Picture {
  inCrane(s, 21);
  const { known: me } = s;
  const { hero, town, flow } = me;
  me.machines.holds = parking({ me, hero, town, flow }, me.focus())("merrow", 0, 0);
  return s.shoot(CLOSE);
}
/** A car in the press, when it is a cube already. */
function pressed(s: Studio): Picture {
  const pad = s.known.dealers.all.find((p) => p.what === "press");
  if (!pad) throw new Error("no press");
  const set = s.play(pad.x + 4, pad.y + 4, NOBODY);
  s.run(0.3);
  const car = parking(set, pad)("merrow", 0, 0);
  set.town.systems.dealers.deals.push({ pad, car, t: 2.5, gap: 2 });
  return s.shoot(8);
}
/** A ferry that somebody took, with one ramp down and one halfway. */
function ramps(s: Studio): Picture {
  const { course } = s.known.town.systems.races;
  if (!course) throw new Error("no race");
  const set = s.play(course.start.x, course.start.y, NOBODY);
  parking(set, course.start)("godmother", 0, 0, 0, { h: -1.1 });
  s.pretend(set.town.systems.ships, "rampsOf", () => [1, 0.5]);
  s.run(0.1);
  // Its ramps are at both ends.
  return s.shoot(30);
}
/** Indoors, with a helicopter over the house: that is not in this picture. */
function overhead(s: Studio): Picture {
  const [door] = s.known.town.waterDoors;
  if (!door) throw new Error("no safehouse by the water");
  const { me, town, hero } = s.play(door.unit.x, door.unit.y, NOBODY);
  me.comeHome(door.unit, 0);
  s.run(0.5);
  const { x, y } = hero;
  town.police.chopper.flying = {
    ...{ x, y, lx: x, ly: y, gx: x, gy: y, h: 9, dir: 0.5 },
    ...{ sees: true, whole: 1, falls: false, army: false, gun: "off" },
  };
  return s.shoot(CLOSE);
}
/** Down the stairs into the metro: the street still fades away, and whoever plays is not on it any more. */
function down(s: Studio, city: City): Picture {
  metro(s, city);
  const { travels, hero } = s.known;
  if (!travels) throw new Error("no trains");
  const [below, h] = [travels.now, hero.h];
  travels.now = null;
  hero.h = 0;
  s.run(2);
  travels.now = below;
  hero.h = h;
  s.run(0.1);
  return s.shoot(5);
}

/** Two lamp posts: one lies there, and one is halfway. */
function poles(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  const { town } = s.play(x, y, { ...NOBODY, "time-of-day": 21 });
  s.run(0.1);
  town.mess.topple(x - 2, y + 2, 1, 0);
  s.run(0.5);
  town.mess.topple(x + 1, y - 2, 0, -1);
  s.run(0.5);
  return s.shoot();
}

/**
 * At a broken pier, with all that is drawn before the first thing of `everything`, for its order: a shop that is open to the street, a hole
 * in a house, drops round a boat that came down, oil that burns, posts in the water and a piece of the pier that floats away. Blood is the
 * first of the others. These are 400 boxes, so it is one of `testmoments.ts`: there a picture is a short number.
 */
export function quay(s: Studio): Picture {
  pier(s);
  const { known: me } = s;
  const { hero, town, flow } = me;
  const { x, y } = hero;
  const { stands } = town;
  const unit = me.open.find((u) => !u.mall);
  if (!unit) throw new Error("no shop");
  const broken = stands.roomIn(unit).pieces.filter((p) => p.outer);
  s.pretend(stands, "openNear", () => [{ unit: { ...unit, x: x - 4, y: y - 5 }, broken }]);
  const room = { dir: 0.3, long: 3, wide: 4, high: 3, walls: 3, through: true };
  s.pretend(stands, "bitesNear", () => [{ ...room, key: "here:1", x: x + 4, y: y - 5 }]);
  town.mess.splash(x + 2, y + 1, 3, 0);
  const boat = parking({ me, hero, town, flow }, { x, y })("bobber", 4, 4, 0, { h: -1.1, vx: 5 });
  s.run(0.05);
  if (!boat.float) throw new Error("the boat does not float");
  Object.assign(boat.float, { hits: boat.float.hits + 1, hard: 4 });
  return s.shoot(8);
}

/** The whole map, from so high that all of it is on the screen. */
function map(s: Studio): Picture {
  s.over(0, 0, 1);
  s.view.showAll();
  return s.shoot(0);
}
/** A part of the main city, at dusk. */
function quarter(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  s.over(x, y, 1100, { "time-of-day": 19 });
  return s.shoot(0);
}
/** From where small things are not drawn any more, but fences are painted on the ground, over the lines of an airfield. */
function painted(s: Studio, city: City): Picture {
  const [field] = city.islands.flatMap((i) => i.airfields ?? []);
  if (!field) throw new Error("no airport");
  s.over((field.ax + field.bx) / 2, (field.ay + field.by) / 2, 710);
  return s.shoot(0);
}
/** A few streets at night in the rain, with everything that lives there, and no player. */
function streets(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  s.over(x, y, 140, { traffic: 60, walkers: 60, "time-of-day": 23, weather: "rain" });
  s.run(1);
  return s.shoot();
}
/** The same place when most of it is turned off. */
function bare(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  const off = ["buildings", "things", "cars", "people", "shadows", "markings"];
  s.over(x, y, 140, Object.fromEntries(off.map((what) => [`show-${what}`, false])));
  return s.shoot();
}
/** Halfway along the railway. */
function onRails(city: City): Spot {
  const lines = city.islands.flatMap((i) => i.transit.lines);
  const line = lines.find((l) => l.system === "train");
  if (!line) throw new Error("no railway");
  const mid = Math.floor(line.path.length / 4) * 2;
  return { x: line.path[mid] ?? 0, y: line.path[mid + 1] ?? 0 };
}
/** The railway in its cutting, in the snow. */
function railway(s: Studio, city: City): Picture {
  const { x, y } = onRails(city);
  s.over(x, y, 160, { weather: "snow" });
  s.run(0.2);
  return s.shoot();
}
/** Beside it, for who plays: what hangs over them fades, but not what lies down there. */
function cutting(s: Studio, city: City): Picture {
  const { x, y } = onRails(city);
  s.play(x + 6, y, { weather: "snow" });
  s.run(0.2);
  return s.shoot(CLOSE);
}
/** On the street before a shop that is shut, with a window out. */
function pane(s: Studio): Picture {
  const unit = s.known.open.find((u) => u.kind.id === "burger" && !u.mall);
  if (!unit) throw new Error("no shop");
  const [x, y] = onMapOf(unit, unit.wide / 2, -3);
  const { town } = s.play(x, y, NOBODY);
  s.run(0.5);
  const panes = town.stands.roomIn(unit).pieces.filter((p) => p.outer && p.pane);
  for (const p of panes) town.stands.take(p.key, x, y);
  s.run(0.1);
  return s.shoot(5);
}
/** The metro as the map maker's page shows it: one line, and in the halls. */
function line(s: Studio, city: City): Picture {
  return below(s, city, "metro-1");
}
function halls(s: Studio, city: City): Picture {
  return below(s, city, "metro");
}
/** Who waits there, without small things on the street: those would have the sheet with small pictures ready for them. */
function waiting(s: Studio, city: City): Picture {
  return below(s, city, "metro", { "show-things": false });
}
function below(s: Studio, city: City, level: string, look: Settings = {}): Picture {
  const { stations, lines } = city.islands[0]?.transit ?? { stations: [], lines: [] };
  const at = stations.find((o) => lines[o.line]?.system === "metro");
  if (!at) throw new Error("no metro");
  s.over(at.x, at.y, 120, { "show-level": level, ...look });
  // The first moment at which a train is in the picture.
  for (let k = 0; k < 100; k++) {
    const own = s.shoot(0);
    if (own.boxes.length > 0 || level === "metro") return own;
    s.now += 2;
  }
  throw new Error("no train");
}

/** The gates of an airport, with a plane or two. */
function airport(s: Studio, city: City): Picture {
  const gates = city.islands.flatMap((i) => (i.airfields ?? []).flatMap((f) => f.gates));
  s.over(0, 0, 250);
  const at = gates.find(
    ({ x, y }) => planesAt(city, s.now, [x - 40, y - 40, x + 40, y + 40]).length,
  );
  if (!at) throw new Error("no plane");
  s.over(at.x, at.y, 250);
  return s.shoot(0);
}
/** A windsock in a storm. */
function windsock(s: Studio, city: City): Picture {
  for (const { spots, spotKind } of city.islands) {
    const k = spotKind.indexOf(SPOT.windsock) * SPOT_STRIDE;
    if (k < 0) continue;
    s.over(spots[k] ?? 0, spots[k + 1] ?? 0, 100, { weather: "storm" });
    return s.shoot(6);
  }
  throw new Error("no windsock");
}
/** The barriers beside a guard's booth. */
function barriers(s: Studio, city: City): Picture {
  for (const { spots, spotKind } of city.islands) {
    const k = spotKind.indexOf(SPOT.guardpost) * SPOT_STRIDE;
    if (k < 0) continue;
    s.over(spots[k] ?? 0, spots[k + 1] ?? 0, 60);
    return s.shoot(8);
  }
  throw new Error("no guard post");
}
/** Where animals stand in a field. */
function herd(s: Studio, city: City): Picture {
  const [own] = herdsOf(city);
  if (!own) throw new Error("no animals");
  s.over(own.x, own.y, 60);
  return s.shoot(10);
}
/** Into a shop without a player, as the list of buildings on that page does. */
function peek(s: Studio): Picture {
  const unit = s.known.open.find((u) => !u.mall);
  if (!unit) throw new Error("no shop");
  s.over(unit.x, unit.y, 30);
  s.view.peek(unit);
  s.run(0.6);
  return s.shoot(4);
}

/** Without a player: what the map maker's page shows. */
export const VIEWS = {
  ...{ map, quarter, painted, streets, bare, railway, line, halls },
  ...{ airport, windsock, herd, peek, waiting, barriers },
} satisfies Record<string, (s: Studio, city: City) => Picture>;

/** With somebody who plays in it. */
export const WORLDS = {
  ...{ crash, fight, job, race, shop, metro },
  // Smaller ones, for what only happens in one place.
  ...{ through, express, stairs, escalator, tram, pier, along, bridge, drain, ship, halves },
  ...{ den, hatch, garage, wheel, crane, bin, bed, traffic, square, shore },
  ...{ cutting, pane },
  // One of each drawer, for their order.
  ...{ everything },
  // What one of them does in a rare moment.
  ...{ turret, unready, lastSeat, hook, pressed, ramps, overhead, down, poles },
} satisfies Record<string, (s: Studio, city: City) => Picture>;
