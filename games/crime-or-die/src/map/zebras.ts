/**
 * Where the zebras at the corners lie. Each side of a road paints its own half, counted from its own corner.
 * Where a road meets another one at a slant those corners do not lie opposite each other, so both halves
 * move to the corner that is furthest from the crossing. Then they always meet in the middle.
 */
import { polyAt } from "./poly";
import type { Ground, Widths } from "./types";

/** One side of a block, with the half of the road that lies along it. */
export interface Kerb {
  block: number;
  /** Which side of the block. */
  side: number;
  road: number;
  half: number;
  ax: number;
  ay: number;
  ux: number;
  uy: number;
  len: number;
  /** 1 when the road ends in a corner there. */
  start: number;
  end: number;
  /** Metres of the same road before this side, so the dashes run on through a bend. */
  before: number;
}

export function kerbsOf(blocks: Ground["blocks"], widths: Widths): Kerb[] {
  const out: Kerb[] = [];
  for (let block = 0; block < blocks.kind.length; block++) {
    const p = polyAt(blocks, block);
    const n = p.x.length;
    const dir = (i: number): [number, number, number] => {
      const j = (i + 1) % n;
      const dx = (p.x[j] as number) - (p.x[i] as number);
      const dy = (p.y[j] as number) - (p.y[i] as number);
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      return [dx / len, dy / len, len];
    };
    let before = 0;
    for (let side = 0; side < n; side++) {
      const road = p.tag[side] as number;
      const [ux, uy, len] = dir(side);
      const [px, py] = dir((side - 1 + n) % n);
      const [qx, qy] = dir((side + 1) % n);
      const start = px * ux + py * uy < 0.85 ? 1 : 0;
      const end = qx * ux + qy * uy < 0.85 ? 1 : 0;
      if (start === 1) before = 0;
      const [ax, ay] = [p.x[side] as number, p.y[side] as number];
      const half = (widths[road] ?? 0) / 2;
      if (half > 0) {
        out.push({ block, side, road, half, ax, ay, ux, uy, len, start, end, before });
      }
      before += len;
    }
  }
  return out;
}

/** Two sides of one road that look at each other, both the numbers of kerbs. */
export type Pair = readonly [k: number, q: number, from: number, to: number];
/**
 * Which kerbs lie across the road from each other. `from` and `to` say where the other one ends and begins,
 * in metres along the first.
 */
export function pairsOf(kerbs: readonly Kerb[]): Pair[] {
  const CELL = 60;
  const cells = new Map<number, number[]>();
  const mid = (k: Kerb, t: number): [number, number] => [
    k.ax + k.ux * t + k.uy * k.half,
    k.ay + k.uy * t - k.ux * k.half,
  ];
  const out: Pair[] = [];
  kerbs.forEach((k, i) => {
    const keys = new Set<number>();
    const steps = Math.ceil(k.len / (CELL / 2));
    for (let s = 0; s <= steps; s++) {
      const [x, y] = mid(k, (k.len * s) / steps);
      for (const dx of [-3, 3]) {
        for (const dy of [-3, 3]) {
          keys.add(Math.floor((x + dx) / CELL) * 1e6 + Math.floor((y + dy) / CELL));
        }
      }
    }
    const others = new Set<number>();
    for (const key of keys) {
      const list = cells.get(key);
      for (const o of list ?? []) others.add(o);
      if (list) list.push(i);
      else cells.set(key, [i]);
    }
    for (const o of others) {
      const q = kerbs[o] as Kerb;
      if (q.road !== k.road || q.ux * k.ux + q.uy * k.uy > -0.9) continue;
      const along = (t: number) => {
        const [x, y] = mid(q, t);
        const [dx, dy] = [x - k.ax, y - k.ay];
        return [dx * k.ux + dy * k.uy, dx * k.uy - dy * k.ux - k.half] as const;
      };
      const [from, offA] = along(q.len);
      const [to, offB] = along(0);
      if (Math.min(Math.abs(offA), Math.abs(offB)) > 3 || Math.abs(offA + offB) > 8) continue;
      out.push([i, o, from, to]);
    }
  });
  return out;
}

/** Further apart than this two corners do not belong to the same crossing. */
const SAME = 14;
/** Metres that the zebra at the start and at the end of every kerb moves away from its corner. */
export function shiftsOf(kerbs: readonly Kerb[], pairs: readonly Pair[]): [number, number][] {
  const out = kerbs.map((): [number, number] => [0, 0]);
  // One corner can have two others across the road. A few rounds and they all agree.
  for (let round = 0; round < 4; round++) {
    for (const [i, o, from, to] of pairs) {
      const [k, q] = [kerbs[i] as Kerb, kerbs[o] as Kerb];
      const [a, b] = [out[i] as [number, number], out[o] as [number, number]];
      // They run opposite ways, so the end of one lies at the start of the other.
      if (k.start && q.end && Math.abs(from) < SAME) {
        a[0] = Math.max(a[0], from + b[1]);
        b[1] = Math.max(b[1], a[0] - from);
      }
      if (k.end && q.start && Math.abs(to - k.len) < SAME) {
        a[1] = Math.max(a[1], k.len - to + b[0]);
        b[0] = Math.max(b[0], a[1] - k.len + to);
      }
    }
  }
  return out;
}

/** The other half of a zebra on a side that runs on past the corner across the road, as at a T. */
export interface Zone {
  /** Metres along the kerb where that corner lies. */
  at: number;
  /** 1: the zebra lies after it, -1: before it. */
  way: 1 | -1;
}
/** Metres from a corner in which there is a zebra and no middle line, and the shortest side with one. */
export const [ZONE, LEAST] = [6, 30];
export function zonesOf(kerbs: readonly Kerb[], pairs: readonly Pair[]): Zone[][] {
  const out = kerbs.map((): Zone[] => []);
  for (const [i, o, from, to] of pairs) {
    const [k, q] = [kerbs[i] as Kerb, kerbs[o] as Kerb];
    const add = (n: number, at: number, way: 1 | -1) => {
      const own = kerbs[n] as Kerb;
      const [a, b] = way > 0 ? [at, at + ZONE] : [at - ZONE, at];
      if (a > 0 && b < own.len) (out[n] as Zone[]).push({ at, way });
    };
    if (k.len > LEAST) {
      if (k.start && from <= -SAME) add(o, to, -1);
      if (k.end && to - k.len >= SAME) add(o, to - k.len, 1);
    }
    if (q.len > LEAST) {
      if (q.end && from >= SAME) add(i, from, 1);
      if (q.start && k.len - to >= SAME) add(i, to, -1);
    }
  }
  return out;
}

const known = new WeakMap<object, Map<number, [number, number]>>();
/** Who worked them out for a whole island keeps them for `zebraShift`: it takes long enough to feel. */
export function rememberShifts(
  blocks: Ground["blocks"],
  kerbs: readonly Kerb[],
  shifts: readonly [number, number][],
): Map<number, [number, number]> {
  const all = new Map(
    kerbs.map((k, i) => [k.block * 256 + k.side, shifts[i] as [number, number]] as const),
  );
  known.set(blocks, all);
  return all;
}
/** The same for one side of a block, for who walks over it. */
export function zebraShift(
  blocks: Ground["blocks"],
  widths: Widths,
  block: number,
  side: number,
): readonly [number, number] {
  let all = known.get(blocks);
  if (!all) {
    const kerbs = kerbsOf(blocks, widths);
    all = rememberShifts(blocks, kerbs, shiftsOf(kerbs, pairsOf(kerbs)));
  }
  return all.get(block * 256 + side) ?? [0, 0];
}
