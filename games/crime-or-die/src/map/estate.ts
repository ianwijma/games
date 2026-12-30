/**
 * The shape of the rich island (row 502): no grid, but one road that flows round the island a plot behind the sea, a second one round
 * the golf course in the middle, a few bent links between them, and dead ends at the headlands. All of it is measured from the middle
 * of the island, in directions and distances. What stands on the plots is in `mansions.ts`. The numbers come from
 * docs/crime-or-die/research/56-where-the-ultra-rich-live.md, the plan is in docs/crime-or-die/new-islands.md.
 */
import { AT_FERRY, QUARTER } from "./coastroad";
import type { Point } from "./extras";
import { cityRadiusAt, type Plan, type Warp } from "./islands";
import { clamp, cos, Rng, ringNoise, sin, TAU, turn } from "./num";
import { area, clip, holds, inset, oriented, type Poly, split } from "./poly";
import { type Coast, type Network, ROAD, type Widths } from "./types";

/** Directions in which everything is measured, and every how many of them a road gets a point. */
const [N, EVERY] = [720, 2] as const;
/** Metres from the ring road to the end of a plot at the sea. */
const DEEP = 146;
/** Metres of land that a plot at the sea needs. With less the road runs along the water. */
const LEAST = 66;
/** Depth of a plot that lies back to back with another one, and of one at the golf course. */
const [ROW, FAIRWAY] = [104, 112] as const;
/** Metres of road that a plot takes, by where it lies: the least and the most. No two next to each other are the same (row 512). */
const FRONTS = {
  shore: [112, 260],
  row: [98, 200],
  estate: [128, 260],
  fairway: [112, 230],
} as const;
/** How many in a hundred stretches between the two roads have plots that run from the one to the other. */
const THROUGH = 62;
/** Metres between two links from the one ring to the other, and between a side road and the next one. */
const [LINKS, OFFSET] = [470, 62] as const;
/** A headland that sticks out more than this gets a dead end. Metres from its end to the sea. */
const [HEADLAND, BEHIND] = [196, 100] as const;
/** The circle at the end of it. */
export const CIRCLE = 13;

export type PlotKind = "crown" | "shore" | "row" | "estate" | "fairway";
export interface Plot {
  kind: PlotKind;
  lot: Poly;
  /** Along the street, with the house to the left of that: from the street to the back is a quarter turn further. */
  ux: number;
  uy: number;
}
export interface Close {
  /** From the ring road to the middle of the circle. */
  line: Point[];
}
export interface Shape {
  /** What the pavement would be round: everything between them is road. */
  blocks: Poly[];
  roads: Network;
  plots: Plot[];
  /** The two halves of the ferry quarter, left and right of the avenue for who looks at the sea. */
  quarter: [Poly, Poly];
  /** The land in the middle, the club house at the end of the avenue, and the park. */
  golf: Poly;
  club: Poly;
  park: Poly;
  /** Strips where the road runs along the sea. */
  seaside: Poly[];
  closes: Close[];
  /** The middle of every road, for the trees along it. */
  lines: { points: Point[]; road: number; closed: boolean }[];
  /** Out to sea at the ferry, and where the avenue meets each of the roads. */
  out: Point;
  avenue: Point[];
  posts: Post[];
}
/** Where a guard post stands in the middle of a road, and which way that road runs there. */
export interface Post {
  at: Point;
  way: Point;
  /** On the avenue. */
  isWide?: boolean;
}

const wrap = (i: number): number => ((i % N) + N) % N;
const angleOf = (i: number): number => (i / N) * TAU;
/** 0 at `from` and 1 at `to`, smoothly. */
const ramp = (v: number, from: number, to: number): number => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const round = (a: number): number => a - TAU * Math.floor(a / TAU);

/** Something that has a value in every direction. */
class Around {
  constructor(readonly r: Float64Array) {}
  at(angle: number): number {
    const t = (round(angle) / TAU) * N;
    const i = Math.floor(t);
    const [a, b] = [this.r[wrap(i)] as number, this.r[wrap(i + 1)] as number];
    return a + (b - a) * (t - i);
  }
  /** The average of so many directions to both sides, a few times over. */
  calm(half: number, times: number): Around {
    let now = this.r;
    for (let k = 0; k < times; k++) {
      now = now.map((_, i) => {
        let sum = 0;
        for (let d = -half; d <= half; d++) sum += now[wrap(i + d)] as number;
        return sum / (half * 2 + 1);
      });
    }
    return new Around(now);
  }
  lowest(half: number): Around {
    const own = this.r.map((_, i) => {
      let least = Infinity;
      for (let d = -half; d <= half; d++) least = Math.min(least, this.r[wrap(i + d)] as number);
      return least;
    });
    return new Around(own);
  }
  map(to: (r: number, i: number) => number): Around {
    return new Around(this.r.map((r, i) => to(r, i)));
  }
  get least(): number {
    return this.r.reduce((a, b) => Math.min(a, b), Infinity);
  }
  get mean(): number {
    return this.r.reduce((a, b) => a + b, 0) / N;
  }
}

/** The directions from one to another in which a road has a point, with both ends. */
function between(a: number, b: number): number[] {
  const step = (TAU / N) * EVERY;
  const out = [a];
  for (let k = Math.floor(a / step) + 1; k * step < b - step * 0.2; k++) {
    if (k * step > a + step * 0.2) out.push(k * step);
  }
  out.push(b);
  return out;
}

/** Points that are the same spot become one, so roads meet there. */
class Net {
  private readonly xy: number[] = [];
  private readonly edges: number[] = [];
  private readonly known = new Map<string, number>();
  private at([x, y]: Point): number {
    const key = `${Math.round(x)}:${Math.round(y)}`;
    const old = this.known.get(key);
    if (old !== undefined) return old;
    const k = this.xy.length / 2;
    this.xy.push(x, y);
    this.known.set(key, k);
    return k;
  }
  line(points: readonly Point[], road: number) {
    for (let k = 1; k < points.length; k++) {
      const [a, b] = [this.at(points[k - 1] as Point), this.at(points[k] as Point)];
      if (a !== b) this.edges.push(a, b, road);
    }
  }
  pack(): Network {
    return { nodes: Float32Array.from(this.xy), edges: Uint32Array.from(this.edges) };
  }
}

/** A shape that is made point by point. The tag says what lies along the edge from that point on. */
class Outline {
  readonly p: Poly = { x: [], y: [], tag: [] };
  add(points: readonly Point[], tag: number): this {
    for (const [x, y] of points) {
      this.p.x.push(x);
      this.p.y.push(y);
      this.p.tag.push(tag);
    }
    return this;
  }
}

interface Link {
  /** Where it leaves the outer ring, and where it comes out at the inner one. */
  outer: number;
  inner: number;
  road: number;
}

export function layShape(
  plan: Plan,
  coast: Coast,
  warp: Warp,
  widths: Widths,
  seed: number,
): Shape {
  const rng = new Rng(seed, 100, plan.index);
  const { mean } = plan;
  const dock = plan.far?.dock ?? 0;
  const reach = widths.map((w) => w / 2);
  const half = reach[ROAD.street] as number;
  /** So many metres along the coast, in directions. */
  const span = (metres: number) => Math.max(1, Math.round((metres / (mean * TAU)) * N));
  const off = (a: number, b: number) => turn(a, b) * mean;
  const spot = (angle: number, r: number): Point =>
    warp(plan.x + cos(angle) * r, plan.y + sin(angle) * r);

  /** To where the land of the coast begins. */
  const edge = new Around(
    Float64Array.from(
      { length: N },
      (_, i) => cityRadiusAt(plan, angleOf(i)) + (reach[ROAD.avenue] as number),
    ),
  );

  // --- The two rings ---
  const views = viewsOf();
  const deep = (i: number): number => {
    const angle = angleOf(i);
    const normal = DEEP + 15 * ringNoise(seed, 101, i / N, 13);
    const quarter = ramp(off(angle, dock), QUARTER + 210, QUARTER + 20);
    let d = normal + (AT_FERRY - normal) * quarter;
    for (const v of views) d += (0 - d) * ramp(off(angle, v), 230, 60);
    return d;
  };
  /** A strip along something that runs askew takes more metres towards the middle than it is wide. */
  const askew = (a: Around) => {
    const calm = a.calm(span(60), 2);
    return (i: number): number => {
      const slope = ((calm.r[wrap(i + 4)] as number) - (calm.r[wrap(i - 4)] as number)) / 8;
      const s = slope / ((TAU / N) * (calm.r[i] as number));
      return Math.min(1.6, Math.sqrt(1 + s * s));
    };
  };
  const coastal = askew(edge);
  const ring = edge
    .lowest(span(34))
    .map((r, i) => r - deep(i) * coastal(i))
    .calm(span(38), 3)
    .map((r, i) => Math.min(r, (edge.r[i] as number) - half - 3));
  const inland = askew(ring);
  const inside = ring
    .calm(span(110), 2)
    .lowest(span(20))
    .map((r, i) => {
      const wide = ROW * 2 + half * 2 + 9 * (1 + ringNoise(seed, 102, i / N, 7));
      return r - wide * inland(i);
    })
    .calm(span(84), 3);
  /** Too small for a second ring: then the golf course begins behind the first one. */
  const isSmall = inside.least < 190;
  const inner = isSmall ? ring : inside;

  // --- The links between them, and the dead ends ---
  const links = linksOf();
  const closes = closesOf();

  const onRing = (r: Around, a: number, b: number): Point[] =>
    between(a, b).map((angle) => spot(angle, r.at(angle)));
  const linkLine = ({ outer, inner: to }: Link): Point[] =>
    Array.from({ length: 13 }, (_, k): Point => {
      const t = k / 12;
      const way = to - outer;
      const [from, till] = [ring.at(outer), inner.at(to)];
      return spot(outer + way * t * t * (3 - 2 * t), from + (till - from) * t);
    });
  /** The edge of the land, from one direction to another. `pull`: so many metres further inland. */
  const { city } = coast;
  const many = city.length / 2;
  const landEdge = (a: number, b: number, pull = 0): Point[] => {
    const at = (t: number): Point => {
      const i = Math.floor(t);
      const [p, q] = [((i % many) + many) % many, (((i + 1) % many) + many) % many];
      const part = t - i;
      const x = (city[p * 2] as number) * (1 - part) + (city[q * 2] as number) * part;
      const y = (city[p * 2 + 1] as number) * (1 - part) + (city[q * 2 + 1] as number) * part;
      const [ex, ey] = [coast.x - x, coast.y - y];
      const long = Math.sqrt(ex * ex + ey * ey) || 1;
      return [x + (ex * pull) / long, y + (ey * pull) / long];
    };
    const [from, to] = [(a / TAU) * many, (b / TAU) * many];
    const out = [at(from)];
    for (let i = Math.floor(from) + 1; i < to; i++) out.push(at(i));
    out.push(at(to));
    return out;
  };

  const net = new Net();
  const lines: Shape["lines"] = [];
  const blocks: Poly[] = [];
  const plots: Plot[] = [];
  const kerbOf = (o: Outline): Poly => inset(oriented(o.p), (tag) => reach[tag] as number);
  const isLand = (p: Poly) => p.x.length > 2 && area(p) > 300;

  // --- Along the sea ---
  const seaside: Poly[] = [];
  const [first, last] = [
    dock + ((QUARTER / mean) * mean) / ring.at(dock),
    dock - QUARTER / ring.at(dock),
  ];
  for (const { from, to, start, end, wide } of stretches()) {
    const o = new Outline().add(onRing(ring, from, to).slice(0, -1), ROAD.street);
    o.add([spot(to, ring.at(to))], end === null ? ROAD.none : ROAD.street);
    if (end !== null && end < Infinity) o.add([spot(to, end)], ROAD.none);
    o.add(landEdge(from, to).reverse().slice(0, -1), ROAD.none);
    o.add(landEdge(from, from + 1e-6).slice(0, 1), start === Infinity ? ROAD.street : ROAD.none);
    if (start !== null && start < Infinity) o.add([spot(from, start)], ROAD.street);
    const kerb = kerbOf(o);
    if (!isLand(kerb)) continue;
    blocks.push(kerb);
    if (!wide) seaside.push(kerb);
    else cutUp(kerb, from, to, ring, 1, FRONTS.shore, "shore");
  }

  // --- Between the two rings: two rows of plots, back to back ---
  if (!isSmall) {
    links.forEach((link, k) => {
      const next = links[(k + 1) % links.length] as Link;
      const more = k + 1 < links.length ? 0 : TAU;
      const [a, b] = [link, { ...next, outer: next.outer + more, inner: next.inner + more }];
      const o = new Outline().add(onRing(ring, a.outer, b.outer).slice(0, -1), ROAD.street);
      o.add(linkLine(b).slice(0, -1), b.road);
      o.add(onRing(inner, a.inner, b.inner).reverse().slice(0, -1), ROAD.street);
      o.add(linkLine(a).reverse().slice(0, -1), a.road);
      const kerb = kerbOf(o);
      if (!isLand(kerb)) return;
      blocks.push(kerb);
      if (rng.next() * 100 < THROUGH) {
        // One row of enormous plots, with a gate at the one road or at the other.
        if (rng.next() < 0.5) cutUp(kerb, a.outer, b.outer, ring, -1, FRONTS.estate, "estate");
        else cutUp(kerb, a.inner, b.inner, inner, 1, FRONTS.estate, "estate");
        return;
      }
      const [low, high] = [Math.min(a.outer, a.inner) - 0.05, Math.max(b.outer, b.inner) + 0.05];
      const middle = between(low, high).map((t) => spot(t, (ring.at(t) + inner.at(t)) / 2));
      const none = middle.map(() => ROAD.none);
      const [x, y] = [middle.map((p) => p[0]), middle.map((p) => p[1])];
      const halves = split(kerb, { x, y, left: none, right: none });
      const at = (a.outer + b.outer + a.inner + b.inner) / 4;
      const isOuter = (p: Poly) => holds(p, ...spot(at, ring.at(at) - half - 14));
      for (const p of halves) {
        if (isOuter(p)) cutUp(p, a.outer, b.outer, ring, -1, FRONTS.row, "row");
        else cutUp(p, a.inner, b.inner, inner, 1, FRONTS.row, "row");
      }
    });
  }

  // --- In the middle: plots at the golf course, the club house, and a park ---
  const heart = kerbOf(new Outline().add(onRing(inner, 0, TAU).slice(0, -1), ROAD.street));
  blocks.push(heart);
  const { golf, club, park } = middleOf();

  // --- The ferry quarter ---
  const quay = landEdge(last, first, half);
  const middle = landEdge(dock, dock + 1e-6, half)[0] as Point;
  const quarter = [
    [last, dock],
    [dock, first],
  ].map(([a = 0, b = 0]) => {
    const o = new Outline().add(onRing(ring, a, b).slice(0, -1), ROAD.street);
    o.add([spot(b, ring.at(b))], b === dock ? ROAD.avenue : ROAD.street);
    o.add(landEdge(a, b, half).reverse().slice(0, -1), ROAD.street);
    o.add([landEdge(a, a + 1e-6, half)[0] as Point], a === dock ? ROAD.avenue : ROAD.street);
    const kerb = kerbOf(o);
    blocks.push(kerb);
    return kerb;
  }) as [Poly, Poly];

  // --- The roads, as the traffic knows them ---
  const corners = [...links.map((l) => l.outer), ...closes.map((c) => c.angle), first, last, dock];
  roadRound(ring, corners);
  if (!isSmall) {
    roadRound(
      inner,
      links.map((l) => l.inner),
    );
  }
  if (!isSmall) for (const l of links) road(linkLine(l), l.road);
  const side = (angle: number): Point[] => [
    spot(angle, ring.at(angle)),
    landEdge(angle, angle + 1e-6, half)[0] as Point,
  ];
  road(side(last), ROAD.street);
  road(side(first), ROAD.street);
  road(side(dock), ROAD.avenue);
  const at = quay.findIndex(([x, y], k) => {
    const [px, py] = quay[k + 1] ?? [x, y];
    return (middle[0] - x) * (px - x) + (middle[1] - y) * (py - y) >= 0 && near(middle, [px, py]);
  });
  const cut = at < 0 ? Math.floor(quay.length / 2) : at + 1;
  road([...quay.slice(0, cut), middle], ROAD.street);
  road([middle, ...quay.slice(cut)], ROAD.street);
  const dead: Close[] = closes.map(({ angle, end }) => {
    const line = [spot(angle, ring.at(angle)), spot(angle, end)];
    road(line, ROAD.street);
    return { line };
  });

  const avenue = [middle, spot(dock, ring.at(dock)), spot(dock, inner.at(dock))];
  const out: Point = [cos(dock), sin(dock)];
  const all = { blocks, roads: net.pack(), plots, quarter, golf, club, park, seaside };
  // A guard post on every road out of the ferry quarter: both ways round the island, and on the avenue behind the ring road.
  const postAt = (from: Point, to: Point): Post => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.sqrt(dx * dx + dy * dy) || 1;
    return { at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], way: [dx / long, dy / long] };
  };
  const onward = (angle: number, way: 1 | -1): Post => {
    const [a, b] = [44, 50].map((m) => angle + (way * m) / ring.at(angle)) as [number, number];
    return postAt(spot(a, ring.at(a)), spot(b, ring.at(b)));
  };
  const posts = [onward(first, 1), onward(last, -1)];
  const main = links.find((l) => l.road === ROAD.avenue);
  if (main && !isSmall) {
    const line = linkLine(main);
    posts.push({ ...postAt(line[3] as Point, line[4] as Point), isWide: true });
  }
  return { ...all, closes: dead, lines, out, avenue, posts };

  function near([x, y]: Point, [px, py]: Point): boolean {
    return (x - px) * (x - px) + (y - py) * (y - py) < 60 * 60;
  }
  function road(points: Point[], kind: number) {
    net.line(points, kind);
    lines.push({ points, road: kind, closed: false });
  }
  /** A whole ring, with a point wherever another road comes out on it. */
  function roadRound(r: Around, spots: number[]) {
    const own = [...new Set(spots.map(round))].sort((a, b) => a - b);
    const start = own[0] ?? 0;
    const points = own.flatMap((a, k) => {
      const b = own[k + 1] ?? start + TAU;
      return onRing(r, a, b).slice(0, -1);
    });
    net.line([...points, points[0] as Point], ROAD.street);
    lines.push({ points, road: ROAD.street, closed: true });
  }

  /** Two or three places where the road comes to the sea: in the bays, away from the ferry and from each other. */
  function viewsOf(): number[] {
    const calm = edge.calm(span(60), 1);
    const wide = edge.calm(span(420), 2);
    const all_ = Array.from({ length: N / 4 }, (_, k) => k * 4)
      .map((i) => ({ i, dent: (wide.r[i] as number) - (calm.r[i] as number) + rng.range(0, 14) }))
      .filter(({ i }) => off(angleOf(i), dock) > QUARTER + 420)
      .sort((p, q) => q.dent - p.dent || p.i - q.i);
    const most = mean > 700 ? 3 : mean > 480 ? 2 : 1;
    const found: number[] = [];
    for (const { i } of all_) {
      if (found.length < most && found.every((v) => off(v, angleOf(i)) > mean * 0.95)) {
        found.push(angleOf(i));
      }
    }
    return found;
  }

  function linksOf(): Link[] {
    const count = Math.max(3, Math.round((TAU * inner.mean) / LINKS));
    const own: Link[] = [{ outer: dock, inner: dock, road: ROAD.avenue }];
    for (let k = 1; k < count; k++) {
      const outer = dock + ((k + rng.range(-0.16, 0.16)) / count) * TAU;
      // It leaves the one ring to the left or to the right, and comes out further on at the other one.
      const bend = ((rng.next() < 0.5 ? -1 : 1) * rng.range(24, 58)) / inner.mean;
      own.push({ outer, inner: outer + bend, road: ROAD.street });
    }
    const turned = own.map((l) => {
      const more = TAU * Math.floor(l.outer / TAU);
      return { ...l, outer: l.outer - more, inner: l.inner - more };
    });
    return turned.sort((a, b) => a.outer - b.outer);
  }

  function closesOf(): { angle: number; end: number }[] {
    const deepest = Array.from({ length: N }, (_, i) => ({
      i,
      d: (edge.r[i] as number) - (ring.r[i] as number),
    }))
      .filter(({ i, d }) => d / coastal(i) > HEADLAND)
      .sort((p, q) => q.d - p.d || p.i - q.i);
    const found: { angle: number; end: number }[] = [];
    for (const { i, d } of deepest) {
      const angle = angleOf(i);
      if (off(angle, dock) < QUARTER + 300) continue;
      if (found.some((c) => off(c.angle, angle) < 280)) continue;
      // Never across from another side road.
      const isFree = (a: number) => links.every((l) => off(l.outer, a) > OFFSET);
      const shifts = [0, OFFSET / mean, -OFFSET / mean, (OFFSET * 1.8) / mean];
      const own = shifts.map((s) => angle + s).find(isFree);
      if (own === undefined) continue;
      const length = clamp(d - BEHIND, 70, 175);
      found.push({ angle: round(own), end: ring.at(own) + length });
    }
    return found;
  }

  /**
   * The land outside the ring road, piece by piece, from the one side of the ferry quarter round to the other. `start` and `end`: how far
   * the road there runs. Infinity: to the sea, null: there is none.
   */
  function stretches() {
    interface Stop {
      angle: number;
      end: number | null;
    }
    const [a, b] = [first, last + TAU];
    const stops: Stop[] = [{ angle: a, end: Infinity }];
    const room = (angle: number) => edge.at(angle) - ring.at(angle) >= LEAST;
    const step = TAU / N;
    let is = room(a);
    for (let t = a + step; t < b; t += step) {
      if (room(t) === is) continue;
      is = !is;
      stops.push({ angle: t, end: null });
    }
    for (const c of closes) {
      const angle = [c.angle, c.angle + TAU, c.angle - TAU].find((t) => t > a && t < b);
      if (angle !== undefined) stops.push({ angle, end: c.end });
    }
    stops.push({ angle: b, end: Infinity });
    stops.sort((p, q) => p.angle - q.angle);
    return stops.slice(1).map((s, k) => {
      const p = stops[k] as Stop;
      const wide = room((p.angle + s.angle) / 2);
      return { from: p.angle, to: s.angle, start: p.end, end: s.end, wide };
    });
  }

  /** Which way a road runs there, further round the island. Not every bend counts, or two borders of a plot would meet. */
  function wayAt(front: Around, angle: number): Point {
    const d = 34 / front.at(angle);
    const [[ax, ay], [bx, by]] = [
      spot(angle - d, front.at(angle - d)),
      spot(angle + d, front.at(angle + d)),
    ];
    const long = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)) || 1;
    return [(bx - ax) / long, (by - ay) / long];
  }
  /** Cuts a strip of land into plots, square to the road `front`. `way`: 1 for land outside of it, -1 for land inside. */
  function cutUp(
    kerb: Poly,
    from: number,
    to: number,
    front: Around,
    way: 1 | -1,
    [least, most]: readonly [number, number],
    kind: PlotKind,
  ) {
    // Metres along the road, so a plot is as wide where that runs askew.
    const steps = between(from, to);
    const far = [0];
    for (let k = 1; k < steps.length; k++) {
      const [a, b] = [steps[k - 1] as number, steps[k] as number];
      const [[ax, ay], [bx, by]] = [spot(a, front.at(a)), spot(b, front.at(b))];
      const d = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
      far.push((far[k - 1] as number) + d);
    }
    const all_ = far[far.length - 1] as number;
    const angleAt = (metres: number): number => {
      let k = 1;
      while (k < far.length - 1 && (far[k] as number) < metres) k++;
      const [f0, f1] = [far[k - 1] as number, far[k] as number];
      const [a, b] = [steps[k - 1] as number, steps[k] as number];
      return a + (b - a) * clamp((metres - f0) / (f1 - f0 || 1), 0, 1);
    };
    // One after the other, each as wide as the dice say: many ordinary ones, and now and then a huge one. Then stretched to fit.
    const fronts: number[] = [];
    let sum = 0;
    while (sum < all_ - least * 0.5) {
      const t = rng.next();
      const next = least + (most - least) * t * t;
      fronts.push(next);
      sum += next;
    }
    if (fronts.length === 0) fronts.push(all_);
    // Too much in it: the last one goes, when the others are wide enough without it.
    if (fronts.length > 1 && sum > all_ * 1.12) sum -= fronts.pop() as number;
    const count = fronts.length;
    const bounds = [0];
    for (const f of fronts) bounds.push((bounds[bounds.length - 1] as number) + (f * all_) / sum);
    for (let k = 0; k < count; k++) {
      const [a, b] = [bounds[k] as number, bounds[k + 1] as number];
      // First roughly, seen from the middle of the island: a strip can bend so far that a straight line meets it twice.
      const more = 150 / front.at(angleAt(a));
      let lot = clipRound(kerb, angleAt(a) - more, 1);
      lot = clipRound(lot, angleAt(b) + more, -1);
      if (k > 0) lot = clipAt(lot, angleAt(a), front, 1);
      if (k < count - 1) lot = clipAt(lot, angleAt(b), front, -1);
      const size = lot.x.length < 3 ? 0 : area(lot);
      if (size < 1100) continue;
      const [tx, ty] = wayAt(front, angleAt((a + b) / 2));
      const own = kind === "shore" && size > 17_500 ? "crown" : kind;
      // From the street to the back is a quarter turn to the right of `u`.
      plots.push({ kind: own, lot, ux: -tx * way, uy: -ty * way });
    }
  }
  /** The part of a shape on one side of a line from the middle of the island: `side_` 1 for further round. */
  function clipRound(p: Poly, angle: number, side_: 1 | -1): Poly {
    if (p.x.length < 3) return p;
    const [[ax, ay], [bx, by]] = [spot(angle, 0), spot(angle, ring.at(angle))];
    const [nx, ny] = [-(by - ay) * side_, (bx - ax) * side_];
    return clip(p, nx, ny, nx * ax + ny * ay, ROAD.none);
  }
  /** The part of a shape on one side of a line square to the road: `side_` 1 for further round. */
  function clipAt(p: Poly, angle: number, front: Around, side_: 1 | -1): Poly {
    const [x, y] = spot(angle, front.at(angle));
    const [tx, ty] = wayAt(front, angle);
    return clip(p, tx * side_, ty * side_, (tx * x + ty * y) * side_, ROAD.none);
  }

  function middleOf() {
    const kerb = inner.map((r) => r - half);
    const at_ = inner.mean;
    /** From where to where nothing is built, and how far that land goes in. */
    const clubHalf = 85 / at_;
    const parkAt = dock + TAU * rng.range(0.32, 0.68);
    const parkHalf = clamp(170 / at_, 0.12, 0.5);
    const opens = [
      { a: dock - clubHalf, b: dock + clubHalf, deep: 95 },
      { a: parkAt - parkHalf, b: parkAt + parkHalf, deep: clamp(at_ * 0.42, 90, 210) },
    ].sort((p, q) => p.a - q.a);
    const piece = (a: number, b: number, d: number): Poly => {
      const o = new Outline().add(onRing(kerb, a, b), ROAD.street);
      o.p.tag[o.p.tag.length - 1] = ROAD.none;
      o.add(
        onRing(
          kerb.map((r) => r - d),
          a,
          b,
        ).reverse(),
        ROAD.none,
      );
      return oriented(o.p);
    };
    const course = new Outline();
    opens.forEach(({ a, b, deep: d }, k) => {
      const next = opens[(k + 1) % opens.length] as (typeof opens)[0];
      const till = next.a + (k + 1 < opens.length ? 0 : TAU);
      course.add(
        onRing(
          kerb.map((r) => r - d),
          a,
          b,
        ),
        ROAD.none,
      );
      // Plots from here to the next open part, with a look at the course between two groups of them.
      const long = (till - b) * at_;
      const groups = Math.max(1, Math.round(long / 560));
      const view = 120 / at_;
      const wide = (till - b - view * (groups - 1)) / groups;
      for (let g = 0; g < groups; g++) {
        const from = b + g * (wide + view);
        const strip = piece(from, from + wide, FAIRWAY);
        cutUp(strip, from, from + wide, inner, -1, FRONTS.fairway, "fairway");
        course.add(
          onRing(
            kerb.map((r) => r - FAIRWAY),
            from,
            from + wide,
          ),
          ROAD.none,
        );
        if (g < groups - 1) course.add(onRing(kerb, from + wide, from + wide + view), ROAD.none);
      }
    });
    const [p, q] = opens as [(typeof opens)[0], (typeof opens)[0]];
    const isClub = (o: typeof p) => turn((o.a + o.b) / 2, dock) < 0.01;
    const [own, other] = isClub(p) ? [p, q] : [q, p];
    return {
      golf: oriented(course.p),
      club: piece(own.a, own.b, own.deep),
      park: piece(other.a, other.b, other.deep),
    };
  }
}
