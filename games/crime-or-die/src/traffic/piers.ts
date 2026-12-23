/**
 * What people built out into the water, and where they dug water into the land: piers, quays, jetties and
 * the boats beside them. It says where you can walk. What you see on top counts, as in the picture.
 */
import { type City, holds, PATH, type Poly, polyAt, SPOT, SPOT_STRIDE } from "../map/index";

const HARD = new Set<number>([
  PATH.planks,
  PATH.quay,
  PATH.rock,
  PATH.paved,
  PATH.lot,
  PATH.coal,
  PATH.ore,
  PATH.ballast,
  PATH.deck,
  PATH.taxi,
  PATH.shoulder,
]);
const WET = new Set<number>([PATH.water, PATH.basin]);
/** Boxes that carry you, from the middle of a thing: along its way, and to the side. */
type Floor = readonly [a0: number, a1: number, b0: number, b1: number];
/** The way in by boat, as `draw/props-places.ts` draws it: the pier with its head, and its boat. */
const JETTY: readonly Floor[] = [
  [-4.4, 14, -2, 2],
  [10, 14, -6, 6],
  [4, 9.6, 2, 4.3],
];
/** A small boat, and the bit of water between it and its pier. */
const BOAT: readonly Floor[] = [[-3.4, 3.4, -1.7, 1.7]];
const CELL = 60;

interface Piece {
  poly: Poly;
  dry: boolean;
}

export class Piers {
  private readonly cells = new Map<string, Piece[]>();

  constructor(city: City) {
    for (const { paths, shorePaths, spots, spotKind } of city.islands) {
      for (let i = 0; i < shorePaths; i++) {
        const kind = paths.kind[i] as number;
        if (HARD.has(kind) || WET.has(kind)) this.add(polyAt(paths, i), HARD.has(kind));
      }
      for (let n = 0; n < spotKind.length; n++) {
        const kind = spotKind[n];
        const floors = kind === SPOT.waterdoor ? JETTY : kind === SPOT.boat ? BOAT : null;
        if (!floors) continue;
        const at = (k: number) => spots[n * SPOT_STRIDE + k] as number;
        const [x, y, dx, dy] = [at(0), at(1), at(2), at(3)];
        for (const [a0, a1, b0, b1] of floors) {
          const poly: Poly = { x: [], y: [], tag: [] };
          for (const [a, b] of [
            [a0, b0],
            [a1, b0],
            [a1, b1],
            [a0, b1],
          ] as const) {
            poly.x.push(x + a * dx - b * dy);
            poly.y.push(y + a * dy + b * dx);
            poly.tag.push(0);
          }
          this.add(poly, true);
        }
      }
    }
  }

  private add(poly: Poly, dry: boolean) {
    const cell = (v: number) => Math.floor(v / CELL);
    const [x0, x1] = [cell(Math.min(...poly.x)), cell(Math.max(...poly.x))];
    const [y0, y1] = [cell(Math.min(...poly.y)), cell(Math.max(...poly.y))];
    for (let i = x0; i <= x1; i++) {
      for (let j = y0; j <= y1; j++) {
        const list = this.cells.get(`${i},${j}`);
        if (list) list.push({ poly, dry });
        else this.cells.set(`${i},${j}`, [{ poly, dry }]);
      }
    }
  }

  /** Whether a spot is dry because of what was built there, or wet because it was dug. Null: neither. */
  at(x: number, y: number): boolean | null {
    const list = this.cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? [];
    for (let i = list.length - 1; i >= 0; i--) {
      const { poly, dry } = list[i] as Piece;
      if (holds(poly, x, y)) return dry;
    }
    return null;
  }
}
