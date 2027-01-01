/**
 * What of a shop is broken, burned or open to the street, and what still stands (feedback 187, 188, 204 and 209). Which pieces there are
 * is in `pieces.ts`, and the squares of the floor in `squares.ts`. No screen.
 */
import { BLOWN, blownKey, frontKey, piecesOf, shutIn, type Piece } from "../pieces";
import type { Point, Rect, Side } from "../spots";
import { squaresOf, type Square } from "../squares";
import type { ThisShop } from "./shop";



  /** Looks again when anything in the city broke, or is whole again. */
  export function look(inside: ThisShop) {
    if (inside.known === inside.taken.size) return;
    inside.all ??= piecesOf(inside.unit, inside.room);
    const gone = inside.all.filter((p) => inside.taken.has(p.key));
    if (inside.known >= 0) {
      const before = new Set(inside.lost);
      inside.fresh.push(...gone.filter((p) => !before.has(p)));
    }
    inside.known = inside.taken.size;
    inside.squares ??= squaresOf(inside.unit, inside.room);
    const black = inside.squares.filter((s) => inside.taken.has(s.key));
    if (black.length !== inside.burnt.length) inside.burnt = black;
    if (gone.length === inside.lost.length && inside.left.length > 0) return;
    inside.lost = gone;
    inside.left = gone.length > 0 ? inside.all.filter((p) => !inside.taken.has(p.key)) : inside.all;
    inside.gaps = gone.filter((p) => p.outer);
  }
  /** The floor that burns or burned, square by square (feedback 224). */
  export function scorched(inside: ThisShop): readonly Square[] {
    look(inside);
    return inside.burnt;
  }
  /** Storerooms that nobody gets into. They never break. */
  export function shut(inside: ThisShop): readonly Rect[] {
    inside.closed ??= shutIn(inside.room);
    return inside.closed;
  }
  /** All that can break here, and still stands. */
  export function pieces(inside: ThisShop): readonly Piece[] {
    look(inside);
    return inside.left;
  }
  export function broken(inside: ThisShop): readonly Piece[] {
    look(inside);
    return inside.lost;
  }
  /** An explosion on the street blew the glass of the windows in: for so many metres it lies on the floor. 0: none did. */
  export function strewn(inside: ThisShop): number {
    for (let m = BLOWN; m > 0; m--) if (inside.taken.has(blownKey(inside.unit, m))) return m;
    return 0;
  }
  /** What broke here since somebody asked last. */
  export function news(inside: ThisShop): Piece[] {
    look(inside);
    return inside.fresh.splice(0).filter((p) => !inside.isUp(p));
  }
  /** Somebody drove into it, so it is open to the street: see docs/crime-or-die/driving-in.md. */
  export function open(inside: ThisShop): boolean {
    return inside.taken.has(frontKey(inside.unit));
  }
  /** A weapon lands on it: whether it breaks now. What it took before counts too. */
  export function wears(inside: ThisShop, p: Piece, much: number): boolean {
    const worn = (inside.worn.get(p) ?? 0) + much;
    inside.worn.set(p, worn);
    return worn >= p.takes;
  }
  /** What still stands within so many metres of a spot, the closest first. */
  export function piecesAt(inside: ThisShop, { a, b }: Point, reach: number): Piece[] {
    const far = (p: Piece) =>
      Math.hypot(
        a - Math.max(p.a0 + p.less, Math.min(p.a1 - p.less, a)),
        b - Math.max(p.b0 + p.less, Math.min(p.b1 - p.less, b)),
      );
    return inside.pieces.filter((p) => far(p) < reach).sort((p, q) => far(p) - far(q));
  }

  /** What a pane of a shop window is called, the same on every device. */
  export function paneKey(inside: ThisShop, w: Side): string {
    return `glass:${inside.unit.key}:${w.glass}`;
  }
  /** A pane that is gone. You walk, shoot and look through it. */
  export function isBroken(inside: ThisShop, w: Side): boolean {
    return w.glass !== undefined && inside.taken.has(paneKey(inside, w));
  }
  /** The panes that still stand within so many metres of a spot, and where on them that is. */
  export function panesNear(inside: ThisShop, p: Point, reach: number): { pane: Side; at: Point }[] {
    return inside.room.walls.flatMap((pane) => {
      if (pane.glass === undefined || isBroken(inside, pane)) return [];
      const a = Math.max(pane.a0, Math.min(pane.a1, p.a));
      const b = Math.max(pane.b0, Math.min(pane.b1, p.b));
      return Math.hypot(p.a - a, p.b - b) < reach ? [{ pane, at: { a, b } }] : [];
    });
  }
