/** The holes in the front of a building, where something is broken. What lies there on the ground a room draws too: `draw/room/broken.ts`. */
import { PANE, rubble, shards } from "../../draw/room/broken";
import type { Solids } from "../../draw/solids";
import type { Piece } from "../../shops/pieces";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";

/**
 * What is broken in a room, from the street: dark holes in the front of the building, with stones before them where a wall was. The rest of it
 * is not there then.
 */
export function drawHoles(s: Solids, u: Unit, broken: readonly Piece[]) {
  for (const w of broken) {
    if (!w.outer || (w.pane && u.mall)) continue;
    const flat = w.a1 - w.a0 > w.b1 - w.b0;
    const [mid, across] = [(w.a0 + w.a1) / 2, (w.b0 + w.b1) / 2];
    // The spot on the outside of that wall.
    const out = flat ? [mid, w.b0 < 1 ? 0 : u.deep] : [w.a0 < 1 ? 0 : u.wide, across];
    const [x, y] = onMapOf(u, out[0] as number, out[1] as number);
    const [dx, dy] = flat ? [u.ux, u.uy] : [-u.uy, u.ux];
    const half = (flat ? w.a1 - w.a0 : w.b1 - w.b0) / 2;
    const o = s.at(x, y, dx, dy);
    if (!w.pane) {
      o.box([-half - 0.02, half + 0.02], [-0.2, 0.2], [0, 2.5 + (mid % 0.4)], [20, 17, 28]);
      continue;
    }
    o.box([-half, half], [-0.16, 0.16], [0.15, 2.3], [20, 17, 28]);
    for (let a = -half + 0.15; a < half; a += 0.3) {
      const high = 0.2 + Math.abs(Math.sin(a * 9 + x)) * 0.35;
      o.box([a - 0.06, a + 0.06], [-0.2, 0.2], [0.15, 0.15 + high], PANE);
      o.box([a - 0.05, a + 0.05], [-0.2, 0.2], [2.3 - high, 2.3], PANE);
    }
    shards(s, x, y, dx, dy, half * 2, 0.02);
  }
  const walls = broken.filter((p) => p.outer && !p.pane);
  if (walls.length > 0) rubble(s, u, walls);
}
