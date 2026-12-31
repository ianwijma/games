/**
 * Which shops you look into from another one, because the wall between them is gone (feedback 360 and 361). Only in the same
 * building: that is the one whose roof is off for who is in there. No screen.
 */
import type { Inside } from "./inside";
import type { Piece } from "./pieces";
import type { Unit } from "./unit";
import { inUnit, onMapOf } from "./units";

/** So many at most: every one of them is a whole room to draw. */
const MOST = 3;

/** The two spots a metre from the middle of a piece of a wall, on both sides of it. */
function* besides(u: Unit, p: Piece): Generator<[x: number, y: number]> {
  const flat = p.a1 - p.a0 > p.b1 - p.b0;
  const [a, b] = [(p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2];
  for (const out of [-1, 1]) yield flat ? onMapOf(u, a, b + out) : onMapOf(u, a + out, b);
}
const isIn = (u: Unit, x: number, y: number): boolean => {
  const { a, b } = inUnit(u, x, y);
  return a > 0 && a < u.wide && b > 0 && b < u.deep;
};

/** Out of all of these the ones behind a hole in this one, and behind a hole in those. The closest first. */
export function nextDoor(from: Inside, all: Iterable<Inside>): Inside[] {
  if (!from.open) return [];
  const { house } = from.unit;
  const left = new Set([...all].filter((s) => s !== from && s.open && s.unit.house === house));
  const out: Inside[] = [];
  const todo = [from];
  for (let own = todo.shift(); own && left.size > 0 && out.length < MOST; own = todo.shift()) {
    const holes = own.broken.filter((p) => p.wall && !p.pane);
    for (const s of left) {
      const { unit } = own;
      if (!holes.some((p) => [...besides(unit, p)].some(([x, y]) => isIn(s.unit, x, y)))) continue;
      left.delete(s);
      todo.push(s);
      if (out.length < MOST) out.push(s);
    }
  }
  return out;
}
