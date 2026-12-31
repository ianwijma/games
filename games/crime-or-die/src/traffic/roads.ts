/**
 * All roads of a city as something to drive on. A stretch runs from one junction to the next and has
 * lanes in both directions. A junction knows every way over it. Both are worked out when somebody comes
 * near, so a very big map costs nothing extra.
 */
import { Ways } from "../map/network";
import { onMap } from "../map/stations";
import { heightAt } from "../map/terrain";
import { DIRT_ROAD, TRAIL_HALF, trailsIn } from "../map/trails";
import { type City, LEG_STRIDE, type Network, ROAD, type Station } from "../map/types";
import { type Below, feetOf, layHighway } from "./highways";
import { bezier, type Dot, Line, rounded } from "./line";

/** A small street or a dirt road: nobody puts up a light for only those. */
export const isSmall = (road: number): boolean => road === ROAD.street || road === DIRT_ROAD;

/** Something that stands on the road:the middle, its direction, and half its size. */
interface Post {
  x: number;
  y: number;
  dx: number;
  dy: number;
  long: number;
  wide: number;
  /** A leg of the elevated railway. They come every 28 m, so a lane never runs where they stand. */
  leg?: boolean;
}

export interface Stretch {
  id: number;
  /** The junctions at its start and its end. */
  ends: [number, number];
  road: number;
  /** Half the width of the road where it is narrowest. */
  half: number;
  line: Line;
  /** It lies on the deck of a highway on legs, and has one direction only. */
  deck?: boolean;
}

export interface Lane {
  id: number;
  stretch: Stretch;
  /** 1 along the line of the stretch, -1 back. */
  way: 1 | -1;
  /** 0 is the one at the kerb. */
  index: number;
  /** How many there are in this direction. */
  count: number;
  /** From the stop line of one junction to where it leaves the other. */
  line: Line;
  /** A ramp, or the slope of a highway on legs: nobody changes lanes there. */
  fixed?: boolean;
}

/** A road that comes out on a junction. */
export interface Arm {
  stretch: Stretch;
  /** Which end of the stretch lies here. */
  end: 0 | 1;
  /** Out of the junction. */
  dx: number;
  dy: number;
  /** Metres from the end of the line to where the roads are apart, and to where you stop. */
  clear: number;
  stop: number;
  /** Which roads have green at the same time. */
  group: number;
}

export interface Junction {
  id: number;
  x: number;
  y: number;
  arms: Arm[];
  /** No point of it lies further away than this. */
  reach: number;
  lit: boolean;
  groups: number;
  /** Seconds its lights run ahead of the clock. */
  shift: number;
}

/** One way over a junction. */
export interface Turn {
  id: number;
  junction: Junction;
  from: Arm;
  to: Arm;
  line: Line;
  next: Lane;
  /** The most it can be taken with, in metres per second. */
  speed: number;
}

/** From the middle of the lane at the kerb to the kerb, and from one lane to the next. */
const KERB = 3.7;
const HIGHWAY_KERB = 2.5;
const LANE = 3.5;
/** Room to each side of the middle of a lane. */
const ROOM = 1.15;
/** The strip for trams, from the middle of the road, and where legs of the railway stand. */
const TRAMS = 3.25;
/** The zebra lies between the corner and where you stop. */
const ZEBRA = 5.4;
const CELL = 80;

/** Things sorted into squares, to find the ones near a spot. */
class Near<T> {
  private readonly cells = new Map<number, T[]>();
  private key(i: number, j: number) {
    return i * 1_000_003 + j;
  }
  add(x0: number, y0: number, x1: number, y1: number, thing: T) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        const list = this.cells.get(this.key(i, j));
        if (list) list.push(thing);
        else this.cells.set(this.key(i, j), [thing]);
      }
    }
  }
  at(x0: number, y0: number, x1: number, y1: number): Set<T> {
    const out = new Set<T>();
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        for (const t of this.cells.get(this.key(i, j)) ?? []) out.add(t);
      }
    }
    return out;
  }
}

/** Everything that stands on the asphalt, so nobody drives through it. */
function postsOf(city: City): Post[] {
  const out: Post[] = [];
  for (const { transit } of city.islands) {
    for (const { legs } of transit.lines) {
      if (!legs) continue;
      for (let i = 0; i < legs.length; i += LEG_STRIDE) {
        const [x, y, dx, dy, apart] = legs.subarray(i, i + LEG_STRIDE) as unknown as number[] &
          [number, number, number, number, number];
        for (const side of [1, -1]) {
          const at = { x: x - dy * side * apart, y: y + dx * side * apart };
          out.push({ ...at, dx, dy, long: 0.5, wide: 0.45, leg: true });
        }
      }
    }
    const put = (s: Station, a: readonly number[], b: readonly number[], more = 0) => {
      const [a0, a1, b0, b1] = [...a, ...b] as [number, number, number, number];
      const [x, y] = onMap(s, (a0 + a1) / 2, (b0 + b1) / 2);
      out.push({ x, y, dx: s.dx, dy: s.dy, long: (a1 - a0) / 2 + more, wide: (b1 - b0) / 2 });
    };
    for (const s of transit.stations) {
      const { system } = transit.lines[s.line] ?? {};
      if (system === "tram" && s.plan !== "raised" && s.plan !== "road") {
        // With its ramps.
        for (const f of s.floors) if (f.kind === "platform") put(s, f.a, f.b, 5);
      }
      if (system !== "express") continue;
      for (const t of s.things) {
        if (t.z < 0.6 && (t.kind === "column" || t.kind === "pylon")) put(s, t.a, t.b);
      }
      for (const { kind, from, to, wide } of s.ways) {
        if (kind !== "stairs" || Math.min(from[2], to[2]) > 0.6) continue;
        const a = [Math.min(from[0], to[0]), Math.max(from[0], to[0])];
        const b = [Math.min(from[1], to[1]) - wide / 2, Math.max(from[1], to[1]) + wide / 2];
        put(s, a, b);
      }
    }
  }
  return out;
}

/** All islands and the bridges between them as one network, with half the width per piece. */
export function wholeNetwork(city: City): { net: Network; halves: Float32Array } {
  const nodes: number[] = [];
  const edges: number[] = [];
  const halves: number[] = [];
  const first: number[] = [];
  for (const island of city.islands) {
    const { streets } = island;
    const { pieces } = trailsIn(city, island);
    const from = nodes.length / 2;
    first.push(from);
    for (const v of streets.nodes) nodes.push(v);
    for (let e = 0; e < streets.edges.length; e += 3) {
      const [a, b, road] = streets.edges.subarray(e, e + 3) as unknown as [number, number, number];
      const dirt = pieces[e / 3] === 1;
      edges.push(a + from, b + from, dirt ? DIRT_ROAD : road);
      halves.push(dirt ? TRAIL_HALF : (city.widths[road] as number) / 2);
    }
  }
  for (const { from, to, line, road } of city.bridges) {
    const end = (island: number, i: number): number => {
      const [x, y] = [line[i] as number, line[i + 1] as number];
      const lo = first[island] as number;
      const hi = first[island + 1] ?? (city.islands[island]?.streets.nodes.length ?? 0) / 2 + lo;
      let [best, least] = [-1, 30];
      for (let k = lo; k < hi; k++) {
        const d = Math.hypot((nodes[k * 2] as number) - x, (nodes[k * 2 + 1] as number) - y);
        if (d < least) [least, best] = [d, k];
      }
      return best;
    };
    const [a, b] = [end(from, 0), end(to, line.length - 3)];
    if (a < 0 || b < 0) continue;
    let last = a;
    for (let i = 3; i < line.length; i += 3) {
      const done = i + 3 >= line.length;
      const next = done ? b : nodes.length / 2;
      if (!done) nodes.push(line[i] as number, line[i + 1] as number);
      edges.push(last, next, road);
      halves.push(Math.min(line[i - 1] as number, line[i + 2] as number));
      last = next;
    }
  }
  return {
    net: { nodes: Float32Array.from(nodes), edges: Uint32Array.from(edges) },
    halves: Float32Array.from(halves),
  };
}

export class Roads {
  readonly stretches: Stretch[] = [];
  /** The points of every junction, and what comes out there: a stretch, and which of its ends. */
  private readonly spots: { x: number; y: number; arms: [Stretch, 0 | 1][] }[] = [];
  private readonly made: (Junction | undefined)[] = [];
  private readonly near = new Near<Stretch>();
  private readonly nearJunctions = new Near<number>();
  private readonly posts = new Near<Post>();
  private readonly laneOf = new Map<number, Lane[]>();
  private readonly turnsOf = new Map<number, Turn[]>();
  private lanes = 0;
  private turnCount = 0;
  /** Where trams run on the street, in points a few metres apart. */
  private readonly rails = new Near<{ x: number; y: number; dx: number; dy: number }>();

  constructor(readonly city: City) {
    const { net, halves } = wholeNetwork(city);
    this.link(new Ways(net), halves);
    for (const p of postsOf(city)) {
      const r = p.long + p.wide;
      this.posts.add(p.x - r, p.y - r, p.x + r, p.y + r, p);
    }
    for (const { transit } of city.islands) {
      for (const { system, path } of transit.lines) {
        if (system !== "tram") continue;
        for (let i = 0; i + 3 < path.length; i += 2) {
          const [ax, ay, bx, by] = path.subarray(i, i + 4) as unknown as [
            number,
            number,
            number,
            number,
          ];
          const len = Math.hypot(bx - ax, by - ay);
          if (len < 0.01) continue;
          const [dx, dy] = [(bx - ax) / len, (by - ay) / len];
          for (let d = 0; d < len; d += 12) {
            const [x, y] = [ax + dx * d, ay + dy * d];
            this.rails.add(x, y, x, y, { x, y, dx, dy });
          }
        }
      }
    }
    for (const { viaducts } of city.islands) {
      for (const v of viaducts) {
        for (const p of feetOf(v)) {
          const r = p.long + p.wide;
          this.posts.add(p.x - r, p.y - r, p.x + r, p.y + r, p);
        }
      }
    }
    for (const { viaducts } of city.islands) for (const v of viaducts) layHighway(v, this.below());
  }

  /** What a highway on legs needs from the roads below it. */
  private below(): Below {
    return {
      under: (x, y) => {
        let best: { stretch: Stretch; s: number } | null = null;
        let least = 9;
        for (const stretch of this.near.at(x - 10, y - 10, x + 10, y + 10)) {
          if (stretch.deck) continue;
          const { s, off } = stretch.line.nearest(x, y);
          // A stretch has the class of its first piece, so a highway can start as something smaller.
          const cost = off + (stretch.road === ROAD.highway ? 0 : 3);
          if (off < 6 && cost < least) [best, least] = [{ stretch, s }, cost];
        }
        return best;
      },
      junction: (id) => this.junction(id),
      newStretch: (line, half, ends) => {
        const id = this.stretches.length;
        const made: Stretch = { id, ends, road: ROAD.highway, half, line, deck: true };
        this.stretches.push(made);
        const { x, y } = line;
        this.near.add(Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y), made);
        return made;
      },
      newJunction: (x, y) => {
        const id = this.spots.length;
        // Not in `nearJunctions`: nobody on the street has to do with it.
        this.spots.push({ x, y, arms: [] });
        const made = { id, x, y, arms: [], reach: 8, lit: false, groups: 1, shift: 0 };
        this.made[id] = made;
        return made;
      },
      newLane: (own) => ({ id: this.lanes++, ...own }),
      setLanes: (stretch, lanes) => {
        this.laneOf.set(stretch.id * 2, lanes);
        this.laneOf.set(stretch.id * 2 + 1, []);
      },
      addTurn: (from, own) => {
        const list = this.turnsOf.get(from.id) ?? [];
        list.push({ id: this.turnCount++, ...own });
        this.turnsOf.set(from.id, list);
      },
      addWay: (stretch, way, lanes) => {
        const key = stretch.id * 2 + (way > 0 ? 0 : 1);
        this.ups.set(key, [...(this.ups.get(key) ?? []), lanes]);
      },
    };
  }
  /** Ways up to a highway on legs, per direction of a stretch: what starts at its junction as well. */
  private readonly ups = new Map<number, Lane[][]>();

  /** Cuts the network at its junctions. Roads that end nowhere are left out: nobody turns round there. */
  private link(ways: Ways, halves: Float32Array) {
    const pieces = halves.length;
    const open = new Uint8Array(pieces).fill(1);
    const degree = new Int32Array(ways.count);
    for (let k = 0; k < ways.count; k++) degree[k] = ways.degree(k);
    const ends = [...degree.keys()].filter((k) => degree[k] === 1);
    while (ends.length > 0) {
      const k = ends.pop() as number;
      const e = [...ways.of(k)].find((p) => open[p] === 1);
      if (e === undefined || degree[k] !== 1) continue;
      open[e] = 0;
      degree[k] = 0;
      const o = ways.other(e, k);
      degree[o] = (degree[o] as number) - 1;
      if (degree[o] === 1) ends.push(o);
    }
    interface Raw {
      a: number;
      b: number;
      nodes: number[];
      road: number;
      half: number;
      long: number;
    }
    const raw: Raw[] = [];
    const seen = new Uint8Array(pieces);
    for (let k = 0; k < ways.count; k++) {
      if ((degree[k] as number) < 3) continue;
      for (const start of ways.of(k)) {
        if (open[start] === 0 || seen[start] === 1) continue;
        const nodes = [k];
        let [e, at, half, long] = [start, k, Infinity, 0];
        for (;;) {
          seen[e] = 1;
          half = Math.min(half, halves[e] as number);
          long += ways.long[e] as number;
          at = ways.other(e, at);
          nodes.push(at);
          if (degree[at] !== 2) break;
          const own = e;
          e = [...ways.of(at)].find((p) => p !== own && open[p] === 1) as number;
          if (e === undefined || seen[e] === 1) break;
        }
        if ((degree[at] as number) < 3) continue;
        raw.push({ a: k, b: at, nodes, road: ways.road(start), half, long });
      }
    }
    // Junctions that lie nearly on top of each other are one.
    const parent = new Map<number, number>();
    const find = (k: number): number => {
      const up = parent.get(k) ?? k;
      if (up === k) return k;
      const top = find(up);
      parent.set(k, top);
      return top;
    };
    const widest = new Map<number, number>();
    for (const r of raw) {
      for (const k of [r.a, r.b]) widest.set(k, Math.max(widest.get(k) ?? 0, r.half));
    }
    const inside = (r: Raw) =>
      r.long < (widest.get(r.a) as number) + (widest.get(r.b) as number) + 9;
    for (const r of raw) if (inside(r)) parent.set(find(r.a), find(r.b));
    const known = new Map<number, number>();
    const members: number[][] = [];
    const idOf = (k: number): number => {
      const top = find(k);
      const old = known.get(top);
      const id = old ?? known.size;
      if (old === undefined) {
        known.set(top, id);
        members.push([]);
      }
      if (!members[id]?.includes(k)) members[id]?.push(k);
      return id;
    };
    for (const r of raw) {
      const ends: [number, number] = [idOf(r.a), idOf(r.b)];
      // A short piece within one junction is no road of its own.
      if (ends[0] === ends[1] && r.long < 90) continue;
      const [x, y] = [r.nodes.map((k) => ways.x(k)), r.nodes.map((k) => ways.y(k))];
      const line = rounded(x, y, 9);
      const { road, half } = r;
      this.stretches.push({ id: this.stretches.length, ends, road, half, line });
    }
    for (const list of members) {
      const x = list.reduce((sum, k) => sum + ways.x(k), 0) / list.length;
      const y = list.reduce((sum, k) => sum + ways.y(k), 0) / list.length;
      this.nearJunctions.add(x, y, x, y, this.spots.length);
      this.spots.push({ x, y, arms: [] });
    }
    for (const s of this.stretches) {
      this.spots[s.ends[0]]?.arms.push([s, 0]);
      this.spots[s.ends[1]]?.arms.push([s, 1]);
      const { x, y } = s.line;
      const b = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] as const;
      this.near.add(...b, s);
    }
  }

  /** The stretches that lie at least partly in a rectangle. */
  stretchesIn(x0: number, y0: number, x1: number, y1: number): Stretch[] {
    return [...this.near.at(x0, y0, x1, y1)].filter(({ line }) =>
      line.x.some((x, i) => {
        const y = line.y[i] as number;
        return x > x0 && x < x1 && y > y0 && y < y1;
      }),
    );
  }

  junctionsIn(x0: number, y0: number, x1: number, y1: number): Junction[] {
    return [...this.nearJunctions.at(x0, y0, x1, y1)].map((id) => this.junction(id));
  }

  junction(id: number): Junction {
    const old = this.made[id];
    if (old) return old;
    const { x, y, arms: roads } = this.spots[id] as (typeof this.spots)[number];
    const spot: Dot = { x: 0, y: 0 };
    /** A spot so many metres into a road, `off` metres to the left of the way out. */
    const at = ([s, end]: [Stretch, 0 | 1], d: number, off: number): [number, number] => {
      const far = end === 0 ? d : s.line.long - d;
      s.line.locate(far, spot);
      const [dx, dy] = s.line.way(far);
      const side = end === 0 ? off : -off;
      return [spot.x - dy * side, spot.y + dx * side];
    };
    const arms = roads.map((own): Arm => {
      const [stretch, end] = own;
      const others = roads.filter((o) => o !== own);
      const most = Math.min(70, stretch.line.long / 2 - 1);
      let clear = 1;
      for (; clear < most; clear += 1) {
        const free = [1, -1].every((side) => {
          const [px, py] = at(own, clear, side * stretch.half);
          return others.every(([o]) => o.line.nearest(px, py).off > o.half - 0.4);
        });
        if (free) break;
      }
      const long = stretch.line.long / 2 - 0.5;
      const stop = Math.min(long, clear + (stretch.road === ROAD.highway ? 1.5 : ZEBRA));
      const [ax, ay] = at(own, clear, 0);
      const [bx, by] = at(own, clear + 4, 0);
      const len = Math.hypot(bx - ax, by - ay) || 1;
      return {
        stretch,
        end,
        dx: (bx - ax) / len,
        dy: (by - ay) / len,
        clear: Math.min(clear, long),
        stop,
        group: -1,
      };
    });
    // The two that look most away from each other have green together, the biggest roads first.
    let groups = 0;
    const order = [...arms].sort((a, b) => a.stretch.road - b.stretch.road);
    for (const arm of order) {
      if (arm.group >= 0) continue;
      arm.group = groups;
      const facing = (o: Arm) => arm.dx * o.dx + arm.dy * o.dy;
      const over = order.filter((o) => o.group < 0).sort((a, b) => facing(a) - facing(b))[0];
      if (over && facing(over) < -0.6) over.group = groups;
      groups++;
    }
    const big = arms.filter((a) => !isSmall(a.stretch.road));
    const dice = (((Math.round(x) * 73_856_093) ^ (Math.round(y) * 19_349_663)) >>> 0) / 2 ** 32;
    const lit =
      arms.length > 2 &&
      new Set(big.map((a) => a.group)).size > 1 &&
      dice * 100 < this.city.trafficLights;
    const reach = Math.max(
      ...roads.map((own, i) => {
        const [px, py] = at(own, arms[i]?.stop ?? 0, 0);
        return Math.hypot(px - x, py - y) + own[0].half;
      }),
    );
    const made = { id, x, y, arms, reach, lit, groups, shift: (dice * 7919) % 60 };
    this.made[id] = made;
    return made;
  }

  /** The lanes in one direction, the one at the kerb first. */
  lanesOf(stretch: Stretch, way: 1 | -1): Lane[] {
    const key = stretch.id * 2 + (way > 0 ? 0 : 1);
    const old = this.laneOf.get(key);
    if (old) return old;
    const made = this.layLanes(stretch, way);
    this.laneOf.set(key, made);
    return made;
  }

  private layLanes(stretch: Stretch, way: 1 | -1): Lane[] {
    const { line, half, road } = stretch;
    const armAt = (end: 0 | 1) =>
      this.junction(stretch.ends[end]).arms.find((a) => a.stretch === stretch && a.end === end);
    const [from, to] = [armAt(0)?.stop ?? 0, line.long - (armAt(1)?.stop ?? 0)];
    const spot: Dot = { x: 0, y: 0 };

    // What stands in this half of the road: how far along, and how far from the middle.
    const box = [
      Math.min(...line.x),
      Math.min(...line.y),
      Math.max(...line.x),
      Math.max(...line.y),
    ];
    const [x0, y0, x1, y1] = box as [number, number, number, number];
    const posts: { from: number; to: number; in: number; out: number; leg: boolean }[] = [];
    for (const p of this.posts.at(x0 - half, y0 - half, x1 + half, y1 + half)) {
      const { s, off } = line.nearest(p.x, p.y);
      if (off > half + 3) continue;
      line.locate(s, spot);
      const [dx, dy] = line.way(s);
      const along = Math.abs(p.dx * dx + p.dy * dy);
      // Only what stands along this road. The rest belongs to the one that crosses it.
      if (along < 0.9) continue;
      const side = ((p.y - spot.y) * dx - (p.x - spot.x) * dy) * way;
      if (side < -1.5 || side - p.wide > half) continue;
      const own = { in: side - p.wide, out: side + p.wide, leg: p.leg === true };
      posts.push({ from: s - p.long, to: s + p.long, ...own });
    }
    let tram = 0;
    let tried = 0;
    for (let d = from; d < to; d += 10) {
      line.locate(d, spot);
      const [dx, dy] = line.way(d);
      tried++;
      for (const r of this.rails.at(spot.x - 8, spot.y - 8, spot.x + 8, spot.y + 8)) {
        const [ex, ey] = [r.x - spot.x, r.y - spot.y];
        if (ex * ex + ey * ey > 64 || Math.abs(r.dx * dx + r.dy * dy) < 0.9) continue;
        tram++;
        break;
      }
    }

    /** What a lane keeps away from over the whole stretch. */
    const bands: [number, number][] = [[-1, 0.25]];
    // On a narrow road cars drive over the rails too.
    if (tram * 2 > tried && half > 7) bands.push([0, TRAMS]);
    for (const p of posts) if (p.leg) bands.push([p.in, p.out]);
    const free = (off: number, list: [number, number][]) =>
      list.every(([a, b]) => off + ROOM < a || off - ROOM > b);
    const offs: number[] = [];
    const kerb = road === ROAD.highway ? HIGHWAY_KERB : Math.min(KERB, half * 0.72);
    let next = half - kerb;
    while (next > 0.8) {
      let off = next;
      while (off > 0.8 && !free(off, bands)) off -= 0.1;
      if (off <= 0.8) break;
      offs.push(off);
      next = off - LANE;
    }
    if (offs.length === 0) offs.push(Math.max(half / 2, half - kerb));

    // Round what stands there only for a while.
    const runs = posts.filter((p) => !p.leg);
    const lanes = offs.map((off) => {
      const moves: { from: number; to: number; off: number }[] = [];
      for (const p of runs) {
        const [a, b] = [p.from - 5, p.to + 5];
        const own = runs
          .filter((o) => o.from - 5 < b && o.to + 5 > a)
          .map((o): [number, number] => [o.in, o.out]);
        if (free(off, own)) continue;
        let best = Number.NaN;
        for (let o = 1.2; o < half - 1.2; o += 0.2) {
          if (free(o, own) && !(Math.abs(o - off) >= Math.abs(best - off))) best = o;
        }
        if (Number.isNaN(best)) return null;
        moves.push({ from: a, to: b, off: best });
      }
      return { off, moves };
    });
    const at = (l: NonNullable<(typeof lanes)[number]>, d: number): number => {
      let [weight, off] = [0, l.off];
      for (const m of l.moves) {
        const far = Math.max(m.from - d, d - m.to, 0);
        const t = Math.max(0, 1 - far / 16);
        if (t > weight) [weight, off] = [t, m.off];
      }
      const soft = weight * weight * (3 - 2 * weight);
      return l.off + (off - l.off) * soft;
    };
    const steps = Math.max(2, Math.round((to - from) / 4));
    const spread = Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
    // Where two lanes would become one, there is only one.
    const kept: NonNullable<(typeof lanes)[number]>[] = [];
    for (const l of lanes) {
      if (l && kept.every((k) => spread.every((d) => Math.abs(at(k, d) - at(l, d)) > 2.6))) {
        kept.push(l);
      }
    }
    if (kept.length === 0) kept.push({ off: offs[0] as number, moves: [] });
    if (way < 0) spread.reverse();
    return kept.map((l, index): Lane => {
      const [x, y]: [number[], number[]] = [[], []];
      for (const d of spread) {
        line.locate(d, spot);
        const [dx, dy] = line.way(d);
        const off = at(l, d) * way;
        x.push(spot.x - dy * off);
        y.push(spot.y + dx * off);
      }
      const own = new Line(x, y);
      return { id: this.lanes++, stretch, way, index, count: kept.length, line: own };
    });
  }

  /** The junction a lane runs to, and by which arm it gets there. */
  ahead(lane: Lane): { junction: Junction; arm: Arm } {
    const end = lane.way > 0 ? 1 : 0;
    const junction = this.junction(lane.stretch.ends[end]);
    const arm = junction.arms.find((a) => a.stretch === lane.stretch && a.end === end) as Arm;
    return { junction, arm };
  }

  /** Every way on from the end of a lane. The lane at the kerb goes right, the one in the middle left. */
  turns(lane: Lane): Turn[] {
    const old = this.turnsOf.get(lane.id);
    if (old) return old;
    const { junction, arm } = this.ahead(lane);
    const all: { turn: Turn; side: number }[] = [];
    for (const to of junction.arms) {
      if (to === arm) continue;
      const out = this.lanesOf(to.stretch, to.end === 0 ? 1 : -1);
      // Coming in is the other way round than the arm looks.
      const [ix, iy] = [-arm.dx, -arm.dy];
      const [straight, cross] = [ix * to.dx + iy * to.dy, ix * to.dy - iy * to.dx];
      if (straight < -0.94) continue;
      const side = straight > 0.75 ? 0 : cross > 0 ? 1 : -1;
      const ups = this.ups.get(to.stretch.id * 2 + to.end) ?? [];
      for (const lanes of [out, ...ups]) {
        const next =
          side > 0
            ? lanes[0]
            : side < 0
              ? lanes[lanes.length - 1]
              : lanes[Math.min(lane.index, lanes.length - 1)];
        if (!next) continue;
        const line = over(lane.line, arm, next.line, to);
        // The wider the bend, the faster. A big junction has very wide ones.
        const angle = Math.acos(Math.max(-1, Math.min(1, straight)));
        const wide = (line.long * 0.7) / Math.max(0.1, angle);
        const speed = straight > 0.93 ? 30 : Math.max(4.2, Math.min(16, Math.sqrt(3.2 * wide)));
        const turn = { id: this.turnCount++, junction, from: arm, to, line, next, speed };
        all.push({ turn, side });
      }
    }
    const allowed = all.filter(({ side }) => {
      if (side === 0 || lane.count === 1) return true;
      return side > 0 ? lane.index === 0 : lane.index === lane.count - 1;
    });
    const made = (allowed.length > 0 ? allowed : all).map(({ turn }) => turn);
    this.turnsOf.set(lane.id, made);
    return made;
  }

  /** The road a spot on a junction belongs to, and whether it lies past the stop line of that road. */
  onJunction(j: Junction, x: number, y: number): Arm | null {
    let [best, least, far] = [null as Arm | null, Infinity, 0];
    for (const arm of j.arms) {
      const { line } = arm.stretch;
      const { s, off } = line.nearest(x, y);
      if (off < least) [best, least, far] = [arm, off, arm.end === 0 ? s : line.long - s];
    }
    return best && far < best.stop ? best : null;
  }

  heightAt(x: number, y: number): number {
    return heightAt(this.city.terrain, x, y);
  }
}

/** From the end of one lane to the start of another, with one flowing bend. */
function over(from: Line, a: Arm, to: Line, b: Arm): Line {
  const n = from.x.length;
  const [px, py] = [from.x[n - 1] as number, from.y[n - 1] as number];
  const [qx, qy] = [to.x[0] as number, to.y[0] as number];
  const [ux, uy] = from.way(from.long);
  const [vx, vy] = to.way(0);
  // Over the zebra it still goes straight on.
  const gap = Math.hypot(qx - px, qy - py);
  const [s, e] = [Math.min(a.stop - a.clear, gap / 4), Math.min(b.stop - b.clear, gap / 4)];
  const [ax, ay] = [px + ux * s, py + uy * s];
  const [bx, by] = [qx - vx * e, qy - vy * e];
  const [x, y]: [number[], number[]] = [[px], [py]];
  const turn = ux * vy - uy * vx;
  const steps = Math.max(4, Math.ceil(gap / 2.2));
  const [wx, wy] = [bx - ax, by - ay];
  const [on, back] = [(wx * vy - wy * vx) / turn, (wx * uy - wy * ux) / turn];
  if (Math.abs(turn) > 0.25 && on > 0.5 && back < -0.5) {
    const [mx, my] = [ax + ux * on, ay + uy * on];
    for (let k = 0; k <= steps; k++) bezier(x, y, k / steps, ax, ay, mx, my, bx, by);
  } else {
    // Nearly straight on, or a jog: two bends that flow into each other.
    const pull = Math.hypot(wx, wy) * 0.38;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const w = 1 - t;
      const [c0, c1, c2, c3] = [w * w * w, 3 * w * w * t, 3 * w * t * t, t * t * t];
      x.push(ax * c0 + (ax + ux * pull) * c1 + (bx - vx * pull) * c2 + bx * c3);
      y.push(ay * c0 + (ay + uy * pull) * c1 + (by - vy * pull) * c2 + by * c3);
    }
  }
  x.push(qx);
  y.push(qy);
  return new Line(x, y);
}
