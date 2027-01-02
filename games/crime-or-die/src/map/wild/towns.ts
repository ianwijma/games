/**
 * Where the towns of a wild land lie, and how big they are. The biggest comes first. A town wants dry land all round it, room to the next one,
 * and best of all a river that runs right through: in on one side and out on the other, and no second one. Its gates come later: `ways.ts`.
 */
import { type Coast, inlandAt } from "../landform/coast";
import { CELLS, cellAt, clip, middleOf, type Net } from "../landform/net";
import type { Rivers } from "../landform/rivers";
import { GRAIN } from "../middle";
import { atan2, clamp, hash, TAU, turn, unit } from "../num";

/** Where a river comes through a town, from the middle of the town. */
export interface Through {
  readonly from: readonly [x: number, y: number];
  readonly to: readonly [x: number, y: number];
  readonly wide: number;
}
export interface Site {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly seed: number;
  readonly river: Through | null;
}

/** How far from the middle the gates lie, as a part of how wide the town is: see `GATE_RULES`. */
export const GATES_AT = 0.45;
/** So far from the middle the ground belongs to the town, as a part of how wide it is. Nothing of the land comes in there but by a gate. */
export const OWN = 0.6;
/** Metres of level ground behind that. */
export const LEVEL = 300;
/** A land less wide than this has no town, and for every so many metres it gets one. */
const [EMPTY, EACH] = [20_000, 20_000];
const MOST = 20;
/** Metres: the biggest town of all, and the smallest. They are made in steps of a hundred. */
const [BIG, SMALL] = [5500, 1500];
/** Half the width of a river that can run through a town, at least and at most. */
const RIVER = [6, 55] as const;
/** So many degrees lie between where it comes in and where it goes out. On both sides there has to be room for a road. */
const ACROSS = 100;
/** Spots tried with a good look for each town. After that it has to be a smaller one, and then there is none. */
const TRIES = 300;

/** Of every cell how far it is to the closest one of these, in cells. */
export function farFrom(isOne: (c: number) => boolean): Float32Array {
  const far = new Float32Array(CELLS * CELLS).fill(CELLS * 2);
  for (let c = 0; c < far.length; c++) if (isOne(c)) far[c] = 0;
  const from = (c: number, i: number, j: number, di: number, dj: number, long: number) => {
    if (i + di < 0 || i + di >= CELLS || j + dj < 0 || j + dj >= CELLS) return;
    const other = (far[c + dj * CELLS + di] as number) + long;
    if (other < (far[c] as number)) far[c] = other;
  };
  // Once down and once back up: then every cell heard of all others.
  for (let c = 0; c < far.length; c++) {
    const [i, j] = [c % CELLS, Math.floor(c / CELLS)];
    from(c, i, j, -1, 0, 1);
    from(c, i, j, 0, -1, 1);
    from(c, i, j, -1, -1, Math.SQRT2);
    from(c, i, j, 1, -1, Math.SQRT2);
  }
  for (let c = far.length - 1; c >= 0; c--) {
    const [i, j] = [c % CELLS, Math.floor(c / CELLS)];
    from(c, i, j, 1, 0, 1);
    from(c, i, j, 0, 1, 1);
    from(c, i, j, 1, 1, Math.SQRT2);
    from(c, i, j, -1, 1, Math.SQRT2);
  }
  return far;
}

/** The river that runs through a town there. Null: none comes close. False: one does, but not as a town wants it. */
function riverIn(
  { net, points, near }: Rivers,
  lineOf: Uint32Array,
  x: number,
  y: number,
  wide: number,
): Through | null | false {
  const at = (k: number, n: number) => points[k * 3 + n] as number;
  const own = wide * OWN + 60;
  const close = new Set<number>();
  for (let j = clip(net, y - own); j <= clip(net, y + own); j++) {
    for (let i = clip(net, x - own); i <= clip(net, x + own); i++) {
      const c = j * CELLS + i;
      for (let n = near.start[c] as number; n < (near.start[c + 1] as number); n++) {
        const k = near.items[n] as number;
        const [ax, ay] = [at(k, 0) - x, at(k, 1) - y];
        const [ex, ey] = [at(k + 1, 0) - at(k, 0), at(k + 1, 1) - at(k, 1)];
        const t = clamp(-(ax * ex + ay * ey) / (ex * ex + ey * ey || 1), 0, 1);
        const [qx, qy] = [ax + ex * t, ay + ey * t];
        if (Math.sqrt(qx * qx + qy * qy) < own + Math.max(at(k, 2), at(k + 1, 2))) close.add(k);
      }
    }
  }
  if (close.size === 0) return null;
  let [first, last, half] = [Infinity, 0, 0];
  for (const k of close) {
    [first, last] = [Math.min(first, k), Math.max(last, k)];
    half = Math.max(half, at(k, 2), at(k + 1, 2));
    if (Math.min(at(k, 2), at(k + 1, 2)) < RIVER[0]) return false;
  }
  // One piece after the other, so it does not come back, and no other river joins it in here.
  if (half > RIVER[1] || last - first + 1 !== close.size || lineOf[first] !== lineOf[last]) {
    return false;
  }
  const ring = wide * GATES_AT;
  const ends: [x: number, y: number][] = [];
  const farOf = (k: number) => {
    const [px, py] = [at(k, 0) - x, at(k, 1) - y];
    return Math.sqrt(px * px + py * py);
  };
  for (let k = first; k <= last; k++) {
    let [a, b] = [0, 1];
    if (farOf(k) < ring === farOf(k + 1) < ring) continue;
    const isIn = farOf(k) < ring;
    const spot = (t: number): [number, number] => [
      at(k, 0) + (at(k + 1, 0) - at(k, 0)) * t - x,
      at(k, 1) + (at(k + 1, 1) - at(k, 1)) * t - y,
    ];
    for (let n = 0; n < 20; n++) {
      const t = (a + b) / 2;
      const [px, py] = spot(t);
      if (Math.sqrt(px * px + py * py) < ring === isIn) a = t;
      else b = t;
    }
    ends.push(spot(a));
  }
  const [to, from] = ends;
  if (ends.length !== 2 || !to || !from) return false;
  if (turn(atan2(to[1], to[0]), atan2(from[1], from[0])) < (ACROSS / 360) * TAU) return false;
  // A river is filed from its mouth up, so the water leaves by the first one.
  return { from, to, wide: half * 2 };
}

/** How wide the towns of a land want to be, in metres. */
function widthsOf(seed: number, { half }: Net): number[] {
  const wide = half * 2;
  if (wide < EMPTY) return [];
  const many = clamp(Math.round(wide / EACH), 2, MOST);
  const most = Math.min(BIG, 2000 + wide * 0.05);
  return Array.from({ length: many }, (_, n) => {
    const part = n === 0 ? 1 : 0.35 + 0.5 * unit(hash(seed, 120, n, 0));
    return Math.max(SMALL, Math.round((most * part) / 100) * 100);
  }).sort((a, b) => b - a);
}

export function sitesOf(
  seed: number,
  coast: Coast,
  rivers: Rivers,
  /** Of every cell how far it is to the sea, in cells. */
  fromSea: Float32Array,
): Site[] {
  const { net } = coast;
  const { points, starts } = rivers;
  const lineOf = new Uint32Array(points.length / 3);
  for (let r = 0; r + 1 < starts.length; r++) {
    lineOf.fill(r, starts[r] as number, starts[r + 1] as number);
  }
  const spots: [score: number, x: number, y: number][] = [];
  const offers = (x: number, y: number, score: number) => {
    spots.push([score, Math.round(x / GRAIN) * GRAIN, Math.round(y / GRAIN) * GRAIN]);
  };
  for (let c = 0; c < CELLS * CELLS; c += 1 + (hash(seed, 121, c, 0) & 7)) {
    if (coast.land[c] === 1) offers(...middleOf(net, c), unit(hash(seed, 122, c, 0)));
  }
  for (let k = 0; k < lineOf.length; k += 1 + (hash(seed, 123, k, 0) & 15)) {
    const half = points[k * 3 + 2] as number;
    if (half < RIVER[0] || half > RIVER[1]) continue;
    const score = 0.7 + unit(hash(seed, 124, k, 0));
    offers(points[k * 3] as number, points[k * 3 + 1] as number, score);
  }
  spots.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
  const sites: Site[] = [];
  const room = Math.max(net.half / 6, 4000);
  for (const [n, most] of widthsOf(seed, net).entries()) {
    let found: Site | null = null;
    for (let wide = most; !found && wide >= SMALL; wide -= 1000) {
      const own = wide * OWN + LEVEL;
      let tries = TRIES;
      for (const [, x, y] of spots) {
        const c = cellAt(net, x, y);
        // The coast can come a cell and a bit closer than the middles of the cells say.
        if (c < 0 || (fromSea[c] as number) * net.cell < own + net.cell * 1.5) continue;
        const isTaken = sites.some((s) => {
          const [dx, dy] = [s.x - x, s.y - y];
          const apart = room + (s.wide + wide) * OWN;
          return dx * dx + dy * dy < apart * apart;
        });
        if (isTaken || inlandAt(coast, x, y) < 0) continue;
        if (tries-- <= 0) break;
        const river = riverIn(rivers, lineOf, x, y, wide);
        if (river === false) continue;
        found = { x, y, wide, seed: hash(seed, 125, n, 0), river };
        break;
      }
    }
    if (found) sites.push(found);
  }
  return sites;
}
