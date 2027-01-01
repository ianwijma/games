/** Several players in one boat: over the wire, with the town on the device of the owner. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { speedOf } from "../drive/car";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ashore } from "../play/afloat";
import { placeOf } from "../play/garage";
import type { Loose } from "../play/loose";
import { testSpot } from "../play/testspot";
import { denDoor, densOf } from "../shops/den";
import type { Unit } from "../shops/unit";
import type { Plank } from "../traffic/planks";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const inTown = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v.hero;
};
/** Puts them somewhere, on their page and in the town. */
const put = (n: number, spot: { x: number; y: number }) => {
  Object.assign(at(n).hero, spot, { h: 0, v: 0, z: 0 });
  Object.assign(inTown(n), spot, { h: 0, v: 0, z: 0 });
};

/** Both on the pier beside a boat that lies in the water. The first one takes it. */
function open() {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  room.run(1);
  for (const k of [0, 1]) put(k, { x: HERE.x + k, y: HERE.y });
  room.run(0.5);
  const { stands, ground } = at(0).town;
  const berth = at(0)
    .boats(200)
    .find(({ key }) => {
      const k = stands.moored.find((o) => o.key === key);
      return k && ground.wet(k.x, k.y);
    });
  if (!berth) throw new Error("no boat");
  const { x, y } = berth;
  for (const k of [0, 1]) put(k, { x, y });
  room.run(1);
  expect(at(0).within()?.label).toBe(berth.label);
  at(0).use();
  room.run(0.6);
}

test("a boat of the team waits at the closest pier, and there is only one of it (row 109)", () => {
  open();
  at(0).leave();
  room.run(0.5);
  const { live } = room;
  live.begins(0);
  const [near] = densOf(city);
  const door = denDoor(near as Unit, 3);
  const far = (o: { x: number; y: number }) => Math.hypot(o.x - door[0], o.y - door[1]);
  for (let morning = 0; morning < 2; morning++) {
    live.sendsOut(1, { name: "splashback", colour: [9, 9, 9], stands: "out" });
    const own = live.town.loose.filter((c) => placeOf(c.from) === 1);
    expect(own).toHaveLength(1);
    const [boat] = own as [Loose];
    expect(boat.vehicle.name).toBe("splashback");
    expect(live.town.ground.wet(boat.x, boat.y)).toBe(true);
    // Nothing that lies closer by is any good.
    const { stands, ground } = live.town;
    const closer = stands.moored.filter((k) => !stands.taken.has(k.key) && far(k) < far(boat));
    expect(closer.every((k) => !ground.wet(k.x, k.y) || !live.town.berth(k))).toBe(true);
    // And somebody can step into it from there.
    const { x, y, dry } = ashore(boat, ground, () => true);
    expect(dry).toBe(true);
    put(0, { x, y });
    room.run(1);
    expect(at(0).within()?.label).toBe("Splashback");
    at(0).use();
    room.run(0.6);
    expect(inTown(0).car).toBe(boat);
    expect(at(0).hero.swims).toBe(false);
    at(0).leave();
    room.run(0.5);
  }
});

test("a boat that sails its round: one jumps over and takes it, and the other page sees the same", () => {
  open();
  const { live } = room;
  const { rounds } = live.town.flow;
  const { ground } = live.town;
  const near = (x: number, y: number) =>
    rounds.at(live.town.flow.time, x - 4000, y - 4000, x + 4000, y + 4000);
  const own = at(0).hero.car as Loose;
  const one = near(own.x, own.y).find(
    (r) => r.boat === "tug" && [5, 9, 14].every((d) => ground.wet(r.x - r.dy * d, r.y + r.dx * d)),
  );
  if (!one) throw new Error("no tug");
  const comes = () => {
    const { flow } = at(0).town;
    const r = flow.rounds.at(flow.time, one.x - 200, one.y - 200, one.x + 200, one.y + 200);
    const tug = r.find((o) => o.id === one.id) ?? one;
    const off = own.wide / 2 + 2.5 + 0.6;
    const spot = { x: tug.x - tug.dy * off, y: tug.y + tug.dx * off };
    const moves = { vx: tug.dx * tug.v, vy: tug.dy * tug.v, spin: 0 };
    Object.assign(own, spot, { dir: Math.atan2(tug.dy, tug.dx), ...moves });
    Object.assign(at(0).hero, spot);
  };
  comes();
  put(1, { x: one.x + 12, y: one.y });
  room.run(1);
  comes();
  room.run(0.1);
  expect(at(0).alongside()?.label).toBe("Pushover");
  at(0).use();
  room.run(1);
  const tug = inTown(0).car as Loose;
  expect(tug.vehicle.name).toBe("pushover");
  expect(tug.aboard).toHaveLength(0);
  expect(at(0).hero.car?.vehicle.name).toBe("pushover");
  expect(inTown(0).swims).toBe(false);
  // The one they left is there still, with nobody in it.
  const { loose } = live.town;
  expect(loose.some((c) => c.vehicle === own.vehicle && !live.town.driverOf(c))).toBe(true);
  (pages[0] as Page).wish = { gas: 1, turn: 0.3 };
  room.run(3);
  const seen = at(1).loose.filter((c) => c.vehicle.name === "pushover");
  expect(seen).toHaveLength(1);
  const [there] = seen as [Loose];
  const mine = at(0).hero.car as Loose;
  expect(Math.hypot(there.x - mine.x, there.y - mine.y)).toBeLessThan(5);
  // On nobody's page there is a second one that still sails its round.
  for (const k of [0, 1]) expect(at(k).town.flow.rounds.taken.has(one.id)).toBe(true);
  // It lies on the waves on the page of who only looks, too.
  expect(there.float).toBeDefined();
  expect(at(1).town.sea.crests.length).toBeGreaterThan(0);
});

test("a pier that one of them breaks is broken for everybody, also for who comes later (row 469)", () => {
  open();
  const { live } = room;
  const own = at(0).hero.car as Loose;
  const { ground } = at(0).town;
  const { planks } = ground;
  const before = (o: Plank, side: number, d: number, a = 0) => ({
    x: o.x - o.dy * side * d + o.dx * a,
    y: o.y + o.dx * side * d + o.dy * a,
  });
  const free = (o: Plank, side: number) =>
    [2.6, 5, 8, 11].every((d) =>
      [-2, 0, 2].every((a) => {
        const { x, y } = before(o, side, d, a);
        return ground.wet(x, y);
      }),
    );
  const spots = [...planks.all].flatMap((o) => [1, -1].map((side) => ({ o, side })));
  const one = spots.find(({ o, side }) => {
    return o.holds === 10 && !planks.isAshore(o) && o.joins.length > 1 && free(o, side);
  });
  if (!one) throw new Error("no jetty");
  const { o, side } = one;
  Object.assign(own, before(o, side, 9), { dir: Math.atan2(-o.dx * side, o.dy * side) });
  Object.assign(own, { vx: 0, vy: 0, spin: 0 });
  Object.assign(at(0).hero, before(o, side, 9));
  put(1, { x: o.x, y: o.y + 30 });
  room.run(1);
  Object.assign(own, before(o, side, 9), { vx: o.dy * side * 20, vy: -o.dx * side * 20 });
  room.run(1.2);
  expect(planks.holes.has(o.key)).toBe(true);
  expect(live.town.stands.taken.has(o.key)).toBe(true);
  room.run(9);
  const gone = [...live.town.ground.planks.holes.keys()].sort();
  expect(gone.length).toBeGreaterThan(1);
  for (const n of [0, 1]) {
    expect([...at(n).town.ground.planks.holes.keys()].sort()).toEqual(gone);
    expect(at(n).town.ground.wet(o.x, o.y)).toBe(true);
  }
});

test("what comes loose from a pier floats on every page, carries who stands on it, and is in a save (feedback 305)", () => {
  open();
  const { town } = room.live;
  const { planks } = town.ground;
  /** The first piece that lets a big enough part go when it breaks. */
  const one = [...planks.all].find((o) => {
    if (planks.isAshore(o) || o.joins.length < 2 || planks.holes.has(o.key)) return false;
    planks.tell(o.key, true);
    const parts = planks.loosenedBy(o);
    planks.tell(o.key, false);
    return parts.length === 1 && (parts[0]?.length ?? 0) > 6;
  });
  if (!one) throw new Error("no pier");
  at(0).leave();
  room.run(0.5);
  const rides = one.joins.find((o) => !planks.isAshore(o)) as Plank;
  put(0, rides);
  put(1, { x: one.x + 30, y: one.y });
  room.run(1);
  town.systems.rafts.splinter(one, 0, 0, null);
  const [raft] = town.systems.rafts.all;
  if (!raft) throw new Error("it did not come loose");
  const end = [...raft.planks.values()].at(-1) as Plank;
  put(0, end);
  room.run(1);
  /** The same one on every page, at the same place. */
  const same = () => {
    const [own] = room.live.town.systems.rafts.all;
    if (!own) throw new Error("it is gone");
    for (const n of [0, 1]) {
      const [there] = at(n).town.systems.rafts.all;
      expect(at(n).town.systems.rafts.all).toHaveLength(1);
      expect([...(there?.planks.keys() ?? [])].sort()).toEqual([...own.planks.keys()].sort());
      const [[x, y], [i, j]] = [own.toMap(end.x, end.y), there?.toMap(end.x, end.y) ?? [0, 0]];
      expect(Math.hypot(x - i, y - j)).toBeLessThan(0.3);
    }
    return own;
  };
  same();
  expect(at(0).hero.swims).toBe(false);
  // It goes on, and they go along without a step.
  Object.assign(raft, { vx: 0.9, vy: 0.6 });
  room.run(4);
  same();
  expect(Math.hypot(at(0).hero.x - end.x, at(0).hero.y - end.y)).toBeGreaterThan(0.4);
  expect(at(0).hero.swims).toBe(false);
  expect(at(0).town.systems.rafts.under(at(0).hero.x, at(0).hero.y)?.id).toBe(raft.id);
  expect(inTown(0).swims).toBe(false);
  // The device of the owner begins again from a save.
  const was = raft.toMap(end.x, end.y);
  room.reload(room.save());
  room.run(1);
  const now = same().toMap(end.x, end.y);
  expect(Math.hypot(now[0] - was[0], now[1] - was[1])).toBeLessThan(0.5);
  // A piece breaks off, and it is two of them everywhere.
  const { rafts } = room.live.town.systems;
  const middle = [...(rafts.all[0]?.planks.values() ?? [])].find((o) => {
    const own = rafts.all[0];
    const left = o.joins.filter((q) => own?.planks.has(q.key));
    return left.length === 2 && left.every((q) => q.joins.length > 1);
  });
  if (!middle) return;
  room.live.town.systems.rafts.splinter(middle, 0, 0, null);
  room.run(1);
  const many = rafts.all.length;
  for (const n of [0, 1]) expect(at(n).town.systems.rafts.all).toHaveLength(many);
});

describe("a boat with two in it", () => {
  beforeEach(open);

  test("one steers, the other one rides along, and everybody sees them in the same place", () => {
    expect(at(0).hero.car?.vehicle.family).toBe("boat");
    expect(inTown(0).car?.vehicle.family).toBe("boat");
    expect(at(1).within()?.along).toBe(true);
    at(1).use();
    room.run(0.6);
    expect(at(1).hero.rides).not.toBeNull();
    expect(inTown(1).rides).toBe(inTown(0).car);
    // To the open side.
    const { ground } = at(0).town;
    const { x, y } = at(0).hero;
    let [best, most] = [0, 0];
    for (let k = 0; k < 24; k++) {
      const way = (k / 24) * Math.PI * 2;
      let far = 4;
      while (far < 200 && ground.wet(x + Math.cos(way) * far, y + Math.sin(way) * far)) far += 2;
      if (far > most) [best, most] = [way, far];
    }
    (pages[0] as Page).wish = { push: 1, toward: best };
    room.run(3);
    const own = at(0).hero.car;
    expect(own && speedOf(own)).toBeGreaterThan(2);
    expect(Math.hypot((own?.x ?? x) - x, (own?.y ?? y) - y)).toBeGreaterThan(5);
    const [here, there] = [at(0).hero, inTown(0)];
    expect(Math.hypot(here.x - there.x, here.y - there.y)).toBeLessThan(4);
    expect(Math.hypot(at(1).hero.x - here.x, at(1).hero.y - here.y)).toBeLessThan(6);
    // It never sank.
    expect(inTown(0).car).not.toBeNull();
  });

  test("who jumps out at full speed leaves a boat that glides on, on every page", () => {
    const { ground } = at(0).town;
    const own = at(0).hero.car;
    if (!own) throw new Error("no boat");
    // Out at sea, where nothing stops it.
    const free = (x: number, y: number) => {
      for (let a = -60; a <= 60; a += 12) {
        for (let b = -60; b <= 60; b += 12) if (!ground.wet(x + a, y + b)) return false;
      }
      return true;
    };
    let [x, y] = [own.x, own.y];
    search: for (let far = 60; far < 4000; far += 60) {
      for (let k = 0; k < 24; k++) {
        const way = (k / 24) * Math.PI * 2;
        [x, y] = [own.x + Math.cos(way) * far, own.y + Math.sin(way) * far];
        if (free(x, y)) break search;
      }
    }
    Object.assign(own, { x, y });
    room.run(0.3);
    (pages[0] as Page).wish = { gas: 1 };
    room.run(2);
    expect(speedOf(own)).toBeGreaterThan(5);
    expect(at(0).leave()).toBe(true);
    const from = { x: own.x, y: own.y };
    room.run(1);
    expect(Math.hypot(own.x - from.x, own.y - from.y)).toBeGreaterThan(3);
    expect(at(0).hero.swims).toBe(true);
  });

  test("the one at the wheel jumps out and swims, and the other one can take the wheel", () => {
    at(1).use();
    room.run(0.6);
    const car = at(0).hero.car;
    expect(car).not.toBeNull();
    expect(at(0).leave()).toBe(true);
    room.run(0.6);
    expect(inTown(0).car).toBeNull();
    expect(at(1).canTakeWheel()).toBe(true);
    expect(at(1).takeWheel()).toBe(true);
    room.run(0.6);
    expect(inTown(1).car?.vehicle.family).toBe("boat");
    // And back in, beside them.
    expect(at(0).within()?.along).toBe(true);
    at(0).use();
    room.run(0.6);
    expect(inTown(0).rides).toBe(inTown(1).car);
  });
});
