/** What a lot without a building is used for. */
import { clamp } from "../num";
import { ZONES } from "../settings";
import type { Theme, UseName } from "../themes";
import { PARKING, PATH, SPORT } from "../types";
import { type Area, containers, type Walls, type Yard } from "./yard";

/** Uses of an open lot, with how often they come up per zone. */
type Use = (y: Yard, room: Walls | null) => void;
const USES: [UseName, Use, Partial<Record<(typeof ZONES)[number], number>>][] = [
  [
    "car-park",
    carPark,
    {
      downtown: 42,
      waterfront: 30,
      "rich-side": 10,
      "poor-side": 32,
      industry: 14,
      "leisure-coast": 38,
    },
  ],
  [
    "building-site",
    buildingSite,
    { downtown: 24, waterfront: 14, "rich-side": 20, "poor-side": 12, suburbs: 16, industry: 10 },
  ],
  ["square", square, { downtown: 24, "rich-side": 30, "leisure-coast": 14 }],
  ["market", market, { waterfront: 30, "poor-side": 12, "leisure-coast": 22 }],
  ["junkyard", junkyard, { "poor-side": 14, industry: 30, waterfront: 8 }],
  [
    "playground",
    playground,
    { "rich-side": 20, "poor-side": 14, suburbs: 34, "leisure-coast": 12 },
  ],
  ["street-court", streetCourt, { "poor-side": 18, downtown: 6, suburbs: 10 }],
  ["tennis", tennis, { "rich-side": 24, suburbs: 10, "leisure-coast": 10 }],
  ["allotments", allotments, { suburbs: 30, "rich-side": 10 }],
  ["container-yard", containerYard, { industry: 40, waterfront: 14 }],
  [
    "filling",
    filling,
    { downtown: 5, "poor-side": 8, suburbs: 9, industry: 8, "leisure-coast": 10 },
  ],
  ["crop-field", cropField, { countryside: 100 }],
];

/**
 * Finds a use for a lot without a building. `room` is the biggest rectangle that fits on it, `more`
 * what the theme of the district adds.
 */
export function fillLot(y: Yard, zone: number, room: Walls | null, more: Theme["uses"] = {}) {
  const name = ZONES[zone] as (typeof ZONES)[number];
  const small = !room || room.width < 16 || room.depth < 16;
  if (small && name !== "countryside") return scrap(y, zone);
  const weights = USES.map(([use, , zones]) => (zones[name] ?? 0) + (more[use] ?? 0));
  let roll = y.rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < USES.length; i++) {
    roll -= weights[i] as number;
    if (roll < 0) return (USES[i] as (typeof USES)[number])[1](y, room);
  }
}

/** A corner too small for anything: some green in a neat zone, some rubbish in another. */
function scrap(y: Yard, zone: number) {
  const neat = [0, 2, 4, 6].includes(zone);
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
    y.ground([r.u + s * w - 0.3, r.u + s * w + 0.3, v - d, v + d], PATH.paved);
  }
  y.ground([r.u - w, r.u + w, v - 0.3, v + 0.3], PATH.paved);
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
  // It brings new petrol, more often than anybody can be thirsty.
  if (y.rng.next() < 0.7) y.drop("petroltruck", 4.6, areaOf(r));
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
  if (rng.next() < 0.25) y.fence(PATH.picket, 0.14, "gate", (e.u0 + e.u1) / 2, 4, "shared");
  for (let i = rng.int(7); i > 0; i--) y.drop("bales", 1.6, y.whole);
  if (rng.next() < 0.3) y.drop("tractor", 2.6, y.whole);
}
