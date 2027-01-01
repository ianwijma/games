/** A container ship that is lost, for two players: the oil, the fire and what floats go over the wire. */
import { expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { MOST_PATCHES } from "../features/oil/rules";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Loose } from "../play/loose";
import { ROCKET } from "../play/shells";
import { FLOATS, isBroken, isDoomed, LEAKS } from "../play/shipwreck";
import { sinksFor } from "../play/sinking";
import { bobs } from "../play/spills";
import { isShip, SHIP } from "../play/vessel";
import type { Rounder } from "../traffic/rounds";
import { type Page, TestRoom } from "./testroom";
import { NEAR_MOST } from "./wire";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);

/** Two in the water beside a real ship. */
function start() {
  const room = new TestRoom(city, settings, 2);
  const pages = room.pages as Page[];
  room.run(1);
  const { live } = room;
  const { town } = live;
  const { rounds } = town.flow;
  const [r] = rounds.ships(town.flow.time) as Rounder[];
  if (!r) throw new Error("no ship sails here");
  const swims = { h: 0, v: 0, z: 0, vx: 0, vy: 0, down: 0, swims: true };
  const put = (n: number, x: number, y: number) => {
    const page = pages[n] as Page;
    const there = live.guests.get(`p${n}`)?.hero;
    Object.assign(page.me.hero, { x, y }, swims);
    if (there) Object.assign(there, { x, y }, swims);
    page.me.vitals.health = 100;
  };
  for (const n of [0, 1]) put(n, r.x + 60 + n, r.y);
  room.run(1);
  const ship = town.loose.find(isShip) as Loose;
  if (!ship) throw new Error("no real one");
  /** Both of them stay beside it, so far to its side. */
  const run = (seconds: number, far = 110) => {
    for (let t = 0; t < seconds; t += 0.25) {
      const [c, s] = [Math.cos(ship.dir), Math.sin(ship.dir)];
      for (const n of [0, 1]) put(n, ship.x - s * (far + n * 2), ship.y + c * (far + n * 2));
      room.run(0.25);
    }
  };
  const seen = (n: number) => (pages[n] as Page).me.town;
  const holes = (many: number) => {
    const [c, s] = [Math.cos(ship.dir), Math.sin(ship.dir)];
    const at = { x: ship.x + c * 25 - s * 14, y: ship.y + s * 25 + c * 14, h: 0 };
    for (let k = 0; k < many; k++) town.burst(at, ROCKET, null, null);
  };
  return { room, live, town, ship, run, put, seen, holes, pages };
}

test("both see the same oil, the same fire and the same ship that breaks", () => {
  const { town, ship, run, seen, holes } = start();
  holes(7);
  expect(ship.damage).toBeGreaterThan(LEAKS);
  run(9);
  const { oil } = town.systems;
  expect(oil.all.length).toBeGreaterThan(3);
  const same = (n: number) => {
    const theirs = seen(n).systems.oil.all;
    expect(theirs.length).toBeGreaterThanOrEqual(oil.all.length - 1);
    for (const p of theirs) {
      const own = oil.all.find((o) => o.id === p.id);
      expect(own).toBeDefined();
      expect(Math.hypot(p.x - (own?.x ?? 0), p.y - (own?.y ?? 0))).toBeLessThan(0.1);
      expect(p.wide).toBeCloseTo(own?.wide ?? 0, 0);
    }
  };
  for (const n of [0, 1]) same(n);
  const [first] = oil.all;
  oil.light(first?.x ?? 0, first?.y ?? 0, 1, null);
  run(8);
  expect(isDoomed(ship)).toBe(true);
  for (const n of [0, 1]) {
    same(n);
    expect(seen(n).systems.oil.all.some((p) => p.lit > 3)).toBe(true);
    const theirs = seen(n).loose.find(isShip) as Loose;
    expect(isDoomed(theirs)).toBe(true);
    // How long it burns already they count by themselves.
    expect(seen(n).systems.ships.spills.burnsFor(theirs)).toBeGreaterThan(0.3);
  }
  // Until it is over.
  run(30);
  expect(isBroken(ship)).toBe(true);
  for (const n of [0, 1]) {
    const theirs = seen(n).loose.find(isShip) as Loose;
    expect(isBroken(theirs)).toBe(true);
    expect(Math.abs((theirs.sunk ?? 0) - (ship.sunk ?? 0))).toBeLessThan(0.03);
    expect(seen(n).systems.ships.all).toHaveLength(0);
    same(n);
  }
  run(sinksFor(ship) + 1, 60);
  for (const n of [0, 1]) {
    expect(seen(n).loose.some(isShip)).toBe(false);
    expect(seen(n).systems.oil.all.length).toBeLessThanOrEqual(MOST_PATCHES * 1.3 + 1);
  }
});

test("one of them pulls a container open, and then it is gone for both", () => {
  const { room, live, town, ship, pages, put, run } = start();
  run(0.5, 60);
  const [x, y] = [ship.x + 70, ship.y + 70];
  expect(town.ground.wet(x, y)).toBe(true);
  put(0, x, y);
  put(1, x + 12, y);
  const boat = town.free(vehicleOf("splashback"), [200, 60, 60], 0.4, x + 2, y, 0);
  Object.assign(boat, { h: -1.1, driven: false, aboard: [], moor: { x: x + 2, y, rope: 0 } });
  const box = town.free(vehicleOf("steelbox1"), [54, 100, 148], 0.4, x + 2, y + 3.8, 0);
  Object.assign(box, { h: -1.1, driven: false, aboard: [] });
  room.run(1);
  const { me } = pages[0] as Page;
  expect(me.floating()).toBeNull();
  me.use();
  room.run(0.5);
  expect(live.guests.get("p0")?.hero.car).toBe(boat);
  expect(me.floating()?.vehicle.name).toBe("steelbox1");
  const before = live.guests.get("p0")?.money ?? 0;
  me.use();
  room.run(1);
  // Still in their boat, and the container is nowhere any more.
  expect(me.hero.car).not.toBeNull();
  expect(town.loose.some(bobs)).toBe(false);
  for (const p of pages) expect(p.me.loose.some(bobs)).toBe(false);
  const got = (live.guests.get("p0")?.money ?? 0) - before;
  expect(got > 0 || me.found !== null).toBe(true);
});

/**
 * The dice of a ship that breaks count its steps, and the oil counts its own for how often its fire looks round. That was one number, and
 * the fingerprint of a scene only has that of the ships: see `WITHOUT` in `scenes/door.ts`. As long as that line is there, this test is.
 */
test("the oil and the ships count the same steps, whatever happens", () => {
  const { room, ship, run, holes, pages } = start();
  const ticks = (o: object) => (o as { ticks: number }).ticks;
  /** What they say now: first the town, and then both pages. */
  const both = () =>
    [room.live.town, ...pages.map((p) => p.mirror)].map(({ systems }) => {
      const { spills } = systems.ships;
      expect(ticks(systems.oil)).toBe(ticks(spills));
      return ticks(spills);
    });
  const [begun = 0, ...theirs] = both();
  expect([begun, ...theirs]).toEqual([120, 0, 0]);
  holes(7);
  run(3);
  const { oil } = room.live.town.systems;
  const [first] = oil.all;
  oil.light(first?.x ?? 0, first?.y ?? 0, 1, null);
  // Step by step, while it burns.
  for (let k = 0; k < 70; k++) {
    room.run(1 / 60);
    both();
  }
  room.lose(pages[1] as Page, 2);
  both();
  run(40);
  expect(isBroken(ship)).toBe(true);
  // A page does not run these rules at all.
  const [now = 0, ...pagesNow] = both();
  expect(now).toBeGreaterThan(begun + 45 * 60);
  expect(pagesNow).toEqual([0, 0]);
  // In another town both begin again: after a reload, and after a night.
  room.reload(room.save());
  room.run(1);
  expect(both()[0]).toBeLessThan(now);
  room.dawn();
  room.run(1);
  expect(both()[0]).toBeGreaterThan(0);
});

test("a whole sea on fire still fits in the messages, with everything else", () => {
  const { town, ship, run, room, seen } = start();
  for (let k = 0; k < MOST_PATCHES; k++) {
    const [x, y] = [ship.x + 60 + (k % 8) * 12, ship.y + Math.floor(k / 8) * 12];
    town.systems.oil.spill(x, y, 8, { lit: 0, burns: 200 });
  }
  let most = 0;
  for (let k = 0; k < 20; k++) {
    run(0.25, 40);
    most = Math.max(most, room.live.message("p0")?.length ?? 0);
  }
  // As text it is a third longer.
  expect(most).toBeLessThanOrEqual(Math.ceil(NEAR_MOST * 1.4) + 8);
  expect(seen(0).systems.oil.all).toHaveLength(MOST_PATCHES);
  expect(FLOATS).toBeLessThan(12);
  expect(SHIP.long).toBeGreaterThan(100);
});
