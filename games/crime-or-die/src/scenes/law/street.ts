/** What more than one scene of this list needs: a quiet street, and a way to aim. */
import type { City, Unit, Wish } from "../door";
import { type Door, PLAIN } from "../kit";

/** No traffic, and hardly anybody on the street. With nobody at all, who a scene puts there would leave again. */
export const QUIET = { ...PLAIN, traffic: 0, walkers: 1 };

export interface Spot {
  x: number;
  y: number;
}
export const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
export const towards = (from: Spot, to: Spot) => Math.atan2(to.y - from.y, to.x - from.x);

/**
 * A shop in the middle of the city with room before it, and the middle of the wide window closest to its door. It is looked up in a
 * copy of the city, so in that of the scene nobody worked out anything yet.
 */
export function shopWithGlass(city: City, door: Door): { shop: Unit; mid: number } {
  // Looking for it takes a second, and a scene asks twice.
  const own = known.get(city) ?? looksForShop(city, door);
  known.set(city, own);
  return own;
}
const known = new WeakMap<City, { shop: Unit; mid: number }>();
function looksForShop(city: City, { freeShops, outside, roomOf, testSpot }: Door) {
  const hub = testSpot(city);
  const [best] = freeShops({ ...city }, 60)
    .flatMap((shop) => {
      const { walls, door } = roomOf(shop);
      const wide = walls.filter((w) => w.glass && w.b0 === 0 && w.a1 - w.a0 > 1.8);
      const [mid] = wide
        .map((w) => (w.a0 + w.a1) / 2)
        .sort((a, b) => Math.abs(a - door) - Math.abs(b - door));
      return mid === undefined ? [] : [{ shop, mid }];
    })
    .sort((a, b) => between(outside(a.shop, 0), hub) - between(outside(b.shop, 0), hub));
  if (!best) throw new Error("No shop with a window and room before it");
  return best;
}

/** The button, held down by somebody with a mouse on that spot. */
export const fires = (from: Spot, at: Spot): Partial<Wish> => ({
  ...{ fire: true, exact: true, aim: towards(from, at), far: between(from, at) },
});
