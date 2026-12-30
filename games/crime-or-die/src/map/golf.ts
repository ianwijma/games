/**
 * The golf course in the middle of the rich island (rows 502 and 505), as you see it: tees, fairways in stripes, greens with a flag, sand,
 * ponds, a path for the carts, and trees between the holes. Where the holes lie is in `golfplan.ts`. The sizes come from part 2 of
 * docs/crime-or-die/research/58-golf-courses.md.
 */
import { blob, type Extras, type Point, smooth } from "./extras";
import { type Course, type Dots, depthOf, dotsOf, far } from "./golfplan";
import { clamp, cos, noise, type Rng, sin, TAU } from "./num";
import { extent, type Poly } from "./poly";
import { PATH, SPOT, type SpotName } from "./types";

/** A spot on a line, which way that goes there, and how far along it is. */
interface Along {
  at: Point;
  dx: number;
  dy: number;
  s: number;
}
function follow(line: readonly Point[], step: number): Along[] {
  const out: Along[] = [];
  let s = 0;
  for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1] as Point, line[k] as Point];
    const d = far(a, b);
    if (d < 0.01) continue;
    const n = Math.max(1, Math.round(d / step));
    for (let i = k === 1 ? 0 : 1; i <= n; i++) {
      const t = i / n;
      const at: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      out.push({ at, dx: (b[0] - a[0]) / d, dy: (b[1] - a[1]) / d, s: s + d * t });
    }
    s += d;
  }
  // The directions are rounded off too, or the edge of a ribbon would jump at every point.
  return out.map((p, i) => {
    const q = out[Math.max(0, i - 1)] as Along;
    const r = out[Math.min(out.length - 1, i + 1)] as Along;
    const [dx, dy] = [q.dx + p.dx + r.dx, q.dy + p.dy + r.dy];
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    return { ...p, dx: dx / d, dy: dy / d };
  });
}
/** Metres to the closest of a list of spots, squared. */
function near(dots: Dots, x: number, y: number): number {
  let least = Infinity;
  for (const [ox, oy] of dots) {
    const d = (x - ox) * (x - ox) + (y - oy) * (y - oy);
    if (d < least) least = d;
  }
  return least;
}

/** Puts everything of the course on its land. `from`: the back of the club house, where the path for the carts begins and ends. */
export function layCourse(
  out: Extras,
  land: Poly,
  { holes }: Course,
  from: Point,
  rng: Rng,
  seed: number,
) {
  const inland = depthOf(land);
  const lines = holes.map((h) => smooth(h.line, false, 3));
  const all: Dots[] = lines.map((l) => dotsOf(l, 11));
  const cart: Dots = [];
  /** Middle and radius of all sand and water, where nothing else comes. */
  const wet: [x: number, y: number, r: number][] = [];
  const offWet = (x: number, y: number): number =>
    wet.reduce((least, [wx, wy, r]) => Math.min(least, far([x, y], [wx, wy]) - r), Infinity);
  const offHoles = (x: number, y: number): number =>
    Math.sqrt(all.reduce((least, own) => Math.min(least, near(own, x, y)), Infinity));

  // The path first: everything else lies over it.
  for (let k = 0; k < holes.length; k += 9) path(lines.slice(k, k + 9));
  holes.forEach(({ par, line }, k) => {
    const own = follow(lines[k] as Point[], 7);
    const last = own[own.length - 1] as Along;
    const r = rng.range(9.6, 12.6);
    if (par > 3) fairway(own, last.s, r);
    else apron(last, r);
    tees(own[0] as Along);
    green(last, r, k);
    // Sand on the outside of every bend, where the first shot ends.
    for (let i = 1; i + 1 < line.length; i++) {
      const [a, b, c] = [line[i - 1], line[i], line[i + 1]] as [Point, Point, Point];
      const turns = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      const side = turns > 0 ? -1 : 1;
      const spot = own.reduce((p, q) => (far(q.at, b) < far(p.at, b) ? q : p));
      for (const s of [-8, 8]) {
        const x = spot.at[0] + spot.dx * s - spot.dy * 18.5 * side;
        const y = spot.at[1] + spot.dy * s + spot.dx * 18.5 * side;
        sand(x, y, rng.range(4, 5.6), k);
      }
    }
  });
  ponds();
  trees();

  /** From the club house past every hole and back, to the right of the players. */
  function path(nine: readonly Point[][]) {
    const points: Point[] = [from];
    for (const line of nine) {
      const own = follow(line, 16);
      const long = (own[own.length - 1] as Along).s;
      for (const { at, dx, dy, s } of own) {
        if (s > 12 && s < long - 4) points.push([at[0] - dy * 19, at[1] + dx * 19]);
      }
    }
    points.push(from);
    // Never over the hedge of a neighbour.
    const line = smooth(
      points.filter(([x, y]) => inland(x, y) > 5 || far([x, y], from) < 40),
      false,
      2,
    );
    out.stroke(line, false, 1.4, PATH.paved);
    cart.push(...dotsOf(line, 9));
  }
  /** Four stripes side by side, light and dark, widest where the ball comes down. */
  function fairway(own: readonly Along[], long: number, r: number) {
    const [begin, end] = [25, long - r * 0.7];
    const parts = own.filter((p) => p.s >= begin && p.s <= end);
    const half = (s: number): number => {
      const t = (s - begin) / (end - begin);
      const wide = t < 0.62 ? 11.5 + 4.5 * (t / 0.62) : 16 - 6.5 * ((t - 0.62) / 0.38);
      // It begins with a round tip.
      const open = Math.min(1, 0.45 + (s - begin) / 40);
      return wide * open * (0.96 + 0.1 * noise(seed, 71, s, long, 34));
    };
    const strip = (a: number, b: number, more: number, kind: number) => {
      const side = ({ at, dx, dy, s }: Along, t: number): Point => {
        const w = (half(s) + more) * t;
        return [at[0] - dy * w, at[1] + dx * w];
      };
      for (let i = 1; i < parts.length; i++) {
        const [p, q] = [parts[i - 1] as Along, parts[i] as Along];
        out.path([side(p, a), side(q, a), side(q, b), side(p, b)], kind);
      }
    };
    strip(-1, 1, 3.6, PATH.semirough);
    for (let i = 0; i < 4; i++) {
      strip(i / 2 - 1, i / 2 - 0.5, 0, i % 2 === 0 ? PATH.fairway : PATH.stripe);
    }
  }
  /** A short hole has no fairway, only a mown patch before the green. */
  function apron({ at, dx, dy }: Along, r: number) {
    const [x, y] = [at[0] - dx * (r + 5), at[1] - dy * (r + 5)];
    out.path(blob(x, y, r * 1.05, rng), PATH.semirough);
    out.path(blob(x, y, r * 0.8, rng), PATH.fairway);
  }
  function tees({ at, dx, dy }: Along) {
    const boxes = [
      [0, 5.4, 4],
      [13, 4, 3.4],
      [24, 3.4, 3],
    ] as const;
    boxes.forEach(([s, l, w], i) => {
      const [x, y] = [at[0] + dx * s, at[1] + dy * s];
      const box = (more: number): Point[] =>
        (
          [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ] as const
        ).map(([a, b]) => [
          x + dx * a * (l + more) - dy * b * (w + more),
          y + dy * a * (l + more) + dx * b * (w + more),
        ]);
      out.path(box(1.4), PATH.semirough);
      out.path(box(0), i === 1 ? PATH.stripe : PATH.fairway);
      out.spot(SPOT.teemarker, x + dx * (l - 1.4), y + dy * (l - 1.4), -dy, dx);
    });
    out.spot(SPOT.bench, at[0] + dy * 8.5, at[1] - dx * 8.5, dx, dy);
  }
  function green({ at: [x, y], dx, dy }: Along, r: number, k: number) {
    out.path(blob(x, y, r + 3.4, rng), PATH.semirough);
    // Longer in the direction of play.
    const shape = blob(0, 0, r, rng);
    const lie = (more: number): Point[] =>
      shape.map(([a, b]) => [
        x + (dx * a * 1.16 - dy * b) * more,
        y + (dy * a * 1.16 + dx * b) * more,
      ]);
    out.path(lie(1.14), PATH.fairway);
    out.path(lie(1), PATH.green);
    const angle = rng.next() * TAU;
    out.spot(SPOT.golfflag, x + cos(angle) * r * 0.36, y + sin(angle) * r * 0.36, dx, dy);
    // Sand to the left and the right of it, one a bit further forward, so the way in is open.
    const first = rng.next() < 0.5 ? -1 : 1;
    [first, -first].forEach((side, i) => {
      const [s, off] = [i === 0 ? -7 : 1.5, r + 5.8];
      sand(x + dx * s - dy * off * side, y + dy * s + dx * off * side, rng.range(3.4, 4.8), k);
    });
    if (rng.next() < 0.4) sand(x + dx * (r + 7), y + dy * (r + 7), rng.range(2.8, 3.8), k);
  }
  function sand(x: number, y: number, r: number, k: number) {
    if (inland(x, y) < r + 2 || offWet(x, y) < r + 0.8) return;
    // Not in the way of who plays another hole.
    const room = (15 + r) * (15 + r);
    if (all.some((own, o) => o !== k && near(own, x, y) < room)) return;
    const shape = blob(0, 0, r, rng);
    out.path(
      shape.map(([a, b]): Point => [x + a * 1.22, y + b * 1.22]),
      PATH.semirough,
    );
    out.path(
      shape.map(([a, b]): Point => [x + a, y + b]),
      PATH.bunker,
    );
    wet.push([x, y, r + 1]);
  }
  /** Water where there is most room between the holes. */
  function ponds() {
    const e = extent(land, 1, 0);
    const spots: [x: number, y: number, room: number][] = [];
    for (let x = e.u0 + 20; x < e.u1; x += 24) {
      for (let y = e.v0 + 20; y < e.v1; y += 24) {
        const edge = inland(x, y) - 16;
        if (edge < 11) continue;
        const room = Math.min(edge, offHoles(x, y) - 19, Math.sqrt(near(cart, x, y)) - 4, 42);
        if (room > 10) spots.push([x, y, room]);
      }
    }
    spots.sort((a, b) => b[2] - a[2] || a[0] - b[0] || a[1] - b[1]);
    const most = holes.length > 9 ? 7 : 4;
    let many = 0;
    for (const [x, y, room] of spots) {
      if (many >= most) break;
      if (offWet(x, y) < room + 30) continue;
      const shape = blob(0, 0, room * 0.88, rng);
      out.path(
        shape.map(([a, b]): Point => [x + a * 1.14, y + b * 1.14]),
        PATH.semirough,
      );
      out.path(
        shape.map(([a, b]): Point => [x + a, y + b]),
        PATH.water,
      );
      wet.push([x, y, room]);
      many++;
    }
  }
  /** Small woods between the holes, thick in some places and open in others, and nothing close to a green. */
  function trees() {
    const e = extent(land, 1, 0);
    const kinds: SpotName[] = ["tree", "pine", "tree", "palm"];
    const greens = holes.map((h) => h.line[h.line.length - 1] as Point);
    const step = 11.5;
    for (let x = e.u0; x < e.u1; x += step) {
      for (let y = e.v0; y < e.v1; y += step) {
        const [px, py] = [x + rng.range(-4.6, 4.6), y + rng.range(-4.6, 4.6)];
        const thick = noise(seed, 72, px, py, 90) * 0.55 + 0.36;
        if (rng.next() > thick || inland(px, py) < 2.5) continue;
        if (offHoles(px, py) < 23 || near(cart, px, py) < 22 || offWet(px, py) < 5) continue;
        if (greens.some((g) => far(g, [px, py]) < 26)) continue;
        const k = Math.floor(clamp(noise(seed, 73, px, py, 140) * 0.5 + 0.5, 0, 0.99) * 4);
        out.spot(SPOT[kinds[k] ?? "tree"], px, py);
      }
    }
  }
}
