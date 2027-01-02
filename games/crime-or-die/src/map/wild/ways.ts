/**
 * The roads and the railway of a wild land, and with those the gates of its towns.
 *
 * Roads grow over the net out of all towns at once. Where two towns meet, that is the best way between them. So all of it is found in one go,
 * however many towns there are. Then every way gets a gate at both ends that keeps to `GATE_RULES`, and is drawn as one smooth line.
 */
import { type Coast, inlandAt } from "../landform/coast";
import type { Lines } from "../landform/flat";
import { AROUND, CELLS, cellAt, file, Lowest, middleOf } from "../landform/net";
import { BESIDE, type Rivers } from "../landform/rivers";
import { atan2, clamp, cos, hash, noise, sin, TAU, turn, unit } from "../num";
import { GATE_RULES, type TownGate } from "../towngate";
import { ROAD } from "../types";
import { GATES_AT, OWN, type Site } from "./towns";
import type { PlannedTown, Ways } from "./types";

/** Half the width of a road of each class, as the town maker builds it on from the gate, and of a railway. */
const HALF: Readonly<Record<number, number>> = { [ROAD.highway]: 12, [ROAD.boulevard]: 14 };
const RAIL = 3.5;
/** Cells from the sea that a road stays inland, unless it goes to the coast. */
const INLAND = 2;
/** So many roads a town wants at least. What is missing goes to the coast. */
const WANTS = 3;
/** Degrees between two gates: one more than the rule, because a gate lies on whole metres. */
const APART = ((GATE_RULES.apart + 1) / 360) * TAU;
/** Metres between two points of a finished line, and before it is smooth. */
const [FINE, LOOSE] = [40, 500];
/** A land less wide than this has no railway. And the most stations on one. */
const [RAILS, STOPS] = [40_000, 3];

type Spot = readonly [x: number, y: number];
/** A way over the net, from a town to another one or to the coast. Its cells go from the first to the last. */
interface Way {
  from: number;
  /** -1: the coast. */
  to: number;
  cells: number[];
  road: number;
}

/** What it costs to go through a cell, over what its length is. Infinity: nobody can. */
type Cost = (c: number) => number;
interface Grown {
  far: Float64Array;
  /** The cell before it on the way out of its town. -1: here it begins. */
  back: Int32Array;
  /** The number of its town, and -1 where nobody came. */
  of: Int16Array;
}
/** Grows out of all these cells at once. `until`: stop when somebody gets there. */
function grow(starts: readonly (readonly number[])[], cost: Cost, until?: ReadonlySet<number>) {
  const all = CELLS * CELLS;
  const far = new Float64Array(all).fill(Infinity);
  const back = new Int32Array(all).fill(-1);
  const of = new Int16Array(all).fill(-1);
  const isDone = new Uint8Array(all);
  const heap = new Lowest();
  starts.forEach((cells, n) => {
    for (const c of cells) {
      far[c] = 0;
      of[c] = n;
      heap.push(c, 0);
    }
  });
  let met = -1;
  while (heap.size > 0) {
    const c = heap.pop();
    if (isDone[c] === 1) continue;
    isDone[c] = 1;
    if (until?.has(c)) {
      met = c;
      break;
    }
    AROUND.forEach((d, k) => {
      const to = c + d;
      if (isDone[to] === 1) return;
      const own = cost(to);
      if (own === Infinity) return;
      const next = (far[c] as number) + (k > 3 ? Math.SQRT2 : 1) * own;
      if (next >= (far[to] as number)) return;
      far[to] = next;
      back[to] = c;
      of[to] = of[c] as number;
      heap.push(to, next);
    });
  }
  return { grown: { far, back, of } satisfies Grown, met };
}
/** From this cell back to where it began. */
function trace({ back }: Grown, c: number): number[] {
  const out = [c];
  for (let at = back[c] as number; at >= 0; at = back[at] as number) out.push(at);
  return out;
}

/** The cells in the ground of each town. */
const groundsOf = (sites: readonly Site[], { net }: Coast): number[][] =>
  sites.map(({ x, y, wide }) => {
    const own = wide * OWN;
    const out = new Set([cellAt(net, x, y)]);
    const many = Math.ceil(own / net.cell);
    for (let i = -many; i <= many; i++) {
      for (let j = -many; j <= many; j++) {
        const c = cellAt(net, x + i * net.cell, y + j * net.cell);
        const [mx, my] = middleOf(net, c);
        if ((mx - x) * (mx - x) + (my - y) * (my - y) < own * own) out.add(c);
      }
    }
    return [...out].sort((a, b) => a - b);
  });

/** Which towns get a road between them, and over which cells. And for a town with too few a road to the coast. */
function roadsOver(
  seed: number,
  { land }: Coast,
  many: number,
  { grown, fromSea }: { grown: Grown; fromSea: Float32Array },
): Way[] {
  const { far, of } = grown;
  /** The best place where two towns meet, for each two. */
  const best = new Map<number, { cost: number; a: number; b: number }>();
  for (let c = 0; c < of.length; c++) {
    if ((of[c] as number) < 0) continue;
    for (const d of [1, CELLS, CELLS + 1, CELLS - 1]) {
      const to = c + d;
      const [p, q] = [of[c] as number, of[to] as number];
      if (q === undefined || q < 0 || p === q) continue;
      const cost = (far[c] as number) + (far[to] as number);
      const key = Math.min(p, q) * many + Math.max(p, q);
      const old = best.get(key);
      if (!old || cost < old.cost)
        best.set(key, p < q ? { cost, a: c, b: to } : { cost, a: to, b: c });
    }
  }
  const links = [...best.entries()].sort(([k, a], [l, b]) => a.cost - b.cost || k - l);
  const group = Array.from({ length: many }, (_, n) => n);
  const top = (n: number): number => (group[n] === n ? n : top(group[n] as number));
  const ways: Way[] = [];
  const roads = new Array<number>(many).fill(0);
  const lays = ({ a, b }: { a: number; b: number }) => {
    const [from, to] = [of[a] as number, of[b] as number];
    // The biggest three towns have a highway between them.
    const road = from < 3 && to < 3 ? ROAD.highway : ROAD.boulevard;
    ways.push({ from, to, cells: [...trace(grown, a).reverse(), ...trace(grown, b)], road });
    roads[from] = (roads[from] as number) + 1;
    roads[to] = (roads[to] as number) + 1;
  };
  const left = links.filter(([, link]) => {
    const [p, q] = [top(of[link.a] as number), top(of[link.b] as number)];
    if (p === q) return true;
    group[p] = q;
    lays(link);
    return false;
  });
  // A second way round for who has only one road.
  for (const [, link] of left) {
    if (
      Math.min(roads[of[link.a] as number] as number, roads[of[link.b] as number] as number) < 2
    ) {
      lays(link);
    }
  }
  for (let n = 0; n < many; n++) {
    if ((roads[n] as number) >= WANTS) continue;
    let [close, least] = [-1, Infinity];
    for (let c = 0; c < of.length; c++) {
      if (of[c] !== n || (fromSea[c] as number) >= INLAND + 1.5) continue;
      const cost = (far[c] as number) * (0.8 + 0.4 * unit(hash(seed, 131, c, 0)));
      if (cost < least) [close, least] = [c, cost];
    }
    if (close < 0) continue;
    const cells = trace(grown, close).reverse();
    // And on to the sea, always to the cell that lies closest to it.
    for (let at = close; land[at] === 1; ) {
      let next = at;
      for (const d of AROUND) {
        if ((fromSea[at + d] as number) < (fromSea[next] as number)) next = at + d;
      }
      if (next === at) break;
      cells.push(next);
      at = next;
    }
    ways.push({ from: n, to: -1, cells, road: ROAD.boulevard });
  }
  return ways;
}

const long = (a: Spot, b: Spot) =>
  Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]));
const between = (a: Spot, b: Spot, t: number): Spot => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/** The gates of one town while its ways come in, with the angle of each seen from its middle. */
class Gates {
  readonly all: TownGate[] = [];
  private readonly angles: number[] = [];
  constructor(readonly site: Site) {
    if (!site.river) return;
    const { from, to, wide } = site.river;
    for (const [x, y] of [from, to]) {
      const whole = { x: Math.round(x) + 0, y: Math.round(y) + 0 };
      this.puts({ kind: "river", ...whole, wide: Math.round(wide), deep: 0 });
    }
  }
  private puts(gate: TownGate): number {
    this.angles.push(atan2(gate.y, gate.x));
    return this.all.push(gate) - 1;
  }
  /** The angle closest to this one where there is room for a gate, and not too far away from it. Null: there is none. */
  private roomBy(angle: number): number | null {
    for (let off = 0; off < 1.6; off += 0.03) {
      for (const way of off === 0 ? [0] : [off, -off]) {
        if (this.angles.every((a) => turn(a, angle + way) >= APART)) return angle + way;
      }
    }
    return null;
  }
  private at(angle: number): { x: number; y: number } {
    const far = this.site.wide * GATES_AT;
    return { x: Math.round(cos(angle) * far) + 0, y: Math.round(sin(angle) * far) + 0 };
  }
  /** The gate for a road that comes from there. One that is close already is taken by both, and it is as big as the biggest needs it. */
  road(angle: number, road: number): number {
    let [close, least] = [-1, Infinity];
    this.all.forEach(({ kind }, k) => {
      const off = turn(this.angles[k] as number, angle);
      if (kind === "road" && off < least) [close, least] = [k, off];
    });
    const room = least < APART ? null : this.roomBy(angle);
    if (room !== null) return this.puts({ kind: "road", ...this.at(room), road });
    const old = this.all[close];
    if (old?.kind === "road") old.road = Math.min(old.road, road);
    return close;
  }
  /** -1: there is no room for one. */
  railway(angle: number): number {
    const room = this.roomBy(angle);
    return room === null ? -1 : this.puts({ kind: "railway", ...this.at(room), deep: 0 });
  }
  hasRoom(angle: number): boolean {
    return this.roomBy(angle) !== null;
  }
}

/** Collects lines, and files them by the net when all are there. */
class Laid {
  private readonly points: number[] = [];
  private readonly starts = [0];
  private readonly ends: number[] = [];
  constructor(private readonly coast: Coast) {}
  add(line: readonly Spot[], half: number, ends: readonly [number, number, number, number]) {
    for (const [x, y] of line) this.points.push(x, y, half);
    this.starts.push(this.points.length / 3);
    this.ends.push(...ends);
  }
  done(): Ways {
    const points = Float64Array.from(this.points);
    const starts = Uint32Array.from(this.starts);
    const isLast = new Set(this.starts.map((s) => s - 1));
    const near = file(this.coast.net, points.length / 3, (k) => {
      if (isLast.has(k)) return null;
      const at = (n: number) => points[k * 3 + n] as number;
      const more = at(2) + BESIDE;
      return [
        Math.min(at(0), at(3)) - more,
        Math.min(at(1), at(4)) - more,
        Math.max(at(0), at(3)) + more,
        Math.max(at(1), at(4)) + more,
      ] as const;
    });
    return { points, starts, near, ends: Int16Array.from(this.ends) } satisfies Lines & Ways;
  }
}

/** Takes the corners off, and leaves both ends where they are. */
const rounder = (line: readonly Spot[]): Spot[] =>
  line.flatMap((a, k): Spot[] => {
    const b = line[k + 1];
    if (!b) return [a];
    const [one, two] = [between(a, b, 0.25), between(a, b, 0.75)];
    return k === 0 ? [a, two] : k === line.length - 2 ? [one] : [one, two];
  });

export function settle(
  seed: number,
  coast: Coast,
  rivers: Rivers,
  sites: readonly Site[],
  fromSea: Float32Array,
) {
  const { net } = coast;
  /** Of every cell half the width of the widest river in it. Nobody builds over a lake when there is another way. */
  const broad = new Float32Array(CELLS * CELLS);
  for (let k = 0; k < rivers.points.length; k += 3) {
    const c = cellAt(net, rivers.points[k] as number, rivers.points[k + 1] as number);
    if (c >= 0) broad[c] = Math.max(broad[c] as number, rivers.points[k + 2] as number);
  }
  const grounds = groundsOf(sites, coast);
  const isRoad = new Uint8Array(CELLS * CELLS);
  const cost: Cost = (c) => {
    if (coast.land[c] !== 1 || (fromSea[c] as number) < INLAND) return Infinity;
    const wet = broad[c] as number;
    const water = wet === 0 ? 0 : 1 + Math.min(12, wet * 0.06);
    // A bit of dice, so it does not go straight over empty land.
    return 1 + water + 0.6 * unit(hash(seed, 130, c, 0)) + (isRoad[c] === 1 ? 2.5 : 0);
  };
  const { grown } = grow(grounds, cost);
  const ways = roadsOver(seed, coast, sites.length, { grown, fromSea });
  const gates = sites.map((site) => new Gates(site));

  /** Where a way goes through a cell: the same spot for all ways that come there. */
  const placeOf = (c: number): Spot => {
    const [x, y] = middleOf(net, c);
    const die = (k: number) => unit(hash(seed, 132, c, k)) - 0.5;
    return [x + die(0) * net.cell * 0.4, y + die(1) * net.cell * 0.4];
  };
  const isOut = ({ x, y, wide }: Site, p: Spot) => long([x, y], p) > wide * (OWN + 0.05);
  const angleTo = ({ x, y }: Site, p: Spot) => atan2(p[1] - y, p[0] - x);
  /** From a gate out of the ground of its town, and round that to where the way begins. */
  const leaves = (site: Site, gate: TownGate, first: Spot): Spot[] => {
    const [from, to] = [atan2(gate.y, gate.x), angleTo(site, first)];
    const [side, off] = [turn(from + 0.01, to) < turn(from, to) ? 1 : -1, turn(from, to)];
    const far = site.wide * (OWN + 0.07);
    const steps = Math.floor(off / 0.35);
    const round = Array.from({ length: steps + 1 }, (_, k): Spot => {
      const a = from + side * (steps === 0 ? 0 : (off * k) / (steps + 1));
      return [site.x + cos(a) * far, site.y + sin(a) * far];
    });
    return [[site.x + gate.x, site.y + gate.y], ...round];
  };
  /** As one smooth line with bends in it. They go by the place alone, so two ways over the same cells lie right over each other. */
  const smooth = (nodes: readonly Spot[]): Spot[] => {
    const rough = rounder(rounder(nodes));
    const step = Math.min(LOOSE, net.cell);
    const loose: Spot[] = [];
    rough.forEach((a, k) => {
      const b = rough[k + 1];
      const many = b ? Math.max(1, Math.round(long(a, b) / step)) : 1;
      for (let n = 0; n < many; n++) loose.push(b ? between(a, b, n / many) : a);
    });
    const sway = Math.min(300, net.cell * 0.22);
    const last = loose.length - 1;
    const bent = loose.map((p, k): Spot => {
      const calm = Math.min(long(p, loose[0] as Spot), long(p, loose[last] as Spot));
      const much = sway * clamp((calm - 400) / 1200, 0, 1);
      if (much === 0 || k === 0 || k === last) return p;
      const by = (channel: number) => noise(seed, channel, p[0], p[1], Math.max(600, sway * 9));
      return [p[0] + by(133) * much, p[1] + by(134) * much];
    });
    const out: Spot[] = [];
    for (let k = 0; k < last; k++) {
      const [p, a, b, q] = [-1, 0, 1, 2].map((n) => bent[clamp(k + n, 0, last)]) as [
        Spot,
        Spot,
        Spot,
        Spot,
      ];
      const many = Math.max(1, Math.round(long(a, b) / FINE));
      for (let n = 0; n < many; n++) {
        const t = n / many;
        const on = (d: 0 | 1) =>
          0.5 *
          (2 * a[d] +
            (b[d] - p[d]) * t +
            (2 * p[d] - 5 * a[d] + 4 * b[d] - q[d]) * t * t +
            (3 * a[d] - p[d] - 3 * b[d] + q[d]) * t * t * t);
        out.push([on(0), on(1)]);
      }
    }
    out.push(bent[last] as Spot);
    return out;
  };
  /** The last piece to the coast: it stops on the beach. */
  const toBeach = (nodes: Spot[]): Spot[] => {
    const end = nodes.findIndex(([x, y]) => inlandAt(coast, x, y) < 0);
    if (end < 1) return nodes;
    let [dry, wet] = [nodes[end - 1] as Spot, nodes[end] as Spot];
    for (let n = 0; n < 24; n++) {
      const t = between(dry, wet, 0.5);
      if (inlandAt(coast, t[0], t[1]) > 20) dry = t;
      else wet = t;
    }
    return [...nodes.slice(0, end), dry];
  };
  /** Ways with a gate at each end. Null: there was no room for one of them, or the way is no way. */
  const lineOf = (way: Way, isRail: boolean) => {
    const gateOf = (g: Gates, angle: number) =>
      isRail ? g.railway(angle) : g.road(angle, way.road);
    const [from, to] = [sites[way.from] as Site, way.to < 0 ? null : (sites[way.to] as Site)];
    const nodes = way.cells.map(placeOf).filter((p) => isOut(from, p) && (!to || isOut(to, p)));
    const ends = to ? nodes : toBeach(nodes);
    const [first, last] = [ends[0], ends.at(-1)];
    if (!first || !last) return null;
    // Both or none: a gate without a railway would be a hole in the town.
    if (isRail && to) {
      const [a, b] = [gates[way.from] as Gates, gates[way.to] as Gates];
      if (!a.hasRoom(angleTo(from, first)) || !b.hasRoom(angleTo(to, last))) return null;
    }
    const one = gateOf(gates[way.from] as Gates, angleTo(from, first));
    const two = to ? gateOf(gates[way.to] as Gates, angleTo(to, last)) : -1;
    if (one < 0 || (to && two < 0)) return null;
    const start = leaves(from, (gates[way.from] as Gates).all[one] as TownGate, first);
    const end = to ? leaves(to, (gates[way.to] as Gates).all[two] as TownGate, last).reverse() : [];
    const line = smooth([...start, ...ends, ...end]);
    return { line, ends: [way.from, one, to ? way.to : -1, two] as const };
  };

  const roads = new Laid(coast);
  // Highways first: those get the gate that they ask for.
  ways.sort((a, b) => a.road - b.road);
  for (const way of ways) {
    const made = lineOf(way, false);
    if (!made) continue;
    roads.add(made.line, HALF[way.road] as number, made.ends);
    for (const c of way.cells) isRoad[c] = 1;
  }

  const rails = new Laid(coast);
  if (net.half * 2 >= RAILS) {
    // From the biggest town to the next, and from there on.
    for (let n = 0; n + 1 < Math.min(STOPS, sites.length); n++) {
      const goal = new Set(grounds[n + 1]);
      const { grown: one, met } = grow([grounds[n] as number[]], cost, goal);
      if (met < 0) break;
      const way = { from: n, to: n + 1, cells: trace(one, met).reverse(), road: 0 };
      const made = lineOf(way, true);
      // No gate for it is left without a railway: then the line ends at the town before this one.
      if (!made) break;
      rails.add(made.line, RAIL, made.ends);
    }
  }
  const towns = sites.map(({ x, y, wide, seed: own }, n): PlannedTown => {
    return { x, y, wide, seed: own, gates: (gates[n] as Gates).all };
  });
  return { towns, roads: roads.done(), rails: rails.done() };
}
