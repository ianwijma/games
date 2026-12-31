/** Shops with room for a car before them, for the tests of driving in. */
import { inBox } from "../drive/car";
import { parkedIn } from "../drive/parked";
import type { City } from "../map/types";
import type { Unit } from "../shops/unit";
import { onMapOf, unitsOf } from "../shops/units";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { World } from "./world";

/** Before the middle of the front, so many metres out in the street, and the way in. */
export function outside(u: Unit, out: number, a = u.wide / 2) {
  const [x, y] = onMapOf(u, a, -out);
  return { x, y, dir: Math.atan2(u.ux, -u.uy) };
}

/** The first shops with a plain front and nothing in the way before it. */
export function freeShops(city: City, count: number): Unit[] {
  const out: Unit[] = [];
  const flow = new Flow(city, Rides.of(city).street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  flow.advance(100, { x0: 0, y0: 0, x1: 1, y1: 1 });
  const { near } = new World(flow, 0, 0, parkedIn);
  for (const h of flow.finder.everyHouse()) {
    for (const u of unitsOf(city, h)) {
      if (u.mall || u.wide < 7 || u.deep < 9) continue;
      const free = [3, 5, 7, 9].every((far) => {
        const { x, y } = outside(u, far);
        near.look(x, y);
        const walls = near.wallsAt(0).some((w) => inBox(w, x, y, 1.5));
        const kerbs = near.kerbs.some((k) => k.round && Math.hypot(k.x - x, k.y - y) < 2.2);
        return !walls && !kerbs && !near.panels.some((p) => inBox(p, x, y, 1.6));
      });
      if (free) out.push(u);
      if (out.length >= count) return out;
    }
  }
  return out;
}
