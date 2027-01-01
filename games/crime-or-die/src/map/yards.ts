/**
 * What stands around the buildings: fences, driveways and pools in the suburbs, dumpsters in alleys,
 * containers in industry, crops on the land. What an open lot is used for is in `yards/open.ts`.
 *
 * A fence needs a reason, or the town is full of them:
 * - it keeps people out: factories, building sites, junk and container yards.
 * - it keeps something in: courts, playgrounds, farms, a churchyard.
 * - it gives privacy: behind a house, one between two neighbours, and not at every house.
 * Never at a shop, along a pavement or round a car park. Only behind the houses of the poor side it may.
 */
import type { Design } from "./designparts";
import type { Extras, Point } from "./extras";
import type { Rng } from "./num";
import { holds, type Poly } from "./poly";
import { ZONES } from "./settings";
import { PARKING, PATH, SPORT, SPOT, type SpotName } from "./types";
import { type Area, containers, type Walls, type Yard } from "./yards/yard";

/** Around a building of this design. */
export function dressYard(y: Yard, zone: number, design: Design) {
  if (design.name === "church") return churchyard(y);
  if (design.park) return shopPark(y);
  const shops = design.parts.some((p) => p.shop && p.z0 === 0);
  if (shops && ["rich-side", "suburbs"].includes(ZONES[zone] as string)) return shopFront(y);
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
      return works(y, design);
    case "leisure-coast":
      return resort(y);
    case "countryside":
      return farm(y);
    default:
      return;
  }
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
  if (closed) y.fence(PATH.hedge, 0.9, "shut", 0, 0, "none");
  else if (style < 0.28) y.garden(PATH.boards, 0.18);
  else if (style < 0.46) y.garden(PATH.hedge, 0.55);
  else if (style < 0.54) y.fence(PATH.picket, 0.16, "gate", garage, 3.2, "shared");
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
  if (y.closed) y.fence(PATH.hedge, 0.9, "shut", 0, 0, "none");
  else {
    drive(y, w.u, 2.6, PATH.paved, front + 0.3);
    const style = rng.next();
    if (style < 0.42) y.fence(PATH.hedge, 0.7, "gate", w.u, 3.6, "shared");
    else if (style < 0.62) y.garden(PATH.hedge, 0.55);
    else if (style < 0.72) y.garden(PATH.boards, 0.18);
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
  // At a corner there are shops round the side too, so no fence along that street.
  if (rng.next() < 0.3) y.garden(PATH.fence, 0.15, false);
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

/** Metres a car needs to turn out of its place, and the least a truck needs beside a building. */
const [AISLE, LANE] = [6, 4.6];

/** Bays along the front of a hall, away from the door in the middle. Gives back how many cars stand there. */
function bays(y: Yard, v: number, door: number) {
  const { rng } = y;
  const w = y.walls as Walls;
  const full = rng.range(0.2, 0.8);
  for (const s of [-1, 1]) {
    const count = Math.floor((w.width / 2 - door - 1) / PARKING.wide);
    if (count < 1) continue;
    const long = count * PARKING.wide;
    const middle = w.u + s * (door + long / 2);
    if (!y.inside(middle - long / 2, v, 1) || !y.inside(middle + long / 2, v, 1)) continue;
    y.out.field(...y.at(middle, v), y.ux, y.uy, long, PARKING.place, SPORT.parking);
    for (let k = 0; k < count; k++) {
      const u = middle - long / 2 + (k + 0.5) * PARKING.wide;
      y.keep(u, v, 1.35);
      if (rng.next() < full) y.put("car", u, v, rng.next() < 0.5 ? 1 : 3);
    }
  }
}

/** Shops among the factories: open to the street, with places to park before the doors. */
function tradePark(y: Yard) {
  const { e, rng } = y;
  const w = y.walls as Walls;
  const front = w.v - w.depth / 2;
  y.ground([e.u0, e.u1, e.v0, front + 0.5], PATH.lot);
  y.ground([w.u - w.width / 2, w.u + w.width / 2, front - 3.6, front + 0.2], PATH.paved);
  if (front - e.v0 > 3.6 + PARKING.place + 2) bays(y, front - 3.8 - PARKING.place / 2, 1.5);
  if (rng.next() < 0.5) y.drop("dumpster", 1.8, y.back, 0);
  for (let i = rng.int(4); i > 0; i--) y.drop("pallet", 1.3, y.back);
}

/** No street comes here, so nothing is parked: what the works next door have no room for. */
function storage(y: Yard) {
  const { rng, e } = y;
  const w = y.walls as Walls;
  y.ground([e.u0 + 0.6, e.u1 - 0.6, e.v0 + 0.6, e.v1 - 0.6], PATH.lot);
  containers(y, [e.u0 + 2, e.u1 - 2, w.v + w.depth / 2 + 3, e.v1 - 2]);
  containers(y, [e.u0 + 2, e.u1 - 2, e.v0 + 2, w.v - w.depth / 2 - 3]);
  for (let i = rng.int(3); i > 0; i--) y.drop("silo", 4, y.whole, 0);
  for (let i = 3 + rng.int(5); i > 0; i--) y.drop("pallet", 1.3, y.whole);
  for (let i = 2 + rng.int(4); i > 0; i--) y.drop("spool", 1.4, y.whole);
}

function works(y: Yard, design: Design) {
  if (!y.reached) return storage(y);
  if (design.parts.some((p) => p.shop)) return tradePark(y);
  const { rng, e } = y;
  const w = y.walls as Walls;
  y.fence(PATH.fence, 0.2, "gate", w.u, 6, "shared");
  const front = w.v - w.depth / 2;
  const rear = w.v + w.depth / 2;
  // From the gate over the yard before the hall, and beside it where that is wide enough. All of it stays
  // free, so whatever is parked can drive out again.
  const deep = front - e.v0;
  y.ground([e.u0 + 0.6, e.u1 - 0.6, e.v0 + 0.6, front + 0.5], PATH.lot);
  drive(y, w.u, 5, PATH.lot, e.v0 + 1);
  const lane = (u0: number, u1: number, v0: number, v1: number) => {
    const long = Math.max(u1 - u0, v1 - v0);
    const count = Math.ceil(long / 3);
    for (let k = 0; k <= count; k++) {
      y.keep(u0 + ((u1 - u0) * k) / count, v0 + ((v1 - v0) * k) / count, LANE / 2);
    }
  };
  // Staff park in a row before the hall when a car can turn there.
  const parks = deep > PARKING.place + 1 + AISLE;
  if (parks) bays(y, front - 0.8 - PARKING.place / 2, 6.5);
  const way = parks ? front - 1.4 - PARKING.place - LANE / 2 : (e.v0 + front) / 2;
  lane(e.u0 + 4, e.u1 - 4, way, way);
  lane(w.u, w.u, e.v0 + 1, front - 2);
  for (const s of [-1, 1]) {
    const edge = s < 0 ? e.u0 : e.u1;
    const side = Math.abs(edge - w.u) - w.width / 2;
    if (side < LANE + 4 || deep < LANE + 1) continue;
    // Along the fence they stand, along the wall they drive.
    const [stand, drives] = [edge - s * 2.4, w.u + s * (w.width / 2 + 0.4 + LANE / 2)];
    lane(drives, drives, way, rear);
    y.ground([Math.min(stand, drives) - 2.4, Math.max(stand, drives) + 2.4, front, rear], PATH.lot);
    if (side > PARKING.place + AISLE + 1.5 && rng.next() < 0.55) {
      const [mid, count] = [edge - s * 3.3, Math.floor((w.depth - 4) / PARKING.wide)];
      const full = rng.range(0.2, 0.8);
      if (!y.inside(mid, front + 2, 2.6) || !y.inside(mid, rear - 2, 2.6)) continue;
      const long = count * PARKING.wide;
      y.out.field(...y.at(mid, w.v), -y.uy, y.ux, long, PARKING.place, SPORT.parking);
      for (let k = 0; k < count; k++) {
        const v = w.v - long / 2 + (k + 0.5) * PARKING.wide;
        y.keep(mid, v, 1.35);
        if (rng.next() < full) y.put("car", mid, v, rng.next() < 0.5 ? 0 : 2);
      }
      continue;
    }
    for (let v = front + 6; v < rear - 5; v += 12) {
      if (rng.next() < 0.45 || !y.inside(stand, v - 4.5, 1.6) || !y.inside(stand, v + 4.5, 1.6))
        continue;
      y.put("truck", stand, v, 1);
      for (const d of [-3.6, 0, 3.6]) y.keep(stand, v + d, 1.7);
    }
  }
  const yard = y.whole;
  const place = (name: SpotName, r: number, times: number, turn?: number) => {
    for (let i = 0; i < times; i++) y.drop(name, r, yard, turn);
  };
  if (rng.next() < 0.35) place("tank", 7.5, 1 + rng.int(3), 0);
  if (rng.next() < 0.25) place("silo", 4, 2 + rng.int(3), 0);
  if (rng.next() < 0.6) containers(y, [e.u0 + 2, e.u1 - 2, w.v + w.depth / 2 + 3, e.v1 - 2]);
  place("pallet", 1.3, 2 + rng.int(4));
  place("barrel", 0.8, 2 + rng.int(5));
  if (rng.next() < 0.3) place("spool", 1.4, 2);
  if (rng.next() < 0.3) place("pipes", 3.2, 1);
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
