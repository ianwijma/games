/**
 * The order in which `Ears` and `Hums` ask, throw and play. Both throw the same dice, so one sound that comes earlier, or one throw
 * more, changes all that come after it. Every throw has a number and a value of its own here, and everything is written down in
 * `order.json`: who listened, which throws there were, and what they made, how loud and from which side.
 *
 * Nothing in here moves by itself: the city is a real one, but every picture is put together by hand, also when that can never happen
 * in the game. So what is stored changes only with the sounds, or with the map. How to store it again: `map/testpins.ts`.
 */
import { expect, test, vi } from "vitest";
import type { TableView } from "../casino/table";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import type { Shell } from "../features/shells/types";
import { pointAt } from "../map/along";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import type { TransitLine } from "../map/types";
import { type ArmId, numberOfArm } from "../people/arms";
import { CREW, FOLK, lookOf } from "../people/folk";
import type { Kind } from "../people/look";
import type { Trace } from "../play/fight";
import type { Loose } from "../play/loose";
import { fromShore, testShore } from "../play/testshore";
import { testSpot } from "../play/testspot";
import { World } from "../play/world";
import { roomOf } from "../shops/floors";
import { Inside } from "../shops/inside";
import { sortOf } from "../shops/sorts";
import type { Unit } from "../shops/unit";
import { unitsOf } from "../shops/units";
import { weatherAt } from "../sky/weather";
import { Body } from "../traffic/body";
import { Flow } from "../traffic/flow";
import { planesAt } from "../traffic/planes";
import { Rides } from "../traffic/rides";
import type { Walker } from "../traffic/walker";
import type { SkyNow } from "./around";
import { Ears } from "./ears";
import { Hums } from "./hums";
import type { Mate } from "./mate";
import type { Hear, Keeps, Speaker } from "./mixer";
import { EARS, HUMS } from "./parts";

vi.setConfig({ testTimeout: 60_000 });

const holds = pinsIn(new URL("./order.json", import.meta.url));
const city = makeCity(defaults());
const rides = Rides.of(city);
const HERE = testSpot(city);

const skyOf = (weather: string, more: Partial<SkyNow> = {}): SkyNow => ({
  ...{ hour: 14, weather: weatherAt(weather, 0, 0), flash: 0 },
  ...more,
});
const CLEAR = skyOf("clear");

/** Throw number `n`: never the same one twice, and spread over all there is from 0 to 1. */
const thrown = (n: number) => (n * 0.6180339887498949) % 1;

/** Gives something another value than it works out itself. */
const fix = <T extends object, K extends keyof T>(of: T, key: K, value: T[K]) =>
  Object.defineProperty(of, key, { value, configurable: true, writable: true });

const said = (how: Hear) =>
  (["loud", "side", "dull", "rate"] as const)
    .filter((key) => how[key] !== undefined)
    .map((key) => `${key} ${Number(how[key]?.toFixed(key === "dull" ? 0 : 3))}`)
    .join(" ");

/** Writes down every throw, and everything that is played. */
class Clerk implements Speaker {
  readonly lines: string[] = [];
  private throws = 0;
  private fresh: string[] = [];
  private head = "";

  readonly dice = () => {
    this.fresh.push(`#${++this.throws}`);
    return thrown(this.throws);
  };
  /** Somebody listens. What was thrown and made no sound is written down too. */
  asks(who: string, at: number, listen: () => void) {
    this.head = `${at.toFixed(2)} ${who}`;
    listen();
    if (this.fresh.length > 0) this.write("nothing");
  }
  play(name: string, how: Hear = {}) {
    this.write(name, how);
  }
  /** What goes on now: first all of it in its order, and then only what sounds different from the last time. */
  keep(all: ReadonlyMap<string, Keeps>) {
    this.write(`keeps ${[...all.keys()].join(", ")}`);
    const before = this.kept;
    this.kept = new Map(
      [...all].map(([id, { name, ...how }]) => [id, `${name} ${said(how)}`.trimEnd()]),
    );
    for (const [id, now] of this.kept)
      if (before.get(id) !== now) this.lines.push(`  ${id}: ${now}`);
  }
  private kept = new Map<string, string>();
  private write(what: string, how: Hear = {}) {
    this.lines.push([this.head, ...this.fresh, what, said(how)].join(" ").trimEnd());
    this.fresh = [];
  }
}

interface Look {
  sky?: SkyNow;
  day?: Parameters<Ears["listen"]>[3];
  mates?: readonly Mate[];
}

/** Somebody in an empty city, where nothing happens but what a test puts there. */
function stage({ x, y }: { x: number; y: number }) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  flow.advance(100, { x0: 0, y0: 0, x1: 1, y1: 1 });
  flow.bodies.length = 0;
  const me = new World(flow, x, y, parkedIn, undefined, rides);
  const { town, hero } = me;
  Object.assign(hero, { x, y });
  const clerk = new Clerk();
  const [ears, hums] = [new Ears(clerk, clerk.dice), new Hums(clerk, clerk.dice)];
  let now = 0;
  /** One picture, `dt` seconds after the last one. As in the game the ears come first. */
  const look = (dt: number, { sky = CLEAR, day = null, mates = [] }: Look = {}) => {
    now += dt;
    clerk.asks("ears", now, () => ears.listen(me, sky, dt, day));
    clerk.asks("hums", now, () => hums.listen(me, sky, dt, mates));
  };
  const at = (dx: number, dy = 0) => ({ x: hero.x + dx, y: hero.y + dy });
  /** A loose car, so many metres from them, that drives `v` metres per second. */
  const car = (name: string, dx: number, dy = 0, v = 0, dice = 0.4): Loose => {
    const to = at(dx, dy);
    const it = town.free(vehicleOf(name), [200, 60, 60], dice, to.x, to.y, 0);
    return Object.assign(it, { vx: v, vy: 0, driven: v > 0 });
  };
  /** Something in the traffic. */
  const drives = (
    kind: Body["kind"],
    name: string | null,
    dx: number,
    dy = 0,
    more: Partial<Pick<Body, "v" | "stop">> = {},
    dice = 0.4,
  ): Body => {
    const body = new Body(1000 + flow.bodies.length, kind, kind === "car" ? 4.5 : 12, 2, dice);
    if (name) body.vehicle = vehicleOf(name);
    Object.assign(body, at(dx, dy), more);
    flow.bodies.push(body);
    return body;
  };
  const walker = (dx: number, dy: number, n: number, more: Partial<Walker> = {}): Walker => {
    const kind = more.duty ? CREW.officer : (Object.values<Kind>(FOLK)[0] as Kind);
    const to = at(dx, dy);
    const it = flow.people.join(to.x, to.y, lookOf(kind, n * 7919));
    if (!it) throw new Error("No pavement there");
    return Object.assign(it, to, { state: "stand" }, more);
  };
  const shot = (arm: ArmId, dx: number, more: Partial<Trace> = {}) => {
    const own = { h: 0, dir: 0.5, arm: numberOfArm(arm), far: 12, car: null };
    me.fight.traces.push({ ...at(dx), ...own, hard: false, first: true, since: me.now, ...more });
  };
  const flies = (what: Shell["what"], dx: number, more: Partial<Shell> = {}) => {
    const own = { h: 0, dir: 0, lies: 0, by: null, far: 20, gone: 0, near: me.near };
    town.systems.shells.all.push({
      ...at(dx, 3),
      ...own,
      what,
      rests: 0,
      shop: 0,
      out: null,
      rush: 0,
      ...more,
    });
  };
  const burns = (dx: number, wide: number, shop = 0) =>
    town.systems.shells.pools.push({ ...at(dx), h: 0, left: 7, by: null, shop, wide });
  const noise = (what: string, dx: number, hard = 1) => {
    const to = at(dx, 2);
    me.mess.noise(what, to.x, to.y, hard);
  };
  const { lines } = clerk;
  return { me, town, hero, flow, lines, look, at, car, drives, walker, shot, flies, burns, noise };
}

const mateAt = (
  id: string,
  { x, y }: { x: number; y: number },
  more: Partial<Mate> = {},
): Mate => ({
  ...{ id, x, y, shop: 0, arm: 0, blow: null, car: 0 },
  ...more,
});
/** The first shop of the city that is right for it. */
function shopWhere(right: (unit: Unit) => boolean): Inside {
  const { finder } = new Flow(city);
  for (const house of finder.everyHouse()) {
    const unit = unitsOf(city, house).find(right);
    if (unit) return new Inside(unit, roomOf(unit));
  }
  throw new Error("No such shop");
}
/** The race of tin crooks: the only chips that `tables.ts` tells of. */
const race = (more: { put?: number; over?: boolean; won?: number } = {}): TableView => ({
  ...{ game: "race", sum: 0, mates: [], way: "jump", round: 0, phase: "bet", left: null, of: 12 },
  ...{ chips: [5], most: 50, pays: 500, course: 1, luck: "", deeds: [], since: null },
  ...{ who: 2, put: 0, ready: false, ticket: null, tricks: 0, again: null, won: 0 },
  ...{ over: false, others: [], all: [], before: [], ...more },
});
const sits = (me: World, table: TableView | null) => {
  fix(me, "seat", table && ({ stool: 1 } as World["seat"]));
  fix(me, "table", table);
};
/** Somebody plays a game with a quota. */
const dayOf = (left: number, banked: number) => ({ day: 1, left, banked, quota: 5000 });

test("everything that happens once, in one picture", () => {
  const on = stage(HERE);
  const { me, town, hero, look, car, shot, flies, burns, noise } = on;
  const { fight, vitals, law } = me;
  const friend = { name: "Al", h: 0, shop: 0 };
  const shop = shopWhere((u) => !u.mall && u.wide > 7);
  shop.people.length = 4;

  // What is there when they begin to listen is no news. But who runs then throws the dice already.
  shot("pistol", 3, { hard: true });
  flies("rocket", 5);
  burns(6, 3);
  noise("glass", 4);
  on.walker(9, 5, 1, { state: "flee" });
  const others = [car("merrow", 12, 4), car("merrow", 15, 4), car("merrow", 18, 4)];
  const wet = car("merrow", 21, 4);
  const boats = [car("bobber", 8, -5), car("bobber", 11, -5)];
  look(0.1, { sky: skyOf("storm", { flash: 0.8 }), day: dayOf(200, 0) });

  // Behind a door and in a car, with a chair at a table: all of that is over in the next one.
  const own = car("merrow", 0);
  hero.rides = own;
  me.inside = shop;
  sits(me, race());
  look(0.1, { sky: skyOf("storm"), day: dayOf(130, 0) });
  hero.rides = null;
  me.inside = null;

  // Shots: the first bullet, one that hits iron, both, one that is heard when it leaves, and one of long ago.
  shot("pistol", 20);
  shot("shotgun", -10, { first: false, hard: true });
  shot("sniper", 60, { hard: true });
  shot("minigun", -4, { hard: true });
  shot("rocket", 5, { hard: true });
  shot("smg", 5, { since: me.now - 1 });
  flies("molotov", 6);
  flies("party", -9);
  flies("grenade", 10, { lies: 0.2 });
  flies("teddy", -12, { lies: 0.2 });
  flies("shell", 3, { shop: 77 });
  burns(8, 3);
  burns(9, 1);
  for (const far of [10, 30, 120]) noise("blast", far, 12);
  noise("blast", -20, 8);
  noise("blast", -20, 0.1);
  for (const hard of [2, 7, 14]) noise("crash", 0, hard);
  for (const [far, much] of [
    ...([0, 6, 8] as const).map((dx) => [dx, 40] as const),
    [-7, 900] as const,
  ]) {
    noise("money", far, much);
  }
  // Their own, right where they are: that comes with what they have on them.
  me.mess.noise("money", hero.x, hero.y, 40);
  for (const what of ["shout", "party", "plunge", "nick", "dogs", "scrape", "punch"])
    noise(what, 7);
  for (const what of ["glass", "wood", "leaves", "wall", "pole", "bin"]) noise(what, -8);
  for (const hard of [2, 6]) noise("hit", 5, hard);
  me.mess.noises.push({
    ...{ what: "glass", ...on.at(2), h: 0, place: 9, hard: 1, since: me.now },
  });
  me.mess.noises.push({
    ...{ what: "glass", ...on.at(2), h: 0, place: 0, hard: 1, since: me.now - 1 },
  });
  for (const [k, damage] of [8, 20, 50].entries()) (others[k] as Loose).damage = damage;
  Object.assign(wet, { damage: 30, sunk: 0.1 });
  // They are not in this one any more, so it is a car like all others.
  own.damage = 30;
  for (const [k, hard] of [1, 4].entries()) {
    const boat = boats[k] as Loose;
    boat.float = { ...(boat.float as NonNullable<Loose["float"]>), hits: 1, hard };
  }
  for (const n of [2, 3, 4]) on.walker(n * 4, -4, n, { state: n === 3 ? "fly" : "flee" });
  law.heat = 2;
  on.walker(6, 6, 5, { duty: true, hired: true });
  on.walker(8, 6, 6, { duty: true });
  me.friends = [
    { ...friend, id: "a", ...on.at(5), state: "walk", v: 1.5 },
    { ...friend, id: "b", ...on.at(-6), state: "run", v: 7 },
    { ...friend, id: "c", ...on.at(-3), state: "stand", v: 0 },
    { ...friend, id: "d", ...on.at(2), state: "walk", v: 2, shop: 5 },
  ];
  // What happens to themselves. They get out, so they walk.
  Object.assign(hero, { v: 7, steps: 3 });
  me.score += 40;
  me.found = { what: "medkit" as NonNullable<World["found"]>["what"], times: 1 };
  fight.clicks++;
  Object.assign(fight, { armed: numberOfArm("bat"), blows: fight.blows + 1 });
  law.caller = { ...on.at(-14), left: 3 };
  me.security.news = { what: "after", at: 0 };
  fix(me, "combo", { times: 2, part: 1 });
  vitals.health = 20;
  sits(me, race({ put: 5 }));
  look(3, { sky: skyOf("storm", { flash: 0.6 }), day: dayOf(119, 5000) });

  // The rest of it, that cannot be in the same picture: they go in, get on, climb, fall in, and are caught.
  me.friends = [];
  me.inside = shop;
  // Right beside them, so whoever screams in there is heard, after all who run on the street threw their dice.
  const { a, b } = shop.toRoom(hero.x, hero.y);
  for (const [k, p] of shop.people.entries()) Object.assign(p, { a, b, rush: k < 2 ? 3 : 0 });
  const line = city.islands[0]?.transit.lines[0] as TransitLine;
  const ride = {
    id: { line: 0, service: 0, number: 0 },
    title: "T1",
    system: "tram" as const,
    line,
  };
  if (me.travels) me.travels.now = { kind: "ride", ...ride } as never;
  fix(me, "climbPart", 0.5);
  Object.assign(hero, { swims: true, down: 1, v: 0 });
  me.score += 900;
  me.found = { ...me.found, times: 2 };
  fight.clicks++;
  Object.assign(fight, { armed: 0, blows: fight.blows + 1 });
  Object.assign(law, { heat: 3, cuffs: true, caller: null });
  me.security.news = { what: "calls", at: 0 };
  fix(me, "combo", { times: 3, part: 1 });
  vitals.health = 10;
  look(1.2, { day: dayOf(29, 5100) });

  // And out of everything again: the police lost them, somebody calls, and they swim.
  if (me.travels) me.travels.now = null;
  me.inside = null;
  fix(me, "climbPart", null);
  Object.assign(hero, { down: 0, v: 2, steps: 5 });
  me.score -= 100;
  Object.assign(fight, { armed: numberOfArm("pistol"), blows: fight.blows + 1 });
  Object.assign(law, { heat: 0, cuffs: false, caller: { ...on.at(5), left: 3 } });
  me.security.news = { what: "police", at: 0 };
  look(1.2, { day: dayOf(9, 5100) });

  // It is over for them.
  Object.assign(vitals, { health: 0, condition: "down" });
  look(0.1, { day: null });
  expect(town.guests).toHaveLength(1);
  holds("everything that happens once", on.lines);
});

test("a street with traffic and police", () => {
  const on = stage(HERE);
  const { me, town, hero, flow, look, car, drives } = on;
  const own = car("merrow", 0, 0, 16);
  hero.car = own;
  Object.assign(own, { marks: true, slide: 0.4, flat: true, burst: true });
  me.foot = 0.8;
  me.horn = true;
  // More engines than anybody hears at once, and one without.
  const [skids] = [
    car("merrow", 14, 3, 12, 0.7),
    car("army-tank", 40, 6, 6),
    car("ambulance", 30, 3, 9),
  ];
  Object.assign(skids, { marks: true, slide: 0.8 });
  const wreck = car("merrow", 11, -4);
  Object.assign(wreck, { damage: 90, fuse: 3 });
  drives("car", "merrow", -12, 3, { v: 9 }, 0.2);
  drives("car", "merrow", -20, 3, { v: 11 }, 0.6);
  drives("bus", null, 22, -3, { v: 8 });
  drives("tram", null, 30, 0, { v: 10 });
  drives("tram", null, -18, 0, { v: 6 });
  drives("car", "ambulance", 50, 3, { v: 12, stop: 40 });
  drives("heavy", "fire-engine", -60, 3, { v: 12, stop: 40 });
  drives("car", "patrol", 70, 3, { v: 14, stop: 40 });
  const patrol = car("patrol", 90, 0, 15);
  fix(town, "hasSiren", (c) => c === patrol);
  const over = { ...on.at(25, 12), h: 9, dir: 0, lx: 0, ly: 0, sees: false, whole: 1 };
  const flying = { ...over, falls: false, army: false, gun: "off" as const, gx: 0, gy: 0 };
  town.police.chopper.flying = flying;
  const friend = mateAt("b", on.at(9, 2), { horn: true, car: skids.id });
  const mates = [
    friend,
    mateAt("c", on.at(-30), { horn: true }),
    mateAt("d", on.at(300), { horn: true }),
  ];
  look(0.05, { mates });
  me.foot = 0.2;
  // A blow for their own car makes no sound here: that is a noise of its own.
  Object.assign(own, { vx: 24, burst: false, damage: 20 });
  look(0.5, { mates });

  // They stop, the police are there, and two behind them have seen enough of it. Only one at a time says so.
  Object.assign(own, { vx: 0, marks: false });
  me.horn = false;
  const first = drives("car", "merrow", -8, 0, {}, 0.1);
  const bus = drives("bus", null, -14, 0.5, {}, 0.3);
  Object.assign(patrol, on.at(20));
  town.police.chopper.flying = { ...flying, army: true, falls: true };
  town.systems.fire.all.push({ ...on.at(7), h: 0, since: 0, tree: null, car: null } as never);
  look(4);
  look(0.2);
  look(2);
  look(1.4);
  // The first one drives on, so it is up to the bus. And then to a car with an ordinary horn.
  first.v = 5;
  look(4);
  bus.v = 5;
  drives("car", "merrow", -9, 0, {}, 0.5);
  look(4);

  // On foot, with fire and water round them.
  hero.car = null;
  flow.bodies.length = 0;
  town.police.chopper.flying = null;
  on.burns(5, 3);
  town.systems.fire.all.length = 0;
  fix(
    town.systems.fire,
    "hosesFor",
    () =>
      [
        { line: [on.at(20), on.at(12)], spray: on.at(10) },
        { line: [on.at(20), on.at(15)], spray: null },
      ] as never,
  );
  me.fight.armed = numberOfArm("flamer");
  me.fight.blow = { t: 0, dir: 0, side: 1, landed: false };
  look(0.1, { mates: [mateAt("b", on.at(6), { arm: numberOfArm("flamer"), blow: {} })] });
  Object.assign(me.fight, { armed: numberOfArm("minigun"), spun: 0.3 });
  me.mess.ignite(hero, 1);
  look(0.1);
  // Who runs from it all can be heard together.
  for (const n of [1, 2, 3]) on.walker(n * 6, 4, n, { state: "flee" });
  look(0.6);
  // They walk away, and do not run.
  Object.assign(hero, { v: 2, steps: 1 });
  look(0.1);
  holds("a street with traffic and police", on.lines);
});

test("a storm: on foot, in a car and behind a wall", () => {
  const on = stage(HERE);
  const { me, hero, look, car } = on;
  const storm = (more: Partial<SkyNow> = {}) => skyOf("storm", more);
  look(0.05, { sky: storm() });
  look(0.05, { sky: storm({ flash: 0.9 }) });
  look(0.05, { sky: storm({ flash: 0.4 }) });
  look(0.05, { sky: storm() });
  // A second light before the first thunder: they come one after the other, never two in one picture.
  look(0.05, { sky: storm({ flash: 0.7 }) });
  look(3, { sky: storm() });
  look(0.05, { sky: storm() });
  look(0.6, { sky: skyOf("rain", { hour: 2 }) });
  hero.car = car("merrow", 0);
  look(0.6, { sky: storm({ flash: 0.9 }) });
  hero.car = null;
  me.inside = shopWhere((u) => !u.mall && u.wide > 7);
  me.inside.people.length = 0;
  look(3, { sky: storm() });
  // Under the street nobody hears the rain.
  me.inside = null;
  me.mess.place = 9;
  look(0.6, { sky: storm() });
  holds("a storm", on.lines);
});

test("at the sea: boats, a ship that burns, and gulls", () => {
  const { town: dry } = stage(HERE).me;
  const shore = testShore(city, dry.ground);
  const on = stage(fromShore(shore, 1));
  const { me, town, hero, flow, look, car } = on;
  const [dx, dy] = [Math.cos(shore.dir), Math.sin(shore.dir)];
  const out = (name: string, far: number, v = 0) => car(name, dx * far, dy * far, v);
  const other = out("bobber", 14, 5);
  look(1);
  // Only when it is time: the first one comes after six seconds. Somebody behind them loses their patience in the same picture.
  on.drives("car", "merrow", -8, 0, {}, 0.1);
  look(6);
  look(0.3);
  flow.bodies.length = 0;

  const boat = out("patrol-boat", 6, 14);
  hero.car = boat;
  me.foot = 1;
  me.horn = true;
  other.float = { ...(other.float as NonNullable<Loose["float"]>), hits: 2, hard: 3 };
  look(0.1);
  boat.float = { ...(boat.float as NonNullable<Loose["float"]>), air: 0.4 };
  look(0.1);

  hero.car = null;
  me.horn = false;
  const ship = out("debtor", 70);
  Object.assign(ship, { damage: 60, fuse: 20 });
  town.systems.ships.spills.begin();
  const oil = {
    id: 1,
    stamp: 0,
    ...on.at(dx * 20, dy * 20),
    wide: 9,
    old: 60,
    burns: 60,
    by: null,
  };
  town.systems.oil.all.push({ ...oil, lit: 5 });
  look(0.1);
  // Between two blasts of its horn.
  flow.now += 0.7;
  look(0.1);
  look(20);
  // At night the gulls sleep.
  look(20, { sky: skyOf("clear", { hour: 23 }) });
  holds("at the sea", on.lines);

  // The sea gets loud enough for gulls in the very look in which the first one is due.
  const again = stage(fromShore(shore, 1));
  again.look(0.1);
  again.look(6.5);
  holds("the first gull", again.lines);
});

test("steps: those that they did not walk themselves do not count after a drive", () => {
  const { hero, lines, look, car } = stage(HERE);
  Object.assign(hero, { v: 2, steps: 1 });
  look(0.1);
  hero.steps += 1;
  look(0.1);
  hero.car = car("merrow", 0);
  hero.steps += 20;
  look(0.1);
  hero.car = null;
  hero.steps += 0.2;
  look(0.1);
  holds("steps and a drive", lines);
});

test("nothing is in a list twice", () => {
  // Who throws no dice would not be heard twice, so no picture above shows it.
  for (const list of [EARS, HUMS]) expect(new Set<unknown>(list).size).toBe(list.length);
});

test("trains: one that drives by, one that comes, a station, and a ride", () => {
  const line = city.islands[0]?.transit.lines.find((l) => l.system === "train") as TransitLine;
  const [x, y, dx, dy] = pointAt(line.path, 500);
  const beside = (off: number) => ({ x: x - dy * off, y: y + dx * off });
  const on = stage(beside(26));
  const { me, hero, look } = on;
  const { travels } = me;
  if (!travels) throw new Error("Nobody can travel here");
  /** The first moment that it is so. */
  const waits = (right: () => boolean) => {
    for (; me.time < 2000; me.time += 0.25) if (right()) return;
    throw new Error("It never comes");
  };
  const comes = (reach: number) => () => (travels.drivesBy(hero, reach, me.time)?.v ?? 0) > 5;
  waits(comes(60));
  look(0.1);
  me.time += 1;
  look(0.6);

  // On its track, down in the cutting.
  Object.assign(hero, beside(line.rails[2 + 3 * 45] ?? 2.1), { h: -5 });
  me.time += 20;
  waits(() => {
    const it = travels.drivesBy(hero, 130, me.time);
    const far = it && travels.comesAt(it.id, hero, me.time, 130);
    return it !== null && it.v > 5 && typeof far === "number" && far < it.v * 3.5;
  });
  look(0.1);
  me.time += 0.5;
  look(0.5);
  me.time += 1.5;
  look(1.5);

  // On a platform there is no wall between them, and in the metro there is no weather.
  const [metro] = city.islands.flatMap(({ transit: { stations, lines } }, island) =>
    stations.flatMap((found) => {
      const own = lines[found.line];
      return own?.system === "metro" ? [{ island, found, own }] : [];
    }),
  );
  if (!metro) throw new Error("No metro");
  const { island, found, own } = metro;
  const walk = travels.walkOf(island, found.stop);
  const floor = found.floors.findIndex((f) => f.kind === "platform");
  const free = walk.onPlatform(found, floor, found.x, found.y);
  Object.assign(hero, { x: free.x, y: free.y, h: -8 });
  travels.now = { kind: "station", island, stop: found.stop, walk, at: free.at };
  me.mess.place = me.shop;
  waits(comes(60));
  look(0.6, { sky: skyOf("storm") });
  me.time += 1;
  look(1);

  // And in one: only their own.
  travels.now = {
    ...{ kind: "ride", id: { line: 0, service: 0, number: 0 }, title: "M1", system: "metro" },
    line: own,
  } as never;
  look(0.1);
  hero.x += 2;
  look(0.1);
  hero.x += 2;
  look(0.1);
  holds("trains", on.lines);
});

test("indoors: a casino, its till and its tables", () => {
  const casino = shopWhere((u) => ["Casino", "Arcade"].includes(sortOf(u) ?? ""));
  const on = stage(HERE);
  const { me, hero, look, at } = on;
  look(0.1);
  me.inside = casino;
  const { a, b } = casino.toRoom(hero.x, hero.y);
  casino.people.length = Math.min(8, casino.people.length);
  for (const [k, p] of casino.people.entries()) Object.assign(p, { a: a + k, b, rush: 0 });
  look(0.6);
  // Inside, their own steps are softer, and what the team pays is heard as what they pay themselves.
  Object.assign(hero, { v: 2, steps: 1 });
  fix(me, "team", 900);
  look(0.1);
  hero.v = 0;
  fix(me, "team", 400);
  look(0.1);
  fix(me, "team", null);
  look(0.1);
  me.score -= 20;
  sits(me, race());
  on.shot("pistol", 6);
  // A wall is between them and the street, so this one is dull.
  on.car("merrow", 9, 0, 12);
  const mate = mateAt("b", at(4), { horn: true, shop: me.shop });
  look(0.6, { mates: [mate] });
  sits(me, race({ put: 20 }));
  look(0.1);
  sits(me, race({ put: 20, over: true }));
  look(0.05);
  look(0.1);
  sits(me, race({ put: 20, over: true, won: 100 }));
  look(0.1);

  for (const p of casino.people.slice(0, 3)) p.rush = 4;
  look(0.6);
  look(0.6);
  look(1.6);
  sits(me, null);
  me.inside = null;
  look(0.6);
  holds("indoors", on.lines);
});

test("everything that goes on, in one picture", () => {
  // Under a plane: that is the only thing in here that has to be there by itself.
  const all = [-1e6, -1e6, 1e6, 1e6] as const;
  let [time, plane] = [0, planesAt(city, 0, all).find((p) => p.what === "climb")];
  for (; !plane && time < 2000; time += 5) {
    plane = planesAt(city, time + 5, all).find((p) => p.what === "climb");
  }
  if (!plane) throw new Error("Nothing flies");
  const on = stage({ x: plane.x + 40, y: plane.y });
  const { me, town, hero, look, at, car, drives } = on;
  me.time = time;
  // A plane is heard one look after it is there.
  look(0.1);
  me.time += 0.6;
  look(0.6);

  const own = car("merrow", 0);
  hero.car = own;
  Object.assign(own, { burst: true });
  Object.assign(me, { horn: true, foot: 0.5 });
  Object.assign(car("merrow", 14, 3, 12), { marks: true, slide: 0.8 });
  drives("tram", null, 20, 0, { v: 10 });
  drives("car", "patrol", 70, 3, { v: 14, stop: 40 });
  drives("car", "ambulance", 50, 3, { v: 12, stop: 40 });
  drives("car", "merrow", -8, 0, {}, 0.1);
  town.police.chopper.flying = {
    ...{ ...at(25, 12), h: 9, dir: 0, lx: 0, ly: 0, sees: false, whole: 1 },
    ...{ falls: true, army: false, gun: "off", gx: 0, gy: 0 },
  };
  on.burns(5, 3);
  fix(town.systems.fire, "hosesFor", () => [{ line: [at(20), at(12)], spray: at(10) }] as never);
  me.fight.armed = numberOfArm("flamer");
  me.fight.blow = { t: 0, dir: 0, side: 1, landed: false };
  Object.assign(car("debtor", 70), { damage: 60, fuse: 20 });
  town.systems.ships.spills.begin();
  const { travels } = me;
  if (!travels) throw new Error("Nobody can travel here");
  const passing = { id: { line: 0, service: 0, number: 0 }, ...at(30), v: 20 };
  fix(travels, "drivesBy", () => passing as never);
  fix(travels, "comesAt", () => 40);
  const flamer = { arm: numberOfArm("flamer"), blow: {}, horn: true };
  const round = { sky: skyOf("storm"), mates: [mateAt("b", at(6), flamer)] };
  look(5, round);
  // The same on foot, with the barrels of a minigun instead of their own flame.
  hero.car = null;
  Object.assign(me.fight, { armed: numberOfArm("minigun"), spun: 0.3 });
  look(0.2, round);
  // Something in the traffic right where a loose car is, so exactly as loud: the loose one stays in front.
  drives("car", "merrow", 14, 3, { v: 12 });
  look(0.2, round);
  // In a train while another one drives by. Both have the same name, so the last one is what they hear.
  const line = city.islands[0]?.transit.lines[0] as TransitLine;
  travels.now = { kind: "ride", id: passing.id, title: "T1", system: "tram", line } as never;
  look(0.2, round);
  holds("everything that goes on", on.lines);
});
