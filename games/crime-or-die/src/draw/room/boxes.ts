/** Boxes in the measures of a room, with what is broken cut out of them. */
import { minus } from "../../shops/pieces";
import type { Rect } from "../../shops/spots";
import type { Unit } from "../../shops/unit";
import { type Colour, PATTERN, type Solids } from "../solids";

/** What is broken in a shop, for one of the shops in there, in the measures of that one. */
export interface Lost {
  holes: readonly Rect[];
  /** Whether this thing is gone. */
  gone: (r: Rect) => boolean;
}
export const NOTHING: Lost = { holes: [], gone: () => false };

/** Boxes in the measures of a room. Out of what stands higher than the floor everything broken is cut. */
export const boxesIn =
  (s: Solids, u: Unit, { holes }: Lost = NOTHING) =>
  (r: Rect, z: [number, number], c: Colour, pattern: number = PATTERN.plain) => {
    const over = z[1] > 0.12 ? holes.filter((h) => meets(h, r)) : [];
    for (const { a0, a1, b0, b1 } of over.length > 0 ? minus([r], over) : [r]) {
      s.at(u.x, u.y, u.ux, u.uy).box([a0, a1], [b0, b1], z, c, pattern);
    }
  };
export const meets = (p: Rect, q: Rect) => p.a0 < q.a1 && p.a1 > q.a0 && p.b0 < q.b1 && p.b1 > q.b0;
