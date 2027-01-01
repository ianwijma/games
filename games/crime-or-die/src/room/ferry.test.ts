/** Two friends on the ferry, over the wire (rows 493 to 496): each sees the other on the spot where they really are, at 90 km/h too. */
import { expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Loose } from "../play/loose";
import { Track } from "../play/track";
import { CRAFT, onDeckFrom, onMapFrom } from "../traffic/ferries";
import { TICK } from "./clock";
import { type Page, TestRoom } from "./testroom";
import { parseControls, type Seen } from "./wire";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), seed: "b", traffic: 0, walkers: 0 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = withQuays(makeCity(settings));

/** Both on the deck of a ferry that lies at the first landing and leaves in a few seconds. */
function open(late: number) {
  const { ferries } = new TestRoom(city, settings, 1).live.town.flow;
  // The first one of the line comes in at 0, and they are there 15 seconds after that.
  const { cycle = 0 } = ferries.lines[0] ?? {};
  const room = new TestRoom(city, settings, 2, late, cycle * 2 + 13);
  const pages = room.pages as Page[];
  room.run(2);
  const me = (n: number) => (pages[n] as Page).me;
  const { town } = room.live;
  const put = (n: number, a: number, b: number) => {
    const [x, y] = onMapFrom(ferries.at(0, room.live.time), a, b);
    const spot = { x, y, h: CRAFT.deck, v: 0, z: 0, swims: false };
    Object.assign(me(n).hero, spot);
    Object.assign(room.live.guests.get(`p${n}`)?.hero ?? {}, spot);
    // As if they had walked there: who is suddenly somewhere else begins on the ground.
    Object.assign(me(n), { was: { x, y }, stood: null });
  };
  /** Where on the deck that is, on the page of this player and as that page shows the ferry. */
  const onPage = (n: number, o: { x: number; y: number }) => {
    const { ships } = me(n).town.systems;
    const { flow } = pages[n] as Page;
    return onDeckFrom(ferries.at(0, ships.clock ?? flow.time), o.x, o.y);
  };
  return { room, pages, me, put, onPage, town, ferries };
}

test("on foot each stays on their spot, in the town and on the page of the other", () => {
  const { room, pages, me, put, onPage, ferries } = open(0.12);
  // Beside each other on the strip for passengers.
  const spots = [
    [-8, 6.6],
    [-11, 6.6],
  ] as const;
  for (const [n, [a, b]] of spots.entries()) put(n, a, b);
  room.run(1);
  const tracks = [new Track<Seen & { t: number }>(), new Track<Seen & { t: number }>()];
  let [top, worst, inTown] = [0, 0, 0];
  for (let k = 0; k < 45 / TICK; k++) {
    room.run(TICK);
    const now = room.live.time;
    top = Math.max(top, Math.abs(ferries.at(0, now).v));
    for (const [n, [a, b]] of spots.entries()) {
      const own = onPage(n, me(n).hero);
      expect(Math.hypot(own[0] - a, own[1] - b)).toBeLessThan(0.05);
      const guest = room.live.guests.get(`p${n}`)?.hero as { x: number; y: number };
      const there = onDeckFrom(ferries.at(0, now), guest.x, guest.y);
      inTown = Math.max(inTown, Math.hypot(there[0] - a, there[1] - b));
      // As `page.ts` does it for the other page.
      const seen = room.live.seen(`p${n}`) as Seen;
      const track = tracks[n] as (typeof tracks)[number];
      track.add({ ...seen, t: now });
      const { flow } = pages[1 - n] as Page;
      const at = track.at(flow.time);
      if (!at) continue;
      const s = ferries.sailed(at.b, flow.time);
      const drawn = onPage(1 - n, s);
      worst = Math.max(worst, Math.hypot(drawn[0] - a, drawn[1] - b));
    }
  }
  expect(top).toBeGreaterThan(24);
  expect(inTown).toBeLessThan(0.15);
  expect(worst).toBeLessThan(0.15);
});

test("in the town a ferry goes on in every step, and not once for all steps of a tick", () => {
  const { room, town } = open(0.12);
  const moments: (number | null)[] = [];
  const { begin } = town;
  const spy = vi.spyOn(town, "begin").mockImplementation(function (this: typeof town) {
    moments.push(town.systems.ships.clock);
    begin.call(town);
  });
  const from = room.live.time;
  room.run(TICK * 3);
  spy.mockRestore();
  const many = Math.round((TICK * 3) / STEP);
  const each = Array.from({ length: many }, (_, k) => expect.closeTo(from + (k + 1) * STEP, 6));
  expect(moments).toEqual(each);
  expect(room.live.time).toBeCloseTo(from + TICK * 3, 6);
});

test("a page says of which moment it speaks on a ferry, and only there", () => {
  const { room, pages, put } = open(0.12);
  const [, page] = pages as [Page, Page];
  expect(page.controls().at).toBeUndefined();
  put(1, -8, 6.6);
  room.run(0.5);
  const said = page.controls();
  expect(said.at).toBeCloseTo(page.flow.time, 1);
  expect(parseControls(said)?.at).toBe(said.at);
  for (const at of ["now", null, 1e12]) expect(parseControls({ ...said, at })).toBeNull();
});

test("a fire on its deck, and what somebody dropped there, sail along on every page (feedback 341)", () => {
  const { room, me, put, ferries, town } = open(0.12);
  put(0, -8, 6.6);
  put(1, -11, 6.6);
  const at = (a: number, b: number) => onMapFrom(ferries.at(0, room.live.time), a, b);
  const [[x, y], [px, py]] = [at(-6, -3.3), at(-10, -3.3)];
  const h = CRAFT.deck;
  town.systems.shells.pools.push({ x, y, h, left: 1000, by: null, shop: 0, wide: 1.6 });
  town.systems.finds.drop("bullets", { x: px, y: py, h });
  let [top, worst] = [0, 0];
  for (let k = 0; k < 120; k++) {
    room.run(0.25);
    top = Math.max(top, Math.abs(ferries.at(0, room.live.time).v));
    for (const [o, now] of [
      [town, room.live.time],
      [me(0).town, me(0).town.systems.ships.clock ?? 0],
      [me(1).town, me(1).town.systems.ships.clock ?? 0],
    ] as const) {
      const [fire] = o.systems.shells.pools;
      const kit = o.systems.finds.all.find((d) => d.what === "bullets" && d.h > 1);
      if (k < 2) continue;
      if (!fire || !kit) throw new Error(`Gone after ${k / 4} s`);
      const [a, b] = onDeckFrom(ferries.at(0, now), fire.x, fire.y);
      const [c, d] = onDeckFrom(ferries.at(0, now), kit.x, kit.y);
      worst = Math.max(worst, Math.hypot(a + 6, b + 3.3), Math.hypot(c + 10, d + 3.3));
    }
  }
  expect(top).toBeGreaterThan(20);
  expect(worst).toBeLessThan(0.6);
});

test("one of them takes the wheel, and the other one stays on deck, on both pages", () => {
  const { room, me, put, ferries, town } = open(0.12);
  put(0, 0, 6);
  put(1, -11, 6.6);
  // Until it sails at full speed.
  for (let k = 0; k < 60 && Math.abs(ferries.at(0, room.live.time).v) < 20; k++) room.run(1);
  const before = me(1).town.systems.ships.onFerry(me(1).hero.x, me(1).hero.y, me(1).hero.h);
  expect(before?.toShip(me(1).hero.x, me(1).hero.y)[0]).toBeCloseTo(-11, 0);
  expect(me(0).within()?.helm).toBe(true);
  expect(me(0).use()).toBe(true);
  let [worst, falls] = [0, 0];
  for (let k = 0; k < 6 / TICK; k++) {
    room.run(TICK);
    const { x, y, h, swims } = me(1).hero;
    if (swims || h < 1) falls++;
    const on = me(1).town.systems.ships.onFerry(x, y, h);
    const [a, b] = on?.toShip(x, y) ?? [99, 99];
    worst = Math.max(worst, Math.hypot(a + 11, b - 6.6));
  }
  expect(falls).toBe(0);
  expect(worst).toBeLessThan(0.7);
  // For everybody it is a boat now, and the timetable has one less.
  const ferry = town.loose.find((c) => c.vehicle.name === CRAFT.name) as Loose;
  expect(ferry).toBeDefined();
  expect(room.live.guests.get("p0")?.hero.car).toBe(ferry);
  for (const o of [town, me(0).town, me(1).town]) {
    expect([...o.flow.ferries.taken]).toEqual([0]);
    expect(o.loose.filter((c) => c.vehicle.name === CRAFT.name)).toHaveLength(1);
  }
  const { x, y } = room.live.guests.get("p1")?.hero ?? { x: 0, y: 0 };
  const [a, b] = onDeckFrom(ferry, x, y);
  expect(Math.hypot(a + 11, b - 6.6)).toBeLessThan(4);
  // After a break it is an ordinary ferry again.
  expect(room.save().log.some(([name]) => name.startsWith("ferry:"))).toBe(false);
  expect(room.save().cars).toEqual([]);
});

test("a car with somebody in it, and an empty one, stand still on deck for a friend as well", () => {
  const { room, me, put, onPage, town, ferries } = open(0.12);
  put(0, 0, 0);
  put(1, -11, 6.6);
  const now = room.live.time;
  const dir = ferries.at(0, now).dir;
  const cars = [
    [0, 0],
    [-13, 3.3],
  ].map(([a = 0, b = 0]): Loose => {
    const [x, y] = onMapFrom(ferries.at(0, now), a, b);
    const car = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, x, y, dir);
    return Object.assign(car, { h: CRAFT.deck, aboard: [], driven: false });
  });
  room.run(0.5);
  // The first one is close enough to get in.
  expect(me(0).use()).toBe(true);
  room.run(1);
  expect(room.live.guests.get("p0")?.hero.car).toBe(cars[0]);
  const spots = cars.map((c) => onDeckFrom(ferries.at(0, room.live.time), c.x, c.y));
  let [top, worst, shakes] = [0, 0, 0];
  const last: ([number, number] | null)[] = [null, null];
  for (let k = 0; k < 45 / TICK; k++) {
    room.run(TICK);
    top = Math.max(top, Math.abs(ferries.at(0, room.live.time).v));
    for (const [n, car] of cars.entries()) {
      const [a, b] = spots[n] as [number, number];
      const seen = me(1).town.numbered(car.id);
      expect(seen, `car ${n} is on the page of the friend`).not.toBeNull();
      if (!seen) continue;
      const p = onPage(1, seen);
      worst = Math.max(worst, Math.hypot(p[0] - a, p[1] - b));
      const before = last[n];
      if (before) shakes = Math.max(shakes, Math.hypot(p[0] - before[0], p[1] - before[1]));
      last[n] = p;
    }
  }
  expect(top).toBeGreaterThan(24);
  expect(worst).toBeLessThan(0.1);
  expect(shakes).toBeLessThan(0.05);
});
