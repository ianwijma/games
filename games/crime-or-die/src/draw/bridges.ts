/** Bridges: the deck with its road lines, and per kind of bridge what stands on it. */
import { BRIDGES, type Bridge, type Coast, type Crossing, ROAD, type Widths } from "../map/types";
import { Packer } from "./gl";
import { OVER } from "./ground/roads";
import { quad } from "./ground/triangles";
import { type Colour, PATTERN, Solids } from "./solids";
import { SURFACE } from "./surfaces";

interface LinePoint {
  x: number;
  y: number;
  half: number;
  /** Metres from the start of the bridge. */
  at: number;
  /** To the left of the line. */
  nx: number;
  ny: number;
}

function pointsOf(b: Bridge): LinePoint[] {
  const n = b.line.length / 3;
  const points: LinePoint[] = [];
  for (let i = 0; i < n; i++) {
    const [x, y, half] = [0, 1, 2].map((k) => b.line[i * 3 + k] as number) as [
      number,
      number,
      number,
    ];
    const h = Math.max(0, i - 1) * 3;
    const j = Math.min(n - 1, i + 1) * 3;
    const dx = (b.line[j] as number) - (b.line[h] as number);
    const dy = (b.line[j + 1] as number) - (b.line[h + 1] as number);
    const len = Math.hypot(dx, dy) || 1;
    const last = points[i - 1];
    const at = last ? last.at + Math.hypot(x - last.x, y - last.y) : 0;
    points.push({ x, y, half, at, nx: -dy / len, ny: dx / len });
  }
  return points;
}

/** The spot at a distance along the bridge. */
function spotAt(points: LinePoint[], d: number): LinePoint {
  let i = 0;
  while (i < points.length - 2 && (points[i + 1] as LinePoint).at < d) i++;
  const p = points[i] as LinePoint;
  const q = points[i + 1] as LinePoint;
  const t = (d - p.at) / (q.at - p.at || 1);
  const mix = (k: keyof LinePoint) => p[k] + (q[k] - p[k]) * t;
  return { x: mix("x"), y: mix("y"), half: mix("half"), at: d, nx: mix("nx"), ny: mix("ny") };
}

/** The part of the bridge from one distance to another. */
function part(points: LinePoint[], from: number, to: number): LinePoint[] {
  const inside = points.filter((p) => p.at > from && p.at < to);
  return [spotAt(points, from), ...inside, spotAt(points, to)];
}

/** How wide the pavement of a bridge is, and how far from the coast road it is looked for where it can begin. */
const [PAVEMENT, LOOK] = [2.5, 200];

/** Metres from a spot to the middle of the road along a coast. */
function toCoastRoad({ city }: Coast, x: number, y: number): number {
  let least = Infinity;
  for (let i = 0; i < city.length; i += 2) {
    const j = (i + 2) % city.length;
    const [ax, ay] = [city[i] as number, city[i + 1] as number];
    const [ex, ey] = [(city[j] as number) - ax, (city[j + 1] as number) - ay];
    const on = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1);
    const t = Math.min(1, Math.max(0, on));
    least = Math.min(least, Math.hypot(ax + ex * t - x, ay + ey * t - y));
  }
  return least;
}

/**
 * Decks over the water with a kerb, their road lines, and all that stands on them. `banks` has what lies in the water:
 * the bank of a causeway, and the shadow of the others. It has to be drawn before the land, so it never lies over a
 * street (feedback 143).
 */
export function bridgesMesh(
  bridges: Bridge[],
  widths: Widths,
  coasts: readonly Coast[],
): Record<"banks" | "decks" | "lines" | "solids", Uint8Array<ArrayBuffer>> {
  const banks = new Packer();
  const decks = new Packer();
  const lines = new Packer();
  const solids = new Solids();
  // The line starts in the middle of the coast road.
  const crossing = (widths[ROAD.avenue] as number) / 2;
  bridges.forEach((b, index) => {
    const points = pointsOf(b);
    const total = (points[points.length - 1] as LinePoint).at;
    /** From one distance beside the middle to another, over a part of the bridge. */
    const strip = (
      out: Packer,
      list: LinePoint[],
      [from, to]: readonly [side: (o: LinePoint) => number, side: (o: LinePoint) => number],
      surface: number,
      a = 255,
      shift = 0,
    ) => {
      const at = (o: LinePoint, off: number) => [
        o.x + o.nx * off + shift,
        o.y + o.ny * off + shift * 1.2,
      ];
      for (let i = 0; i + 1 < list.length; i++) {
        const [p, q] = [list[i] as LinePoint, list[i + 1] as LinePoint];
        quad(
          out,
          [...at(p, from(p)), ...at(q, from(q)), ...at(q, to(q)), ...at(p, to(p))],
          surface,
          [a, a],
        );
      }
    };
    /** So much wider than the road, on both sides. */
    const wider = (more: number) =>
      [(o: LinePoint) => o.half + more, (o: LinePoint) => -o.half - more] as const;
    const outside = part(points, crossing, total - crossing);
    if (b.kind === "causeway") {
      // It lies on the bottom of the sea, on a bank of sand and rocks.
      strip(banks, outside, wider(16), SURFACE.shallow, 150);
      strip(banks, outside, wider(8), SURFACE.quay);
    } else {
      const over = part(points, crossing + 60, total - crossing - 60);
      strip(banks, over, wider(2), SURFACE.shade, 120, 22);
    }
    /**
     * Metres from an end of the line to where this side of the bridge is clear of the coast road. A bridge can leave
     * the coast at a small angle, and then that is a long way.
     */
    const clear = (side: number, last: boolean): number => {
      const coast = coasts.find((c) => c.index === (last ? b.to : b.from));
      if (!coast) return crossing;
      for (let d = crossing; d < Math.min(LOOK, total / 2 - 1); d += 1) {
        const p = spotAt(points, last ? total - d : d);
        const off = (p.half + PAVEMENT) * side;
        if (toCoastRoad(coast, p.x + p.nx * off, p.y + p.ny * off) >= crossing) return d;
      }
      return crossing;
    };
    const ends = [1, -1].map((side) => [clear(side, false), clear(side, true)] as const);
    [1, -1].forEach((side, k) => {
      const [from, to] = ends[k] as readonly [number, number];
      const edge = [
        (o: LinePoint) => o.half * side,
        (o: LinePoint) => (o.half + PAVEMENT) * side,
      ] as const;
      strip(decks, part(points, from, total - to), edge, SURFACE.pavement);
    });
    strip(decks, points, wider(0), SURFACE.asphalt);
    // Its lines and the zebra before them start where both sides are clear.
    const [start, stop] = [0, 1].map((k) => Math.max(...ends.map((e) => e[k] as number))) as [
      number,
      number,
    ];
    const road = part(points, start, total - stop);
    const long = total - start - stop;
    for (const side of [1, -1]) {
      for (let i = 0; i + 1 < road.length; i++) {
        const p = road[i] as LinePoint;
        const q = road[i + 1] as LinePoint;
        const point = (o: LinePoint, kerb: boolean) => {
          // One of the two halves draws the middle line.
          const over = side === 1 ? OVER : 0;
          const w = kerb ? o.half * side : -over;
          const along = o.at - start;
          lines.f(o.x + o.nx * w, o.y + o.ny * w);
          lines.f(along, kerb ? 0 : o.half + over, long, o.half, along);
          lines.b(b.road, 1, 1, side === 1 ? 1 : 0);
        };
        point(p, true);
        point(q, true);
        point(q, false);
        point(p, true);
        point(q, false);
        point(p, false);
      }
    }
    // Over the water: from the shore of one island to that of the other.
    const from = (points[1] as LinePoint).at;
    const to = (points[points.length - 2] as LinePoint).at;
    build(solids, b, points, from, to, index);
  });
  return {
    ...{ banks: banks.done(), decks: decks.done() },
    ...{ lines: lines.done(), solids: solids.out.done() },
  };
}

/** What stands on the low bridges over a river or a channel. */
export function crossingSolids(crossings: Crossing[], widths: Widths): Uint8Array<ArrayBuffer> {
  const s = new Solids();
  crossings.forEach((c, i) => {
    const [ex, ey] = [c.bx - c.ax, c.by - c.ay];
    const len = Math.hypot(ex, ey) || 1;
    s.at(c.ax, c.ay, ex / len, ey / len);
    const half = (widths[c.road] as number) / 2;
    const edge = half + (c.road === ROAD.highway ? 1.4 : 2.8);
    const paint = PAINT[(i * 3 + c.road) % PAINT.length] as Colour;
    // A big road over wide water gets steel bows, a small one stone walls with posts.
    const bows = c.road <= ROAD.boulevard && len > 70 && !c.below;
    for (const side of [-1, 1]) {
      const b = side * edge;
      // Each side starts where the bank is, also when the road comes in at an angle.
      const shift = b * c.skew;
      s.at(c.ax + (ex / len) * shift, c.ay + (ey / len) * shift, ex / len, ey / len);
      s.box([0, len], [b - 0.25, b + 0.25], [0, bows ? 0.9 : 1.1], bows ? RAIL : STONE);
      for (const a of [0, len]) s.box([a - 1, a + 1], [b - 0.8, b + 0.8], [0, 2.2], STONE);
      if (!bows) {
        const posts = Math.max(1, Math.round(len / 14));
        for (let k = 1; k < posts; k++) {
          const a = (len * k) / posts;
          s.box([a - 0.4, a + 0.4], [b - 0.45, b + 0.45], [0, 1.5], STONE);
        }
        continue;
      }
      const high = Math.min(11, len * 0.12);
      const parts = 8;
      const bow = (t: number) => 0.8 + high * 4 * t * (1 - t);
      for (let k = 0; k < parts; k++) {
        const [t, u] = [k / parts, (k + 1) / parts];
        s.beam([len * t, b, bow(t)], [len * u, b, bow(u)], 0.9, paint, PATTERN.plain, 1);
        if (k > 0) s.beam([len * t, b, 0.5], [len * t, b, bow(t)], 0.35, paint);
      }
    }
    if (!bows) return;
    s.at(c.ax, c.ay, ex / len, ey / len);
    for (const t of [0.4, 0.6]) {
      const z = 0.8 + Math.min(11, len * 0.12) * 4 * t * (1 - t);
      const [a, shift] = [len * t, edge * c.skew];
      s.beam([a - shift, -edge, z], [a + shift, edge, z], 0.6, paint);
    }
  });
  return s.out.done();
}

const PAINT: Colour[] = [
  [196, 82, 58],
  [70, 128, 132],
  [150, 146, 158],
  [204, 176, 120],
  [92, 104, 146],
];
const RAIL: Colour = [128, 122, 138];
const CABLE: Colour = [158, 148, 160];
const STONE: Colour = [146, 138, 150];
const BEACON: Colour = [255, 70, 60];

type At = readonly [d: number, side: number, z: number];

function build(s: Solids, b: Bridge, points: LinePoint[], from: number, to: number, index: number) {
  const span = to - from;
  const paint = PAINT[(index * 2 + BRIDGES.indexOf(b.kind)) % PAINT.length] as Colour;
  /** A bar between two spots: so far along the bridge, so far past its edge, so high. */
  const bar = (a: At, c: At, thick: number, colour: Colour, pattern = 0, high = thick) => {
    const world = ([d, side, z]: At): [number, number, number] => {
      const p = spotAt(points, d);
      const off = side === 0 ? 0 : Math.sign(side) * (p.half + Math.abs(side));
      return [p.x + p.nx * off, p.y + p.ny * off, z];
    };
    s.at(0, 0).beam(world(a), world(c), thick, colour, pattern, high);
  };
  /** A post beside the road, square to the bridge. */
  const post = (
    d: number,
    side: number,
    [a, w]: [number, number],
    z: [number, number],
    c: Colour,
    pattern = 0,
  ) => {
    const p = spotAt(points, d);
    const off = Math.sign(side) * (p.half + Math.abs(side));
    s.at(p.x + p.nx * off, p.y + p.ny * off, p.ny, -p.nx);
    s.box([-a / 2, a / 2], [-w / 2, w / 2], z, c, pattern);
  };
  /** The same thing at even distances of about `every` metres between two spots. */
  const evenly = (a: number, c: number, every: number, visit: (d: number, k: number) => void) => {
    const count = Math.max(1, Math.round((c - a) / every));
    for (let k = 0; k <= count; k++) visit(a + ((c - a) * k) / count, k);
  };
  /** A line in steps, for something that curves: the bridge itself, or a cable. */
  const run = (
    a: number,
    c: number,
    every: number,
    side: number,
    z: (t: number) => number,
    thick: number,
    colour: Colour,
    pattern = 0,
    high = thick,
  ) => {
    let last: At | null = null;
    evenly(a, c, every, (d) => {
      const now: At = [d, side, z((d - a) / (c - a))];
      if (last) bar(last, now, thick, colour, pattern, high);
      last = now;
    });
  };
  const sides = [1, -1];

  for (const side of sides) {
    // A causeway has a low wall, the others an open rail.
    const low = b.kind === "causeway";
    run(
      from,
      to,
      40,
      side * 2.2,
      () => (low ? 0.4 : 1),
      low ? 0.6 : 0.25,
      low ? STONE : RAIL,
      0,
      low ? 0.8 : 0.3,
    );
  }
  if (span < 60) return;

  switch (b.kind) {
    case "suspension": {
      const high = Math.min(68, Math.max(30, span * 0.085));
      // The middle part is never longer than the cables look strong enough for.
      const side = Math.max(span * 0.22, (span - 900) / 2);
      const towers = [from + side, to - side] as const;
      for (const d of towers) tower(d, high);
      const [t0, t1] = towers;
      for (const s1 of sides) {
        const edge = s1 * 1.6;
        const sag = (t: number) => 4 + (high - 4) * (2 * t - 1) * (2 * t - 1);
        const up = (t: number) => 2 + (high - 2) * t * t;
        run(t0, t1, 45, edge, sag, 0.8, paint);
        run(from + 6, t0, 45, edge, up, 0.8, paint);
        run(t1, to - 6, 45, edge, (t) => up(1 - t), 0.8, paint);
        evenly(t0 + 15, t1 - 15, 15, (d) => {
          bar([d, edge, 0.5], [d, edge, sag((d - t0) / (t1 - t0))], 0.25, CABLE);
        });
        evenly(from + 20, t0 - 12, 15, (d) => {
          bar([d, edge, 0.5], [d, edge, up((d - from - 6) / (t0 - from - 6))], 0.25, CABLE);
        });
        evenly(t1 + 12, to - 20, 15, (d) => {
          bar([d, edge, 0.5], [d, edge, up((to - 6 - d) / (to - 6 - t1))], 0.25, CABLE);
        });
        for (const d of [from + 4, to - 4]) post(d, s1 * 2.4, [9, 5], [0, 4.5], STONE);
      }
      return;
    }
    case "cable-stayed": {
      const count = Math.max(1, Math.round(span / 650));
      for (let k = 0; k < count; k++) {
        const d = from + (span * (k + 0.5)) / count;
        const reach = Math.min(span / count / 2 - 8, 260);
        const high = Math.min(80, Math.max(34, reach * 0.34));
        for (const s1 of sides) {
          // Two legs that lean together over the road.
          const p = spotAt(points, d);
          const foot = p.half + 2.6;
          s.at(p.x, p.y, p.ny, -p.nx);
          s.beam([0, s1 * foot, 0], [0, s1 * 1.1, high], 3.4, paint, PATTERN.plain, 5);
          for (let far = 24; far < reach; far += 28) {
            const top = high * (0.62 + (0.36 * far) / reach);
            for (const way of [-1, 1]) {
              const q = spotAt(points, d + way * far);
              const off = s1 * (q.half + 1.4);
              s.at(0, 0).beam(
                [p.x, p.y, top],
                [q.x + q.nx * off, q.y + q.ny * off, 0.6],
                0.4,
                CABLE,
              );
            }
          }
        }
        s.at(spotAt(points, d).x, spotAt(points, d).y, 1, 0);
        s.box([-1.8, 1.8], [-1.8, 1.8], [high * 0.6, high + 4], paint);
        s.box([-0.6, 0.6], [-0.6, 0.6], [high + 4, high + 5], BEACON, PATTERN.light);
      }
      return;
    }
    case "arch": {
      const count = Math.max(1, Math.round(span / 210));
      const long = span / count;
      for (let k = 0; k < count; k++) {
        const [a, c] = [from + k * long + 4, from + (k + 1) * long - 4];
        const high = Math.min(38, long * 0.19);
        const bow = (t: number) => 0.6 + high * 4 * t * (1 - t);
        for (const s1 of sides) {
          run(a, c, 13, s1 * 1.5, bow, 1.5, paint, PATTERN.plain, 1.8);
          evenly(a + 14, c - 14, 14, (d) => {
            bar([d, s1 * 1.5, 0.5], [d, s1 * 1.5, bow((d - a) / (c - a))], 0.3, paint);
          });
          post(a - 4, s1 * 2.2, [7, 4], [0, 3], STONE);
        }
        evenly(a + long * 0.26, c - long * 0.26, 16, (d) => {
          const z = bow((d - a) / (c - a));
          bar([d, 1.5, z], [d, -1.5, z], 0.7, paint);
        });
      }
      for (const s1 of sides) post(to, s1 * 2.2, [7, 4], [0, 3], STONE);
      return;
    }
    case "truss": {
      const high = 8.5;
      const count = Math.max(1, Math.round(span / 340));
      for (let k = 0; k < count; k++) {
        const [a, c] = [from + (span * k) / count + 3, from + (span * (k + 1)) / count - 3];
        for (const s1 of sides) {
          run(a, c, 34, s1 * 1.2, () => high / 2, 0.8, paint, PATTERN.lattice, high);
          for (const d of [a, c]) post(d, s1 * 1.2, [1.4, 1.4], [0, high + 0.6], paint);
        }
        evenly(a, c, 17, (d) => bar([d, 1.2, high], [d, -1.2, high], 0.6, paint));
      }
      return;
    }
    case "lift": {
      const middle = (from + to) / 2;
      const gap = Math.min(34, span * 0.2);
      for (const d of [middle - gap, middle + gap]) {
        for (const s1 of sides) {
          post(d, s1 * 2.6, [5, 4.4], [0, 34], paint, PATTERN.lattice);
          post(d, s1 * 2.6, [6, 5.4], [0, 3], STONE);
          post(d, s1 * 2.6, [3, 2.4], [22, 28], STONE);
        }
        bar([d, 2.6, 34.6], [d, -2.6, 34.6], 5, paint, PATTERN.plain, 1.4);
      }
      for (const s1 of sides) {
        bar(
          [middle - gap, s1 * 2.6, 34.4],
          [middle + gap, s1 * 2.6, 34.4],
          1.2,
          paint,
          PATTERN.lattice,
          2.4,
        );
        run(
          middle - gap + 3,
          middle + gap - 3,
          30,
          s1 * 1.2,
          () => 2.6,
          0.7,
          paint,
          PATTERN.lattice,
          5,
        );
        for (const d of [middle - gap, middle + gap]) {
          post(d, s1 * 2.6, [0.9, 0.9], [35.3, 36.2], BEACON, PATTERN.light);
        }
      }
      // Barriers with a light on both sides of the part that goes up.
      for (const d of [middle - gap - 14, middle + gap + 14]) {
        for (const s1 of sides) {
          post(d, s1 * 1.2, [0.8, 0.8], [0, 1.6], STONE);
          post(d, s1 * 1.2, [0.6, 0.6], [1.6, 2.2], BEACON, PATTERN.light);
        }
      }
      return;
    }
    case "causeway":
      return;
  }

  /** Two legs with crossbars, over the road. */
  function tower(d: number, high: number) {
    for (const side of sides) {
      post(d, side * 3, [6, 5], [0, 5], STONE);
      post(d, side * 2.6, [4.4, 3.2], [5, high + 2], paint);
      post(d, side * 2.6, [1.2, 1.2], [high + 2, high + 3.2], BEACON, PATTERN.light);
    }
    for (const z of [0.36, 0.68, 0.98]) {
      bar([d, 2.6, high * z], [d, -2.6, high * z], 2.6, paint, PATTERN.plain, 2.4);
    }
  }
}
