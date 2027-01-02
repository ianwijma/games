/**
 * The main roads as points and the pieces of road between them. The edges of the big blocks are the
 * middle lines of these roads, so the network comes straight from them. Transit finds its way over
 * it, the score measures it, and later the game can use it to show the way.
 */
import type { Warp } from "./plan";
import type { Poly } from "./poly";
import { type Crossing, type Network, ROAD } from "./types";

/** Longer pieces get points in between, so they follow the bends of the map. */
const STEP = 45;
/** Points closer than this are the same one. */
const SAME = 1.5;

/** Points on a grid, to find the ones near a spot. */
class Points {
  readonly x: number[] = [];
  readonly y: number[] = [];
  private readonly cells = new Map<number, number[]>();
  constructor(private readonly size: number) {}
  private key(i: number, j: number) {
    return i * 1_000_003 + j;
  }
  near(x: number, y: number, r: number): number[] {
    const out: number[] = [];
    const s = this.size;
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++) {
      for (let j = Math.floor((y - r) / s); j <= Math.floor((y + r) / s); j++) {
        for (const k of this.cells.get(this.key(i, j)) ?? []) out.push(k);
      }
    }
    return out;
  }
  /** The number of the point here, a new one if there is none. */
  at(x: number, y: number): number {
    for (const k of this.near(x, y, SAME)) {
      const [dx, dy] = [(this.x[k] as number) - x, (this.y[k] as number) - y];
      if (dx * dx + dy * dy < SAME * SAME) return k;
    }
    const k = this.x.length;
    this.x.push(x);
    this.y.push(y);
    const key = this.key(Math.floor(x / this.size), Math.floor(y / this.size));
    const list = this.cells.get(key);
    if (list) list.push(k);
    else this.cells.set(key, [k]);
    return k;
  }
}

/** `small`: with the small streets in it. A bridge then looks for a road of its own class. */
export function makeNetwork(
  cells: Poly[],
  crossings: Crossing[],
  warp: Warp,
  small = false,
  /** Try-out of task 12: leave out the corners where no road comes, at the edge of a town without a road all round. */
  lean = false,
): Network {
  const points = new Points(60);
  const corners = cells.map((p) => p.x.map((x, i) => points.at(x, p.y[i] as number)));
  const known = new Set<number>();
  const edges: number[] = [];
  const join = (a: number, b: number, road: number) => {
    if (a === b) return;
    const key = Math.min(a, b) * 1e7 + Math.max(a, b);
    if (known.has(key)) return;
    known.add(key);
    edges.push(a, b, road);
  };
  const fixed = points.x.length;
  cells.forEach((p, c) => {
    const n = p.x.length;
    for (let i = 0; i < n; i++) {
      const road = p.tag[i] as number;
      if (road === ROAD.none) continue;
      const j = (i + 1) % n;
      const [ax, ay] = [p.x[i] as number, p.y[i] as number];
      const [ex, ey] = [(p.x[j] as number) - ax, (p.y[j] as number) - ay];
      const len = Math.sqrt(ex * ex + ey * ey);
      if (len < SAME) continue;
      // Corners of the blocks on the other side can lie halfway this edge.
      const on: { t: number; k: number }[] = [
        { t: 0, k: corners[c]?.[i] as number },
        { t: len, k: corners[c]?.[j] as number },
      ];
      for (const k of new Set(points.near(ax + ex / 2, ay + ey / 2, len / 2 + 2))) {
        if (k >= fixed) continue;
        const [dx, dy] = [(points.x[k] as number) - ax, (points.y[k] as number) - ay];
        const t = (dx * ex + dy * ey) / len;
        if (t < SAME || t > len - SAME || Math.abs(dy * ex - dx * ey) / len > SAME) continue;
        on.push({ t, k });
      }
      on.sort((a, b) => a.t - b.t);
      for (let m = 0; m + 1 < on.length; m++) {
        const [a, b] = [on[m], on[m + 1]] as [(typeof on)[0], (typeof on)[0]];
        const steps = Math.max(1, Math.round((b.t - a.t) / STEP));
        let last = a.k;
        for (let s = 1; s < steps; s++) {
          const t = (a.t + ((b.t - a.t) * s) / steps) / len;
          const next = points.at(ax + ex * t, ay + ey * t);
          join(last, next, road);
          last = next;
        }
        join(last, b.k, road);
      }
    }
  });
  const nodes = new Float32Array(points.x.length * 2);
  points.x.forEach((x, k) => {
    [nodes[k * 2], nodes[k * 2 + 1]] = warp(x, points.y[k] as number);
  });
  // Bridges over the river and the storm channel join the roads on both banks.
  const main = new Set<number>();
  if (small && crossings.length > 0) {
    for (let e = 0; e < edges.length; e += 3) {
      if (edges[e + 2] === ROAD.street) continue;
      main.add(edges[e] as number).add(edges[e + 1] as number);
    }
  }
  const only = small ? main : undefined;
  for (const c of crossings) {
    const [a, b] = [closest(nodes, c.ax, c.ay, 90, only), closest(nodes, c.bx, c.by, 90, only)];
    if (a >= 0 && b >= 0) join(a, b, c.road);
  }
  if (lean) return onlyRoads(nodes, edges);
  return { nodes, edges: Uint32Array.from(edges) };
}

/** The same network, without points that no road comes by. */
function onlyRoads(nodes: Float32Array, edges: number[]): Network {
  const now = new Map<number, number>();
  const kept: number[] = [];
  const own = edges.map((v, i) => {
    if (i % 3 === 2) return v;
    let k = now.get(v);
    if (k === undefined) {
      k = now.size;
      now.set(v, k);
      kept.push(nodes[v * 2] as number, nodes[v * 2 + 1] as number);
    }
    return k;
  });
  return { nodes: Float32Array.from(kept), edges: Uint32Array.from(own) };
}

/** The point closest to a spot, or -1 when none lies within `most` metres. `only`: one of these. */
export function closest(
  nodes: Float32Array,
  x: number,
  y: number,
  most = Infinity,
  only?: Set<number>,
): number {
  let best = -1;
  let least = most * most;
  for (let k = 0; k * 2 < nodes.length; k++) {
    if (only && !only.has(k)) continue;
    const [dx, dy] = [(nodes[k * 2] as number) - x, (nodes[k * 2 + 1] as number) - y];
    const d = dx * dx + dy * dy;
    if (d < least) [least, best] = [d, k];
  }
  return best;
}

/** The network with its pieces per point, to walk over it. */
export class Ways {
  readonly count: number;
  /** Per piece: how long it is. */
  readonly long: Float32Array;
  private readonly first: Uint32Array;
  private readonly list: Uint32Array;
  constructor(readonly net: Network) {
    const { nodes, edges } = net;
    this.count = nodes.length / 2;
    const pieces = edges.length / 3;
    this.long = new Float32Array(pieces);
    // How many pieces each point has, then where the list of each begins.
    const first = new Uint32Array(this.count + 1);
    const add = (list: Uint32Array, k: number, much: number) => {
      list[k] = (list[k] as number) + much;
    };
    for (let e = 0; e < pieces; e++) {
      const [a, b] = [edges[e * 3] as number, edges[e * 3 + 1] as number];
      const [dx, dy] = [this.x(b) - this.x(a), this.y(b) - this.y(a)];
      this.long[e] = Math.sqrt(dx * dx + dy * dy);
      add(first, a + 1, 1);
      add(first, b + 1, 1);
    }
    for (let k = 0; k < this.count; k++) add(first, k + 1, first[k] as number);
    this.first = first;
    const at = first.slice();
    this.list = new Uint32Array(pieces * 2);
    for (let e = 0; e < pieces; e++) {
      for (const k of [edges[e * 3] as number, edges[e * 3 + 1] as number]) {
        this.list[at[k] as number] = e;
        add(at, k, 1);
      }
    }
  }
  x(k: number): number {
    return this.net.nodes[k * 2] as number;
  }
  y(k: number): number {
    return this.net.nodes[k * 2 + 1] as number;
  }
  road(e: number): number {
    return this.net.edges[e * 3 + 2] as number;
  }
  /** How many pieces meet here. More than two is a junction. */
  degree(k: number): number {
    return (this.first[k + 1] as number) - (this.first[k] as number);
  }
  /** The pieces that meet here. */
  of(k: number): Uint32Array {
    return this.list.subarray(this.first[k], this.first[k + 1]);
  }
  /** The other end of a piece. */
  other(e: number, k: number): number {
    const a = this.net.edges[e * 3] as number;
    return a === k ? (this.net.edges[e * 3 + 1] as number) : a;
  }
  /** The piece between two points next to each other, or -1. */
  between(a: number, b: number): number {
    for (const e of this.of(a)) if (this.other(e, a) === b) return e;
    return -1;
  }

  /**
   * The cost to get everywhere from one point, and the piece you arrive by. `cost` weighs a piece;
   * `Infinity` closes it.
   */
  from(
    start: number,
    cost: (e: number) => number,
    until = -1,
  ): { far: Float64Array; by: Int32Array } {
    const far = new Float64Array(this.count).fill(Infinity);
    const by = new Int32Array(this.count).fill(-1);
    far[start] = 0;
    // A heap: the cheapest one is always first.
    const heap: number[] = [start];
    const price: number[] = [0];
    const swap = (i: number, j: number) => {
      [heap[i], heap[j]] = [heap[j] as number, heap[i] as number];
      [price[i], price[j]] = [price[j] as number, price[i] as number];
    };
    while (heap.length > 0) {
      const [k, d] = [heap[0] as number, price[0] as number];
      const [lastK, lastD] = [heap.pop() as number, price.pop() as number];
      if (heap.length > 0) {
        heap[0] = lastK;
        price[0] = lastD;
        for (let i = 0; ; ) {
          const [l, r] = [i * 2 + 1, i * 2 + 2];
          let m = i;
          if (l < heap.length && (price[l] as number) < (price[m] as number)) m = l;
          if (r < heap.length && (price[r] as number) < (price[m] as number)) m = r;
          if (m === i) break;
          swap(i, m);
          i = m;
        }
      }
      if (d > (far[k] as number)) continue;
      if (k === until) break;
      for (const e of this.of(k)) {
        const next = d + (this.long[e] as number) * cost(e);
        const o = this.other(e, k);
        if (!(next < (far[o] as number))) continue;
        far[o] = next;
        by[o] = e;
        heap.push(o);
        price.push(next);
        for (let i = heap.length - 1; i > 0; ) {
          const up = (i - 1) >> 1;
          if ((price[up] as number) <= (price[i] as number)) break;
          swap(i, up);
          i = up;
        }
      }
    }
    return { far, by };
  }

  /** The points from one to another, the cheapest way. Empty when there is no way. */
  route(from: number, to: number, cost: (e: number) => number): number[] {
    const { far, by } = this.from(from, cost, to);
    if (far[to] === Infinity) return [];
    const out = [to];
    for (let k = to; k !== from; ) {
      k = this.other(by[k] as number, k);
      out.push(k);
    }
    return out.reverse();
  }
}
