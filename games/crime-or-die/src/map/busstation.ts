/**
 * The bus station: one block near the middle of every island. A long platform under a roof with buses
 * along both sides, a hall at one end, and asphalt all round, open to the road on two corners.
 */
import { band, type Extras, type Point } from "./extras";
import { clamp, type Rng } from "./num";
import { area, centroid, holds, inset, type Poly, type PolySet, polyAt, tightBox } from "./poly";
import { AIRPORT, PARKS, ZONES } from "./settings";
import { PARKING, PATH, SPORT, SPOT } from "./types";

const LAND = ZONES.indexOf("countryside");
/** From one bus to the next along the platform, in metres. */
const BAY = 7;

/** The best block for it: some room, not too thin, and a short walk from the middle. Or -1. */
export function pickStation(
  blocks: PolySet,
  [mx, my]: Point,
  /** Blocks that are something else already. */
  taken: Set<number>,
): number {
  let [best, least] = [-1, 1600];
  for (let b = 0; b < blocks.kind.length; b++) {
    const zone = blocks.kind[b] as number;
    if (zone === AIRPORT || zone === PARKS || zone === LAND || taken.has(b)) continue;
    const p = polyAt(blocks, b);
    const size = area(p);
    if (size < 5600 || size > 17_000) continue;
    const [x, y] = centroid(p);
    const far = Math.sqrt((x - mx) * (x - mx) + (y - my) * (y - my));
    if (far > least) continue;
    const box = tightBox(p);
    const [long, deep] = [box.u1 - box.u0, box.v1 - box.v0];
    if (deep < 58 || size < long * deep * 0.72) continue;
    // Not right in the middle: there the ground is too dear for a car park full of buses.
    const score = Math.abs(far - 260) + Math.abs(size - 8_500) * 0.04;
    if (score < least) [best, least] = [b, score];
  }
  return best;
}

export function layStation(out: Extras, kerb: Poly, land: Poly, rng: Rng) {
  const box = tightBox(land);
  const { ux, uy } = box;
  const at = (u: number, v: number): Point => [u * ux - v * uy, u * uy + v * ux];
  const asphalt = inset(land, () => 3.5);
  if (asphalt.x.length < 3) return;
  out.path(asphalt, PATH.lot);
  /** The longest strip along the block that stays on the asphalt, `half` metres to both sides of v. */
  const longest = (v: number, half: number): [number, number] => {
    let best: [number, number] = [0, 0];
    let from = Number.NaN;
    for (let u = box.u0; u <= box.u1; u += 2) {
      if (![-half, 0, half].every((side) => holds(asphalt, ...at(u, v + side)))) {
        from = Number.NaN;
        continue;
      }
      if (Number.isNaN(from)) from = u;
      if (u - from > best[1] - best[0]) best = [from, u];
    }
    return best;
  };
  // Where the longest platform fits, with room for a bus on both sides. A block can be slanted.
  let [u0, u1, middle] = [0, 0, (box.v0 + box.v1) / 2];
  for (let v = box.v0 + 18; v <= box.v1 - 18; v += 3) {
    const [from, to] = longest(v, 18);
    if (to - from > u1 - u0) [u0, u1, middle] = [from, to, v];
  }
  if (u1 - u0 < 40) return;
  // What is left is for cars: rows of places on both sides of a lane.
  for (const side of [-1, 1]) {
    for (let v = 21 + PARKING.row / 2; v < box.v1 - box.v0; v += PARKING.row) {
      const row = middle + side * v;
      const [from, to] = longest(row, PARKING.row / 2);
      const places = Math.floor((to - from - 12) / PARKING.wide);
      if (places < 5) break;
      const long = places * PARKING.wide;
      const first = from + 6;
      out.field(...at(first + long / 2, row), ux, uy, long, PARKING.row, SPORT.parking);
      for (let k = 0; k < places * 2; k++) {
        if (rng.next() > 0.55) continue;
        const way = k % 2 === 0 ? -1 : 1;
        const u = first + (Math.floor(k / 2) + 0.5) * PARKING.wide;
        const spot = at(u, row + way * ((PARKING.row - PARKING.place) / 2));
        out.spot(SPOT.car, ...spot, -uy * way, ux * way);
      }
    }
  }
  // The hall takes one end, the way in and out the other.
  const hall = u0 + 13;
  const from = hall + 13;
  const to = Math.min(u1 - 14, from + 110);
  const strip = (a: number, b: number, half: number, kind: number) =>
    out.path(
      [at(a, middle - half), at(b, middle - half), at(b, middle + half), at(a, middle + half)],
      kind,
    );
  strip(u0 + 2, from, 11, PATH.paved);
  out.spot(SPOT.bushall, ...at(hall, middle), ux, uy);
  if (to - from > BAY * 2) {
    strip(from, to, 4, PATH.paved);
    const roofs = Math.max(1, Math.round((to - from) / 14));
    for (let k = 0; k < roofs; k++) {
      out.spot(SPOT.buscanopy, ...at(from + ((to - from) * (k + 0.5)) / roofs, middle), ux, uy);
    }
    // Nose to the platform, at a slant, so each can drive off on its own.
    const bays = Math.floor((to - from - 4) / BAY);
    const [c, s] = [0.6, 0.8];
    for (let k = 0; k < bays; k++) {
      for (const side of [-1, 1]) {
        const u = from + 6 + (k + 0.5) * ((to - from - 6) / bays);
        const [x, y] = at(u + 4, middle + side * 10.2);
        if (!holds(asphalt, ...at(u + 8, middle + side * 15.5))) continue;
        // Along (−c, −side·s): towards the hall and the platform.
        const [du, dv] = [-c, -side * s];
        out.field(x, y, du * ux - dv * uy, du * uy + dv * ux, 13, 3.6, SPORT.busbay);
        if (rng.next() < 0.6) out.spot(SPOT.bus, x, y, du * ux - dv * uy, du * uy + dv * ux);
      }
    }
  }
  // The ways out: over the pavement on both long sides, at the far end.
  const gate = clamp(u1 - 9, u0 + 20, u1);
  for (const side of [-1, 1]) {
    const lane = band(kerb, ux, uy, gate - 5, gate + 5);
    const [a, b] = side < 0 ? [-1e6, middle - 8] : [middle + 8, 1e6];
    const piece = band(lane, -uy, ux, a, b);
    if (piece.x.length > 2) out.path(piece, PATH.lot);
  }
  // Trees and lamps along the edge.
  const edge = inset(land, () => 1.6);
  out.along(
    edge.x.map((x, i): Point => [x, edge.y[i] as number]),
    true,
    17,
    0,
    SPOT.lamp,
  );
}
