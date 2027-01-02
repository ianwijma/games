/**
 * The coast of a land. First its shape, as a number at every spot: above zero is land. Then the water line, as closed lines round
 * all land. **From there on only the line counts,** for who walks, who sails and who draws: so they never disagree about where the sea is.
 */
import { cos, hash, noise, sin, TAU, unit } from "../num";
import { CELLS, cellAt, type Filed, file, middleOf, type Net, soft } from "./net";

/** Metres from the coast that it is known how far away it is. Further than that somebody is just on land, or at sea. */
export const KNOWN = 130;
/** So many metres out it is shallow. */
export const SHALLOW = 90;

export interface Coast {
  readonly net: Net;
  /** x and y of every point of all lines. */
  readonly points: Float64Array;
  /** Of every point the number of the next one on its line. */
  readonly next: Uint32Array;
  readonly near: Filed;
  /** Of every cell of the net whether its middle is land. */
  readonly land: Uint8Array;
}

/** From so many metres out of the middle the land is pressed down, and at the second one there is only sea. For a net of 16.8 km. */
const [PRESSED, GONE] = [6600, 8150];
/** Above 0 is land. It is high in the middle, longer one way than the other, and goes in and out with bays of every size. */
export function shapeAt(seed: number, { scale }: Net, px: number, py: number): number {
  const [x, y] = [px / scale, py / scale];
  const turn = unit(hash(seed, 59, 0, 0)) * TAU;
  const [c, s] = [cos(turn), sin(turn)];
  const [along, across] = [x * c + y * s, (y * c - x * s) * 1.22];
  const part = (along * along + across * across) / (7300 * 7300);
  let sum = 0.5 * (1 - part);
  let [size, cell] = [0.42, 4300];
  for (let k = 0; k < 5; k++) {
    sum += soft(seed, 60 + k, x, y, cell) * size;
    size *= 0.56;
    cell *= 0.46;
  }
  const down = Math.max(0, (Math.sqrt(x * x + y * y) - PRESSED) / (GONE - PRESSED));
  return sum - down * down * 2;
}

/** Lines shorter than this many cells are left out: a rock or a pool. */
const LEAST = 4;
/** How far a piece of the line may go to the side in its middle, as a part of its length. */
const BENDS = 0.16;
/** How often every piece is cut in two: until it is some 20 to 30 metres long, however wide the cells are. */
function cutsOf({ scale }: Net): number {
  let cuts = 2;
  for (let s = scale; s > 1.5; s /= 2) cuts++;
  return cuts;
}

/** Every closed line round land, with the land always on the same side. */
function linesOf(seed: number, net: Net): [number, number][][] {
  const { cell, half } = net;
  const wide = CELLS + 1;
  const up = new Float64Array(wide * wide);
  for (let k = 0; k < up.length; k++) {
    const [i, j] = [k % wide, Math.floor(k / wide)];
    up[k] = shapeAt(seed, net, i * cell - half, j * cell - half);
  }
  /** From where the line enters a cell to where it leaves it. A spot is a side of a cell: the one to the east or to the south of a corner. */
  const on = new Map<number, number>();
  const spotOf = (a: number, b: number) => Math.min(a, b) * 2 + (Math.abs(a - b) === 1 ? 0 : 1);
  for (let j = 0; j < CELLS; j++) {
    for (let i = 0; i < CELLS; i++) {
      const a = j * wide + i;
      const round = [a, a + 1, a + 1 + wide, a + wide];
      const isUp = round.map((k) => (up[k] as number) > 0);
      for (let n = 0; n < 4; n++) {
        if (!isUp[n] || isUp[(n + 1) % 4]) continue;
        // Here it goes out of the land. It comes back in at the first side after this one that does.
        for (let m = n + 1; m < n + 4; m++) {
          if (isUp[m % 4] || !isUp[(m + 1) % 4]) continue;
          const from = spotOf(round[n] as number, round[(n + 1) % 4] as number);
          on.set(from, spotOf(round[m % 4] as number, round[(m + 1) % 4] as number));
          break;
        }
      }
    }
  }
  const placeOf = (spot: number): [number, number] => {
    const a = Math.floor(spot / 2);
    const b = spot % 2 === 0 ? a + 1 : a + wide;
    const [p, q] = [up[a] as number, up[b] as number];
    const t = p / (p - q);
    const [x, y] = [(a % wide) * cell - half, Math.floor(a / wide) * cell - half];
    return spot % 2 === 0 ? [x + t * cell, y] : [x, y + t * cell];
  };
  const out: [number, number][][] = [];
  const isDone = new Set<number>();
  for (const first of on.keys()) {
    if (isDone.has(first)) continue;
    const line: [number, number][] = [];
    for (let at: number | undefined = first; at !== undefined && !isDone.has(at); at = on.get(at)) {
      isDone.add(at);
      line.push(placeOf(at));
    }
    out.push(line);
  }
  return out;
}

const apart = ([ax, ay]: readonly [number, number], [bx, by]: readonly [number, number]) =>
  Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
/** Cuts every piece in two and moves the new point to the side. So a coast has points and bays from close by too. */
function rougher(seed: number, line: [number, number][], turn: number): [number, number][] {
  return line.flatMap((a, k): [number, number][] => {
    const b = line[(k + 1) % line.length] as [number, number];
    const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // By its place and not by its number: then a coast elsewhere changes nothing here.
    const off = noise(seed, 66 + turn, mx, my, 23) * BENDS;
    return [a, [mx - (b[1] - a[1]) * off, my + (b[0] - a[0]) * off]];
  });
}

/** The coast, and the same as lines for who has to know those: see `shores` in `map/land.ts`. */
export function coastOf(seed: number, net: Net): { coast: Coast; shores: Float64Array[] } {
  const longOf = (line: [number, number][]) =>
    line.reduce((n, p, k) => n + apart(p, line[(k + 1) % line.length] ?? p), 0);
  const cuts = cutsOf(net);
  const lines = linesOf(seed, net)
    .filter((line) => longOf(line) > LEAST * net.cell)
    .map((line) => {
      let own = line;
      for (let turn = 0; turn < cuts; turn++) own = rougher(seed, own, turn);
      return own;
    });
  const shores = lines.map((line) => Float64Array.from(line.flat()));
  const points = Float64Array.from(lines.flat(2));
  const next = new Uint32Array(points.length / 2);
  let first = 0;
  for (const line of lines) {
    for (let k = 0; k < line.length; k++) next[first + k] = first + ((k + 1) % line.length);
    first += line.length;
  }
  const near = file(net, next.length, (k) => {
    const to = next[k] as number;
    const at = (n: number) => points[n] as number;
    const [ax, ay, bx, by] = [at(k * 2), at(k * 2 + 1), at(to * 2), at(to * 2 + 1)];
    return [
      ...[Math.min(ax, bx) - KNOWN, Math.min(ay, by) - KNOWN],
      ...[Math.max(ax, bx) + KNOWN, Math.max(ay, by) + KNOWN],
    ] as unknown as [number, number, number, number];
  });
  // Cell after cell to the east: land and sea only change places at a line.
  const land = new Uint8Array(CELLS * CELLS);
  const coast = { net, points, next, near, land };
  for (let j = 0; j < CELLS; j++) {
    // The net begins at sea: see GONE.
    let isLand = false;
    for (let i = 1; i < CELLS; i++) {
      const c = j * CELLS + i;
      const [x, y] = middleOf(net, c);
      const half = net.cell / 2;
      if (crosses(coast, c - 1, x - net.cell, y, x - half, y)) isLand = !isLand;
      if (crosses(coast, c, x - half, y, x, y)) isLand = !isLand;
      land[c] = isLand ? 1 : 0;
    }
  }
  return { coast, shores };
}

/** Whether somebody who goes straight from one spot to the other, both in this cell, comes over the water line an odd number of times. */
function crosses(
  { points, next, near }: Coast,
  c: number,
  px: number,
  py: number,
  qx: number,
  qy: number,
): boolean {
  let isOdd = false;
  const [dx, dy] = [qx - px, qy - py];
  const end = near.start[c + 1] as number;
  for (let n = near.start[c] as number; n < end; n++) {
    const k = near.items[n] as number;
    const to = next[k] as number;
    const [ax, ay] = [points[k * 2] as number, points[k * 2 + 1] as number];
    const [bx, by] = [points[to * 2] as number, points[to * 2 + 1] as number];
    // Which side of the way each end of the piece is on. A point that is right on it counts for one side, so it never counts twice.
    const isA = dx * (ay - py) - dy * (ax - px) > 0;
    const isB = dx * (by - py) - dy * (bx - px) > 0;
    if (isA === isB) continue;
    const [ex, ey] = [bx - ax, by - ay];
    if (ex * (py - ay) - ey * (px - ax) > 0 !== ex * (qy - ay) - ey * (qx - ax) > 0) isOdd = !isOdd;
  }
  return isOdd;
}

/** Metres to the water line: above zero on land, below it at sea. Without an end where that is further than `KNOWN`. */
export function inlandAt(coast: Coast, x: number, y: number): number {
  const c = cellAt(coast.net, x, y);
  if (c < 0) return -Infinity;
  const { points, next, near, land } = coast;
  const [from, end] = [near.start[c] as number, near.start[c + 1] as number];
  if (from === end) return land[c] === 1 ? Infinity : -Infinity;
  let least = Infinity;
  for (let n = from; n < end; n++) {
    const k = near.items[n] as number;
    const to = next[k] as number;
    const [ax, ay] = [points[k * 2] as number, points[k * 2 + 1] as number];
    const [ex, ey] = [(points[to * 2] as number) - ax, (points[to * 2 + 1] as number) - ay];
    const [qx, qy] = [x - ax, y - ay];
    const t = Math.min(1, Math.max(0, (qx * ex + qy * ey) / (ex * ex + ey * ey || 1)));
    const [ox, oy] = [qx - ex * t, qy - ey * t];
    const far = ox * ox + oy * oy;
    if (far < least) least = far;
  }
  const [mx, my] = middleOf(coast.net, c);
  const isLand = (land[c] === 1) !== crosses(coast, c, mx, my, x, y);
  const far = Math.sqrt(least);
  return isLand ? (far < KNOWN ? far : Infinity) : far < KNOWN ? -far : -Infinity;
}
