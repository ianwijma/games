/**
 * Piers and marinas. A small pier is a walk with a few stalls. A funfair pier is a street over the
 * sea: a narrow neck, then a wide deck with a roller coaster, a wheel, rides and arcades. Sizes come
 * from real ones: 350 to 500 m long, a neck of 13 m and a deck of 50 to 95 m wide.
 */
import type { Piece } from "./coastpiece";
import type { Extras, Point } from "./extras";
import { clamp, type Rng } from "./num";
import { holds, type Poly } from "./poly";
import type { Land, Taken } from "./taken";
import { PATH, SPOT, type SpotName } from "./types";

/** Where a pier may be built. */
export interface Site {
  p: Piece;
  taken: Taken;
  land: Land;
  /** The city, up to the coast road. */
  town: Poly;
}

/** A frame that starts at the road side of a beach and runs out to sea. */
class Walk {
  private readonly p: Piece;
  private readonly taken: Taken;
  constructor(
    private readonly out: Extras,
    private readonly site: Site,
    /** Metres inland from the water where it starts. */
    private readonly start: number,
  ) {
    this.p = site.p;
    this.taken = site.taken;
  }
  /** `d` metres out from the start, `s` metres to the side. */
  at(d: number, s = 0): Point {
    const { p } = this;
    // Square to its own direction, whatever way the coast runs.
    const [x, y] = p.at(this.start);
    return [x + p.ox * d - p.oy * s, y + p.oy * d + p.ox * s];
  }
  free(d0: number, d1: number, half: number): boolean {
    for (let d = d0; d <= d1; d += 18) {
      for (let s = -half; s <= half; s += Math.max(12, half / 2)) {
        const [x, y] = this.at(d, s);
        if (!this.taken.free(x, y, 8)) return false;
        // Once it is past the beach it has to stay over water, also if the coast bends back.
        if (d > this.start + 45 && this.site.land.at(x, y)) return false;
        if (holds(this.site.town, x, y)) return false;
      }
    }
    return true;
  }
  reserve(d0: number, d1: number, half: number) {
    for (let d = d0; d <= d1; d += 12) {
      for (let s = -half; s <= half; s += 12) this.taken.add(...this.at(d, s), 9);
    }
  }
  /** A deck on posts. Only what is over water shows its side. */
  deck(d0: number, d1: number, half: number, kind: number = PATH.planks) {
    const rect = (w: number): Point[] => [
      this.at(d0, -w),
      this.at(d1, -w),
      this.at(d1, w),
      this.at(d0, w),
    ];
    this.out.deck(rect(half + 0.4), PATH.fence, (side) => d0 > this.start - 4 || side === 1);
    this.out.path(rect(half), kind);
  }
  /** `way` 0 looks out to sea, 1 to the right, 2 back to land, 3 to the left. */
  put(name: SpotName, d: number, s: number, way = 0) {
    const { p } = this;
    const [dx, dy] = (
      [
        [p.ox, p.oy],
        [-p.oy, p.ox],
        [-p.ox, -p.oy],
        [p.oy, -p.ox],
      ] as const
    )[way % 4] as readonly [number, number];
    const [x, y] = this.at(d, s);
    if (!holds(this.site.town, x, y)) this.out.spot(SPOT[name], x, y, dx, dy);
  }
}

export function layPier(out: Extras, site: Site, rng: Rng): boolean {
  const { p } = site;
  const start = Math.min(p.deep - 4, p.sand + 10);
  const walk = new Walk(out, site, start);
  const long = start + rng.range(90, 190);
  const head = rng.range(11, 19);
  if (!walk.free(20, long + 30, head)) return false;
  walk.deck(0, long, 3.6);
  walk.deck(long - 4, long + head * 1.5, head);
  for (let d = 12; d < long - 6; d += 15) {
    walk.put("lamp", d, d % 30 < 15 ? 3.2 : -3.2, d % 30 < 15 ? 1 : 3);
    if (rng.next() < 0.6) walk.put("bench", d + 7, rng.next() < 0.5 ? 2.8 : -2.8, 1);
  }
  walk.put("kiosk", long + 4, 0, 2);
  for (let k = 0; k < 6; k++) {
    const [d, s] = [long + rng.range(8, head * 1.4), rng.range(-head + 2, head - 2)];
    walk.put("table", d, s);
    if (rng.next() < 0.7) walk.put("parasol", d, s);
  }
  for (const s of [-1, 1]) {
    walk.put("lamp", long + head * 1.4, s * (head - 1), s > 0 ? 1 : 3);
    if (rng.next() < 0.7) walk.put("boat", long - 14, s * 6.4, 0);
  }
  walk.reserve(0, long + head * 1.5, head);
  return true;
}

export function layFunfairPier(out: Extras, site: Site, length: number, rng: Rng): boolean {
  const { p } = site;
  const start = Math.min(p.deep - 4, p.sand + 12);
  const walk = new Walk(out, site, start);
  const wet = start + 14;
  const half = clamp(length * 0.115, 26, 48);
  const end = wet + length;
  if (!walk.free(20, end + 10, half + 6)) return false;
  // The wide part lies at the far end, or right behind the beach with a long neck after it.
  const far = rng.next() < 0.6;
  const wide = length * 0.68;
  const [d0, d1] = far ? [end - wide, end] : [wet + 6, wet + 6 + wide];
  walk.deck(0, end, 7);
  walk.deck(d0, d1, half);
  if (!far) walk.deck(end - 26, end, 17);

  // The gate, and a street down the middle with stalls and lights.
  for (const s of [-9, 9]) walk.put("tickets", 5, s, 2);
  for (let d = 12; d < end - 8; d += 16) {
    walk.put("lamp", d, 6.2, 1);
    walk.put("lamp", d + 8, -6.2, 3);
    const inside = d > d0 && d < d1;
    if (!inside && rng.next() < 0.5) walk.put(rng.next() < 0.5 ? "bench" : "icecream", d + 4, 5, 1);
  }

  // Rides on both sides of that street. Each takes a piece of the deck; big ones come once.
  type Ride = [name: SpotName, long: number, way: number];
  const rides: Ride[] = [
    ["arcade", 32, 0],
    ["carousel", 17, 0],
    ["swings", 22, 0],
    ["droptower", 14, 0],
    ["arcade", 32, 0],
    ["carousel", 17, 0],
    ["swings", 22, 0],
  ];
  const stalls = (d: number, s: number) => {
    const names = ["stall", "stall", "icecream", "kiosk", "tickets"] as const;
    walk.put(names[rng.int(names.length)] as SpotName, d, s, s > 0 ? 3 : 1);
  };
  const coaster = rng.next() < 0.5 ? 1 : -1;
  for (const side of [1, -1]) {
    let d = d0 + 10;
    // The roller coaster runs along one whole edge, the wheel stands on the other.
    const lane = side * (half * 0.56 + 4);
    if (side === coaster && half > 34 && d1 - d > 92) {
      walk.put("coaster", d + 44, side * (half - 17), 0);
      for (let t = d; t < d + 84; t += 7) if (rng.next() < 0.75) stalls(t, side * 9);
      d += 92;
    } else if (side !== coaster && d1 - d > 40) {
      walk.put("wheel", d + 20, side * (half * 0.62), 0);
      for (let t = d; t < d + 34; t += 7) if (rng.next() < 0.6) stalls(t, side * 10);
      d += 42;
    }
    let k = rng.int(rides.length);
    while (d < d1 - 12) {
      const [name, long, way] = rides[k++ % rides.length] as Ride;
      if (d + long > d1 - 2) break;
      walk.put(name, d + long / 2, lane, way);
      for (let t = d + 3; t < d + long - 2; t += 7) if (rng.next() < 0.55) stalls(t, side * 9.4);
      d += long + rng.range(2, 6);
    }
    for (let t = d0 + 6; t < d1; t += 13) {
      walk.put("lamp", t, side * (half - 1.2), side > 0 ? 1 : 3);
      if (rng.next() < 0.5) walk.put("bench", t + 6, side * (half - 2.4), 1);
    }
  }
  // Something to eat at the very end, with tables over the sea.
  const tip = far ? d1 - 7 : end - 12;
  for (let k = 0; k < 10; k++) {
    const [d, s] = [tip + rng.range(-3, 5), rng.range(-14, 14)];
    walk.put("table", d, s);
    if (rng.next() < 0.6) walk.put("parasol", d, s);
  }
  walk.reserve(0, end + 6, half + 4);
  return true;
}

/** Jetties behind a small breakwater, full of boats. */
export function layMarina(out: Extras, site: Site, rng: Rng): boolean {
  const walk = new Walk(out, site, 6);
  const long = rng.range(46, 74);
  const arms = 3 + rng.int(3);
  const pitch = 27;
  const half = (arms * pitch) / 2;
  if (!walk.free(16, long + 34, half + 12)) return false;
  // A boardwalk along the water joins the jetties.
  walk.put("kiosk", -3, half * 0.4, 0);
  out.deck([walk.at(4, -half), walk.at(9, -half), walk.at(9, half), walk.at(4, half)], PATH.planks);
  for (let k = 0; k < arms; k++) {
    const s = (k - (arms - 1) / 2) * pitch;
    const d1 = 9 + long * rng.range(0.8, 1);
    out.deck(
      [walk.at(8, s - 1), walk.at(d1, s - 1), walk.at(d1, s + 1), walk.at(8, s + 1)],
      PATH.planks,
    );
    for (let d = 14; d < d1 - 2; d += 4.6) {
      for (const side of [-1, 1]) {
        if (rng.next() < 0.76) walk.put("boat", d, s + side * 5.4, side > 0 ? 1 : 3);
      }
    }
    walk.put("lamp", d1 - 1, s, 0);
  }
  // The breakwater bends round the jetties and leaves a way in on one side.
  const side = rng.next() < 0.5 ? 1 : -1;
  const edge = half + 9;
  const line: Point[] = [];
  for (let d = 2; d <= long + 20; d += 10) line.push(walk.at(d, -side * edge));
  for (let s = -edge + 10; s <= edge * 0.55; s += 10) line.push(walk.at(long + 27, side * s));
  out.stroke(line, false, 3.6, PATH.rock);
  out.stroke(line, false, 1.1, PATH.quay);
  out.spot(SPOT.beacon, ...(line[line.length - 1] as Point));
  walk.reserve(0, long + 30, edge);
  return true;
}
