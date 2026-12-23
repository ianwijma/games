/**
 * Three kinds of park: sports fields, a fenced park to walk in, and a forest with trails. Near
 * downtown they are paved, lit and tidy; further out they are greener and wilder.
 */
import { blob, circle, type Extras, type Point, pointsOf, smooth } from "./extras";
import { toPath } from "./lineends";
import { clamp, cos, type Rng, sin, TAU } from "./num";
import { area, centroid, holds, inset, type Poly, tightBox } from "./poly";
import { numberOf, type Settings } from "./settings";
import { laySports, type SportRule, type SportRules } from "./sports";
import { PARK, PATH, SPOT } from "./types";

export interface ParkRules {
  /** How often each kind of park, compared with the others. */
  kinds: [number, number, number];
  sports: SportRules;
  /** Half the width of a path. */
  half: number;
}

export function parkRules(settings: Settings): ParkRules {
  const at = (name: string) => numberOf(settings, name);
  const sport = (name: string): SportRule => ({
    parks: at(name),
    least: at(`${name}-min`),
    most: at(`${name}-max`),
  });
  return {
    kinds: [at("sports-parks"), at("walking-parks"), at("forest-parks")],
    sports: {
      football: sport("football-fields"),
      baseball: sport("baseball-fields"),
      basketball: sport("basketball-courts"),
      tennis: sport("tennis-courts"),
      grass: at("sports-park-grass") / 100,
      track: at("running-tracks"),
      playground: at("playgrounds"),
      skatepark: at("skateparks"),
    },
    half: at("park-path-width") / 2,
  };
}

function pick(weights: number[], rng: Rng): number {
  let roll = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i] as number;
    if (roll < 0) return i;
  }
  return 0;
}

/** Where a line from inside a shape first meets its edge. */
function edgePoint(p: Poly, x: number, y: number, dx: number, dy: number): Point {
  let best = Infinity;
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = (p.x[i] as number) - x;
    const ay = (p.y[i] as number) - y;
    const ex = (p.x[j] as number) - x - ax;
    const ey = (p.y[j] as number) - y - ay;
    const cross = dx * ey - dy * ex;
    if (cross === 0) continue;
    const t = (ax * ey - ay * ex) / cross;
    const s = (ax * dy - ay * dx) / cross;
    if (t > 0 && s >= 0 && s <= 1 && t < best) best = t;
  }
  return best === Infinity ? [x, y] : [x + dx * best, y + dy * best];
}

/** Lays out one park. Returns its `PARK` kind, which decides its ground and how many trees it gets. */
export function layPark(
  out: Extras,
  land: Poly,
  urban: boolean,
  rules: ParkRules,
  rng: Rng,
): number {
  const size = area(land);
  // A scrap of land is just some green, and a forest needs room.
  if (size < 1800) return PARK.green;
  const kinds = [...rules.kinds];
  if (size < 14_000) kinds[2] = 0;
  if (kinds.every((k) => k === 0)) return PARK.green;
  const kind = pick(kinds, rng);
  if (kind === 0 && laySports(out, land, size, urban, rules.sports, rules.half, rng)) {
    return PARK.sports;
  }
  if (kind === 2) {
    forest(out, land, urban, rules, rng);
    return PARK.forest;
  }
  walking(out, land, size, urban, rules, rng);
  return PARK.walking;
}

/** A fence along the edge, open where a path goes in. */
function fence(out: Extras, land: Poly, gates: Point[], gap: number) {
  const line = pointsOf(inset(land, () => 0.8));
  for (let i = 0; i < line.length; i++) {
    const [ax, ay] = line[i] as Point;
    const [bx, by] = line[(i + 1) % line.length] as Point;
    const len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    const count = Math.ceil(len / 6);
    let from = -1;
    for (let k = 0; k <= count; k++) {
      const mx = ax + ((bx - ax) * (k + 0.5)) / count;
      const my = ay + ((by - ay) * (k + 0.5)) / count;
      const shut =
        k < count &&
        !gates.some(([gx, gy]) => (gx - mx) * (gx - mx) + (gy - my) * (gy - my) < gap * gap);
      if (shut && from < 0) from = k;
      if (!shut && from >= 0) {
        const at = (t: number): Point => [
          ax + ((bx - ax) * t) / count,
          ay + ((by - ay) * t) / count,
        ];
        out.stroke([at(from), at(k)], false, 0.25, PATH.fence);
        from = -1;
      }
    }
  }
}

function walking(
  out: Extras,
  land: Poly,
  size: number,
  urban: boolean,
  rules: ParkRules,
  rng: Rng,
) {
  const box = tightBox(land);
  const [cx, cy] = centroid(land);
  const paving = urban ? PATH.paved : PATH.dirt;
  const half = rules.half;
  const big = size > 9000;
  const turnBy = urban ? 0 : rng.range(-0.3, 0.3);
  const ways: Point[] = [
    [box.ux - turnBy * box.uy, box.uy + turnBy * box.ux],
    [-box.uy - turnBy * box.ux, box.ux - turnBy * box.uy],
    [-box.ux + turnBy * box.uy, -box.uy - turnBy * box.ux],
    [box.uy + turnBy * box.ux, -box.ux + turnBy * box.uy],
  ];
  if (!urban) ways.splice(rng.int(4), 1);
  const gates = ways.map(([dx, dy]) => edgePoint(land, cx, cy, dx, dy));
  const plaza = big ? (urban ? 15 : 9) : 5;

  // Water first, so a path that touches it lies on top like a little bridge.
  if (big && !urban) {
    const [ax, ay] = gates[0] as Point;
    const [bx, by] = gates[1] as Point;
    // Between two paths, with the plaza in the middle left dry.
    const x = cx + ((ax + bx) / 2 - cx) * 0.72;
    const y = cy + ((ay + by) / 2 - cy) * 0.72;
    const room = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) - plaza - 3;
    const r = Math.min(34, Math.sqrt(size) * 0.1, room / 1.15);
    if (r >= 8 && circle(x, y, r + 6, 8).every(([px, py]) => holds(land, px, py))) {
      out.path(blob(x, y, r, rng), PATH.water);
      out.pond = [x, y, r * 1.1];
    }
  }

  // A round of the park along the fence, and paths from the gates to the middle.
  if (big) {
    const loop = smooth(pointsOf(inset(land, () => (urban ? 12 : 17))), true, urban ? 1 : 3);
    if (loop.length > 3) {
      out.stroke(loop, true, half, paving);
      out.along(loop, true, urban ? 24 : 40, half + 0.9, SPOT.lamp);
      out.along(loop, true, urban ? 38 : 60, half + 1.2, SPOT.bench, 0.2);
    }
  }
  for (const [gx, gy] of gates) {
    const dx = cx - gx;
    const dy = cy - gy;
    const bend = urban ? 0 : rng.range(-0.22, 0.22);
    const line = smooth(
      [
        [gx, gy],
        [gx + dx * 0.33 - dy * bend, gy + dy * 0.33 + dx * bend],
        [gx + dx * 0.66 + dy * bend, gy + dy * 0.66 - dx * bend],
        [cx, cy],
      ],
      false,
      2,
    );
    out.stroke(line, false, half * (urban ? 1.3 : 0.9), paving);
    if (urban) {
      out.along(line, false, 5, half * 1.3 + 1.4, SPOT.bush, 1.6);
      out.along(line, false, 30, half * 1.3 + 0.8, SPOT.lamp, 0.7);
    } else out.along(line, false, 8, half + 2, SPOT.bush, 1.2);
  }
  out.path(circle(cx, cy, plaza), paving);
  if (urban && big) {
    out.spot(SPOT.fountain, cx, cy);
    for (let k = 0; k < 4; k++) {
      // Flower beds in the corners between the paths, and benches that look at the fountain.
      const a = Math.floor(k / 2) * 2 - 1;
      const b = (k % 2) * 2 - 1;
      const u = plaza * 0.98 * a;
      const v = plaza * 0.98 * b;
      const at = (s: number, t: number): Point => [
        cx + (u + s) * box.ux - (v + t) * box.uy,
        cy + (u + s) * box.uy + (v + t) * box.ux,
      ];
      out.path([at(-4, -4), at(4, -4), at(4, 4), at(-4, 4)], PATH.flowers);
      const [bx, by] = at(-u * 0.48, -v * 0.48);
      out.spot(SPOT.bench, bx, by, box.ux * -b - box.uy * a, box.uy * -b + box.ux * a);
    }
  } else out.spot(big && !out.pond ? SPOT.fountain : big ? SPOT.statue : SPOT.tree, cx, cy);
  out.pond = null;
  fence(out, land, gates, 5);
}

/**
 * The middle of a piece of land, with `r` metres round it. The middle of a crescent lies outside it: then
 * it is the spot furthest from every edge.
 */
function heartOf(land: Poly, r: number): Point {
  const middle = centroid(land);
  if (circle(...middle, r, 8).every(([x, y]) => holds(land, x, y))) return middle;
  const [x0, x1] = [Math.min(...land.x), Math.max(...land.x)];
  const [y0, y1] = [Math.min(...land.y), Math.max(...land.y)];
  const edge = Float32Array.from([...pointsOf(land), pointsOf(land)[0] as Point].flat());
  let [best, most]: [Point, number] = [middle, 0];
  for (let i = 1; i < 16; i++) {
    for (let j = 1; j < 16; j++) {
      const [x, y] = [x0 + ((x1 - x0) * i) / 16, y0 + ((y1 - y0) * j) / 16];
      if (!holds(land, x, y)) continue;
      const { off } = toPath(edge, x, y);
      if (off > most) [best, most] = [[x, y], off];
    }
  }
  return best;
}

function forest(out: Extras, land: Poly, urban: boolean, rules: ParkRules, rng: Rng) {
  const box = tightBox(land);
  const wide = Math.min(box.u1 - box.u0, box.v1 - box.v0);
  const clearing = clamp(wide * 0.06, 8, 20);
  const [cx, cy] = heartOf(land, clearing);
  const half = rules.half * 0.75;
  const start = rng.range(0, TAU);
  const trails = 3;
  /** A trail that wanders a few metres to the left and right. */
  const wander = (points: Point[], closed: boolean): Point[] => {
    const out: Point[] = [];
    const n = points.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const [ax, ay] = points[i] as Point;
      const [bx, by] = points[(i + 1) % n] as Point;
      const len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)) || 1;
      const steps = Math.max(1, Math.round(len / 32));
      for (let s = 0; s < steps; s++) {
        const off = i + s === 0 && !closed ? 0 : rng.range(-9, 9);
        out.push([
          ax + ((bx - ax) * s) / steps - ((by - ay) / len) * off,
          ay + ((by - ay) * s) / steps + ((bx - ax) / len) * off,
        ]);
      }
    }
    if (!closed) out.push(points[n - 1] as Point);
    return smooth(out, closed, 2);
  };
  out.path(blob(cx, cy, clearing, rng), PATH.clearing);
  const loop = pointsOf(inset(land, () => wide * 0.2));
  if (loop.length > 2) out.stroke(wander(loop, true), true, half, PATH.dirt);
  for (let k = 0; k < trails; k++) {
    const way = start + (k * TAU) / trails + rng.range(-0.3, 0.3);
    const gate = edgePoint(land, cx, cy, cos(way), sin(way));
    const line = wander([gate, [cx, cy]], false);
    out.stroke(line, false, half, PATH.dirt);
    out.along(line, false, urban ? 45 : 110, half + 0.8, SPOT.lamp, 0.15);
    out.along(line, false, 90, half + 1.1, SPOT.bench, 0.5);
  }
  out.spot(SPOT.fire, cx, cy);
  for (const [dx, dy] of circle(0, 0, 1, 3)) {
    out.spot(SPOT.bench, cx + dx * 4, cy + dy * 4, -dy, dx);
  }
}
