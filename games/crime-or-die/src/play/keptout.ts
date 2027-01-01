/** Who walks where they want to go, such as an officer, a soldier or somebody with a hose, is kept out of what stands there. No screen. */
import type { Loose } from "./loose";
import { boxOfKerb, type Nearby, pushOut, type Stands } from "./nearby";
import { BODY } from "./shove";

/** Out of the walls, the parked cars and the loose ones. */
export function free(
  vehicleAt: Stands["vehicleAt"],
  near: Nearby | null,
  loose: readonly Loose[],
  low: number,
  [x, y]: [number, number],
): [number, number] {
  let at: [number, number] = [x, y];
  for (const b of near?.wallsAt(low) ?? []) if (!b.bar) at = pushOut(b, ...at, BODY);
  for (const k of near?.kerbs ?? []) {
    if (k.what !== "car" || Math.abs(k.x - x) + Math.abs(k.y - y) > 9) continue;
    at = pushOut(boxOfKerb(k, vehicleAt(k)), ...at, BODY);
  }
  for (const c of loose) if (Math.abs(c.h - low) < 1) at = pushOut(c, ...at, BODY);
  return at;
}
