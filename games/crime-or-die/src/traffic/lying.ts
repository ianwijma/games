/** The hulls that lie at the quays and never sail, as they are drawn. No screen. */
import type { Box } from "../drive/car";
import { type City, SPOT, SPOT_STRIDE } from "../map/index";

/** How long and how wide each is. */
const LIES: Partial<Record<number, readonly [number, number]>> = {
  [SPOT.ship]: [106, 17],
  [SPOT.tanker]: [124, 20],
  [SPOT.cruiser]: [184, 26],
  [SPOT.ferry]: [118, 22.8],
  [SPOT.trawler]: [25, 6.8],
  [SPOT.tug]: [23, 8.8],
  [SPOT.barge]: [43, 9.2],
  [SPOT.houseboat]: [20, 5.2],
};
const lying = new WeakMap<City, Box[]>();
export function hullsOf(city: City): readonly Box[] {
  const known = lying.get(city);
  if (known) return known;
  const out: Box[] = [];
  for (const { spots, spotKind } of city.islands) {
    for (let n = 0; n < spotKind.length; n++) {
      const size = LIES[spotKind[n] as number];
      if (!size) continue;
      const at = (k: number) => spots[n * SPOT_STRIDE + k] as number;
      const still = { vx: 0, vy: 0, spin: 0, mass: 0 };
      const dir = Math.atan2(at(3), at(2));
      out.push({ x: at(0), y: at(1), dir, long: size[0], wide: size[1], ...still });
    }
  }
  lying.set(city, out);
  return out;
}
