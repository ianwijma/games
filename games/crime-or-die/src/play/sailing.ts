/**
 * Whether a boat can go from one spot to another, and how far that is: round the island, under the bridges, and not into a lake
 * that nothing leads to. On squares of water, so it is a good guess. Only for making up a job, not for steering. No screen.
 */

/** Metres of one square, and the most of those it looks at for one way. */
const [SQUARE, MOST] = [12, 9000] as const;
/** Every way to the next square, and how many of them that is. */
const STEPS: readonly (readonly [number, number, number])[] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];
const nameOf = (i: number, j: number) => (i + 50_000) * 100_000 + j + 50_000;

type Spot = readonly [x: number, y: number];
type Square = [i: number, j: number, so: number];

export class Sailing {
  /** Which squares are water. The second question about the same sea is much faster. */
  private readonly known = new Map<number, boolean>();

  /** `wet`: whether there is water at a spot. */
  constructor(private readonly wet: (x: number, y: number) => boolean) {}

  private water(i: number, j: number): boolean {
    const key = nameOf(i, j);
    let is = this.known.get(key);
    if (is === undefined) {
      is = this.wet(i * SQUARE, j * SQUARE);
      this.known.set(key, is);
    }
    return is;
  }
  /** A boat lies at a pier, so the middle of its square can be dry. */
  private beside([x, y]: Spot): readonly [number, number] | null {
    const [i, j] = [Math.round(x / SQUARE), Math.round(y / SQUARE)];
    if (this.water(i, j)) return [i, j];
    const near = STEPS.find(([a, b]) => this.water(i + a, j + b));
    return near ? [i + near[0], j + near[1]] : null;
  }

  /** Metres over the water, or null when there is no way that is shorter than `most`. */
  between(from: Spot, to: Spot, most: number): number | null {
    const [start, end] = [this.beside(from), this.beside(to)];
    if (!start || !end) return null;
    const [gi, gj] = end;
    const rest = (i: number, j: number) => {
      const [a, b] = [Math.abs(i - gi), Math.abs(j - gj)];
      return Math.max(a, b) + (Math.SQRT2 - 1) * Math.min(a, b);
    };
    const best = new Map<number, number>([[nameOf(...start), 0]]);
    // Squares by how long the whole way would be, in whole squares: that only ever goes up.
    const lists: Square[][] = [];
    const add = (i: number, j: number, so: number) => {
      const n = Math.floor(so + rest(i, j));
      if (n * SQUARE > most) return;
      const list = lists[n] ?? [];
      lists[n] = list;
      list.push([i, j, so]);
    };
    add(...start, 0);
    let looked = 0;
    for (let n = 0; n < lists.length; n++) {
      const list = lists[n] ?? [];
      for (let one = list.pop(); one; one = list.pop()) {
        const [i, j, so] = one;
        if (i === gi && j === gj) return so * SQUARE;
        if (so > (best.get(nameOf(i, j)) ?? Infinity)) continue;
        if (++looked > MOST) return null;
        for (const [a, b, long] of STEPS) {
          const [p, q, next] = [i + a, j + b, so + long];
          const key = nameOf(p, q);
          if (next >= (best.get(key) ?? Infinity) - 1e-9 || !this.water(p, q)) continue;
          best.set(key, next);
          add(p, q, next);
        }
      }
    }
    return null;
  }
}
