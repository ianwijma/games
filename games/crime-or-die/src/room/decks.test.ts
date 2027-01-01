/** Two players on a ferry that sails its round, and on a yacht at its pier (feedback 330): over the wire. */
import { expect, test, vi } from "vitest";
import { speedOf } from "../drive/car";
import { makeCity } from "../map/generate";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { planOf } from "../play/decks";
import type { Loose } from "../play/loose";
import type { Rounder } from "../traffic/rounds";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = withQuays(makeCity(settings));

function open() {
  const room = new TestRoom(city, settings, 2);
  const pages = room.pages as Page[];
  room.run(1);
  const me = (n: number) => (pages[n] as Page).me;
  /** Puts them somewhere, on their page and in the town. */
  const put = (n: number, x: number, y: number, swims: boolean) => {
    const spot = { x, y, h: 0, v: 0, z: 0, swims };
    Object.assign(me(n).hero, spot);
    Object.assign(room.live.guests.get(`p${n}`)?.hero ?? {}, spot);
  };
  const under = (n: number) => {
    const { hero, town } = me(n);
    return town.systems.ships.under(hero.x, hero.y, hero.h);
  };
  return { room, pages, me, put, under };
}

test("both get on a ferry that sails, it goes on, and one of them takes the wheel", () => {
  const { room, me, put, under } = open();
  const { rounds, time } = room.live.town.flow;
  const ferry = () =>
    rounds
      .at(room.live.town.flow.time, -1e5, -1e5, 1e5, 1e5)
      .find((r) => r.boat === "ferry") as Rounder;
  expect(time).toBeGreaterThan(0);
  if (!ferry()) throw new Error("no ferry sails here");
  const beside = (n: number, x: number, y: number, dx: number, dy: number) =>
    put(n, x - dy * 6, y + dx * 6, true);
  for (const n of [0, 1]) beside(n, ferry().x, ferry().y, ferry().dx, ferry().dy);
  room.run(1);
  const r = ferry();
  beside(0, r.x, r.y, r.dx, r.dy);
  room.run(0.1);
  expect(me(0).ladder()?.label).toBe("Ferrywell");
  expect(me(0).overTheSide()).toBe(true);
  room.run(0.6);
  // The same boat for everybody, and it is not on its round any more.
  const boat = room.live.town.loose.find((c) => c.vehicle.name === "ferrywell") as Loose;
  expect(boat).toBeDefined();
  expect(under(0)?.plan.deck).toBe(planOf(boat.vehicle)?.deck);
  const [c, s] = [Math.cos(boat.dir), Math.sin(boat.dir)];
  put(1, boat.x - s * 6, boat.y + c * 6, true);
  room.run(0.1);
  expect(me(1).overTheSide()).toBe(true);
  room.run(0.5);
  const from = { x: boat.x, y: boat.y };
  const spots = [0, 1].map((n) => under(n)?.toShip(me(n).hero.x, me(n).hero.y) ?? [99, 99]);
  room.run(6);
  // Whoever steers it sails on.
  expect(Math.hypot(boat.x - from.x, boat.y - from.y)).toBeGreaterThan(8);
  for (const n of [0, 1]) {
    const now = under(n)?.toShip(me(n).hero.x, me(n).hero.y);
    expect(now, `p${n} is still on it`).toBeDefined();
    const [a, b] = spots[n] as [number, number];
    expect(Math.hypot((now?.[0] ?? 0) - a, (now?.[1] ?? 0) - b)).toBeLessThan(0.6);
    // The other page draws them on that deck too.
    const seen = me(1 - n).friends.find((f) => f.id === `p${n}`);
    expect(seen?.h ?? 0).toBeCloseTo(planOf(boat.vehicle)?.deck ?? 0, 1);
  }
  // To the wheel, as if they had walked there.
  const on = under(0);
  const { helm } = on?.plan ?? { helm: { a: 0, b: 0 } };
  const [hx, hy] = on?.toMap(helm.a, helm.b) ?? [0, 0];
  const inner = me(0) as unknown as { was: { x: number; y: number }; stood: unknown };
  Object.assign(me(0).hero, { x: hx, y: hy });
  [inner.was, inner.stood] = [{ x: hx, y: hy }, null];
  room.run(0.2);
  expect(me(0).within()?.helm).toBe(true);
  me(0).use();
  room.run(1);
  expect(room.live.guests.get("p0")?.hero.car).toBe(boat);
  expect(room.live.town.systems.ships.has(boat)).toBe(false);
  expect(under(1)?.car.vehicle.name).toBe("ferrywell");
});

test("a yacht that somebody steps on at its pier stays there for both", () => {
  const { room, me, put, under } = open();
  const { stands, ground } = room.live.town;
  for (const k of stands.moored) {
    const plan = planOf(stands.vehicleAt(k));
    if (!plan) continue;
    for (let a = plan.from + 2; a < plan.to - 6; a += 1) {
      for (const side of [-1, 1]) {
        const off = side * (plan.half(a) + 1.4);
        const [x, y] = [k.x + k.dx * a - k.dy * off, k.y + k.dy * a + k.dx * off];
        if (ground.wet(x, y)) continue;
        for (const n of [0, 1]) put(n, x + n * 0.5, y, false);
        room.run(1);
        if (me(0).ladder()?.low !== true) continue;
        expect(me(0).overTheSide()).toBe(true);
        room.run(1);
        const boat = room.live.town.known.get(k.key) as Loose;
        expect(boat.moor?.rope).toBe(0);
        const at = { x: boat.x, y: boat.y };
        room.run(8);
        expect(Math.hypot(boat.x - at.x, boat.y - at.y)).toBeLessThan(0.05);
        expect(speedOf(boat)).toBe(0);
        expect(under(0)).not.toBeNull();
        // And the other one can follow.
        expect(me(1).ladder()?.low).toBe(true);
        expect(me(0).overTheSide()).toBe(true);
        room.run(0.3);
        expect(me(0).hero.h).toBeLessThan(0.3);
        return;
      }
    }
  }
  throw new Error("none of them lies at a pier");
});
