/**
 * What stands around the buildings: fences, driveways and pools in the suburbs, dumpsters in alleys,
 * containers in industry, crops on the land. And what an open lot is used for.
 */
import type { Design } from "./designs";
import { band, type Extras, type Point } from "./extras";
import { clamp, type Rng } from "./num";
import { type Box, extent, holds, type Poly } from "./poly";
import { ZONES } from "./settings";
import { PARKING, PATH, ROAD, SPORT, SPOT, type SpotName } from "./types";

/** A building in the lot's own directions: `u` along the street, `v` away from it. */
export interface Walls {
  u: number;
  v: number;
  width: number;
  depth: number;
}

type Area = [u0: number, u1: number, v0: number, v1: number];

/** One lot to put things on. It keeps them apart, off the building and inside the lot. */
export class Yard {
  readonly e: Box;
  private readonly taken: { u: number; v: number; r: number }[] = [];
  constructor(
    readonly out: Extras,
    readonly lot: Poly,
    readonly ux: number,
    readonly uy: number,
    readonly walls: Walls | null,
    readonly rng: Rng,
  ) {
    this.e = extent(lot, ux, uy);
  }

  /** The street side is a highway: no way in there. */
  get closed(): boolean {
    const { lot, ux, uy, e } = this;
    const n = lot.x.length;
    const v = (i: number) => (lot.y[i] as number) * ux - (lot.x[i] as number) * uy;
    const near = e.v0 + (e.v1 - e.v0) * 0.12;
    return lot.tag.some((tag, i) => tag === ROAD.highway && (v(i) + v((i + 1) % n)) / 2 < near);
  }

  at(u: number, v: number): Point {
    return [u * this.ux - v * this.uy, u * this.uy + v * this.ux];
  }

  /** Room for something with this radius? */
  free(u: number, v: number, r: number): boolean {
    const w = this.walls;
    if (w && Math.abs(u - w.u) < w.width / 2 + r && Math.abs(v - w.v) < w.depth / 2 + r)
      return false;
    for (const t of this.taken) {
      const reach = t.r + r;
      if ((t.u - u) * (t.u - u) + (t.v - v) * (t.v - v) < reach * reach) return false;
    }
    return this.inside(u, v, r);
  }
  /** On the lot, with this much room to its edge? */
  inside(u: number, v: number, r: number): boolean {
    return (
      holds(this.lot, ...this.at(u - r, v)) &&
      holds(this.lot, ...this.at(u + r, v)) &&
      holds(this.lot, ...this.at(u, v - r)) &&
      holds(this.lot, ...this.at(u, v + r))
    );
  }
  keep(u: number, v: number, r: number) {
    this.taken.push({ u, v, r });
  }

  /**
   * Puts something at exactly this place, unless that is off the lot. `turn` 0 faces along the
   * street, 1 away from it.
   */
  put(name: SpotName, u: number, v: number, turn = 0) {
    if (!holds(this.lot, ...this.at(u, v))) return;
    const [dx, dy] = turn % 2 === 0 ? [this.ux, this.uy] : [-this.uy, this.ux];
    const s = turn > 1 ? -1 : 1;
    this.out.spot(SPOT[name], ...this.at(u, v), dx * s, dy * s);
  }

  /** Puts something where there is room for it, within an area. False when there is none. */
  drop(name: SpotName, r: number, [u0, u1, v0, v1]: Area, turn = this.rng.int(4)): boolean {
    for (let i = 0; i < 7; i++) {
      const u = this.rng.range(u0, u1);
      const v = this.rng.range(v0, v1);
      if (!this.free(u, v, r)) continue;
      this.keep(u, v, r);
      this.put(name, u, v, turn);
      return true;
    }
    return false;
  }

  ground([u0, u1, v0, v1]: Area, kind: number) {
    const part = band(this.lot, this.ux, this.uy, u0, u1);
    this.out.path(band(part, -this.uy, this.ux, v0, v1), kind);
  }

  /** Behind the building, or most of the lot when there is none. */
  get back(): Area {
    const { e, walls } = this;
    return [e.u0 + 1, e.u1 - 1, walls ? walls.v + walls.depth / 2 + 1 : e.v0 + 3, e.v1 - 1];
  }
  get whole(): Area {
    return [this.e.u0 + 1, this.e.u1 - 1, this.e.v0 + 1, this.e.v1 - 1];
  }

  /** A fence along the edges of the lot. Without `front` the street side stays open. */
  fence(kind: number, half: number, front: "open" | "gate" | "shut", gateAt = 0, gate = 4) {
    const { lot, e } = this;
    const n = lot.x.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a: Point = [lot.x[i] as number, lot.y[i] as number];
      const b: Point = [lot.x[j] as number, lot.y[j] as number];
      const v = ((a[1] + b[1]) / 2) * this.ux - ((a[0] + b[0]) / 2) * this.uy;
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const len = Math.sqrt(ex * ex + ey * ey);
      if (len < 1) continue;
      // A bit inside the lot, so neighbours do not share a fence.
      const inX = (-ey / len) * (half + 0.15);
      const inY = (ex / len) * (half + 0.15);
      const piece = (s: number, t: number) => {
        if (t - s < 0.6) return;
        this.out.stroke(
          [
            [a[0] + (ex * s) / len + inX, a[1] + (ey * s) / len + inY],
            [a[0] + (ex * t) / len + inX, a[1] + (ey * t) / len + inY],
          ],
          false,
          half,
          kind,
        );
      };
      const along = (ex * this.ux + ey * this.uy) / len;
      const isFront = v < e.v0 + (e.v1 - e.v0) * 0.12 && Math.abs(along) > 0.8;
      if (!isFront) piece(0, len);
      else if (front === "shut") piece(0, len);
      else if (front === "gate") {
        const ua = a[0] * this.ux + a[1] * this.uy;
        const middle = (gateAt - ua) / along;
        piece(0, clamp(middle - gate, 0, len));
        piece(clamp(middle + gate, 0, len), len);
      }
    }
  }
}

/** Around a building of this design. */
export function dressYard(y: Yard, zone: number, design: Design) {
  if (design.name === "church") return churchyard(y);
  if (design.park) return shopPark(y);
  if (design.parts[0]?.shop && ZONES[zone] === "rich-side") return shopFront(y);
  switch (ZONES[zone]) {
    case "suburbs":
      return home(y);
    case "rich-side":
      return estate(y);
    case "poor-side":
      return backyard(y);
    case "waterfront":
      return stores(y);
    case "industry":
      return works(y);
    case "leisure-coast":
      return resort(y);
    case "countryside":
      return farm(y);
    case "old-town":
    case "city-blocks":
      return innerCourt(y);
    case "row-houses":
      return rowGardens(y);
    case "apartments":
      return commonGreen(y);
    case "campus":
      return grounds(y);
    case "medina":
    case "shanty-town":
    case "village":
      return hotYard(y, ZONES[zone] === "village");
    default:
      return;
  }
}

/** Life is outside where it is hot: washing, barrels and stalls, and in a village a field and a fire. */
function hotYard(y: Yard, village: boolean) {
  const { rng } = y;
  const things: [SpotName, number, number][] = [
    ["clothesline", 2, 0.4],
    ["barrel", 0.8, 0.6],
    ["crate", 1, 0.5],
    ["palm", 2, village ? 0.7 : 0.25],
    ["stall", 1.8, village ? 0.1 : 0.3],
  ];
  if (village) {
    things.push(["fire", 1.4, 0.4], ["palm", 2, 0.5]);
    const [u0, u1, v0, v1] = y.back;
    if (rng.next() < 0.4 && v1 - v0 > 7) y.ground([u0 + 1, u1 - 1, v0 + 1, v1 - 1], PATH.crops);
  }
  for (const [name, r, chance] of things) if (rng.next() < chance) y.drop(name, r, y.whole);
}

/** Behind houses that close off the street: a bit of green, bikes, tables, and a shed. */
function innerCourt(y: Yard) {
  const { rng } = y;
  const back = y.back;
  if (back[3] - back[2] < 4) return;
  if (rng.next() < 0.55) y.ground(back, PATH.clearing);
  const things: [SpotName, number, number][] = [
    ["tree", 2.4, 0.7],
    ["bush", 1.2, 0.6],
    ["table", 1.6, 0.45],
    ["shed", 2.2, 0.25],
    ["wheelie", 0.7, 0.6],
    ["clothesline", 2.2, 0.2],
    ["planter", 0.8, 0.4],
  ];
  for (const [name, r, chance] of things) if (rng.next() < chance) y.drop(name, r, back);
}

/** A row of narrow gardens, one behind each house, with a fence between neighbours. */
function rowGardens(y: Yard) {
  const { rng, e } = y;
  const w = y.walls as Walls;
  const [left, right] = [w.u - w.width / 2, w.u + w.width / 2];
  const houses = Math.max(2, Math.round(w.width / 7));
  const wide = w.width / houses;
  const front = w.v - w.depth / 2;
  const rear = w.v + w.depth / 2;
  for (let k = 0; k < houses; k++) {
    const u = left + (k + 0.5) * wide;
    if (!y.closed && front - e.v0 > 1.5) {
      y.ground([u - 0.6, u + 0.6, e.v0 - 0.5, front + 0.3], PATH.paved);
    }
    if (e.v1 - rear < 5) continue;
    if (k > 0) y.ground([left + k * wide - 0.12, left + k * wide + 0.12, rear, e.v1], PATH.fence);
    const garden: Area = [u - wide / 2 + 0.6, u + wide / 2 - 0.6, rear + 1, e.v1 - 1];
    y.ground([garden[0], garden[1], rear, rear + 2.4], PATH.paved);
    const roll = rng.next();
    if (roll < 0.35) y.drop("shed", 1.8, [garden[0], garden[1], e.v1 - 4, e.v1 - 1], 0);
    else if (roll < 0.55) y.drop("trampoline", 2, garden);
    else if (roll < 0.75) y.drop("table", 1.4, garden);
    else if (roll < 0.9) y.drop("tree", 2, garden);
  }
  if (e.v1 - rear > 5) {
    for (const u of [left, right]) y.ground([u - 0.15, u + 0.15, rear, e.v1], PATH.hedge);
  }
}

/** Grass that belongs to everybody: a path to the door, trees, a car park or something to play on. */
function commonGreen(y: Yard) {
  const { rng, e } = y;
  const w = y.walls as Walls;
  const front = w.v - w.depth / 2;
  if (!y.closed) drive(y, w.u, 1.4, PATH.paved, front + w.depth * 0.3);
  y.keep(w.u, (e.v0 + front) / 2, 2);
  const back = y.back;
  const deep = back[3] - back[2];
  if (deep > 9 && rng.next() < 0.6) {
    const places = Math.floor(Math.min(w.width, back[1] - back[0]) / PARKING.wide) - 1;
    const v = back[2] + 5;
    if (places > 3) {
      const long = places * PARKING.wide;
      y.ground([w.u - long / 2 - 1, w.u + long / 2 + 1, back[2], back[2] + 8], PATH.lot);
      y.out.field(...y.at(w.u, v), y.ux, y.uy, long, PARKING.place, SPORT.parking);
      const full = rng.range(0.3, 0.8);
      for (let i = 0; i < places; i++) {
        const u = w.u - long / 2 + (i + 0.5) * PARKING.wide;
        if (rng.next() < full && y.free(u, v, 1.2)) y.put("car", u, v, rng.next() < 0.5 ? 1 : 3);
      }
      for (let u = w.u - long / 2; u < w.u + long / 2; u += 5) y.keep(u, v, 4);
    }
  }
  if (rng.next() < 0.4) {
    const spot: Area = [e.u0 + 6, e.u1 - 6, back[2] + 6, e.v1 - 5];
    if (spot[3] > spot[2] && y.drop("playset", 3.4, spot, 0)) y.drop("bench", 1.4, spot);
  }
  for (let i = 0; i < 5; i++) y.drop("tree", 2.8, y.whole);
  for (let i = 0; i < 3; i++) if (rng.next() < 0.5) y.drop("dumpster", 1.8, back, 0);
}

/** Lawns with paths, a schoolyard and trees. */
function grounds(y: Yard) {
  const { rng, e } = y;
  const w = y.walls as Walls;
  const front = w.v - w.depth / 2;
  if (!y.closed) drive(y, w.u, 2.6, PATH.paved, front + 1);
  y.keep(w.u, (e.v0 + front) / 2, 3);
  const [left, right] = [w.u - w.width / 2, w.u + w.width / 2];
  y.ground([left, right, front - 3, front + 0.5], PATH.paved);
  const back = y.back;
  if (back[3] - back[2] > 20 && right - left > 32) {
    const v = back[2] + 10;
    y.ground([w.u - 15.5, w.u + 15.5, v - 9, v + 9], PATH.court);
    y.out.field(...y.at(w.u, v), y.ux, y.uy, 28, 15, SPORT.basketball);
    for (const s of [-10, 0, 10]) y.keep(w.u + s, v, 10);
  }
  for (let i = 0; i < 3; i++) y.drop("bench", 1.2, [left, right, e.v0 + 2, front - 3], 0);
  for (let i = 0; i < 7; i++) y.drop("tree", 2.8, y.whole);
  if (rng.next() < 0.5) y.drop("statue", 1.6, [left, right, e.v0 + 2, front - 3]);
}

/** A strip from the street to the building. */
function drive(y: Yard, u: number, half: number, kind: number, to: number) {
  y.ground([u - half, u + half, y.e.v0 - 1, to], kind);
}

/** A car park between the street and the shops behind it, with a sign you can read from a car. */
function shopPark(y: Yard) {
  const { rng, e } = y;
  const w = y.walls as Walls;
  const front = w.v - w.depth / 2;
  y.ground([e.u0, e.u1, e.v0, front + 1], PATH.lot);
  // A strip to walk on along the shops.
  y.ground([w.u - w.width / 2, w.u + w.width / 2, front - 4, front + 0.2], PATH.paved);
  const deep = front - 5 - (e.v0 + 1.5);
  const rows = Math.floor(deep / PARKING.row);
  const single = rows === 0 && deep > PARKING.place + 5;
  const places = Math.floor((w.width - 9) / PARKING.wide);
  const wide = places * PARKING.wide;
  const full = rng.range(0.3, 0.85);
  const middle = w.u + 3;
  const fill = (v: number) => {
    for (let i = 0; i < places; i++) {
      const u = middle - wide / 2 + (i + 0.5) * PARKING.wide;
      if (rng.next() < full && y.inside(u, v, 2)) y.put("car", u, v, rng.next() < 0.5 ? 1 : 3);
    }
  };
  if (rows > 0) {
    const tall = rows * PARKING.row;
    const v0 = e.v0 + 1.5 + (deep - tall) / 2;
    y.out.field(...y.at(middle, v0 + tall / 2), y.ux, y.uy, wide, tall, SPORT.parking);
    for (let r = 0; r < rows; r++) {
      fill(v0 + r * PARKING.row + PARKING.place / 2);
      fill(v0 + (r + 1) * PARKING.row - PARKING.place / 2);
    }
  } else if (single) {
    const v = front - 5.5 - PARKING.place / 2;
    y.out.field(...y.at(middle, v), y.ux, y.uy, wide, PARKING.place, SPORT.parking);
    fill(v);
  }
  y.put("billboard", e.u0 + 8, e.v0 + 1.6, 2);
  for (const s of [-1, 1]) y.put("lamp", w.u + s * (w.width / 2 - 1.5), front - 5, 3);
  for (let i = 0; i < 2; i++) y.drop("dumpster", 1.8, y.back, 0);
}

/** Shops among the villas: paving up to the door and some trees behind. */
function shopFront(y: Yard) {
  const { e } = y;
  const w = y.walls as Walls;
  y.ground([e.u0, e.u1, e.v0, w.v - w.depth / 2 + 0.5], PATH.paved);
  for (let i = 0; i < 3; i++) y.drop(i === 0 ? "tree" : "bush", 2, y.back);
  if (y.rng.next() < 0.5) y.drop("dumpster", 1.8, y.back, 0);
}

/** Rows of graves behind and beside a church, inside a low fence. */
function churchyard(y: Yard) {
  const { e, rng } = y;
  const w = y.walls as Walls;
  y.ground([e.u0, e.u1, e.v0, e.v1], PATH.clearing);
  drive(y, w.u, 1.5, PATH.paved, w.v - w.depth / 2 + 0.5);
  y.fence(PATH.fence, 0.2, "gate", w.u, 2.4);
  y.keep(w.u, w.v - w.depth / 2 - 3, 3);
  for (let v = e.v0 + 3; v < e.v1 - 2; v += 3.4) {
    for (let u = e.u0 + 2.5; u < e.u1 - 2; u += 2.2) {
      if (rng.next() < 0.75 && y.free(u, v, 0.9)) y.put("grave", u, v, 1);
    }
  }
}

function home(y: Yard) {
  const { rng, e } = y;
  const w = y.walls as Walls;
  const front = w.v - w.depth / 2;
  // The garage is on the right.
  const garage = w.u + w.width * 0.34;
  const { closed } = y;
  if (!closed) {
    drive(y, garage, 2.3, PATH.paved, front + w.depth * 0.18);
    drive(y, w.u - w.width * 0.16, 0.7, PATH.paved, front + 0.3);
    y.keep(garage, (e.v0 + front) / 2, 3);
    if (rng.next() < 0.45 && y.inside(garage, front - 3, 2.3)) y.put("car", garage, front - 3, 1);
    if (rng.next() < 0.6) y.drop("wheelie", 0.7, [garage + 3, garage + 5, front - 3, front], 0);
    if (rng.next() < 0.3 && y.inside(garage + 3, front - 2.5, 1)) {
      y.put("hoop", garage + 3, front - 2.5, 1);
    }
  }
  const style = rng.next();
  // A thick hedge against the noise of the highway.
  if (closed) y.fence(PATH.hedge, 0.9, "shut");
  else if (style < 0.42) y.fence(PATH.fence, 0.18, "open");
  else if (style < 0.68) y.fence(PATH.hedge, 0.55, "open");
  else if (style < 0.86) y.fence(PATH.picket, 0.16, "gate", garage, 3.2);
  const back = y.back;
  const room = back[3] - back[2];
  if (room < 6) return;
  if (rng.next() < 0.24 && room > 10) pool(y, back, 4.5, 2.4);
  const things: [SpotName, number, number][] = [
    ["shed", 2.2, 0.4],
    ["trampoline", 2.2, 0.22],
    ["table", 1.6, 0.4],
    ["playset", 2.6, 0.2],
    ["clothesline", 2.2, 0.22],
  ];
  for (const [name, r, chance] of things) if (rng.next() < chance) y.drop(name, r, back);
  if (rng.next() < 0.2) {
    const u = rng.range(back[0] + 3, back[1] - 3);
    if (y.free(u, back[3] - 3, 2.5)) {
      y.keep(u, back[3] - 3, 2.8);
      y.ground([u - 2.5, u + 2.5, back[3] - 5, back[3] - 1], PATH.flowers);
    }
  }
}

/** A pool with a paved edge, somewhere in an area. */
function pool(y: Yard, [u0, u1, v0, v1]: Area, halfU: number, halfV: number): boolean {
  const r = Math.max(halfU, halfV) + 1.4;
  for (let i = 0; i < 6; i++) {
    const u = y.rng.range(u0 + r, Math.max(u0 + r, u1 - r));
    const v = y.rng.range(v0 + halfV + 1.5, Math.max(v0 + halfV + 1.5, v1 - halfV - 1.5));
    if (!y.free(u, v, r)) continue;
    y.keep(u, v, r);
    y.ground([u - halfU - 1.2, u + halfU + 1.2, v - halfV - 1.2, v + halfV + 1.2], PATH.paved);
    y.ground([u - halfU, u + halfU, v - halfV, v + halfV], PATH.water);
    for (let k = -1; k <= 1; k++) {
      if (y.rng.next() < 0.6) y.put("lounger", u + k * 2.4, v + halfV + 2.4, 1);
    }
    return true;
  }
  return false;
}

function estate(y: Yard) {
  const { rng, e } = y;
  const w = y.walls as Walls;
  const front = w.v - w.depth / 2;
  if (y.closed) y.fence(PATH.hedge, 0.9, "shut");
  else {
    drive(y, w.u, 2.6, PATH.paved, front + 0.3);
    y.fence(rng.next() < 0.75 ? PATH.hedge : PATH.fence, 0.7, "gate", w.u, 3.6);
    for (const s of [-4, 4]) {
      if (y.inside(w.u + s, front - 1.6, 1)) y.put("planter", w.u + s, front - 1.6);
    }
    if (rng.next() < 0.3 && y.inside(w.u, front - 3, 2.3)) y.put("car", w.u, front - 3, 1);
  }
  const back = y.back;
  if (back[3] - back[2] > 9 && rng.next() < 0.5) pool(y, back, 5.5, 3);
  if (rng.next() < 0.4) y.drop("table", 1.8, back);
  if (rng.next() < 0.25) y.drop("statue", 1.6, [e.u0 + 2, e.u1 - 2, e.v0 + 2, front]);
}

function backyard(y: Yard) {
  const { rng } = y;
  const back = y.back;
  if (back[3] - back[2] < 4) return;
  if (rng.next() < 0.45) y.fence(PATH.fence, 0.15, "open");
  const things: [SpotName, number, number][] = [
    ["dumpster", 1.8, 0.5],
    ["trash", 1, 0.75],
    ["trash", 1, 0.45],
    ["clothesline", 2.2, 0.5],
    ["wheelie", 0.7, 0.5],
    ["wreck", 2.8, 0.1],
    ["tyres", 1, 0.16],
    ["crate", 1, 0.3],
    ["shed", 2.2, 0.2],
    ["table", 1.6, 0.2],
    ["car", 2.8, 0.3],
  ];
  for (const [name, r, chance] of things) if (rng.next() < chance) y.drop(name, r, back);
}

function stores(y: Yard) {
  const back = y.back;
  if (back[3] - back[2] < 4) return;
  const things: [SpotName, number, number][] = [
    ["pallet", 1.2, 0.7],
    ["pallet", 1.2, 0.5],
    ["barrel", 0.8, 0.7],
    ["barrel", 0.8, 0.5],
    ["crate", 1.1, 0.8],
    ["crate", 1.1, 0.5],
    ["spool", 1.3, 0.35],
    ["dumpster", 1.8, 0.4],
    ["truck", 4.6, 0.18],
    ["trash", 1, 0.3],
  ];
  for (const [name, r, chance] of things) if (y.rng.next() < chance) y.drop(name, r, back);
}

function works(y: Yard) {
  const { rng, e } = y;
  const w = y.walls as Walls;
  y.fence(PATH.fence, 0.2, "gate", w.u, 6);
  drive(y, w.u, 5, PATH.lot, w.v - w.depth / 2 + 0.5);
  const yard = y.whole;
  const place = (name: SpotName, r: number, times: number, turn?: number) => {
    for (let i = 0; i < times; i++) y.drop(name, r, yard, turn);
  };
  // Staff park in a row in front of the hall.
  const front = w.v - w.depth / 2;
  if (front - e.v0 > 6.5) {
    const full = rng.range(0.1, 0.8);
    for (let u = w.u - w.width / 2 + 2; u < w.u + w.width / 2 - 2; u += 3) {
      if (Math.abs(u - w.u) < 7 || rng.next() > full || !y.free(u, front - 3, 1.4)) continue;
      y.put("car", u, front - 3, rng.next() < 0.5 ? 1 : 3);
      y.keep(u, front - 3, 1.4);
    }
  }
  place("truck", 5.4, rng.int(4), 1);
  if (rng.next() < 0.35) place("tank", 7.5, 1 + rng.int(3), 0);
  if (rng.next() < 0.25) place("silo", 4, 2 + rng.int(3), 0);
  if (rng.next() < 0.6) containers(y, [e.u0 + 2, e.u1 - 2, w.v + w.depth / 2 + 3, e.v1 - 2]);
  place("pallet", 1.3, 2 + rng.int(4));
  place("barrel", 0.8, 2 + rng.int(5));
  if (rng.next() < 0.3) place("spool", 1.4, 2);
  if (rng.next() < 0.3) place("pipes", 3.2, 1);
}

/** Rows of containers with lanes in between, as far as they fit. */
function containers(y: Yard, [u0, u1, v0, v1]: Area) {
  for (let v = v0 + 2; v + 2 < v1; v += (v - v0) % 12 < 3 ? 2.9 : 8) {
    for (let u = u0 + 7; u + 7 < u1; u += 13.2) {
      if (
        y.rng.next() < 0.28 ||
        !y.free(u, v, 1.4) ||
        !y.free(u - 5, v, 1.4) ||
        !y.free(u + 5, v, 1.4)
      ) {
        continue;
      }
      y.put("container", u, v);
      for (const s of [-4, 0, 4]) y.keep(u + s, v, 1.3);
    }
  }
}

function resort(y: Yard) {
  const { rng, e } = y;
  const back = y.back;
  const palms = 2 + rng.int(3);
  for (let i = 0; i < palms; i++) y.drop("palm", 2, y.whole);
  if (back[3] - back[2] > 10 && rng.next() < 0.6) pool(y, back, 6.5, 3.4);
  for (let i = 0; i < 3; i++) if (rng.next() < 0.45) y.drop("parasol", 1.5, back);
  if (rng.next() < 0.3) y.drop("dumpster", 1.8, [e.u0 + 1, e.u1 - 1, back[2], back[3]]);
}

function farm(y: Yard) {
  const { rng, e } = y;
  const w = y.walls as Walls;
  drive(y, w.u, 2.4, PATH.dirt, w.v - w.depth / 2 + 0.5);
  y.fence(PATH.picket, 0.14, "gate", w.u, 5);
  // Fields to the left, the right or behind the farm.
  const kinds = [PATH.wheat, PATH.crops, PATH.soil];
  const half = w.width / 2 + 9;
  for (const area of [
    [e.u0 + 5, w.u - half, e.v0 + 6, e.v1 - 5],
    [w.u + half, e.u1 - 5, e.v0 + 6, e.v1 - 5],
    [w.u - half + 3, w.u + half - 3, w.v + w.depth / 2 + 16, e.v1 - 5],
  ] as Area[]) {
    if (area[1] - area[0] < 14 || area[3] - area[2] < 14 || rng.next() < 0.2) continue;
    y.ground(area, kinds[rng.int(3)] as number);
  }
  const near: Area = [w.u - half, w.u + half, w.v - w.depth / 2 - 8, w.v + w.depth / 2 + 13];
  if (rng.next() < 0.7) y.drop("tractor", 2.6, near);
  if (rng.next() < 0.45) y.drop("silo", 3.6, near, 0);
  if (rng.next() < 0.12) y.drop("windmill", 5, near, 0);
  for (let i = rng.int(5); i > 0; i--) y.drop("bales", 1.6, near);
}

/** Uses of an open lot, with how often they come up per zone. */
type Use = (y: Yard, room: Walls | null) => void;
const USES: [Use, Partial<Record<(typeof ZONES)[number], number>>][] = [
  [
    carPark,
    {
      downtown: 42,
      waterfront: 30,
      "rich-side": 10,
      "poor-side": 32,
      industry: 14,
      "leisure-coast": 38,
      "city-blocks": 24,
      apartments: 30,
      campus: 40,
      shopping: 80,
    },
  ],
  [
    buildingSite,
    { downtown: 24, waterfront: 14, "rich-side": 20, "poor-side": 12, suburbs: 16, industry: 10 },
  ],
  [
    square,
    { downtown: 24, "rich-side": 30, "leisure-coast": 14, "old-town": 60, "city-blocks": 40 },
  ],
  [
    market,
    {
      waterfront: 30,
      "poor-side": 12,
      "leisure-coast": 22,
      medina: 80,
      "shanty-town": 50,
      village: 40,
    },
  ],
  [junkyard, { "poor-side": 14, industry: 30, waterfront: 8 }],
  [
    playground,
    {
      "rich-side": 20,
      "poor-side": 14,
      suburbs: 34,
      "leisure-coast": 12,
      "old-town": 30,
      "city-blocks": 30,
      "row-houses": 60,
      apartments: 40,
    },
  ],
  [streetCourt, { "poor-side": 18, downtown: 6, suburbs: 10, apartments: 30, campus: 60 }],
  [tennis, { "rich-side": 24, suburbs: 10, "leisure-coast": 10 }],
  [allotments, { suburbs: 30, "rich-side": 10, "row-houses": 40 }],
  [containerYard, { industry: 40, waterfront: 14 }],
  [filling, { downtown: 5, "poor-side": 8, suburbs: 9, industry: 8, "leisure-coast": 10 }],
  [cropField, { countryside: 100, village: 60 }],
];

/** Finds a use for a lot without a building. `room` is the biggest rectangle that fits on it. */
export function fillLot(y: Yard, zone: number, room: Walls | null) {
  const name = ZONES[zone] as (typeof ZONES)[number];
  const small = !room || room.width < 16 || room.depth < 16;
  if (small && name !== "countryside") return scrap(y, zone);
  const weights = USES.map(([, zones]) => zones[name] ?? 0);
  let roll = y.rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < USES.length; i++) {
    roll -= weights[i] as number;
    if (roll < 0) return (USES[i] as (typeof USES)[number])[0](y, room);
  }
}

/** A corner too small for anything: some green in a neat zone, some rubbish in another. */
function scrap(y: Yard, zone: number) {
  const neat = [0, 2, 4, 6, 9, 10, 11, 12, 13, 14].includes(zone);
  for (let i = 0; i < 3; i++) {
    y.drop(
      neat ? (i === 0 ? "tree" : "planter") : i === 0 ? "pallet" : "trash",
      neat ? 1.8 : 1.1,
      y.whole,
    );
  }
}

const areaOf = (r: Walls): Area => [
  r.u - r.width / 2,
  r.u + r.width / 2,
  r.v - r.depth / 2,
  r.v + r.depth / 2,
];

function carPark(y: Yard, room: Walls | null) {
  const r = room as Walls;
  const { rng } = y;
  y.ground([y.e.u0, y.e.u1, y.e.v0, y.e.v1], PATH.lot);
  const rows = Math.max(1, Math.floor((r.depth - 2) / PARKING.row));
  const depth = rows * PARKING.row;
  const places = Math.floor((r.width - 3) / PARKING.wide);
  const width = places * PARKING.wide;
  if (depth > r.depth || places < 2) return;
  y.out.field(...y.at(r.u, r.v), y.ux, y.uy, width, depth, SPORT.parking);
  const full = rng.range(0.25, 0.85);
  for (let row = 0; row < rows; row++) {
    const v0 = r.v - depth / 2 + row * PARKING.row;
    for (let i = 0; i < places; i++) {
      const u = r.u - width / 2 + (i + 0.5) * PARKING.wide;
      for (const v of [v0 + PARKING.place / 2, v0 + PARKING.row - PARKING.place / 2]) {
        if (rng.next() < full) y.put("car", u, v, rng.next() < 0.5 ? 1 : 3);
      }
    }
    y.put("lamp", r.u - width / 2 - 0.8, v0 + PARKING.row / 2, 1);
    y.put("lamp", r.u + width / 2 + 0.8, v0 + PARKING.row / 2, 3);
  }
  y.fence(PATH.hedge, 0.5, "gate", r.u, 4);
}

function buildingSite(y: Yard, room: Walls | null) {
  const r = room as Walls;
  const { rng } = y;
  y.ground([y.e.u0, y.e.u1, y.e.v0, y.e.v1], PATH.dirt);
  y.fence(PATH.fence, 0.2, "gate", r.u, 4.5);
  // The floor of what comes, with the walls half laid out.
  const [w, d] = [Math.min(24, r.width * 0.3), Math.min(18, r.depth * 0.26)];
  const v = r.v + r.depth * 0.12;
  y.ground([r.u - w, r.u + w, v - d, v + d], PATH.lot);
  for (const s of [-1, 0, 1]) {
    y.ground([r.u + s * w - 0.3, r.u + s * w + 0.3, v - d, v + d], PATH.fence);
  }
  y.ground([r.u - w, r.u + w, v - 0.3, v + 0.3], PATH.fence);
  for (const s of [-0.6, 0, 0.6]) y.keep(r.u + s * w, v, d + 1);
  y.put("crane", r.u - w - 2.5, v - d);
  y.keep(r.u - w - 2.5, v - d, 2.5);
  const yard = areaOf(r);
  // The bigger the site, the more there is going on.
  const much = clamp(Math.round((r.width * r.depth) / 1800), 1, 4);
  for (let i = 0; i < much; i++) {
    y.drop("digger", 3, yard);
    y.drop("container", 5, yard, 0);
    y.drop("pipes", 3, yard);
    y.drop("truck", 4.6, yard);
  }
  for (let i = 0; i < 3 + much * 2; i++) y.drop("pallet", 1.3, yard);
  for (let i = 0; i < 5; i++) y.drop("cone", 0.6, [y.e.u0, y.e.u1, y.e.v0, y.e.v0 + 4]);
  if (rng.next() < 0.5) y.drop("lamp", 1, yard);
}

function square(y: Yard, room: Walls | null) {
  const r = room as Walls;
  y.ground([y.e.u0, y.e.u1, y.e.v0, y.e.v1], PATH.paved);
  y.put(y.rng.next() < 0.5 ? "statue" : "fountain", r.u, r.v);
  const [a, b] = [r.width * 0.34, r.depth * 0.34];
  for (const [s, t] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    const [u, v] = [r.u + s * a, r.v + t * b];
    y.ground([u - 3, u + 3, v - 3, v + 3], PATH.flowers);
    y.put("tree", u, v);
    y.put("bench", u - s * 4.4, v, 1);
    y.put("lamp", u, v - t * 4.4, t > 0 ? 0 : 2);
    y.keep(u, v, 5.5);
  }
  // Benches round the middle, and a terrace with a kiosk when there is room for one.
  const ring = Math.min(6.5, a - 7, b - 7);
  if (ring > 4) {
    y.ground([r.u - ring, r.u + ring, r.v - ring, r.v + ring], PATH.alley);
    for (const s of [-1, 1]) {
      y.put("bench", r.u, r.v + s * (ring - 1), s > 0 ? 2 : 0);
      y.put("bench", r.u + s * (ring - 1), r.v, s > 0 ? 3 : 1);
    }
  }
  y.keep(r.u, r.v, Math.max(3, ring));
  if (r.width < 34 || r.depth < 30) return;
  const side = y.rng.next() < 0.5 ? -1 : 1;
  const [ku, kv] = [r.u + side * a * 0.95, r.v];
  y.put("kiosk", ku, kv, side > 0 ? 1 : 3);
  y.keep(ku, kv, 3.4);
  for (let i = 0; i < 5; i++) {
    const u = ku - side * y.rng.range(3, 9);
    const v = kv + y.rng.range(-8, 8);
    if (!y.free(u, v, 1.6)) continue;
    y.keep(u, v, 1.6);
    y.put("table", u, v);
    y.put("parasol", u, v);
  }
}

function market(y: Yard, room: Walls | null) {
  const r = room as Walls;
  y.ground([y.e.u0, y.e.u1, y.e.v0, y.e.v1], PATH.paved);
  const [cols, rows] = [Math.floor((r.width - 2) / 6), Math.floor((r.depth - 2) / 7.5)];
  for (let i = 0; i < cols; i++) {
    for (let k = 0; k < rows; k++) {
      if (y.rng.next() < 0.14) continue;
      const u = r.u + (i - (cols - 1) / 2) * 6;
      const v = r.v + (k - (rows - 1) / 2) * 7.5;
      y.put("stall", u, v, k % 2 === 0 ? 0 : 2);
      y.keep(u, v, 2.2);
    }
  }
  for (let i = 0; i < 5; i++) y.drop("crate", 1, areaOf(r));
  y.put("lamp", r.u - r.width / 2 + 1, r.v, 1);
  y.put("lamp", r.u + r.width / 2 - 1, r.v, 3);
}

function junkyard(y: Yard, room: Walls | null) {
  const r = room as Walls;
  y.ground([y.e.u0, y.e.u1, y.e.v0, y.e.v1], PATH.dirt);
  y.fence(PATH.fence, 0.25, "gate", r.u, 4.5);
  const yard = areaOf(r);
  const many = clamp((r.width * r.depth) / 55, 6, 60);
  for (let i = 0; i < many; i++) {
    const roll = y.rng.next();
    if (roll < 0.62) y.drop("wreck", 2.5, yard);
    else if (roll < 0.8) y.drop("tyres", 1.2, yard);
    else y.drop("barrel", 0.8, yard);
  }
  y.drop("digger", 3, yard);
}

function playground(y: Yard, room: Walls | null) {
  const r = room as Walls;
  const [w, d] = [Math.min(r.width * 0.36, 13), Math.min(r.depth * 0.34, 11)];
  y.fence(PATH.picket, 0.16, "gate", r.u, 2);
  y.ground([r.u - 1, r.u + 1, y.e.v0 - 1, r.v - d], PATH.paved);
  y.ground([r.u - w, r.u + w, r.v - d, r.v + d], PATH.rubber);
  y.ground([r.u - w + 1, r.u - w * 0.35, r.v + d * 0.1, r.v + d - 1], PATH.sand);
  y.keep(r.u - w * 0.7, r.v + d * 0.5, 3);
  const inside: Area = [r.u - w + 2, r.u + w - 2, r.v - d + 2, r.v + d - 2];
  y.drop("playset", 2.8, inside, 0);
  y.drop("playset", 2.8, inside, 1);
  y.drop("trampoline", 2, inside, 0);
  for (const s of [-1, 1]) {
    y.put("bench", r.u + s * (w + 1.6), r.v, 1);
    y.put("lamp", r.u + s * (w + 1.2), r.v - d, 1);
  }
  y.keep(r.u, r.v, Math.max(w, d) + 1);
  for (let i = 0; i < 4; i++) y.drop("tree", 2.6, y.whole);
}

function streetCourt(y: Yard, room: Walls | null) {
  const r = room as Walls;
  const turned = r.width < 32;
  if (Math.max(r.width, r.depth) < 32 || Math.min(r.width, r.depth) < 18) return playground(y, r);
  const [hu, hv] = turned ? [9, 15.5] : [15.5, 9];
  y.ground([r.u - hu, r.u + hu, r.v - hv, r.v + hv], PATH.court);
  const [fx, fy] = turned ? [-y.uy, y.ux] : [y.ux, y.uy];
  y.out.field(...y.at(r.u, r.v), fx, fy, 28, 15, SPORT.basketball);
  y.fence(PATH.fence, 0.18, "gate", r.u, 2);
  for (const s of [-1, 1]) y.put("lamp", r.u + s * hu, r.v + s * hv, s > 0 ? 0 : 2);
  y.put("bench", r.u, r.v - hv - 1.4);
  y.keep(r.u, r.v, Math.max(hu, hv));
  for (let i = 0; i < 3; i++) y.drop("trash", 1, y.whole);
}

/** Tennis courts side by side, as many as fit. */
function tennis(y: Yard, room: Walls | null) {
  const r = room as Walls;
  const [long, wide] = [34, 16];
  const turned = r.depth >= long && r.width >= wide;
  if (!turned && (r.width < long || r.depth < wide)) return playground(y, r);
  const [w, d] = turned ? [wide, long] : [long, wide];
  const courts = clamp(Math.floor((turned ? r.width : r.depth) / wide), 1, 4);
  y.fence(PATH.hedge, 0.5, "gate", r.u, 2);
  for (let k = 0; k < courts; k++) {
    const shift = (k - (courts - 1) / 2) * wide;
    const [u, v] = turned ? [r.u + shift, r.v] : [r.u, r.v + shift];
    y.ground([u - w / 2, u + w / 2, v - d / 2, v + d / 2], PATH.pitch);
    const [fx, fy] = turned ? [-y.uy, y.ux] : [y.ux, y.uy];
    y.out.field(...y.at(u, v), fx, fy, long - 1, wide - 1, SPORT.tennis);
    y.put("lamp", u - w / 2 + 0.4, v - d / 2 + 0.4);
    y.put("lamp", u + w / 2 - 0.4, v + d / 2 - 0.4, 2);
  }
}

function allotments(y: Yard, room: Walls | null) {
  const r = room as Walls;
  y.fence(PATH.hedge, 0.5, "gate", r.u, 2);
  y.ground([r.u - 0.9, r.u + 0.9, y.e.v0 - 1, r.v + r.depth / 2 - 1], PATH.dirt);
  const beds = [PATH.crops, PATH.flowers, PATH.soil];
  for (let v = r.v - r.depth / 2 + 5; v + 4 < r.v + r.depth / 2; v += 8) {
    for (const s of [-1, 1]) {
      const from = r.u + s * 2.4;
      const to = r.u + s * (r.width / 2 - 5);
      if (Math.abs(to - from) < 5) continue;
      const bed = beds[y.rng.int(3)] as number;
      y.ground([Math.min(from, to), Math.max(from, to), v - 2.6, v + 2.6], bed);
      if (y.rng.next() < 0.6) y.put("shed", r.u + s * (r.width / 2 - 2.6), v);
    }
  }
}

function containerYard(y: Yard, room: Walls | null) {
  const r = room as Walls;
  y.ground([y.e.u0, y.e.u1, y.e.v0, y.e.v1], PATH.lot);
  y.fence(PATH.fence, 0.2, "gate", r.u, 6);
  y.keep(r.u, r.v - r.depth / 2, 7);
  if (r.width > 60 && r.depth > 70) {
    y.put("gantry", r.u, r.v - 8, 1);
    for (const s of [-8, 8]) for (const t of [-16, 0]) y.keep(r.u + s, r.v + t, 2);
  }
  containers(y, areaOf(r));
  y.drop("truck", 5.4, areaOf(r), 1);
  for (const s of [-1, 1]) y.put("lamp", r.u + s * (r.width / 2 - 1), r.v, 1);
}

/** A filling station: a lit roof over the pumps. */
function filling(y: Yard, room: Walls | null) {
  const r = room as Walls;
  y.ground([y.e.u0, y.e.u1, y.e.v0, y.e.v1], PATH.lot);
  for (const s of [-1, 1]) {
    y.put("pump", r.u + s * 3.4, r.v - 1.5, 1);
    y.put("pump", r.u + s * 3.4, r.v + 1.5, 1);
    if (y.rng.next() < 0.6) y.put("car", r.u + s * 5.6, r.v, 1);
  }
  y.put("canopy", r.u, r.v);
  y.keep(r.u, r.v, 9);
  y.drop("kiosk", 3, [r.u - r.width / 2, r.u + r.width / 2, r.v + 6, r.v + r.depth / 2], 0);
  y.drop("car", 2.8, areaOf(r));
  y.drop("wheelie", 0.8, areaOf(r));
  y.drop("tyres", 1.2, areaOf(r));
}

function cropField(y: Yard) {
  const { e, rng } = y;
  const kinds = [PATH.wheat, PATH.crops, PATH.soil];
  const strips = 1 + rng.int(3);
  const long = (e.u1 - e.u0 - 8) / strips;
  for (let i = 0; i < strips; i++) {
    const u = e.u0 + 4 + i * long;
    y.ground([u, u + long - 3, e.v0 + 4, e.v1 - 4], kinds[rng.int(3)] as number);
  }
  if (rng.next() < 0.6) y.fence(PATH.picket, 0.14, "gate", (e.u0 + e.u1) / 2, 4);
  for (let i = rng.int(7); i > 0; i--) y.drop("bales", 1.6, y.whole);
  if (rng.next() < 0.3) y.drop("tractor", 2.6, y.whole);
}

/** Rubbish and steam along an alley, on both sides, so there is always a way through. */
export function dressAlley(
  out: Extras,
  land: Poly,
  a: Point,
  b: Point,
  half: number,
  dirty: number,
  rng: Rng,
) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 14 || half < 1) return;
  const [ux, uy] = [dx / len, dy / len];
  for (let t = rng.range(5, 14); t < len - 6; t += rng.range(6, 17)) {
    if (rng.next() > dirty) continue;
    const side = rng.next() < 0.5 ? 1 : -1;
    const roll = rng.next();
    const put = (name: SpotName, off: number, more = 0) => {
      const x = a[0] + ux * (t + more) - uy * off * side;
      const y = a[1] + uy * (t + more) + ux * off * side;
      // The end of an alley can be cut off by a slanted street.
      if (holds(land, x + ux * 1.5, y + uy * 1.5) && holds(land, x - ux * 1.5, y - uy * 1.5)) {
        out.spot(SPOT[name], x, y, ux * side, uy * side);
      }
    };
    if (roll < 0.36) {
      put("dumpster", half - 0.75);
      if (rng.next() < 0.7) put("trash", half - 0.6, 2.4);
    } else if (roll < 0.66) put("trash", half - 0.6);
    else if (roll < 0.76) put("crate", half - 0.8);
    else if (roll < 0.84) put("wheelie", half - 0.5);
    else if (roll < 0.92) put("vent", 0);
    else put("pallet", half - 0.8);
  }
}
