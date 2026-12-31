/**
 * What the owner's device tells one player, and what it remembers of that: numbers are given out at the first mention, looks come along
 * three times and then only now and then, and what did not fit was not told. So the same town gives another message the second time.
 *
 * Everything here happens out at sea, far from a small city that was made by hand. Nothing of the map comes into a message, and no
 * time passes unless a test says so. The bytes are those of 31 December 2026.
 */
import { describe, expect, test } from "vitest";
import { type Rgb, vehicleOf } from "../drive/vehicles";
import { testCity } from "../level/testcity";
import { defaults } from "../map/settings";
import { asSent, inLines, pinsIn } from "../map/testpins";
import type { City } from "../map/types";
import { FOLK, type Kind } from "../people/folk";
import type { Loose } from "../play/loose";
import { Body, type Service } from "../traffic/flow";
import { Walker } from "../traffic/people";
import { Planks } from "../traffic/planks";
import { LiveCity } from "./city";
import { TICK } from "./clock";
import { game } from "./game";
import type { Head } from "./head";
import { bytesOf, folkLook } from "./testnear";
import {
  type Controls,
  NEAR_MOST,
  NEUTRAL,
  type Near,
  type Pose,
  packSeats,
  type Report,
  readNear,
} from "./wire";

const holds = pinsIn(new URL("./told.json", import.meta.url));

const SETTINGS = { ...defaults(), traffic: 0, walkers: 0, "day-length": 0, weather: "clear" };
/** Where Ann is. */
const SEA = { x: 3000, y: 2000 };
const RED: Rgb = [200, 60, 50];

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
/** Ann out at sea, and Bo five metres from there. */
function open() {
  const live = new LiveCity(testCity(), SETTINGS, 100);
  live.seats = ["ann", "bo"];
  const [ann, bo] = live.seats.map((id) => live.join(id));
  Object.assign(must(ann).hero, SEA);
  Object.assign(must(bo).hero, { x: SEA.x + 5, y: SEA.y });
  const text = (id = "ann") => must(live.message(id));
  return { live, ann: must(ann), bo: must(bo), text, hears: (id?: string) => readNear(text(id)) };
}
type Room = ReturnType<typeof open>;

/** Something in the traffic, so many metres to the east. `service`: it is a bus of that line. */
function drives({ live }: Room, dx: number, service?: number): Body {
  const b = new Body(9000 + dx, service === undefined ? "car" : "bus", 4.4, 1.8, 0.25);
  Object.assign(b, { x: SEA.x + dx, y: SEA.y + 1, dx: 0, dy: 1, v: 8 });
  b.vehicle = vehicleOf(service === undefined ? "merrow" : "citybus");
  if (service !== undefined) b.service = { id: service } as Service;
  live.flow.bodies.push(b);
  return b;
}
function walks({ live }: Room, dx: number): Walker {
  const look = folkLook(FOLK[0] as Kind);
  const w = new Walker(dx, look, null as never, 0, null, 0, null as never);
  Object.assign(w, { x: SEA.x + dx, y: SEA.y - 2, v: 1.5 });
  live.flow.people.walkers.push(w);
  return w;
}
function stands({ live }: Room, name: string, dx: number, more: Partial<Loose> = {}): Loose {
  const car = live.town.free(vehicleOf(name), RED, 0.5, SEA.x + dx, SEA.y + 3, 1, "thing:1");
  return Object.assign(car, more);
}
/** Two pieces of a pier, that float. */
function floats({ live }: Room) {
  const x = [0, 6, 6, 0].map((v) => SEA.x + 10 + v);
  const y = [0, 0, 3, 3].map((v) => SEA.y + v);
  const empty = { islands: [] } as unknown as City;
  const deck = { x, y, tag: [0, 0, 0, 0] };
  return live.town.rafts.launch([...new Planks(empty, () => true, [["1:7", deck]]).all]);
}
const withLooks = (all: readonly { id: number; look: unknown }[]) =>
  all.filter((o) => o.look !== null).map((o) => o.id);
const idsOf = (all: readonly { id: number }[]) => all.map((o) => o.id);

const pose = (more: Partial<Pose> = {}): Pose => ({
  ...{ ...SEA, h: 0, z: 0, dir: 0.5, v: 0, state: "walk", shop: 0, burns: false, sprays: false },
  ...{ helmet: false, health: 80, armour: 20, left: 0, arm: 0, blows: 0, sound: 0 },
  ...more,
});
const says = (n: number, r: Report[], p: Pose | null = pose()): Controls => ({
  ...{ ...NEUTRAL, p, n, r },
});

describe("numbers at the first mention", () => {
  test("lines first, then the traffic, then people, and each from close by to far away", () => {
    const room = open();
    // Put there in another order than they are told in.
    for (const dx of [9, 4]) walks(room, dx);
    for (const dx of [20, 8]) drives(room, dx);
    for (const [dx, line] of [[50, 5] as const, [30, 4] as const]) drives(room, dx, line);
    const first = room.text();
    holds("first mention", inLines(first));
    /** The number of each, with how many metres away they are. */
    const placed = (all: readonly { id: number; x: number }[]) =>
      all.map(({ id, x }) => `${id} at ${Math.round(x - SEA.x)}`);
    const near = readNear(first);
    expect(placed(near.bodies)).toEqual(["1 at 30", "2 at 50", "3 at 8", "4 at 20"]);
    expect(placed(near.walkers)).toEqual(["5 at 4", "6 at 9"]);

    // Whoever comes later gets the next number, also right beside them. The others keep theirs, for everybody.
    drives(room, 2);
    walks(room, 1);
    for (const id of ["ann", "bo"]) {
      const { bodies, walkers } = room.hears(id);
      expect(idsOf(bodies).sort(), id).toEqual([1, 2, 3, 4, 7]);
      expect(idsOf(walkers).sort(), id).toEqual([5, 6, 8]);
    }
    expect(idsOf(room.hears().bodies)).toEqual([1, 2, 7, 3, 4]);
  });

  test("cars, trailers, rafts and oil count by themselves", () => {
    const room = open();
    const { town } = room.live;
    drives(room, 6);
    const [a, b] = [stands(room, "merrow", 7), stands(room, "thrumm", 8)];
    town.leaveAgain({ id: 40, kind: "tank", x: SEA.x, y: SEA.y + 20, dir: 0 });
    const later = stands(room, "pipkin", 9);
    expect([a.id, b.id, later.id]).toEqual([1, 2, 41]);
    expect([floats(room).id, floats(room).id]).toEqual([1, 2]);
    expect(town.spills.oil.spill(SEA.x, SEA.y, 5).id).toBe(1);
    expect(idsOf(room.hears().bodies)).toEqual([1]);
  });
});

describe("the same snapshot twice", () => {
  /** One of everything that comes with its looks. */
  function harbour(): Room {
    const room = open();
    drives(room, 30);
    walks(room, 12);
    stands(room, "splashback", 15);
    floats(room);
    room.live.town.spills.oil.spill(SEA.x - 20, SEA.y, 6);
    return room;
  }
  const lookedAt = ({ bodies, walkers, cars, rafts, oil }: Near) => ({
    ...{ bodies: withLooks(bodies), walkers: withLooks(walkers), cars: withLooks(cars) },
    ...{ rafts: rafts && withLooks(rafts), oil: idsOf(oil) },
  });

  test("looks come along three times, and rafts in every fourth message", () => {
    const { text } = harbour();
    const all = Array.from({ length: 13 }, () => text());
    const looks = { bodies: [1], walkers: [2], cars: [1] };
    const none = { bodies: [], walkers: [], cars: [] };
    expect(all.map((t) => lookedAt(readNear(t)))).toEqual([
      // A new raft at once. After that they wait for their turn.
      { ...looks, rafts: [1], oil: [1] },
      { ...looks, rafts: null, oil: [1] },
      { ...looks, rafts: null, oil: [1] },
      { ...none, rafts: null, oil: [] },
      { ...none, rafts: [1], oil: [] },
      { ...none, rafts: null, oil: [] },
      { ...none, rafts: null, oil: [] },
      { ...none, rafts: null, oil: [] },
      { ...none, rafts: [1], oil: [] },
      { ...none, rafts: null, oil: [] },
      { ...none, rafts: null, oil: [] },
      { ...none, rafts: null, oil: [] },
      // That was the third time for the raft.
      { ...none, rafts: [], oil: [] },
    ]);
    // Everything is still there, only without its looks.
    for (const t of all) {
      const { bodies, walkers, cars } = readNear(t);
      expect([bodies, walkers, cars].map(idsOf)).toEqual([[1], [2], [1]]);
    }
    expect(all[2]).toBe(all[1]);
    expect(all[5]).toBe(all[3]);
    for (const nr of [1, 2, 4, 5, 13]) holds(`the same: ${nr}`, inLines(must(all[nr - 1])));
  });

  test("everybody hears it for the first time once", () => {
    const { hears } = harbour();
    for (let k = 0; k < 4; k++) hears("ann");
    const { cars, walkers } = hears("bo");
    expect([withLooks(cars), withLooks(walkers)]).toEqual([[1], [2]]);
  });

  test("they come again after three seconds, and at once when something changed", () => {
    const room = open();
    const { live, hears } = room;
    const boat = stands(room, "splashback", 15);
    const looks = () => withLooks(hears().cars);
    expect([looks(), looks(), looks(), looks()]).toEqual([[1], [1], [1], []]);
    // It has something else behind it, or it was tied up: see `changed` in `opentown.ts`.
    live.town.moors(must(live.guests.get("ann")), boat, null);
    expect(looks()).toEqual([]);
    live.step([]);
    expect([looks(), looks(), looks(), looks()]).toEqual([[1], [1], [1], []]);
    for (let t = 0; t < 2.9; t += TICK) live.step([]);
    expect(looks()).toEqual([]);
    for (let t = 0; t < 0.2; t += TICK) live.step([]);
    // From then on once, because it was told more than often enough.
    expect([looks(), looks()]).toEqual([[1], []]);
  });
});

describe("more than fits in one message", () => {
  test("what did not fit was not told, so it comes along later", () => {
    const room = open();
    const { live, hears } = room;
    const { town, flow } = live;
    for (let k = 0; k < 40; k++) {
      const lorry = stands(room, "goliard", 10 + k / 10, { vx: 1 + k / 10, vy: 2 });
      town.hangs(lorry, "logs", 0.5);
    }
    for (let k = 0; k < 20; k++) {
      town.leaveAgain({ id: 100 + k, kind: "box", x: SEA.x - k, y: SEA.y + 9, dir: 0 });
    }
    for (let k = 0; k < 60; k++) {
      town.supplies.drop("cash", { x: SEA.x + k, y: SEA.y, h: 0 }, { much: 10 + k });
    }
    const bodies = Array.from({ length: 14 }, (_, k) => drives(room, 20 + k));
    const walkers = Array.from({ length: 130 }, (_, k) => walks(room, 1 + k / 10));

    const text = room.text();
    holds("full", inLines(text));
    const first = readNear(text);
    expect(bytesOf(text).length).toBeLessThanOrEqual(NEAR_MOST);
    expect(first.bodies.length).toBeGreaterThan(0);
    expect(first.bodies.length).toBeLessThan(bodies.length);
    expect(first.walkers.length).toBeLessThan(walkers.length);

    // The road clears. Everybody who was left out has to come with their looks as often as all the others.
    const often = new Map<string, number>();
    const counts = (near: Near) => {
      for (const id of withLooks(near.bodies)) often.set(`b${id}`, (often.get(`b${id}`) ?? 0) + 1);
      for (const id of withLooks(near.walkers)) often.set(`w${id}`, (often.get(`w${id}`) ?? 0) + 1);
    };
    counts(first);
    for (const list of [town.loose, town.trailers, town.supplies.all]) list.length = 0;
    flow.people.walkers.length = 40;
    for (let k = 0; k < 12; k++) counts(hears());
    const { bodies: cars, walkers: folk } = hears();
    expect([cars.length, folk.length]).toEqual([14, 40]);
    const all = [...idsOf(cars).map((id) => `b${id}`), ...idsOf(folk).map((id) => `w${id}`)];
    for (const name of all) expect(often.get(name), name).toBe(3);
  });

  test("only so many come with their looks at once: the closest first", () => {
    const room = open();
    for (let k = 0; k < 16; k++) stands(room, "pipkin", 3 + k);
    for (let k = 0; k < 18; k++) drives(room, 21 + k);
    for (let k = 0; k < 25; k++) walks(room, 1 + k / 5);
    const { cars, bodies, walkers } = room.hears();
    expect([cars, bodies, walkers].map((all) => all.length)).toEqual([16, 18, 25]);
    const first = <T extends { id: number }>(all: readonly T[], n: number) =>
      idsOf(all).slice(0, n);
    expect(withLooks(cars)).toEqual(first(cars, 10));
    expect(withLooks(bodies)).toEqual(first(bodies, 14));
    expect(withLooks(walkers)).toEqual(first(walkers, 20));
  });
});

describe("a town with everything in it", () => {
  test("the message for one player and for another, and where both are", () => {
    const room = open();
    const { live, ann, bo } = room;
    const { town } = live;
    const mine = stands(room, "vantaggio", 1, { vx: 3, vy: 4, spin: 0.5, mends: 2, burst: true });
    const [wreck, boat] = [stands(room, "cab", 12), stands(room, "reel-deal", 14)];
    Object.assign(wreck, { damage: 90, fuse: 2, flat: true, doused: true, from: "" });
    Object.assign(boat, { moor: { x: boat.x, y: boat.y, rope: 0 }, load: 4, h: -0.5 });
    town.hangs(stands(room, "goliard", -12), "cars", 0.5);
    town.board(bo, mine);
    Object.assign(bo.hero, { car: mine });
    Object.assign(ann.hero, { rides: mine });
    Object.assign(ann.law, { heat: 2, seen: true, grip: 0.25, known: 60 });
    Object.assign(ann, { money: 4321, helped: 3, jails: 1, done: 17, armour: 55 });
    town.fires.push({ ...SEA, h: 2, left: 20, water: 1, tree: "tree:1" } as never);
    town.supplies.drop("pistol", { x: SEA.x + 2, y: SEA.y + 2, h: 0 });
    town.supplies.drop("cash", { x: SEA.x + 3, y: SEA.y, h: 0 }, { much: 99, whose: "ann" });
    ann.pose = pose({ state: "along", health: 42.4 });
    bo.pose = pose({ state: "drive", arm: 2, blows: 7, sound: 5 });
    holds("everything: ann", inLines(room.text("ann")));
    holds("everything: bo", inLines(room.text("bo")));
    holds("everything: seats", inLines(packSeats([live.seen("ann"), null, live.seen("bo")])));
    expect(live.message("nobody")).toBeNull();

    const near = room.hears("ann");
    expect([near.car, near.along, near.ack, near.money]).toEqual([0, mine.id, 17, 4321]);
    expect(near.cars[0]).toMatchObject({ id: mine.id, driver: 1, along: 1, burst: true });
    // Only whoever left it knows it as theirs.
    expect(near.bags.map((b) => b.mine)).toEqual([true]);
    expect(room.hears("bo").bags.map((b) => b.mine)).toEqual([false]);
  });
});

describe("what a player says", () => {
  test("every report counts once, however often it comes in", () => {
    const { live, ann, hears } = open();
    const step = (n: number, r: Report[]) => live.step([{ id: "ann", controls: says(n, r) }]);
    const money = () => [hears().ack, ann.money];
    expect(money()).toEqual([0, 250]);
    step(1, [
      ["pay", 10],
      ["pay", 20],
    ]);
    expect(money()).toEqual([2, 220]);
    // Their page did not hear of that yet, so it says all of it again, and something new.
    step(1, [
      ["pay", 10],
      ["pay", 20],
      ["pay", 5],
    ]);
    expect(money()).toEqual([3, 215]);
    step(2, [["pay", 20]]);
    expect(money()).toEqual([3, 215]);
    // What got lost on the way is gone.
    step(9, [["pay", 15]]);
    expect(money()).toEqual([9, 200]);
    step(10, []);
    expect(money()).toEqual([9, 200]);
  });

  test("what happened goes out by name", () => {
    const room = open();
    const { live, ann } = room;
    ann.gear = [0, 0, -1, -1, -1, 3];
    live.town.friendlyFire = true;
    Object.assign(room.bo, { pose: pose({ x: SEA.x + 1 }) });
    live.town.events.length = 0;
    const reports: Report[] = [
      ["launch", 5, SEA.x + 1, SEA.y, 1.2, 0.123456, 9.87654],
      // Nobody throws that far.
      ["launch", 5, SEA.x + 1, SEA.y, 1.2, 0.123456, 99],
      ["strike", "bo", 12, 1.5, -2.5],
      ["scald", "bo", 7],
      ["end", 6],
      ["stats"],
    ];
    // Not a whole step: then the town would go on, and with it what is on its way.
    const { hear } = live as unknown as { hear: (v: typeof ann, r: Report) => void };
    ann.pose = pose();
    for (const r of reports) hear.call(live, ann, r);
    holds("events", asSent(live.town.events));
    expect(live.town.events.map((e) => e.k)).toContain("shell");
  });
});

describe("the small things that are gone", () => {
  const world = must(game.world);
  const pieces = (live: LiveCity, id: string, budget: number, controls = says(1, [])) =>
    world.area?.(live, {} as Head, id, controls, budget) ?? [];

  test("go to a page in pieces, with where they stood", () => {
    const { live } = open();
    // That nothing is gone is news as well, once.
    expect(pieces(live, "ann", 5000)).toEqual([{ at: 0, of: 0, keys: [] }]);
    expect(pieces(live, "ann", 5000)).toEqual([]);
    live.log.push(["thing:1", 12.34, -5.06], ["pier:1:2:3:4", 1000, 0]);
    const all = [{ at: 0, of: 2, keys: ["thing:1", "12.3", "-5.1", "pier:1:2:3:4", "1000", "0"] }];
    expect(pieces(live, "ann", 5000)).toEqual(all);
    expect(pieces(live, "ann", 5000)).toEqual([]);
    expect(pieces(live, "bo", 5000)).toEqual(all);
    // And a page puts them back together.
    const cache = must(world.cache).create();
    expect(must(world.cache).apply(cache, must(all[0]))).toBe(true);
    const list = [
      ["thing:1", 12.3, -5.1],
      ["pier:1:2:3:4", 1000, 0],
    ];
    expect(cache).toEqual({ list, whole: true, file: null });
  });

  test("the file of an old city goes first", () => {
    const { live } = open();
    live.old = { bytes: Uint8Array.from({ length: 7 }, (_, i) => i * 30), generator: 12 };
    live.log.push(["thing:1", 1, 2]);
    const wants = { ...says(1, []), want: true };
    expect(pieces(live, "ann", 5000, wants)).toEqual([{ file: "AB48WniWtA==", at: 0, of: 7 }]);
    expect(pieces(live, "ann", 5000, wants)).toEqual([
      { at: 0, of: 1, keys: ["thing:1", "1", "2"] },
    ]);
  });
});
