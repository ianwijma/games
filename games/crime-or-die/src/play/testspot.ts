/**
 * Where the tests of the game begin: on a road of the main city with room to drive to the east, a pavement
 * beside it and shops close by. It is looked up, so it still is one when the map changes.
 */
import { Finder } from "../map/finder";
import type { City } from "../map/types";

/** Metres of open road before and behind the spot, and to both sides. */
const [AHEAD, BEHIND, ASIDE] = [34, 10, 4];
/** A plain city for tests about cars and people: what changes in hills, towns, railways and casinos does not touch it. */
export const PLAIN = {
  seed: "h",
  "downtown-place": "centre",
  "more-centres": "none",
  hilliness: "none",
  railway: false,
  "grand-casino": false,
};

const known = new WeakMap<City, { x: number; y: number }>();

export function testSpot(city: City): { x: number; y: number } {
  const old = known.get(city);
  if (old) return old;
  const hub = city.islands[0] as City["islands"][0];
  const finder = new Finder(city);
  const open = (x: number, y: number) => {
    for (let d = -BEHIND; d <= AHEAD; d += 4) {
      for (const s of [-ASIDE, 0, ASIDE]) if (finder.blockAt(x + d, y + s)) return false;
    }
    return true;
  };
  for (let r = 150; r < 1600; r += 6) {
    const count = Math.ceil(r / 6);
    for (let k = 0; k < count; k++) {
      const angle = (k / count) * Math.PI * 2;
      const [x, y] = [hub.x + Math.cos(angle) * r, hub.y + Math.sin(angle) * r];
      if (!open(x, y)) continue;
      // Houses close by on more than one side, so it is a street and not a bridge or a quay.
      const sides = [
        [0, -45],
        [0, 45],
        [-45, 0],
        [45, 0],
      ].filter(([dx, dy]) => {
        const [cx, cy] = [x + (dx as number), y + (dy as number)];
        return finder.housesIn(cx - 25, cy - 25, cx + 25, cy + 25).size > 1;
      });
      if (sides.length < 3) continue;
      const spot = { x, y };
      known.set(city, spot);
      return spot;
    }
  }
  throw new Error("No open road in this city");
}
