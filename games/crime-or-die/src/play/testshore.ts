/**
 * Where the tests about water begin: on dry land right at the edge, with open water ahead. It is looked up, so it still is one when the
 * map changes.
 */
import type { City } from "../map/index";
import type { Ground } from "./ground";

/** Metres of dry land behind the edge, and of open water ahead of it. */
const [DRY, OPEN] = [16, 70];

export interface Shore {
  /** The last dry spot, and which way the water is. */
  x: number;
  y: number;
  dir: number;
}
/** `on`: metres from the edge, and less than zero is over the water. */
export const fromShore = (
  { x, y, dir }: Shore,
  on: number,
): { x: number; y: number; dir: number } => ({
  x: x - Math.cos(dir) * on,
  y: y - Math.sin(dir) * on,
  dir,
});

export function testShore(city: City, ground: Ground): Shore {
  const [hub] = city.islands;
  if (!hub) throw new Error("no island");
  const isWet = (x: number, y: number) => ground.wet(x, y) && ground.at(x, y).water;
  for (let k = 0; k < 90; k++) {
    const dir = (k / 90) * Math.PI * 2;
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    const at = (far: number) => [hub.x + c * far, hub.y + s * far] as const;
    // From the sea back to the land.
    let far = 6000;
    while (far > 200 && isWet(...at(far))) far -= 1;
    const all = (from: number, to: number, wet: boolean) => {
      for (let d = from; d <= to; d += 1) if (isWet(...at(far + d)) !== wet) return false;
      return true;
    };
    if (far <= 200 || !all(-DRY, 0, false) || !all(2, OPEN, true)) continue;
    const [x, y] = at(far);
    return { x, y, dir };
  }
  throw new Error("no shore like that in this city");
}
