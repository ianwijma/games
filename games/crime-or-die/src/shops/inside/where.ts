/**
 * Where in a shop somebody is: at a till, a rack or a locked door, on an escalator, in the lift, in a doorway, in a hole in the wall, or
 * outside. No screen.
 */
import { WALL } from "../grid";
import { lockKey } from "../hotel";
import { stallAt } from "../mall";
import type { Lift } from "../room";
import type { Lock } from "../roomparts";
import type { Point, Rect } from "../spots";
import type { Unit } from "../unit";
import type { ThisShop } from "./shop";



  export function isOpen(inside: ThisShop, l: Lock): boolean {
    return l.open || inside.opened.has(l.number) || inside.taken.has(lockKey(inside.unit, l.number));
  }
  /** The locked door somebody walks into. */
  export function lockAt(inside: ThisShop, p: Point, da: number, db: number): Lock | null {
    for (const l of inside.room.halls?.locks ?? []) {
      if (isOpen(inside, l)) continue;
      const { before: at } = l;
      const [ea, eb] = [p.a - at.a, p.b - at.b];
      const near = ea * at.da + eb * at.db;
      if (Math.abs(ea) < 0.7 && near > 0 && near < 0.8 && da * at.da + db * at.db > 0.6) return l;
    }
    return null;
  }
  export function inCabin(inside: ThisShop, p: Point): boolean {
    const c = inside.room.halls?.cabin;
    return c !== undefined && p.a > c.a0 && p.a < c.a1 && p.b > c.b0 && p.b < c.b1;
  }

  /** The shop whose till somebody stands at, or null when they cannot pay from there. */
  export function tillAt(inside: ThisShop, p: Point): Unit | null {
    const till = inside.room.tills.find((t) => Math.hypot(t.pay.a - p.a, t.pay.b - p.b) < 1.8);
    return till ? (till.of ?? inside.unit) : null;
  }
  /** The rack somebody stands at that they can take from. */
  export function rackAt(inside: ThisShop, p: Point): Unit | null {
    const near = ({ rect: r }: { rect: Rect }) =>
      Math.hypot(
        p.a - Math.max(r.a0, Math.min(r.a1, p.a)),
        p.b - Math.max(r.b0, Math.min(r.b1, p.b)),
      ) < 1.1;
    return inside.room.halls?.racks?.find(near)?.unit ?? null;
  }
  /** What the room is called they are in. Null: it has no name, or this is a shop. */
  export function placeAt(inside: ThisShop, p: Point): string | null {
    return inside.room.halls?.placeAt?.(p) ?? null;
  }
  /** The shop somebody is in: in a mall one of its shops, or the mall itself when they are in the hall. */
  export function shopAt(inside: ThisShop, p: Point): Unit {
    return stallAt(inside.room, p) ?? inside.unit;
  }
  /** The escalator somebody steps on, when they walk this way. */
  export function liftAt(inside: ThisShop, p: Point, da: number, db: number): Lift | null {
    const lifts = inside.room.halls?.lifts ?? [];
    return (
      lifts.find(
        (l) => Math.abs(p.a - l.a) < 0.75 && Math.abs(p.b - l.b) < 1 && da * l.da + db * l.db > 0.5,
      ) ?? null
    );
  }

  /** In the shop, or in its doorway: there the walls of the building do not count. */
  export function holds(inside: ThisShop, p: Point): boolean {
    const { wide, deep, door, half, halls } = inside.room;
    if (gap(inside, p)) return true;
    if (halls) {
      if (doorway(inside, p) !== null) return true;
      // The shops along the front of a hotel have doors of their own.
      if (halls.others?.some((r) => p.a > r.a0 && p.a < r.a1 && p.b > r.b0 && p.b < r.b1)) {
        return false;
      }
      return p.b > WALL && p.b < deep - WALL && p.a > WALL && p.a < wide - WALL;
    }
    if (p.b > WALL && p.b < deep && p.a > 0 && p.a < wide) return true;
    return p.b > -1.4 && p.b <= WALL && Math.abs(p.a - door) < half - 0.1;
  }
  /** Whether somebody is in a hole in the outside: a broken window or wall. On the street side, as far as before a door. */
  function gap(inside: ThisShop, p: Point): boolean {
    const { wide, deep } = inside.room;
    inside.look();
    return inside.gaps.some((w) => {
      const flat = w.a1 - w.a0 > w.b1 - w.b0;
      // Of a window the posts still stand.
      const post = w.pane ? 0.3 : 0;
      const along = flat
        ? p.a > w.a0 + post && p.a < w.a1 - post
        : p.b > w.b0 + post && p.b < w.b1 - post;
      if (!along) return false;
      const [at, most, low] = flat ? [p.b, deep, w.b0 < 1] : [p.a, wide, w.a0 < 1];
      return low ? at > -1.4 && at <= WALL : at >= most - WALL && at < most + 1.4;
    });
  }
  /** For who stands in a door to the outside: how many metres out of it they are. Null: they are in none. */
  export function doorway(inside: ThisShop, p: Point): number | null {
    for (const e of inside.room.halls?.exits ?? []) {
      const [ea, eb] = [p.a - e.a, p.b - e.b];
      const out = ea * e.da + eb * e.db;
      if (out <= -WALL - 0.1 || out >= 1.4) continue;
      if (Math.abs(ea * e.db - eb * e.da) < e.half - 0.1) return out;
    }
    return null;
  }
  /** How many metres over the doorstep somebody is. Below zero they are still outside. */
  export function within(inside: ThisShop, p: Point): number {
    const { wide, deep, halls } = inside.room;
    // Not every door is in the outermost wall.
    const out = halls?.others ? doorway(inside, p) : null;
    if (out !== null) return -out;
    // Out of a shop also through a broken window at the side, or through a hole at the back.
    return Math.min(p.a, wide - p.a, p.b, deep - p.b);
  }
