/** A container ship with several players: over the wire, with the town on the device of the owner. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { speedOf } from "../../drive/car";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { testSpot } from "../../play/testspot";
import { HELM, isShip, LADDER, SHIP, type Vessel } from "../../play/vessel";
import { type Page, TestRoom } from "../../room/testroom";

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
/** The ship as this page sees it. */
const shipOf = (n: number): Vessel => {
  const [ship] = at(n).town.systems.ships.all;
  if (!ship) throw new Error(`p${n} sees no ship`);
  return ship;
};
/** Puts them somewhere, on their page and in the town. */
const put = (n: number, x: number, y: number, more: { h?: number; swims?: boolean } = {}) => {
  const spot = { x, y, h: 0, v: 0, z: 0, ...more };
  Object.assign(at(n).hero, spot);
  Object.assign(inTown(n), spot);
};
/** Everybody on deck, one by each ladder. */
function open(players: number) {
  room = new TestRoom(city, settings, players);
  pages = room.pages as Page[];
  room.run(1);
  const { flow } = room.live;
  const all = flow.rounds.ships(flow.time);
  const far = (r: { x: number; y: number }) => Math.hypot(r.x - HERE.x, r.y - HERE.y);
  const [r] = all.sort((p, q) => far(p) - far(q));
  if (!r) throw new Error("no ship at all");
  for (let n = 0; n < players; n++) put(n, r.x - r.dy * 30, r.y + r.dx * 30);
  room.run(1.5);
  for (let n = 0; n < players; n++) {
    const side = n % 2 === 0 ? 1 : -1;
    const [x, y] = shipOf(n).toMap(LADDER.a, side * (SHIP.wide / 2 + 1.2));
    put(n, x, y, { swims: true });
    room.run(0.1);
    expect(at(n).ladder()).not.toBeNull();
    expect(at(n).use()).toBe(true);
    room.run(0.2);
  }
}

describe("two on one ship", () => {
  beforeEach(() => open(2));

  test("both stand on its deck, on every device, for as long as it sails", () => {
    expect(room.live.town.systems.ships.all).toHaveLength(1);
    const [own, before] = [shipOf(0), { x: shipOf(0).car.x, y: shipOf(0).car.y }];
    const spot = own.toShip(at(0).hero.x, at(0).hero.y);
    room.run(10);
    expect(Math.hypot(own.car.x - before.x, own.car.y - before.y)).toBeGreaterThan(35);
    const now = own.toShip(at(0).hero.x, at(0).hero.y);
    expect(Math.hypot(now[0] - spot[0], now[1] - spot[1])).toBeLessThan(0.3);
    for (const n of [0, 1]) {
      expect(at(n).hero.h).toBe(SHIP.deck);
      expect(at(n).hero.swims).toBe(false);
      expect(inTown(n).h).toBe(SHIP.deck);
      // In the town they are a bit behind, because the news of where they are is on its way.
      const [ship] = room.live.town.systems.ships.all;
      expect(ship?.holds(inTown(n).x, inTown(n).y, 3)).toBe(true);
    }
  });

  test("one takes the wheel, and the other one goes along with every turn", () => {
    const ship = shipOf(0);
    // Round the tower, step by step as somebody walks.
    for (const [a, b] of [
      [LADDER.a, 9.4],
      [HELM.a, 9.4],
      [HELM.a, HELM.b],
    ] as const) {
      for (let k = 0; k < 60; k++) {
        const { hero } = at(0);
        const [oa, ob] = ship.toShip(hero.x, hero.y);
        const far = Math.hypot(a - oa, b - ob);
        if (far < 0.3) break;
        const step = Math.min(far, 0.5) / far;
        const [x, y] = ship.toMap(oa + (a - oa) * step, ob + (b - ob) * step);
        Object.assign(hero, { x, y });
        room.run(0.034);
      }
    }
    expect(at(0).within()?.helm).toBe(true);
    at(0).use();
    room.run(0.6);
    expect(at(0).hero.car).toBe(ship.car);
    expect(inTown(0).car).toBe(room.live.town.systems.ships.all[0]?.car);
    // Nobody else can have it, and it does not steer itself any more.
    expect(room.live.town.systems.ships.has(inTown(0).car as never)).toBe(false);
    const { dir } = ship.car;
    const before = shipOf(1).toShip(at(1).hero.x, at(1).hero.y);
    (pages[0] as Page).wish = { gas: 1, turn: 1 };
    room.run(14);
    expect(ship.car.dir - dir).toBeGreaterThan(0.25);
    expect(speedOf(ship.car)).toBeGreaterThan(3);
    const after = shipOf(1).toShip(at(1).hero.x, at(1).hero.y);
    expect(Math.hypot(after[0] - before[0], after[1] - before[1])).toBeLessThan(0.6);
    expect(at(1).hero.h).toBe(SHIP.deck);
    // They let go: a step on deck, and the ship glides on.
    expect(at(0).leave()).toBe(true);
    room.run(1);
    expect(at(0).hero.h).toBe(SHIP.deck);
    expect(at(0).hero.car).toBeNull();
    expect(inTown(0).car).toBeNull();
  });

  test("a save has no ship in it: it is on its round again", () => {
    const { live } = room;
    const id = live.town.loose.find(isShip)?.from ?? "none";
    expect(live.log.map(([name]) => name)).toContain(id);
    const saved = live.save();
    expect(saved.cars.filter((c) => c.name === SHIP.name)).toEqual([]);
    expect(saved.log.map(([name]) => name)).not.toContain(id);
  });
});
