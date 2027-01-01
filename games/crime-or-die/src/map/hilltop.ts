/** What there is to see on a hill: the top with its lookout, and land that nobody farms. */
import { circle, type Extras, type Point } from "./extras";
import { cos, type Rng, sin, TAU } from "./num";
import { centroid, holds, type Poly } from "./poly";
import { PATH, SPOT, type SpotName } from "./types";
import type { Yard } from "./yards/yard";

/** The highest spot of an island: a paved lookout with an observatory or a radio mast. */
export function layPeak(out: Extras, land: Poly, [px, py]: Point, rng: Rng) {
  const [mx, my] = centroid(land);
  const REACH = 26;
  // The very top can lie next to a road. Then the lookout moves a bit towards the middle.
  let spot: Point = [mx, my];
  for (let t = 0; t <= 1; t += 0.05) {
    const [x, y] = [px + (mx - px) * t, py + (my - py) * t];
    if (circle(x, y, REACH, 12).every((p) => holds(land, ...p))) {
      spot = [x, y];
      break;
    }
  }
  const [x, y] = spot;
  // The shortest way to the road.
  let gate: Point = spot;
  let least = Infinity;
  const n = land.x.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (const t of [0.25, 0.5, 0.75]) {
      const gx = (land.x[i] as number) * (1 - t) + (land.x[j] as number) * t;
      const gy = (land.y[i] as number) * (1 - t) + (land.y[j] as number) * t;
      const d = (gx - x) * (gx - x) + (gy - y) * (gy - y);
      if (d < least) [least, gate] = [d, [gx, gy]];
    }
  }
  const far = Math.sqrt(least) || 1;
  const [dx, dy] = [(gate[0] - x) / far, (gate[1] - y) / far];
  out.stroke([spot, gate], false, 3, PATH.lot);
  out.path(circle(x, y, 21, 24), PATH.paved);
  out.path(circle(x, y, 13, 20), PATH.alley);
  const put = (name: SpotName, r: number, turn: number, facing = turn) => {
    const at = (a: number): Point => [dx * cos(a) - dy * sin(a), dx * sin(a) + dy * cos(a)];
    const [ox, oy] = at(turn);
    out.spot(SPOT[name], x + ox * r, y + oy * r, ...at(facing));
  };
  put(rng.next() < 0.55 ? "observatory" : "radiomast", 0, 0);
  for (let k = 1; k < 8; k++) {
    const turn = (k / 8) * TAU;
    if (k % 2 === 1) put("telescope", 19.6, turn);
    else put("bench", 17.5, turn, turn + TAU / 4);
    if (k % 4 === 0 || k === 2 || k === 6) put("lamp", 20.4, turn + 0.2, turn + TAU / 4);
  }
  for (const s of [-1, 1]) {
    // Cars along the way up, nose to the view.
    for (let d = 26; d < far - 8 && d < 60; d += 5.4) {
      if (rng.next() > 0.6) continue;
      const [cx, cy] = [x + dx * d - dy * s * 5.4, y + dy * d + dx * s * 5.4];
      if (holds(land, cx, cy)) out.spot(SPOT.car, cx, cy, -dy * s, dx * s);
    }
  }
}

/** Grass, rocks and a cabin here and there, where a farm would slide downhill. */
export function wildLot(y: Yard) {
  const { rng, whole } = y;
  if (rng.next() < 0.2 && y.drop("cabin", 5, whole)) {
    y.drop("table", 1.6, whole);
    if (rng.next() < 0.5) y.drop("fire", 1, whole);
  }
  const size = ((whole[1] - whole[0]) * (whole[3] - whole[2])) / 1000;
  for (let k = 0; k < size * 0.5; k++) y.drop("boulder", 1.6, whole);
  for (let k = 0; k < size * 0.5; k++) y.drop(rng.next() < 0.6 ? "tree" : "bush", 2, whole);
}
