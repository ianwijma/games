/**
 * Who waits on a platform or stands in a hall of the metro, as small pictures for the map maker. They do not walk. As soon as
 * somebody plays there are real people instead: see `concourse.ts`.
 */
import { hash, unit } from "../map/num";
import { holesIn, piecesOf } from "../map/stations";
import type { Station } from "../map/types";

export interface Stander {
  /** Along the line and across it, and the height of the floor. */
  a: number;
  b: number;
  z: number;
  dice: number;
  /** Which way they look, from 0 to 1. */
  turn: number;
}

/** Whether nothing stands on this spot of a floor, `room` metres around it. */
export function isFree(o: Station, a: number, b: number, z: number, room: number): boolean {
  if (
    o.things.some(
      (t) =>
        t.kind !== "roof" &&
        Math.abs(t.z - z) < 1.5 &&
        a > t.a[0] - room &&
        a < t.a[1] + room &&
        b > t.b[0] - room &&
        b < t.b[1] + room,
    )
  ) {
    return false;
  }
  return o.ways.every(({ from, to, wide }) => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const [ux, uy] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    const d = (a - from[0]) * ux + (b - from[1]) * uy;
    if (d < -room || d > long + room) return true;
    if (Math.abs((b - from[1]) * ux - (a - from[0]) * uy) > wide / 2 + room) return true;
    const high = from[2] + ((to[2] - from[2]) * Math.min(long, Math.max(0, d))) / long - z;
    return high > 2.6 || high < -4;
  });
}

const KNOWN = new WeakMap<Station, Stander[]>();
export function standersOf(s: Station): Stander[] {
  const old = KNOWN.get(s);
  if (old) return old;
  const out: Stander[] = [];
  s.floors.forEach((f, n) => {
    const pieces = piecesOf(f, holesIn(f, s.ways)).filter((p) => p.b[1] - p.b[0] > 1.4);
    const size = pieces.reduce((sum, p) => sum + (p.a[1] - p.a[0]) * (p.b[1] - p.b[0]), 0);
    for (let k = 0; k < Math.min(26, size / 40); k++) {
      const seed = hash(Math.round(s.x * 7 + s.y * 13), s.stop, n * 100 + k, 91);
      const throw_ = (i: number) => unit(hash(seed, i, 0, 92));
      const p = pieces[Math.floor(throw_(1) * pieces.length)];
      if (!p) continue;
      const a = p.a[0] + 0.6 + (p.a[1] - p.a[0] - 1.2) * throw_(2);
      const b = p.b[0] + 1 + (p.b[1] - p.b[0] - 2) * throw_(3);
      // Room for somebody to get past, and never two on one spot.
      if (!isFree(s, a, b, f.z, 0.7)) continue;
      if (out.some((o) => o.z === f.z && Math.hypot(o.a - a, o.b - b) < 1.3)) continue;
      out.push({ a, b, z: f.z, dice: throw_(4), turn: throw_(5) });
    }
  });
  KNOWN.set(s, out);
  return out;
}
