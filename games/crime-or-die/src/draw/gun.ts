/** One gun, in somebody's hands or on the street. What each looks like: `armlooks.ts`. */
import type { ArmId } from "../people/arms";
import { LOOKS } from "./armlooks";
import { type Colour, PATTERN, type Solids } from "./solids";

/**
 * A gun from `a` metres ahead on, `b` to the side and `z` high. `turn`: of the barrels of a minigun, in radians. What each looks like is in
 * `armlooks.ts`.
 */
export function drawGun(o: Solids, id: ArmId, a: number, b: number, z: number, k = 1, turn = 0) {
  const look = LOOKS[id];
  if (!look) return;
  const { size, colour, more } = look;
  const [long, half] = [size[0] * k, (size[1] * k) / 2];
  const part = (from: number, to: number, wide: number, high: number, c: Colour, light = false) =>
    o.box(
      [a + from * k, a + to * k],
      [b - half * wide, b + half * wide],
      [z, z + high * k],
      c,
      light ? PATTERN.light : 0,
    );
  o.box([a, a + long], [b - half, b + half], [z, z + 0.12 * k], colour);
  more?.({ o, a, b, z, k, half, turn, part });
}
