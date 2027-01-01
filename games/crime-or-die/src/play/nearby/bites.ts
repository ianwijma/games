/**
 * Buildings that nobody can walk into, with bites out of them: what is left of their walls, and which bites somebody sees. Where a bite is
 * follows from its name: see `play/bites.ts`. No screen.
 */
import type { Box } from "../../drive/car";
import type { House } from "../../map/finder";
import { minus } from "../../shops/pieces";
import type { Rect } from "../../shops/spots";
import { biteOf, blocksOf, holeOf, type Bite } from "../bites";
import { STILL, idOf } from "./close";
import type { Stands } from "../nearby";



  /** The parts of a building that touch the ground. */
  export function blocksOnce(stands: Stands, h: House): ReturnType<typeof blocksOf> {
    let own = stands.blocks.get(idOf(h));
    if (!own) {
      own = blocksOf(stands.city, h);
      stands.blocks.set(idOf(h), own);
    }
    return own;
  }
  /** Its walls without the bites. */
  export function without(stands: Stands, h: House, solid: readonly Box[]): Box[] {
    const blocks = stands.blocksOf(h);
    const names = [...(stands.bitten.get(idOf(h)) ?? [])];
    const holes = names.flatMap((name) => holeOf(blocks, name) ?? []);
    const whole = solid.map(({ x, y, long, wide }): Rect => {
      const [dx, dy] = [x - h.x, y - h.y];
      const [a, b] = [dx * h.ux + dy * h.uy, dy * h.ux - dx * h.uy];
      return { a0: a - long / 2, a1: a + long / 2, b0: b - wide / 2, b1: b + wide / 2 };
    });
    const dir = Math.atan2(h.uy, h.ux);
    return minus(whole, holes).map(({ a0, a1, b0, b1 }): Box => {
      const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
      const at = { x: h.x + a * h.ux - b * h.uy, y: h.y + a * h.uy + b * h.ux };
      return { ...at, dir, long: a1 - a0, wide: b1 - b0, ...STILL };
    });
  }
  /** The bites within so many metres, the closest first: for who shows them. */
  export function bitesNear(stands: Stands, x: number, y: number, reach: number): Bite[] {
    if (stands.bitten.size === 0) return [];
    const out: Bite[] = [];
    for (const h of stands.flow.finder.housesIn(x - reach, y - reach, x + reach, y + reach)) {
      for (const name of stands.bitten.get(idOf(h)) ?? []) {
        if (!stands.shown.has(name)) stands.shown.set(name, biteOf(h, stands.blocksOf(h), name));
        const bite = stands.shown.get(name);
        if (bite) out.push(bite);
      }
    }
    const far = (b: Bite) => Math.hypot(b.x - x, b.y - y);
    return out.sort((a, b) => far(a) - far(b));
  }
