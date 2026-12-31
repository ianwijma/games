/**
 * What people built out into the water, and where they dug water into the land: piers, quays and jetties. It says
 * where you can walk. What you see on top counts, as in the picture.
 */
import { holds, type Poly, polyAt } from "../map/poly";
import { type City, isShorePath, PATH, SPOT, SPOT_STRIDE } from "../map/types";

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
/** The way in by boat, as `draw/props-places.ts` draws it: the pier with its head. Its boat is a real one: see `map/moorings.ts`. */
const JETTY: readonly Floor[] = [
  [-4.4, 14, -2, 2],
  [10, 14, -6, 6],
];
const CELL = 60;

interface Piece {
  poly: Poly;
  dry: boolean;
  stone: boolean;
}

export class Piers {
  private readonly cells = new Map<string, Piece[]>();

  constructor(city: City) {
    for (const island of city.islands) {
      const { paths, spots, spotKind } = island;
      for (let i = 0; i < paths.kind.length; i++) {
        if (!isShorePath(island, i)) continue;
        const kind = paths.kind[i] as number;
        if (!HARD.has(kind) && !WET.has(kind)) continue;
        this.add(polyAt(paths, i), HARD.has(kind), kind !== PATH.planks);
      }
      for (let n = 0; n < spotKind.length; n++) {
        // Into a boat at a pier you get in, so that is no floor: see `play/afloat.ts`.
        if (spotKind[n] !== SPOT.waterdoor) continue;
        const at = (k: number) => spots[n * SPOT_STRIDE + k] as number;
        const [x, y, dx, dy] = [at(0), at(1), at(2), at(3)];
        for (const [a0, a1, b0, b1] of JETTY) {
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
          this.add(poly, true, false);
        }
      }
    }
  }

  private add(poly: Poly, dry: boolean, stone: boolean) {
    const cell = (v: number) => Math.floor(v / CELL);
    const [x0, x1] = [cell(Math.min(...poly.x)), cell(Math.max(...poly.x))];
    const [y0, y1] = [cell(Math.min(...poly.y)), cell(Math.max(...poly.y))];
    for (let i = x0; i <= x1; i++) {
      for (let j = y0; j <= y1; j++) {
        const list = this.cells.get(`${i},${j}`);
        if (list) list.push({ poly, dry, stone });
        else this.cells.set(`${i},${j}`, [{ poly, dry, stone }]);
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
  /** Whether there is a quay of stone, under whatever else lies there: a wooden pier that hangs on one stands as firm as on land. */
  isStone(x: number, y: number): boolean {
    const list = this.cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? [];
    return list.some(({ poly, dry, stone }) => dry && stone && holds(poly, x, y));
  }
}
