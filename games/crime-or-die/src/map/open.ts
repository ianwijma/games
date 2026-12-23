/**
 * Ground without buildings that is not a park: rail yards, grass, woods, marsh, graves and squares.
 * Only maps made from a sketch have these.
 */
import { blob, circle, type Extras, type Point, pointsOf } from "./extras";
import { clamp, type Rng } from "./num";
import { forest, type ParkRules } from "./parks";
import { area, type Box, centroid, holds, inset, type Poly, spanAt, tightBox } from "./poly";
import { ZONES } from "./settings";
import { PARK, PATH, RAIL_GAP, SPORT, SPOT } from "./types";

/** Lays out one piece. Returns its `PARK` kind, for its ground and its trees. */
export function layOpen(
  out: Extras,
  land: Poly,
  zone: number,
  urban: boolean,
  rules: ParkRules,
  rng: Rng,
): number {
  const size = area(land);
  switch (ZONES[zone]) {
    case "railway":
      rails(out, land, rng);
      return PARK.none;
    case "grassland":
      scatter(land, size, 5200, 12, rng, (x, y) => {
        out.path(blob(x, y, rng.range(5, 11), rng), rng.next() < 0.3 ? PATH.flowers : PATH.grass);
      });
      return PARK.none;
    case "woodland":
      if (size > 14_000) forest(out, land, urban, rules, rng);
      return PARK.forest;
    case "wetland":
      scatter(land, size, 3400, 17, rng, (x, y) => {
        out.path(blob(x, y, rng.range(7, 15), rng), PATH.water);
      });
      return PARK.none;
    case "cemetery":
      graves(out, land, size, rng);
      return PARK.none;
    default:
      square(out, land, size, rng);
      return PARK.none;
  }
}

/** Spots spread over a shape, about one for every so many square metres, `room` from its edge. */
function scatter(
  land: Poly,
  size: number,
  each: number,
  room: number,
  rng: Rng,
  put: (x: number, y: number) => void,
) {
  const inner = inset(land, () => room);
  if (inner.x.length < 3) return;
  const [x0, x1] = [Math.min(...inner.x), Math.max(...inner.x)];
  const [y0, y1] = [Math.min(...inner.y), Math.max(...inner.y)];
  const tries = clamp((((x1 - x0) * (y1 - y0)) / Math.max(1, size)) * (size / each), 1, 400);
  for (let i = 0; i < tries; i++) {
    const [x, y] = [rng.range(x0, x1), rng.range(y0, y1)];
    if (holds(inner, x, y)) put(x, y);
  }
}

const spotIn = (b: Box, u: number, v: number): Point => [u * b.ux - v * b.uy, u * b.uy + v * b.ux];

/** Tracks side by side along the length of the yard, each as long as it fits, with some trains. */
function rails(out: Extras, land: Poly, rng: Rng) {
  out.path(land, PATH.ballast);
  const b = tightBox(land);
  const tracks = Math.floor((b.v1 - b.v0 - 4) / RAIL_GAP);
  const start = (b.v0 + b.v1) / 2 - ((tracks - 1) * RAIL_GAP) / 2;
  for (let k = 0; k < tracks; k++) {
    const v = start + k * RAIL_GAP;
    const sides = [v - 1.6, v + 1.6].map((w) => spanAt(land, b.ux, b.uy, w));
    if (!sides[0] || !sides[1]) continue;
    const u0 = Math.max(sides[0][0], sides[1][0]) + 1;
    const u1 = Math.min(sides[0][1], sides[1][1]) - 1;
    // A yard with a bend in it: only the pieces that really lie on it.
    let from = u0;
    const flush = (to: number) => {
      if (to - from < 25) return;
      out.field(...spotIn(b, (from + to) / 2, v), b.ux, b.uy, to - from, RAIL_GAP, SPORT.rails);
      if (rng.next() > 0.32) return;
      const train = clamp(Math.floor((to - from) / 16) - 1, 1, 9);
      const head = rng.range(from + 8, Math.max(from + 8, to - train * 15 - 8));
      for (let w = 0; w <= train; w++) {
        const u = head + w * 15;
        if (u > to - 8) break;
        out.spot(w === 0 ? SPOT.loco : SPOT.wagon, ...spotIn(b, u, v), b.ux, b.uy);
      }
    };
    for (let u = u0; u < u1; u += 8) {
      if (holds(land, ...spotIn(b, u, v - 1.6)) && holds(land, ...spotIn(b, u, v + 1.6))) continue;
      flush(u - 8);
      from = u + 8;
    }
    flush(u1);
  }
}

/** Rows of graves between two paths that cross, inside a hedge. */
function graves(out: Extras, land: Poly, size: number, rng: Rng) {
  const b = tightBox(land);
  const [cx, cy] = centroid(land);
  const [cu, cv] = [cx * b.ux + cy * b.uy, cy * b.ux - cx * b.uy];
  const hedge = pointsOf(inset(land, () => 1));
  if (hedge.length > 2) out.stroke(hedge, true, 0.6, PATH.hedge);
  const way = spanAt(land, b.ux, b.uy, cv);
  if (way) out.stroke([spotIn(b, way[0], cv), spotIn(b, way[1], cv)], false, 1.8, PATH.paved);
  const cross = spanAt(land, -b.uy, b.ux, -cu);
  if (cross) {
    out.stroke([spotIn(b, cu, cross[0]), spotIn(b, cu, cross[1])], false, 1.8, PATH.paved);
  }
  out.path(circle(cx, cy, 5), PATH.paved);
  if (holds(land, cx, cy)) out.spot(SPOT.statue, cx, cy);
  const inner = inset(land, () => 4);
  if (inner.x.length < 3) return;
  // A big one has its graves further apart, so the number stays within reason.
  const wide = Math.max(1, Math.sqrt(size / 14_000));
  for (let v = b.v0 + 4; v < b.v1 - 3; v += 3.6 * wide) {
    if (Math.abs(v - cv) < 3.4) continue;
    for (let u = b.u0 + 4; u < b.u1 - 3; u += 2.4 * wide) {
      if (Math.abs(u - cu) < 3.4 || rng.next() < 0.2) continue;
      const [x, y] = spotIn(b, u, v);
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > 45 && holds(inner, x, y)) {
        out.spot(SPOT.grave, x, y, -b.uy, b.ux);
      }
    }
  }
}

/** Paving with trees round it, something in the middle, and tables on the sunny side. */
function square(out: Extras, land: Poly, size: number, rng: Rng) {
  out.path(land, PATH.paved);
  const line = pointsOf(inset(land, () => 4));
  if (size < 500 || line.length < 3) return;
  out.land = inset(land, () => 2);
  out.along(line, true, 13, 0.3, SPOT.tree);
  out.along(line, true, 26, 1.6, SPOT.bench, 0.75);
  const [cx, cy] = centroid(land);
  if (!holds(land, cx, cy)) return;
  const b = tightBox(land);
  out.path(circle(cx, cy, clamp(Math.sqrt(size) * 0.08, 3, 9)), PATH.alley);
  out.spot(rng.next() < 0.5 ? SPOT.fountain : SPOT.statue, cx, cy);
  if (size < 1600) return;
  const side = rng.next() < 0.5 ? -1 : 1;
  const far = (b.u1 - b.u0) * 0.24;
  const put = (kind: number, u: number, v: number) => {
    const x = cx + u * b.ux - v * b.uy;
    const y = cy + u * b.uy + v * b.ux;
    if (out.land && holds(out.land, x, y)) out.spot(kind, x, y, b.ux, b.uy);
  };
  put(SPOT.kiosk, side * far, 0);
  for (let i = 0; i < 6; i++) {
    const [u, v] = [side * (far - 5 - (i % 2) * 4), (Math.floor(i / 2) - 1) * 4.5];
    put(SPOT.table, u, v);
    put(SPOT.parasol, u, v);
  }
}
