/**
 * How planes get from a stand to the runway and back, over the taxiways of the plan. The map keeps a few
 * stands free for them. Who moves when is up to `traffic/planes.ts`; here are only the ways.
 */
import type { Point } from "./extras";
import { bendy } from "./extras";

/** A line planes drive along, and a runway they may land on. */
export interface Track {
  a: Point;
  b: Point;
  runway: number;
}
/** Where a plane can park, and the direction of its nose. */
export interface Stand {
  p: Point;
  d: Point;
}
export interface Way {
  stand: Stand;
  runway: number;
  /** True when they take off and land from b to a. */
  back: boolean;
  /** From where the plane stands after it was pushed back, to where it lines up. */
  out: Point[];
  /** From where it leaves the runway to the stand. */
  into: Point[];
}

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const length = ([x, y]: Point): number => Math.sqrt(x * x + y * y);
/** Ends closer than this lie on each other. */
const TOUCH = 2.5;
/** Metres a plane is pushed back at most, and which part of the runway a landing takes. */
const [PUSH, LANDS] = [130, 0.5];

interface Node {
  p: Point;
  to: { node: number; far: number }[];
  /** On which runways it lies, and how far along, from 0 to 1. */
  on: Map<number, number>;
}

/** The taxiways as a net of nodes. */
class Net {
  readonly nodes: Node[] = [];
  constructor(private readonly tracks: readonly Track[]) {
    const ends = tracks.flatMap((t) => [t.a, t.b]);
    tracks.forEach((t) => {
      const whole = minus(t.b, t.a);
      const long = length(whole) || 1;
      const cuts = new Set<number>([0, 1]);
      for (const p of ends) {
        const { at, off } = this.along(t, p);
        if (off < TOUCH && at > 0 && at < 1) cuts.add(at);
      }
      for (const o of tracks) {
        const at = crossing(t, o);
        if (at !== null) cuts.add(at);
      }
      const list = [...cuts].sort((p, q) => p - q);
      let last = -1;
      let was = 0;
      for (const at of list) {
        const n = this.node([t.a[0] + whole[0] * at, t.a[1] + whole[1] * at]);
        if (t.runway >= 0) (this.nodes[n] as Node).on.set(t.runway, at);
        // Nobody taxis over a runway: that has its own rules.
        if (last >= 0 && n !== last && t.runway < 0) this.join(last, n, (at - was) * long);
        [last, was] = [n, at];
      }
    });
  }
  private along({ a, b }: Track, p: Point) {
    const [ex, ey] = minus(b, a);
    const at = Math.max(
      0,
      Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey || 1)),
    );
    return { at, off: length([a[0] + ex * at - p[0], a[1] + ey * at - p[1]]) };
  }
  private node(p: Point): number {
    const old = this.nodes.findIndex((n) => length(minus(n.p, p)) < TOUCH);
    if (old >= 0) return old;
    this.nodes.push({ p, to: [], on: new Map() });
    return this.nodes.length - 1;
  }
  private join(a: number, b: number, far: number) {
    (this.nodes[a] as Node).to.push({ node: b, far });
    (this.nodes[b] as Node).to.push({ node: a, far });
  }

  /** Adds a spot on the taxiway a stand looks at with its back: there a plane is pushed to. */
  attach({ p, d }: Stand): number | null {
    let [best, least] = [null as Track | null, PUSH];
    const back: Track = { a: p, b: [p[0] - d[0] * PUSH, p[1] - d[1] * PUSH], runway: -1 };
    for (const t of this.tracks) {
      if (t.runway >= 0) continue;
      const at = crossing(back, t);
      if (at !== null && at * PUSH > 18 && at * PUSH < least) [best, least] = [t, at * PUSH];
    }
    if (!best) return null;
    const spot: Point = [p[0] - d[0] * least, p[1] - d[1] * least];
    // Between the two nodes that lie on both sides of it on the same line.
    const on = this.nodes
      .map((n, i) => ({ i, ...this.along(best as Track, n.p) }))
      .filter((n) => n.off < TOUCH)
      .sort((m, n) => m.at - n.at);
    const { at } = this.along(best, spot);
    const n = this.node(spot);
    const long = length(minus(best.b, best.a));
    const before = on.filter((o) => o.at < at && o.i !== n).at(-1);
    const after = on.find((o) => o.at > at && o.i !== n);
    for (const o of [before, after]) if (o) this.join(n, o.i, Math.abs(o.at - at) * long);
    return n;
  }

  /** The shortest way from a node to every other one. */
  from(start: number): { far: number[]; came: number[] } {
    const far = this.nodes.map(() => Number.POSITIVE_INFINITY);
    const came = this.nodes.map(() => -1);
    const done = new Set<number>();
    far[start] = 0;
    for (;;) {
      let best = -1;
      for (let i = 0; i < far.length; i++) {
        if (done.has(i) || far[i] === Number.POSITIVE_INFINITY) continue;
        if (best < 0 || (far[i] as number) < (far[best] as number)) best = i;
      }
      if (best < 0) return { far, came };
      done.add(best);
      for (const { node, far: more } of (this.nodes[best] as Node).to) {
        const total = (far[best] as number) + more;
        if (total >= (far[node] as number)) continue;
        [far[node], came[node]] = [total, best];
      }
    }
  }
}

/** Where a track is crossed by another one, as a part of it. */
function crossing(t: Track, o: Track): number | null {
  const [r, s] = [minus(t.b, t.a), minus(o.b, o.a)];
  const cross = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(cross) < 1e-6) return null;
  const q = minus(o.a, t.a);
  const at = (q[0] * s[1] - q[1] * s[0]) / cross;
  const on = (q[0] * r[1] - q[1] * r[0]) / cross;
  return at > 0 && at < 1 && on > -0.01 && on < 1.01 ? at : null;
}

/** The ways of as many stands as asked for, those with the shortest ones first. */
export function waysOf(tracks: readonly Track[], stands: readonly Stand[], bend: number): Way[] {
  const net = new Net(tracks);
  const runways = [...new Set(tracks.filter((t) => t.runway >= 0).map((t) => t.runway))];
  const out: (Way & { cost: number })[] = [];
  for (const stand of stands) {
    const start = net.attach(stand);
    if (start === null) continue;
    const { far, came } = net.from(start);
    /** From the stand to a node, spot by spot. */
    const trail = (end: number): Point[] => {
      const list: Point[] = [];
      for (let n = end; n >= 0; n = came[n] as number) list.push((net.nodes[n] as Node).p);
      return list.reverse();
    };
    let best: (Way & { cost: number }) | null = null;
    for (const runway of runways) {
      for (const back of [false, true]) {
        const on = net.nodes
          .map((n, i) => ({ i, at: n.on.get(runway) ?? -1, far: far[i] as number }))
          .filter((n) => n.at >= 0 && n.far < Number.POSITIVE_INFINITY)
          .map((n) => ({ ...n, at: back ? 1 - n.at : n.at }))
          .sort((p, q) => p.at - q.at);
        const [first] = on;
        const exit = on.find((n) => n.at >= LANDS) ?? on.at(-1);
        // It needs a runway in front of it to take off, and one behind it to land.
        if (!first || !exit || first.at > 0.35 || exit.at < 0.4) continue;
        const cost = first.far + exit.far + first.at * 900;
        if (best && cost >= best.cost) continue;
        // Both go on over the runway for a bit, so the corner there is a bend too.
        const strip = tracks.find((t) => t.runway === runway) as Track;
        const whole = back ? minus(strip.a, strip.b) : minus(strip.b, strip.a);
        const by = (bend * 1.5) / (length(whole) || 1);
        const on1 = trail(first.i);
        const [lx, ly] = on1.at(-1) as Point;
        const off = trail(exit.i).reverse();
        const [ex, ey] = off[0] as Point;
        const out1: Point[] = [...on1, [lx + whole[0] * by, ly + whole[1] * by]];
        const into: Point[] = [[ex - whole[0] * by, ey - whole[1] * by], ...off, stand.p];
        best = {
          stand,
          runway,
          back,
          out: bendy(out1, bend),
          into: bendy(into, bend),
          cost,
        };
      }
    }
    if (best && best.out.length > 1) out.push(best);
  }
  // All of one airport use the same runway in the same direction, or they would meet.
  const votes = new Map<string, number>();
  for (const w of out) {
    const key = `${w.runway}:${w.back}`;
    votes.set(key, (votes.get(key) ?? 0) + 1);
  }
  const [most] = [...votes].sort((p, q) => q[1] - p[1]);
  return out
    .filter((w) => `${w.runway}:${w.back}` === most?.[0])
    .sort((p, q) => p.cost - q.cost)
    .map(({ cost: _, ...way }) => way);
}
