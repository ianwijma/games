/**
 * Plans a trip from one spot to another, like the transit app on a phone: where to walk, which exit to
 * take, where to get on, change and get off. The map generator shows it, and the phone in the game can
 * use it as it is.
 */
import { titleOf } from "./board";
import type { Point } from "./extras";
import { Ways } from "./network";
import { holds, type Poly } from "./poly";
import { along, DRIVE } from "./transit";
import type { City, Island, TransitLine, TransitStop } from "./types";

/** Metres per second on foot, from map.md section 9. */
const WALK = 4;
/** Nobody walks further than this to a stop, in metres. */
const FAR = 1500;
/** From one stop to another to change. */
const CHANGE = 260;
/** Seconds down or up the stairs of a station. */
const STAIRS: Record<TransitStop["system"], number> = { metro: 12, express: 9, tram: 1, bus: 1 };

/** What the lines over the water are called on board, whichever way you go. */
const ISLAND = ["Island bus", "Island line"] as const;

/** Something you walk to: a stop with its best exit, or where you want to be. */
export interface Place {
  name: string;
  x: number;
  y: number;
  /** Which island, and which stop there. -1 for the start and the end of the trip. */
  island: number;
  stop: number;
  /** The letter of the exit to go in or out by, and where it leads. */
  exit?: string;
  leads?: string;
}
export type Leg =
  | { kind: "walk"; from: Place; to: Place; metres: number; seconds: number; path: Float32Array }
  | {
      kind: "ride";
      from: Place;
      to: Place;
      island: number;
      line: number;
      title: string;
      /** The name on the front: the last stop in this direction. */
      towards: string;
      /** How many stops further you get off. */
      stops: number;
      /** Seconds until it comes, on average, and seconds on board. */
      wait: number;
      seconds: number;
      /** The way it goes, one piece per island. */
      paths: Float32Array[];
    };
export interface Journey {
  seconds: number;
  /** The same trip on foot all the way, or null when that cannot be done. */
  onFoot: number | null;
  legs: Leg[];
}

interface Edge {
  to: number;
  cost: number;
}
/** A place in the plan: a stop where you stand, or a vehicle of a line at one of its stops. */
interface Node {
  island: number;
  stop: number;
  /** -1 on the platform. Else the line you are in, and which of its stops it is at. */
  line: number;
  at: number;
  way: number;
}

const between = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));

/** Everything about one island that a trip needs. Worked out once. */
class Land {
  readonly ways: Ways;
  /** Per stop: the point of the road network next to it. */
  readonly door: number[];
  /** Per line, per stop: how many metres along its path. */
  readonly along: number[][];
  private readonly shore: Poly;
  constructor(readonly island: Island) {
    this.ways = new Ways(island.roads);
    this.door = island.transit.stops.map((s) => this.nearest(s));
    this.along = island.transit.lines.map((l) =>
      l.stops.map((n) => {
        const s = island.transit.stops[n] as TransitStop;
        return along(l.path, s.x, s.y);
      }),
    );
    this.shore = { x: [], y: [], tag: [] };
    for (let i = 0; i < island.shore.length; i += 2) {
      this.shore.x.push(island.shore[i] as number);
      this.shore.y.push(island.shore[i + 1] as number);
    }
  }
  has(x: number, y: number): boolean {
    return holds(this.shore, x, y);
  }
  nearest(spot: { x: number; y: number }): number {
    let [best, least] = [0, Infinity];
    for (let k = 0; k < this.ways.count; k++) {
      const [dx, dy] = [this.ways.x(k) - spot.x, this.ways.y(k) - spot.y];
      const d = dx * dx + dy * dy;
      if (d < least) [least, best] = [d, k];
    }
    return best;
  }
}

export class Trips {
  private readonly lands: Land[];
  private readonly nodes: Node[] = [];
  private readonly edges: Edge[][] = [];
  /** Per island, per stop: its node on the platform. */
  private readonly platform: number[][] = [];

  constructor(city: City) {
    this.lands = city.islands.map((i) => new Land(i));
    const inside = new Map<string, number>();
    const key = (island: number, line: number, at: number, way: number) =>
      `${island} ${line} ${at} ${way}`;
    const add = (n: Node): number => {
      this.nodes.push(n);
      this.edges.push([]);
      return this.nodes.length - 1;
    };
    this.lands.forEach(({ island, along: at }, i) => {
      const { stops, lines } = island.transit;
      this.platform.push(stops.map((_, stop) => add({ island: i, stop, line: -1, at: 0, way: 0 })));
      // Changing at the same place, or a stop round the corner.
      stops.forEach((a, n) => {
        stops.forEach((b, m) => {
          if (n === m) return;
          const d = between(a, b);
          if (d > CHANGE) return;
          const cost = (d * 1.25) / WALK + STAIRS[a.system] + STAIRS[b.system];
          this.join(this.platform[i]?.[n], this.platform[i]?.[m], cost);
        });
      });
      lines.forEach((line, l) => {
        const { every, speed, wait } = DRIVE[line.system];
        for (const way of [1, -1]) {
          const ride = line.stops.map((stop, k) => {
            const node = add({ island: i, stop, line: l, at: k, way });
            inside.set(key(i, l, k, way), node);
            const outside = this.platform[i]?.[stop];
            // On average you wait half of the time between two of them.
            this.join(outside, node, every / 2);
            this.join(node, outside, 1);
            return node;
          });
          for (let k = 0; k + 1 < ride.length; k++) {
            const metres = Math.abs((at[l]?.[k + 1] as number) - (at[l]?.[k] as number));
            const [a, b] = way > 0 ? [ride[k], ride[k + 1]] : [ride[k + 1], ride[k]];
            this.join(a, b, metres / speed + wait);
          }
        }
      });
    });
    // Over the water you stay on board: the line there is the other half of this one.
    this.lands.forEach(({ island }, i) => {
      island.transit.lines.forEach((line, l) => {
        if (line.to === undefined) return;
        const o = this.lands.findIndex((land) => land.island.name === line.to);
        const back = this.lands[o]?.island.transit.lines ?? [];
        const m = back.findIndex((b) => b.system === line.system && b.to === island.name);
        if (o < 0 || m < 0) return;
        const other = back[m] as TransitLine;
        const last = line.stops.length - 1;
        const rest = this.beyond(i, l) + this.beyond(o, m);
        const [ax, ay] = line.path.slice(-2) as unknown as Point;
        const [bx, by] = other.path.slice(-2) as unknown as Point;
        const metres = rest + between({ x: ax, y: ay }, { x: bx, y: by });
        const cost = metres / DRIVE[line.system].speed + DRIVE[line.system].wait;
        this.join(
          inside.get(key(i, l, last, 1)),
          inside.get(key(o, m, other.stops.length - 1, -1)),
          cost,
        );
      });
    });
  }

  private join(from: number | undefined, to: number | undefined, cost: number) {
    if (from !== undefined && to !== undefined) this.edges[from]?.push({ to, cost });
  }

  /** Metres from the last stop of a line to where it leaves the island. */
  private beyond(island: number, line: number): number {
    const land = this.lands[island] as Land;
    const { path } = land.island.transit.lines[line] as TransitLine;
    let long = 0;
    for (let k = 2; k < path.length; k += 2) {
      const [dx, dy] = [
        (path[k] as number) - (path[k - 2] as number),
        (path[k + 1] as number) - (path[k - 1] as number),
      ];
      long += Math.sqrt(dx * dx + dy * dy);
    }
    const stops = land.along[line] as number[];
    return Math.max(0, long - (stops[stops.length - 1] ?? 0));
  }

  /** Which island a spot lies on, or -1 at sea. */
  islandAt(x: number, y: number): number {
    return this.lands.findIndex((l) => l.has(x, y));
  }

  /** The quickest way from one spot to the other, or null when there is none. */
  plan(from: { x: number; y: number }, to: { x: number; y: number }): Journey | null {
    const [a, b] = [this.islandAt(from.x, from.y), this.islandAt(to.x, to.y)];
    if (a < 0 || b < 0) return null;
    const [here, there] = [this.reach(a, from), this.reach(b, to)];
    const onFoot = a === b ? this.walkable(here, there, from, to) : null;

    // The cheapest way over the stops. `Infinity` everywhere, except at what you can walk to.
    const cost = new Float64Array(this.nodes.length).fill(Infinity);
    const by = new Int32Array(this.nodes.length).fill(-1);
    const todo = new Heap();
    (this.platform[a] as number[]).forEach((node, stop) => {
      const metres = here.metres[stop] as number;
      if (metres > FAR) return;
      const s = this.stop(a, stop);
      cost[node] = metres / WALK + STAIRS[s.system];
      todo.push(node, cost[node] as number);
    });
    let best = onFoot === null ? Infinity : onFoot / WALK;
    let last = -1;
    const ends = new Map<number, number>();
    (this.platform[b] as number[]).forEach((node, stop) => {
      const metres = there.metres[stop] as number;
      if (metres <= FAR) ends.set(node, metres / WALK + STAIRS[this.stop(b, stop).system]);
    });
    for (let next = todo.pop(); next; next = todo.pop()) {
      const [node, spent] = next;
      if (spent > (cost[node] as number)) continue;
      if (spent >= best) break;
      const rest = ends.get(node);
      if (rest !== undefined && spent + rest < best) [best, last] = [spent + rest, node];
      for (const e of this.edges[node] as Edge[]) {
        const now = spent + e.cost;
        if (now >= (cost[e.to] as number)) continue;
        cost[e.to] = now;
        by[e.to] = node;
        todo.push(e.to, now);
      }
    }
    if (best === Infinity) return null;
    const start: Place = { name: "Start", ...from, island: a, stop: -1 };
    const end: Place = { name: "Where you want to be", ...to, island: b, stop: -1 };
    const foot = onFoot === null ? null : onFoot / WALK;
    const chain: number[] = [];
    for (let n = last; n >= 0; n = by[n] as number) chain.unshift(n);
    if (foot !== null && chain.every((n) => (this.nodes[n] as Node).line < 0)) {
      const path = this.walkPath(a, here.door, there.door, from, to);
      const metres = onFoot as number;
      const legs: Leg[] = [{ kind: "walk", from: start, to: end, metres, seconds: foot, path }];
      return { seconds: foot, onFoot: foot, legs };
    }
    return { seconds: best, onFoot: foot, legs: this.legs(chain, start, end, here, there) };
  }

  private stop(island: number, stop: number): TransitStop {
    return (this.lands[island] as Land).island.transit.stops[stop] as TransitStop;
  }

  /** How far it is over the roads from a spot to every stop of its island. */
  private reach(island: number, spot: { x: number; y: number }) {
    const land = this.lands[island] as Land;
    const door = land.nearest(spot);
    const { far } = land.ways.from(door, () => 1);
    const near = between(spot, { x: land.ways.x(door), y: land.ways.y(door) });
    const metres = land.door.map((k, stop) => {
      const direct = between(spot, this.stop(island, stop));
      // Round the corner you do not walk over the middle of the main roads.
      return direct < 120 ? direct * 1.2 : near + (far[k] as number);
    });
    return { door, far, near, metres };
  }

  private walkable(
    here: { far: Float64Array; near: number },
    there: { door: number; near: number },
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): number | null {
    const direct = between(from, to);
    if (direct < 120) return direct * 1.2;
    const metres = here.near + (here.far[there.door] as number) + there.near;
    return metres === Infinity ? null : metres;
  }

  private walkPath(
    island: number,
    a: number,
    b: number,
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): Float32Array {
    const { ways } = this.lands[island] as Land;
    const way = between(from, to) < 120 ? [] : ways.route(a, b, () => 1);
    return Float32Array.from([
      from.x,
      from.y,
      ...way.flatMap((k) => [ways.x(k), ways.y(k)]),
      to.x,
      to.y,
    ]);
  }

  /** A stop as something to walk to or from: at the exit closest to where you come from or go to. */
  private placeAt(island: number, stop: number, other: { x: number; y: number }): Place {
    const { kerbs } = (this.lands[island] as Land).island.transit;
    const s = this.stop(island, stop);
    const own = kerbs.filter((k) => k.stop === stop && k.exit !== "");
    const place = { name: s.name, x: s.x, y: s.y, island, stop };
    if (own.length === 0) return place;
    const best = own.reduce((p, q) => (between(p, other) <= between(q, other) ? p : q));
    return { ...place, x: best.x, y: best.y, exit: best.exit, leads: best.leads };
  }

  private legs(
    chain: number[],
    start: Place,
    end: Place,
    here: { door: number; metres: number[] },
    there: { door: number; metres: number[] },
  ): Leg[] {
    const out: Leg[] = [];
    const nodes = chain.map((n) => this.nodes[n] as Node);
    const first = nodes[0] as Node;
    const final = nodes[nodes.length - 1] as Node;
    const land = (i: number) => this.lands[i] as Land;
    const walk = (from: Place, to: Place, metres: number, doors: [number, number]) => {
      const path = this.walkPath(from.island, ...doors, from, to);
      const last = out[out.length - 1];
      if (last?.kind === "walk") {
        // Past a stop where you do not get on: that is one walk.
        out[out.length - 1] = {
          ...last,
          to,
          metres: last.metres + metres,
          seconds: last.seconds + metres / WALK,
          path: Float32Array.from([...last.path.slice(0, -2), ...path.slice(2)]),
        };
        return;
      }
      out.push({ kind: "walk", from, to, metres, seconds: metres / WALK, path });
    };
    walk(start, this.placeAt(first.island, first.stop, start), here.metres[first.stop] as number, [
      here.door,
      land(first.island).door[first.stop] as number,
    ]);
    for (let k = 1; k < nodes.length; k++) {
      const [before, now] = [nodes[k - 1] as Node, nodes[k] as Node];
      if (before.line < 0 && now.line < 0) {
        const [a, b] = [this.stop(before.island, before.stop), this.stop(now.island, now.stop)];
        const doors: [number, number] = [
          land(before.island).door[before.stop] as number,
          land(now.island).door[now.stop] as number,
        ];
        walk(
          this.placeAt(before.island, before.stop, b),
          this.placeAt(now.island, now.stop, a),
          between(a, b) * 1.25,
          doors,
        );
        continue;
      }
      if (before.line >= 0) continue;
      // Everything until you stand on a platform again is one ride.
      let e = k;
      while ((nodes[e + 1] as Node).line >= 0) e++;
      const off = nodes[e] as Node;
      const ride = nodes.slice(k, e + 1);
      const line = land(now.island).island.transit.lines[now.line] as TransitLine;
      const lastLine = land(off.island).island.transit.lines[off.line] as TransitLine;
      const ends = off.way > 0 ? lastLine.stops[lastLine.stops.length - 1] : lastLine.stops[0];
      const towards =
        off.way > 0 && lastLine.to !== undefined
          ? lastLine.to
          : this.stop(off.island, ends as number).name;
      const paths: Float32Array[] = [];
      for (const i of [...new Set(ride.map((n) => n.island))]) {
        const own = ride.filter((n) => n.island === i);
        const [p, q] = [own[0] as Node, own[own.length - 1] as Node];
        const at = land(i).along[p.line] as number[];
        const path = (land(i).island.transit.lines[p.line] as TransitLine).path;
        // Over the water the line runs on to its end.
        const [from, to] = [at[p.at] as number, at[q.at] as number];
        const [lo, hi] = [Math.min(from, to), i === now.island && i === off.island ? 0 : Infinity];
        paths.push(cut(path, lo, Math.max(from, to, hi)));
      }
      const { every, speed, wait } = DRIVE[line.system];
      let seconds = 0;
      for (let n = k; n < e; n++) {
        const edge = this.edges[chain[n] as number]?.find((o) => o.to === chain[n + 1]);
        seconds += edge?.cost ?? wait + 300 / speed;
      }
      out.push({
        kind: "ride",
        from: this.placeAt(now.island, now.stop, this.stop(now.island, now.stop)),
        to: this.placeAt(off.island, off.stop, end),
        island: now.island,
        line: now.line,
        title: line.to === undefined ? titleOf(line) : ISLAND[line.system === "bus" ? 0 : 1],
        towards,
        stops: ride.length - 1,
        wait: every / 2,
        seconds,
        paths,
      });
      k = e;
    }
    walk(this.placeAt(final.island, final.stop, end), end, there.metres[final.stop] as number, [
      land(final.island).door[final.stop] as number,
      there.door,
    ]);
    return out.filter((l) => l.kind === "ride" || l.metres > 8);
  }
}

/** The part of a line from one distance to another. */
function cut(path: Float32Array, from: number, to: number): Float32Array {
  const out: number[] = [];
  let run = 0;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const [ax, ay] = [path[i] as number, path[i + 1] as number];
    const [ex, ey] = [(path[i + 2] as number) - ax, (path[i + 3] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    if (len > 0 && run + len >= from && run <= to) {
      const [t, u] = [Math.max(0, (from - run) / len), Math.min(1, (to - run) / len)];
      if (out.length === 0) out.push(ax + ex * t, ay + ey * t);
      out.push(ax + ex * u, ay + ey * u);
    }
    run += len;
  }
  return Float32Array.from(out);
}

/** The cheapest one always comes out first. */
class Heap {
  private readonly items: [node: number, cost: number][] = [];
  push(node: number, cost: number) {
    const { items } = this;
    items.push([node, cost]);
    for (let i = items.length - 1; i > 0; ) {
      const up = (i - 1) >> 1;
      if ((items[up] as [number, number])[1] <= (items[i] as [number, number])[1]) break;
      [items[up], items[i]] = [items[i] as [number, number], items[up] as [number, number]];
      i = up;
    }
  }
  pop(): [number, number] | undefined {
    const { items } = this;
    const top = items[0];
    const end = items.pop();
    if (!top || !end || items.length === 0) return top;
    items[0] = end;
    for (let i = 0; ; ) {
      let m = i;
      for (const c of [i * 2 + 1, i * 2 + 2]) {
        if (
          c < items.length &&
          (items[c] as [number, number])[1] < (items[m] as [number, number])[1]
        )
          m = c;
      }
      if (m === i) return top;
      [items[m], items[i]] = [items[i] as [number, number], items[m] as [number, number]];
      i = m;
    }
  }
}
