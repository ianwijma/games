/**
 * The places of the rich island that belong to nobody (row 502): the club house of the golf course at the end of the avenue, and the park
 * with its canal, its palm house and its lake. The ideas are in parts 3 and 4 of docs/crime-or-die/research/56-where-the-ultra-rich-live.md
 * and part 4 of docs/crime-or-die/research/58-golf-courses.md.
 */
import type { Raise } from "./airport";
import { bendy, blob, circle, type Extras, type Point, smooth } from "./extras";
import { heightOf } from "./mansiondesigns";
import { clamp, cos, type Rng, sin, TAU } from "./num";
import { holds, type Poly } from "./poly";
import { PARKING, PATH, SPORT, type SpotName } from "./types";
import { Yard } from "./yards/yard";

type Area = [u0: number, u1: number, v0: number, v1: number];
/** A place in its own directions: `v` goes from the road into the land. */
interface Place {
  y: Yard;
  at: (u: number, v: number) => Point;
  build: (name: string, u: number, v: number, wide: number, deep: number) => void;
}
function placeOf(out: Extras, lot: Poly, [vx, vy]: Point, raise: Raise, rng: Rng): Place {
  const [ux, uy] = [vy, -vx];
  const y = new Yard(out, lot, ux, uy, null, rng);
  return {
    y,
    at: (u, v) => y.at(u, v),
    build: (name, u, v, wide, deep) =>
      raise(...y.at(u, v), ux, uy, wide, deep, heightOf(name), name),
  };
}
const around = (u: number, v: number, wide: number, deep: number): Area => [
  u - wide / 2,
  u + wide / 2,
  v - deep / 2,
  v + deep / 2,
];

/** Metres of the club house with its terrace. */
export const CLUB_HOUSE = { wide: 60, deep: 34 } as const;

/**
 * The club house, with a round drive before it, places for cars and carts, a terrace that looks over the course, and a green to practise on.
 * `middle`: where the avenue comes out. Gives back where the building begins and ends.
 */
export function layClub(out: Extras, lot: Poly, way: Point, middle: Point, raise: Raise, rng: Rng) {
  const { y, at, build } = placeOf(out, lot, way, raise, rng);
  const { e } = y;
  const { wide, deep } = CLUB_HOUSE;
  const [u, v] = standsAt(middle[0] * y.ux + middle[1] * y.uy);
  const front = v - deep / 2;
  const back = v + deep / 2;
  build("country-club", u, v, wide, deep);

  // In on the one side, past the door, and out on the other side.
  const loop: Point[] = [
    [u - 24, e.v0 - 1],
    [u - 24, front - 7],
    [u, front - 5],
    [u + 24, front - 7],
    [u + 24, e.v0 - 1],
  ];
  out.stroke(
    bendy(
      loop.map(([a, b]) => at(a, b)),
      14,
    ),
    false,
    3.2,
    PATH.lot,
  );
  y.ground([u - 7, u + 7, front - 4, front + 1], PATH.paved);
  const [ox, oy] = [u, (e.v0 + front) / 2 - 3];
  const r = clamp((front - e.v0) / 2 - 10, 5, 12);
  out.path(circle(...at(ox, oy), r, 24), PATH.flowers);
  out.path(circle(...at(ox, oy), r * 0.62, 18), PATH.paved);
  y.put("fountain", ox, oy);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) y.put("palm", u + s * (15 + (k % 2) * 2), e.v0 + 5 + k * 9);
    // The best ones stand before the door, where everybody sees them.
    y.put("dearcar", u + s * 11, front - 10.5, s > 0 ? 0 : 2);
  }
  // Places for cars on the one side, and carts in a row on the other.
  const side = rng.next() < 0.5 ? -1 : 1;
  const room = (s: number) => (s < 0 ? u - 30 - e.u0 : e.u1 - u - 30);
  const places = Math.floor((room(side) - 5) / PARKING.wide);
  if (places > 4) {
    const long = places * PARKING.wide;
    const mid = u + side * (30 + long / 2 + 1);
    const row = e.v0 + 5 + PARKING.row / 2;
    if (y.inside(mid + (side * long) / 2, row, 2)) {
      y.ground(around(mid, row, long + 4, PARKING.row + 2), PATH.lot);
      const lane = [mid, u + side * 24];
      y.ground([Math.min(...lane), Math.max(...lane), row - 3, row + 3], PATH.lot);
      out.field(...at(mid, row), y.ux, y.uy, long, PARKING.row, SPORT.parking);
      for (let k = 0; k < places; k++) {
        for (const s of [-1, 1]) {
          if (rng.next() > 0.55) continue;
          const a = mid + (k + 0.5 - places / 2) * PARKING.wide;
          y.put("dearcar", a, row + s * (PARKING.row / 2 - PARKING.place / 2), s > 0 ? 1 : 3);
        }
      }
    }
  }
  const [cu, cv] = [u - side * (wide / 2 + 10), v - 4];
  y.ground(around(cu, cv, 16, 13), PATH.lot);
  for (let k = 0; k < 10; k++) {
    y.put("golfcart", cu - 6 + (k % 5) * 3, cv + (k < 5 ? -3.2 : 3.2), k < 5 ? 3 : 1);
  }
  // Behind it the terrace, and a green to practise on.
  y.ground([u - wide / 2 - 4, u + wide / 2 + 4, back - 5, e.v1 + 2], PATH.paved);
  const [gu, gv] = [u + side * (wide / 2 + 15), v + 2];
  if (y.inside(gu, gv, 9)) {
    out.path(blob(...at(gu, gv), 10.4, rng), PATH.semirough);
    out.path(blob(...at(gu, gv), 8.6, rng), PATH.green);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU;
      y.put("golfflag", gu + cos(a) * 5, gv + sin(a) * 5);
    }
  }
  y.keep(u, (e.v0 + e.v1) / 2, Math.max(wide / 2 + 6, (e.v1 - e.v0) / 2));
  y.keep(gu, gv, 11);
  for (let k = 0; k < 14; k++) y.drop("palm", 2.4, y.whole);

  /** As close to the course as it stands on its own plot: the edge there is bent. Rather right before the avenue than beside it. */
  function standsAt(before: number): readonly [number, number] {
    const last = e.v1 - deep / 2 - 3;
    for (let aside = 0; aside <= 40; aside += 4) {
      for (const s of aside === 0 ? [1] : [1, -1]) {
        for (let b = last; b > e.v0 + deep / 2 + 20; b -= 1.5) {
          const a = before + s * aside;
          const isOn = [-0.5, 0, 0.5].every((k) =>
            [-0.5, 0.5].every((n) => holds(lot, ...at(a + k * wide, b + n * deep))),
          );
          if (isOn) return [a, b];
        }
      }
    }
    return [before, last];
  }
}

/** Clipped hedges, water in every view, one house of glass, and no field for any sport. */
export function layRichPark(out: Extras, lot: Poly, way: Point, raise: Raise, rng: Rng) {
  const { y, at, build } = placeOf(out, lot, way, raise, rng);
  const { e } = y;
  const u = middleOf(y, e.v0 + 34);
  const long = clamp((e.v1 - e.v0) * 0.42, 36, 92);
  const begin = startOf(y, u) + 9;

  // The way in, and paths along both sides of a straight canal.
  y.ground([u - 11, u + 11, begin - 12, begin + 7], PATH.paved);
  const canal: Area = [u - 4, u + 4, begin + 9, begin + 9 + long];
  y.ground([u - 9.4, u + 9.4, begin + 5, canal[3] + 5], PATH.paved);
  y.ground(canal, PATH.water);
  for (let v = canal[2] + 8; v < canal[3] - 4; v += 17) y.put("fountain", u, v);
  for (const s of [-1, 1]) {
    for (let v = begin + 8; v < canal[3] + 2; v += 5.6) y.put("bush", u + s * 7.2, v);
    // Beds of flowers in squares of hedge, with something of stone in each.
    for (let v = canal[2]; v + 13 < canal[3] + 1; v += 16) {
      const bed = around(u + s * 17.5, v + 6.5, 12, 12);
      if (!y.inside(u + s * 17.5, v + 6.5, 8)) continue;
      y.ground(bed, PATH.hedge);
      y.ground(around(u + s * 17.5, v + 6.5, 10.2, 10.2), PATH.flowers);
      y.ground(around(u + s * 17.5, v + 6.5, 10.2, 1.5), PATH.paved);
      y.ground(around(u + s * 17.5, v + 6.5, 1.5, 10.2), PATH.paved);
      y.put(Math.round(v) % 2 === 0 ? "statue" : "planter", u + s * 17.5, v + 6.5);
    }
    y.put("lamp", u + s * 10.4, begin + 2);
    y.put("statue", u + s * 9, begin - 6, 1);
  }
  y.keep(u, begin, 14);
  for (let v = begin; v < canal[3] + 8; v += 12) y.keep(u, v, 26);

  // The palm house, all of glass, on a floor of stone: at the end of the canal, or as close to that as it fits.
  const palms = palmSpot(y, u, canal[3] + 22);
  if (palms) {
    const [a, b] = palms;
    y.ground(around(a, b, 58, 28), PATH.paved);
    build("palm-house", a, b, 50, 20);
    for (const s of [-1, 1]) for (const t of [-1, 1]) y.put("planter", a + s * 27, b + t * 12);
    for (const s of [-18, 0, 18]) y.keep(a + s, b, 16);
  }
  // A lake where there is most room, with a temple on an island.
  const spot = roomiest(y, canal[3] + 20);
  if (spot) {
    const [a, b, room] = spot;
    const r = Math.min(46, room - 9);
    const shore = blob(0, 0, r, rng);
    const lie = (k: number, more: number): Point[] =>
      shore.map(([p, q]) => at(a + p * k * more, b + q * k));
    out.path(lie(1.12, 1.02), PATH.clearing);
    out.path(lie(1, 1), PATH.water);
    out.stroke(smooth(lie(1.18, 1.02), true, 1), true, 1.3, PATH.paved);
    if (r > 20) {
      const isle = r * 0.26;
      out.path(blob(...at(a, b), isle + 1.5, rng), PATH.clearing);
      build("garden-temple", a, b, 6, 6);
      // A bridge of planks to it, from the side of the road.
      out.stroke([at(a, b - isle), at(a, b - r * 1.16)], false, 1.5, PATH.planks);
    }
    for (let k = 0; k < 8; k++) {
      const t = (k / 8) * TAU + 0.3;
      y.put(k % 2 === 0 ? "bench" : "lamp", a + cos(t) * r * 1.3, b + sin(t) * r * 1.26, 1);
    }
    y.keep(a, b, r * 1.3);
  }
  // One path round all of it, a railing, and trees that stand alone.
  y.fence(PATH.fence, 0.2, "gate", u, 6, "all");
  for (let k = 0; k < 6; k++) y.drop("statue", 3, y.whole);
  const names: SpotName[] = ["tree", "tree", "pine", "palm"];
  const size = (e.u1 - e.u0) * (e.v1 - e.v0);
  for (let k = 0; k < size / 520; k++) y.drop(names[rng.int(4)] ?? "tree", 3.4, y.whole);
}

/** Metres of the buildings at the ferry, and how high they are. A row of shops is as deep as its first number. */
const CASINO = { wide: 66, deep: 46, high: 13 } as const;
const HOTEL = { wide: 62, deep: 38, high: 27 } as const;
const SHOPS = { wide: 34, deep: 19, high: 8.5, apart: 5 } as const;
/** Metres from the avenue to the front of the shops, and from the quay to that of the casino and the hotel. */
const [STROLL, SQUARE] = [6, 34] as const;

/**
 * One half of the ferry quarter: the casino or the hotel looks at the sea over a square with a fountain, and a row of shops looks at the
 * avenue. `inland`: from the sea into the island. `away`: from the avenue into this half.
 */
export function layQuarter(
  out: Extras,
  lot: Poly,
  inland: Point,
  away: Point,
  main: "casino" | "grand-hotel",
  raise: Raise,
  rng: Rng,
) {
  const { y, at } = placeOf(out, lot, inland, raise, rng);
  const { e } = y;
  // `side` counts from the avenue, whichever side of it this half lies on.
  const side = away[0] * y.ux + away[1] * y.uy > 0 ? 1 : -1;
  const own = main === "casino" ? CASINO : HOTEL;
  // The avenue runs straight inland, so its kerb is the same line all along it.
  const kerb = side > 0 ? e.u0 : e.u1;
  const row = STROLL + SHOPS.deep;
  const mid = kerb + side * (row + 13 + own.wide / 2);
  // The quay can run at a slant: the square begins where it is furthest inland.
  const quay = (us: number[]) => Math.max(...us.map((u) => startOf(y, u)));
  const front = quay([mid - own.wide / 2, mid, mid + own.wide / 2]) + SQUARE;
  const v = front + own.deep / 2;
  raise(...at(mid, v), y.ux, y.uy, own.wide, own.deep, own.high, main);
  y.keep(mid, v, own.wide / 2 + 4);

  // The square before it: light stone, water, palms, and the best cars of the island in a half circle.
  y.ground([mid - own.wide / 2 - 9, mid + own.wide / 2 + 9, e.v0, front + 1], PATH.paved);
  const [fu, fv] = [mid, front - SQUARE * 0.52];
  out.path(circle(...at(fu, fv), 9.5, 26), PATH.lot);
  out.path(circle(...at(fu, fv), 4.6, 18), PATH.flowers);
  y.put("fountain", fu, fv);
  for (let k = 0; k < 5; k++) {
    const t = 0.5 + (k - 2) * 0.13;
    const [c, s] = [cos(t * TAU * 0.5), sin(t * TAU * 0.5)];
    y.put("dearcar", fu + c * 13.4, fv + s * 11.6, 1);
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) y.put("palm", mid + s * (22 + k * 7), front - 5);
    for (let k = 0; k < 3; k++) y.put("palm", mid + s * (22 + k * 7), front - SQUARE + 9);
    y.put("lamp", mid + s * 17, front - 4);
    y.put("lamp", mid + s * 34, front - SQUARE + 6);
    y.put("bench", mid + s * 15, fv + 2, s > 0 ? 2 : 0);
  }

  // The row of shops, turned a quarter: their fronts look at the avenue.
  const [ax, ay] = [y.ux * side, y.uy * side];
  const [tx, ty] = [ay, -ax];
  const u = kerb + side * (STROLL + SHOPS.deep / 2);
  const isOn = (b: number) =>
    [b - 1, b + SHOPS.wide + 1].every((q) =>
      [kerb + side * 1.5, kerb + side * (row + 2)].every((p) => holds(lot, ...at(p, q))),
    );
  let b = quay([kerb + side * 2, kerb + side * row]) + 9;
  for (; b + SHOPS.wide < e.v1; b += SHOPS.wide + SHOPS.apart) {
    if (!isOn(b)) continue;
    const [from, to] = [b - 3, b + SHOPS.wide + 3];
    const [door, street] = [kerb + side * STROLL, kerb - side];
    raise(...at(u, b + SHOPS.wide / 2), tx, ty, SHOPS.wide, SHOPS.deep, SHOPS.high, "boutiques");
    for (const q of [b + 8, b + SHOPS.wide - 8]) {
      y.keep(u, q, 11);
      y.keep(door - side * 3, q, 9);
    }
    y.ground([Math.min(street, door), Math.max(street, door), from, to], PATH.paved);
    for (const q of [b + 1, b + SHOPS.wide - 1]) y.put("planter", kerb + side * 3.4, q);
    y.put("lamp", kerb + side * 1.6, b - 2.4, side > 0 ? 2 : 0);
  }

  // Behind it a garden with a pool for the guests, or places for who came by car.
  const rear = front + own.deep;
  const room = e.v1 - rear;
  if (main === "grand-hotel" && y.inside(mid, rear + 17, 15)) {
    y.ground([mid - 26, mid + 26, rear - 1, rear + 28], PATH.paved);
    out.path(blob(...at(mid, rear + 15), 11, rng), PATH.water);
    for (let k = 0; k < 8; k++) {
      const s = k < 4 ? -1 : 1;
      y.put("lounger", mid + s * 17, rear + 5 + (k % 4) * 6, s > 0 ? 2 : 0);
      if (k % 2 === 0) y.put("parasol", mid + s * 17, rear + 8 + (k % 4) * 6);
    }
    y.put("roofbar", mid, rear + 29.5, 1);
    y.keep(mid, rear + 15, 27);
  } else if (room > PARKING.row + 8) {
    const places = Math.floor((own.wide + 6) / PARKING.wide);
    const [long, c] = [places * PARKING.wide, rear + 5 + PARKING.row / 2];
    y.ground(around(mid, c, long + 6, PARKING.row + 3), PATH.lot);
    y.ground([mid + side * (long / 2) - 3.4, mid + side * (long / 2) + 3.4, c, e.v1 + 2], PATH.lot);
    out.field(...at(mid, c), y.ux, y.uy, long, PARKING.row, SPORT.parking);
    for (let k = 0; k < places; k++) {
      for (const s of [-1, 1]) {
        if (rng.next() > 0.6) continue;
        const a = mid + (k + 0.5 - places / 2) * PARKING.wide;
        y.put("dearcar", a, c + s * (PARKING.row / 2 - PARKING.place / 2), s > 0 ? 1 : 3);
      }
    }
    y.keep(mid, c, long / 2 + 3);
  }
  for (let k = 0; k < 40; k++) y.drop("palm", 2.6, y.whole);
  for (let k = 0; k < 16; k++) y.drop("bush", 1.6, y.whole);
}

/** The middle of the land across the road, that far in. */
function middleOf({ e, lot, at: _, ...rest }: Yard, v: number): number {
  let [lo, hi] = [Infinity, -Infinity];
  const { ux, uy } = rest;
  for (let k = 0; k <= 80; k++) {
    const u = e.u0 + ((e.u1 - e.u0) * k) / 80;
    if (!holds(lot, u * ux - v * uy, u * uy + v * ux)) continue;
    [lo, hi] = [Math.min(lo, u), Math.max(hi, u)];
  }
  return lo < hi ? (lo + hi) / 2 : (e.u0 + e.u1) / 2;
}
/** Where the land begins there. */
function startOf(y: Yard, u: number): number {
  for (let v = y.e.v0; v < y.e.v1; v += 1) if (holds(y.lot, ...y.at(u, v))) return v;
  return y.e.v0;
}
/** The spot closest to the end of the canal where the palm house fits. */
function palmSpot(y: Yard, u: number, v: number): [number, number] | null {
  const { e } = y;
  let [best, least]: [[number, number] | null, number] = [null, Infinity];
  for (let a = e.u0 + 30; a < e.u1 - 28; a += 6) {
    for (let b = e.v0 + 20; b < e.v1 - 14; b += 6) {
      // Straight behind the canal is much better than just as far to the side.
      const off = Math.abs(a - u) * 1.6 + Math.abs(b - v);
      if (off >= least || ![-22, -8, 8, 22].every((s) => y.free(a + s, b, 14))) continue;
      [best, least] = [[a, b], off];
    }
  }
  return best;
}
/** The spot with the most room round it, and how much that is. */
function roomiest(y: Yard, from: number): [u: number, v: number, room: number] | null {
  const { e } = y;
  let [bu, bv, most, score] = [0, 0, 16, 16];
  for (let u = e.u0 + 12; u < e.u1; u += 10) {
    for (let v = e.v0 + 12; v < e.v1; v += 10) {
      let r = 16;
      while (r < 60 && y.free(u, v, r + 2)) r += 2;
      // Behind the palm house rather than beside the road.
      const own = r + (v > from ? 6 : 0);
      if (r > 16 && own > score) [bu, bv, most, score] = [u, v, r, own];
    }
  }
  return score > 16 ? [bu, bv, most] : null;
}
