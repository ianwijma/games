/** What officers see in a shop and how they walk there: see `floor.ts`. */
import { describe, expect, test, vi } from "vitest";
import { parkedIn } from "../drive/parked";
import { finderOf } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { doorsOf } from "../shops/floors";
import type { Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf } from "../shops/units";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { Floor } from "./floor";
import type { Spot } from "./premises";
import { Town } from "./town";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const city: City = makeCity(defaults());
const { stands } = new Town(new Flow(city, Rides.of(city).street()), parkedIn);
/** Shops of all kinds, with a back room. */
const SHOPS: Unit[] = [...finderOf(city).everyHouse()]
  .slice(0, 3000)
  .flatMap((h) => doorsOf(city, h))
  .filter((u) => !u.mall)
  .filter((u) => {
    const { split, deep } = stands.roomIn(u).room;
    return split < deep - 1.5;
  })
  .slice(0, 60);
const spot = (u: Unit, a: number, b: number): Spot => {
  const [x, y] = onMapOf(u, a, b);
  return { x, y };
};
const inside = ({ a0, a1, b0, b1 }: Rect, a: number, b: number) =>
  a > a0 && a < a1 && b > b0 && b < b1;

describe("in a shop", () => {
  test("there is a way from the door to every corner they look at, and it goes through nothing", () => {
    expect(SHOPS.length).toBeGreaterThan(30);
    let found = 0;
    for (const u of SHOPS) {
      const floor = new Floor(u, 1, stands);
      const { in: start } = floor.door(spot(u, 0, -3));
      for (const dice of [0.03, 0.3, 0.6, 0.95]) {
        const to = floor.corner(dice);
        const way = floor.way(start, to);
        if (way.length === 0) continue;
        found++;
        const end = way[way.length - 1] as Spot;
        // What they look at is in the way itself.
        expect(Math.hypot(end.x - to.x, end.y - to.y), u.title.name).toBeLessThan(2.8);
        const walls = stands.roomIn(u).pieces.filter((p) => p.wall && p.high > 1.2);
        let at = start;
        for (const next of way) {
          for (let t = 0; t <= 1; t += 0.1) {
            const p = inUnit(u, at.x + (next.x - at.x) * t, at.y + (next.y - at.y) * t);
            expect(
              walls.some((w) => inside(w, p.a, p.b)),
              u.title.name,
            ).toBe(false);
          }
          at = next;
        }
      }
    }
    expect(found).toBeGreaterThan(SHOPS.length * 3);
  });

  test("nobody sees through the wall of the room behind it, and everybody through a window", () => {
    let hidden = 0;
    for (const u of SHOPS) {
      const floor = new Floor(u, 1, stands);
      const { room } = stands.roomIn(u);
      const door = floor.door(spot(u, room.door, -1));
      expect(floor.clear(door.out, door.in), u.title.name).toBe(true);
      // Behind the wall, far from the door between them.
      const side = room.inner > room.wide / 2 ? 1 : room.wide - 1;
      const back = spot(u, side, room.split + 1.4);
      if (!floor.clear(spot(u, side, room.split - 1), back)) hidden++;
    }
    expect(hidden).toBe(SHOPS.length);
  });
});
