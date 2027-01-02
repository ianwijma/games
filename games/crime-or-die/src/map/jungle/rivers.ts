/**
 * The rivers of the jungle. Water goes up from the sea over the net, always to the lowest cell first. So every cell knows its way down, and no
 * river ends in a hole. Then rain falls on every cell and runs down that way, and where a lot of it comes together there is a river. It
 * gets wider towards the sea, and here and there it has a lake in it.
 */
import { clamp, hash, noise, unit } from "../num";
import { type Coast, inlandAt, shapeAt } from "./coast";
import { CELL, CELLS, cellAt, type Filed, file, middleOf } from "./net";

export interface Rivers {
  /** x, y and half its width at every point of all rivers, each from its mouth up. */
  readonly points: Float64Array;
  /** The first point of every river, and behind the last one how many there are. */
  readonly starts: Uint32Array;
  /** By the number of the point where a piece begins. */
  readonly near: Filed;
}
/** Metres from its bank that it is known how far away a river is. */
export const BESIDE = 24;

/** Half the width of the biggest one at the sea, and of the smallest. And the part of all rain that makes a river. */
const [WIDEST, LEAST, RUNS] = [58, 3.5, 0.003];
/** Points between two cells. */
const CURVE = 5;
/** Metres that a river goes to the side at most, in bends of so many metres. */
const [SWAYS, BEND] = [46, 420];
/** One in so many cells of a river has a lake, of so many metres from its middle to its side. */
const [LAKES, LAKE] = [26, [70, 170] as const];

const AROUND = [1, -1, CELLS, -CELLS, CELLS + 1, CELLS - 1, 1 - CELLS, -CELLS - 1];
/** To which side the land can lean. */
const LEANS = [
  [1, 0],
  [0.7, 0.7],
  [0, 1],
  [-0.7, 0.7],
  [-1, 0],
  [-0.7, -0.7],
  [0, -1],
  [0.7, -0.7],
] as const;

/** The lowest first. */
class Lowest {
  private readonly cells: number[] = [];
  private readonly highs: number[] = [];
  get size() {
    return this.cells.length;
  }
  push(cell: number, high: number) {
    const { cells, highs } = this;
    let k = cells.length;
    while (k > 0) {
      const up = (k - 1) >> 1;
      if ((highs[up] as number) <= high) break;
      cells[k] = cells[up] as number;
      highs[k] = highs[up] as number;
      k = up;
    }
    cells[k] = cell;
    highs[k] = high;
  }
  pop(): number {
    const { cells, highs } = this;
    const first = cells[0] as number;
    const [cell, high] = [cells.pop() as number, highs.pop() as number];
    const many = cells.length;
    let k = 0;
    while (many > 0) {
      let c = k * 2 + 1;
      if (c >= many) break;
      if (c + 1 < many && (highs[c + 1] as number) < (highs[c] as number)) c++;
      if ((highs[c] as number) >= high) break;
      cells[k] = cells[c] as number;
      highs[k] = highs[c] as number;
      k = c;
    }
    if (many > 0) [cells[k], highs[k]] = [cell, high];
    return first;
  }
}

/** Where all water goes: of every cell the one below it, how many cells' rain comes through it, and how many cells of land there are. */
interface Drained {
  readonly down: Int32Array;
  readonly rain: Float64Array;
  readonly count: number;
}
function* drain(seed: number, { land }: Coast): Generator<void, Drained> {
  const all = CELLS * CELLS;
  const highs = new Float64Array(all);
  // All of it leans a bit to one side. So the biggest river comes from far, and the land is not a cone with rivers as spokes.
  const [lx, ly] = LEANS[Math.floor(unit(hash(seed, 80, 0, 0)) * LEANS.length)] as [number, number];
  for (let c = 0; c < all; c++) {
    if (c % (CELLS * 4) === 0) yield;
    if (land[c] !== 1) continue;
    const [x, y] = middleOf(c);
    const hills = noise(seed, 81, x, y, 2300) * 11 + noise(seed, 82, x, y, 700) * 5;
    // A little dice, so a flat piece has a way down too.
    highs[c] =
      shapeAt(seed, x, y) * 46 +
      hills +
      (lx * x + ly * y) * 0.0032 +
      unit(hash(seed, 83, c, 0)) * 0.7;
  }
  const down = new Int32Array(all).fill(-1);
  const isSeen = new Uint8Array(all);
  const heap = new Lowest();
  const isEdge = (c: number) =>
    c % CELLS === 0 || c % CELLS === CELLS - 1 || c < CELLS || c >= all - CELLS;
  for (let c = 0; c < all; c++) {
    if (land[c] === 1) continue;
    isSeen[c] = 1;
    if (!isEdge(c) && AROUND.some((d) => land[c + d] === 1)) heap.push(c, -1000);
  }
  const order: number[] = [];
  const level = highs.slice();
  for (let n = 0; heap.size > 0; n++) {
    if (n % 2000 === 0) yield;
    const c = heap.pop();
    if (land[c] === 1) order.push(c);
    for (const d of AROUND) {
      const to = c + d;
      if (isSeen[to] === 1) continue;
      isSeen[to] = 1;
      down[to] = c;
      level[to] = Math.max(
        level[to] as number,
        (land[c] === 1 ? (level[c] as number) : -1000) + 0.001,
      );
      heap.push(to, level[to] as number);
    }
  }
  const rain = new Float64Array(all);
  // What comes from above is added first.
  for (let n = order.length - 1; n >= 0; n--) {
    const c = order[n] as number;
    rain[c] = (rain[c] as number) + 1;
    const to = down[c] as number;
    if (land[to] === 1) rain[to] = (rain[to] as number) + (rain[c] as number);
  }
  return { down, rain, count: order.length };
}

/** Rivers as rows of cells, each from its mouth up. One that runs into another begins in that one. The biggest comes first. */
function rowsOf({ down, rain, count }: Drained): number[][] {
  const wet: number[] = [];
  for (let c = 0; c < rain.length; c++) if ((rain[c] as number) >= count * RUNS) wet.push(c);
  wet.sort((a, b) => (rain[b] as number) - (rain[a] as number) || a - b);
  const isDone = new Set<number>();
  const rows: number[][] = [];
  for (const mouth of wet) {
    if (isDone.has(mouth)) continue;
    const row = [down[mouth] as number];
    for (let c: number | null = mouth; c !== null; ) {
      isDone.add(c);
      row.push(c);
      let best: number | null = null;
      for (const d of AROUND) {
        const from: number = c + d;
        if (down[from] !== c || isDone.has(from) || (rain[from] as number) < count * RUNS) continue;
        if (best === null || (rain[from] as number) > (rain[best] as number)) best = from;
      }
      c = best;
    }
    rows.push(row);
  }
  return rows;
}

/** In bites: see `bites` in `map/land.ts`. */
export function* riversOf(seed: number, coast: Coast): Generator<void, Rivers> {
  const drained = yield* drain(seed, coast);
  yield;
  const { rain } = drained;
  const most = rain.reduce((a, b) => Math.max(a, b), 1);
  /** Where a river goes through a cell. All of them that come there agree about it. */
  const placeOf = (c: number): [number, number] => {
    const [x, y] = middleOf(c);
    const die = (k: number) => unit(hash(seed, 84, c, k)) - 0.5;
    return [x + die(0) * CELL * 0.6, y + die(1) * CELL * 0.6];
  };
  const halfOf = (c: number) => Math.max(LEAST, WIDEST * Math.sqrt((rain[c] as number) / most));
  const points: number[] = [];
  const starts = [0];
  for (const row of rowsOf(drained)) {
    yield;
    const nodes = row.map(placeOf);
    const own: [number, number, number][] = [];
    for (let k = 0; k + 1 < row.length; k++) {
      // A smooth line through all of them.
      const [p, a, b, q] = [-1, 0, 1, 2].map(
        (n) => nodes[clamp(k + n, 0, nodes.length - 1)] as [number, number],
      ) as [[number, number], [number, number], [number, number], [number, number]];
      // It begins as something you can jump over.
      const wideOf = (n: number) =>
        n === row.length - 1 ? LEAST * 0.5 : halfOf(row[Math.max(1, n)] as number);
      const [wa, wb] = [wideOf(k), wideOf(k + 1)];
      const last = k + 2 === row.length;
      for (let n = 0; n < CURVE + (last ? 1 : 0); n++) {
        const t = n / CURVE;
        const on = (d: 0 | 1) =>
          0.5 *
          (2 * a[d] +
            (b[d] - p[d]) * t +
            (2 * p[d] - 5 * a[d] + 4 * b[d] - q[d]) * t * t +
            (3 * a[d] - p[d] - 3 * b[d] + q[d]) * t * t * t);
        const [x, y] = [on(0), on(1)];
        // By its place alone, so a river that runs into this one still meets it.
        const [sx, sy] = [noise(seed, 85, x, y, BEND), noise(seed, 86, x, y, BEND)];
        own.push([x + sx * SWAYS, y + sy * SWAYS, wa + (wb - wa) * t]);
      }
    }
    lakes(seed, row, own);
    const [mouth, first] = [row[0] as number, own[0]];
    if (first && coast.land[mouth] !== 1 && inlandAt(coast, first[0], first[1]) >= 0) {
      // Its bends took the mouth onto the land. The middle of that cell is at sea, so it goes on to there.
      own.unshift([...middleOf(mouth), first[2]]);
    }
    for (const point of own) points.push(...point);
    starts.push(points.length / 3);
  }
  yield;
  const made = Float64Array.from(points);
  const isLast = new Set(starts.map((s) => s - 1));
  const near = file(made.length / 3, (k) => {
    if (isLast.has(k)) return null;
    const at = (n: number) => made[k * 3 + n] as number;
    const more = Math.max(at(2), at(5)) + BESIDE;
    return [
      ...[Math.min(at(0), at(3)) - more, Math.min(at(1), at(4)) - more],
      ...[Math.max(at(0), at(3)) + more, Math.max(at(1), at(4)) + more],
    ] as unknown as [number, number, number, number];
  });
  return { points: made, starts: Uint32Array.from(starts), near };
}

/** Here and there a river gets wide and narrow again: a lake. Not where it runs into the sea or into another one. */
function lakes(seed: number, row: readonly number[], own: [number, number, number][]) {
  row.forEach((c, k) => {
    if (k < 5 || k > row.length - 3 || Math.floor(unit(hash(seed, 87, c, 0)) * LAKES) !== 0) return;
    const [least, most] = LAKE;
    const wide = least + (most - least) * unit(hash(seed, 87, c, 1));
    const long = wide * (1.2 + unit(hash(seed, 87, c, 2)));
    const middle = k * CURVE;
    // A bend can bring the mouth closer than those five cells.
    const [at, end] = [own[middle], own[0]];
    if (!at || !end) return;
    const [mx, my] = [at[0] - end[0], at[1] - end[1]];
    if (mx * mx + my * my < 4 * long * long) return;
    for (const way of [-1, 1]) {
      let gone = 0;
      for (let n = way < 0 ? middle - 1 : middle; own[n] && gone < long; n += way) {
        const [point, last] = [own[n], own[n - way]] as [
          [number, number, number],
          [number, number, number],
        ];
        if (n !== middle) {
          const [dx, dy] = [point[0] - last[0], point[1] - last[1]];
          gone += Math.sqrt(dx * dx + dy * dy);
        }
        const part = Math.min(1, gone / long);
        // Its side goes in and out.
        const rough = 1 + noise(seed, 88, point[0], point[1], 60) * 0.22;
        point[2] = Math.max(point[2], wide * Math.sqrt(1 - part * part) * rough);
      }
    }
  });
}

/** Metres to the bank of the closest river: below zero is in it. Without an end where that is further than `BESIDE`. */
export function offRiver({ points, near }: Rivers, x: number, y: number): number {
  const c = cellAt(x, y);
  if (c < 0) return Infinity;
  let least = BESIDE;
  const end = near.start[c + 1] as number;
  for (let n = near.start[c] as number; n < end; n++) {
    const k = (near.items[n] as number) * 3;
    const [ax, ay] = [points[k] as number, points[k + 1] as number];
    const [ex, ey] = [(points[k + 3] as number) - ax, (points[k + 4] as number) - ay];
    const [qx, qy] = [x - ax, y - ay];
    const t = Math.min(1, Math.max(0, (qx * ex + qy * ey) / (ex * ex + ey * ey || 1)));
    const [ox, oy] = [qx - ex * t, qy - ey * t];
    const half = (points[k + 2] as number) * (1 - t) + (points[k + 5] as number) * t;
    const off = Math.sqrt(ox * ox + oy * oy) - half;
    if (off < least) least = off;
  }
  return least < BESIDE ? least : Infinity;
}
