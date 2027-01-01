/** The three harbours and the small pier, metre by metre. `s` runs along the coast, `d` out to sea. */
import type { Point } from "../extras";
import type { ZoneName } from "../settings";
import { PATH } from "../types";
import { BESIDE, type Builder, HALF, type Mix, type Moored, SIZES } from "./builder";
import type { Room } from "./coastline";
import type { QuayKind } from "./kinds";

export interface Plan extends Room {
  kind: QuayKind;
  /** How well a spot suits it, from the zone behind it. */
  fits: Partial<Record<ZoneName, number>>;
  /** Metres from where a safehouse has its jetty at which it lies best. */
  from: number;
  draw: (h: Builder) => void;
}

/** Every kind of boat at a quay of its own, round one basin. */
function boatHarbour(h: Builder) {
  const yard = 34;
  h.ground(-78, 76, yard);
  h.way(22, 4.2, 26);
  // The west quay of the fishing boats, and the east quay with the ferry behind it.
  h.deck(-78, -53, yard - 1, 108, PATH.quay);
  h.deck(50, 76, yard - 1, 86, PATH.quay);
  h.floor(63, 75, 2, 84, PATH.lot);
  h.floor(26.2, 63, 14, 26, PATH.lot);
  h.put("icehouse", -68, 54, 0, 1);
  h.put("netshed", -68.5, 80, 0, 1);
  for (const d of [94, 101]) h.put("nets", -66, d, 1, 0);
  for (const d of [44, 61.4, 78.8, 96.2]) {
    h.boat("reel-deal", -49.8, d, 0, 1);
    // Another one against it, but not everywhere.
    if (d !== 78.8) h.boat("reel-deal", -44.2, d, 0, -1);
  }
  for (const [d, name] of [
    [42, "crate"],
    [45, "pallet"],
    [66, "barrel"],
    [70, "crate"],
    [90, "spool"],
    [104, "crate"],
  ] as const) {
    h.put(name, -56.4, d, 1, 0);
  }
  h.every("bollard", [-54, 40], [-54, 104], 8, 1, 0);

  // The yard: boats on stands, the blue lift over its own slot, and a crane.
  for (const s of [-46, -36, -26]) h.put("boatstand", s, 11, 0, 1);
  h.put("netshed", -60, 12, 0, 1);
  h.put("boatlift", -14, 27, 0, 1);
  h.put("boatstand", -14, 26, 0, 1);
  h.put("davit", -30, 31.5, 0, 1);
  h.boat("aquaholic", -30, 39.4, 0, 1);

  // The pontoon in the middle: cabin boats outside, small ones inside. A walkway only just reaches the pontoon it leads to:
  // under it there would be a gap between the pieces that both of them break in, see `traffic/planks.ts`.
  h.deck(-1.3, 1.3, yard - 0.5, 76.2, PATH.planks);
  h.deck(-25, 27, 76, 78.6, PATH.planks);
  const outside = { aquaholic: 4, "knot-guilty": 3, splashback: 3, "liquid-asset": 2, "sea-ya": 1 };
  h.across(outside, 78.6, 1, [-24.6, 26.6], 0.95);
  const inside = { bobber: 5, splashback: 3, aquaholic: 2, "jet-lag": 2, "shallow-grave": 1 };
  h.across(inside, 76, -1, [-24.6, -2]);
  h.across(inside, 76, -1, [2, 26.6]);
  h.put("lamp", 0, 77.6);

  // Houseboats on the inside of the east quay, then two tugs and the police, close to the way in.
  for (const [k, d] of [38, 44.6].entries()) {
    h.put("houseboat", 38.6 - k * 0.2, d, 1, 0);
    h.deck(48.6, 50.6, d - 0.8, d + 0.8, PATH.planks);
  }
  h.boat("pushover", 47, 58, 0, 1);
  h.boat("pushover", 47, 73.4, 0, 1);
  h.boat("patrol-boat", 55, 88, 1, 0);
  h.put("clubdeck", 57, 66, -1, 0);
  h.put("pump", 52.4, 82, 0, 1);
  h.every("bollard", [51, 40], [51, 84], 8, -1, 0);

  // The ferry outside, and the cars that wait for it.
  h.boat("ferrywell", 81.8, 58, 0, 1);
  h.every("lamp", [62, 10], [62, 80], 23, 1, 0);
  for (let k = 0; k < 6; k++) {
    for (const s of [66.6, 70.4]) if (h.rng.next() < 0.75) h.put("car", s, 42 + k * 6.6, 0, 1);
  }
  for (let s = 34; s < 60; s += 2.9) if (h.rng.next() < 0.6) h.put("car", s, 17.4, 0, 1);

  // Something to eat, light, and what lies about.
  h.put("kiosk", 11, 26, 0, -1);
  for (const [s, d] of [
    [7, 20],
    [11, 19],
    [15, 20.5],
  ] as const) {
    h.put("table", s, d);
    if (h.rng.next() < 0.7) h.put("parasol", s, d);
  }
  h.put("stall", -50, 30, 0, -1);
  h.put("stall", -55, 30, 0, -1);
  h.put("mast", -40, 22);
  h.put("mast", 34, 28);
  h.put("mast", -76, 70);
  h.every("bollard", [-46, 33.2], [-22, 33.2], 8);
  h.every("bollard", [6, 33.2], [46, 33.2], 8);

  // Two walls of stone with the way in between them, thirty metres wide. The sailing boats lie behind the long one.
  h.wall([
    [-66, 106],
    [-64, 116],
    [-52, 121],
    [16, 122],
  ]);
  h.wall([
    [73, 84],
    [73, 104],
    [66, 116],
    [50, 122],
  ]);
  h.boat("knot-guilty", -43.4, 115.1, 1, 0);
  h.boat("liquid-asset", -28, 114.5, 1, 0);
  h.boat("aquaholic", -13.4, 115.8, 1, 0);
  h.boat("knot-guilty", -2.4, 115.6, 1, 0);
  // Too big for any basin: it lies outside, along the back of the west quay (feedback 301).
  h.boat("tax-haven", -84.4, 70, 0, 1);
  // Not at the edge itself: whoever wants to get on it has to stand there.
  h.every("bollard", [-75.4, 44], [-75.4, 100], 8, -1, 0);
}

/** Tents, cranes, a pontoon where they start, and buoys for a lap in front of it. */
function raceCorner(h: Builder) {
  const front = 34;
  h.ground(-86, 66, front);
  h.way(58, 4.2, 28);
  h.floor(-34, 54, 13, 28, PATH.lot);
  // The dry pit: a row of tents, with what they work on before them.
  for (let k = 0; k < 7; k++) {
    const s = -30 + k * 11.6;
    h.put("pittent", s, 7.4, 0, 1);
    if (k % 3 !== 2) h.put("racetrailer", s, 17.6, 0, 1);
  }
  for (const s of [-24.4, -1.2, 22]) h.put("tyres", s, 13);
  for (const s of [-13, 10.4, 33.6]) h.put("barrel", s, 12.6);
  // The hot pit, with the cranes that put them in the water.
  h.put("davit", -20, 31.6, 0, 1);
  h.put("davit", 16, 31.6, 0, 1);
  h.boat("tunnel-vision", -20, 37.2, 0, 1);
  h.put("fueltruck", 3, 25, 1, 0);

  // Ten in a row with their stern against the pontoon, as real ones start.
  h.deck(-1.3, 1.3, front - 0.5, 61.2, PATH.planks);
  h.deck(-17, 17, 61, 63.6, PATH.planks);
  for (let k = 0; k < 10; k++) h.boat("tunnel-vision", -14.4 + k * 3.2, 67, 0, 1);
  for (const s of [-16.4, 16.4]) h.put("startlights", s, 62.3, 0, 1);

  // The wet pit: go-fasts on one side, and everything with a pump on the other.
  h.deck(36.7, 39.3, front - 0.5, 78, PATH.planks);
  h.side({ "sea-ya": 4, "liquid-asset": 1, splashback: 1 }, 38, 1, [39.5, 77.6], 1);
  h.side({ "jet-lag": 5, "shallow-grave": 5, bobber: 1 }, 38, -1, [37, 77.6], 1);
  h.put("lamp", 38, 77);

  // Who wants to see it.
  h.deck(-86, -40, front - 1, 44, PATH.quay);
  h.put("racestand", -63, 33, 0, 1);
  h.put("clubdeck", -62, 9, 0, 1);
  h.put("kiosk", -42, 22, 1, 0);
  h.put("scoreboard", -36.4, 31, 0, -1);
  for (const [s, d] of [
    [-45, 16],
    [-49, 18],
  ] as const) {
    h.put("table", s, d);
    h.put("parasol", s, d);
  }
  for (const s of [-78, -30, 12, 50]) h.put("mast", s, 29.4);
  h.every("bollard", [-34, 33.2], [30, 33.2], 8);
  for (let s = 20; s < 52; s += 2.9) if (h.rng.next() < 0.45) h.put("car", s, 25.4, 0, 1);

  for (const [s, d] of LAP) {
    h.lap.push(h.at(s, d));
    h.put("buoy", s, d);
  }
}
/** The buoys of a lap of about 1.2 kilometres. Everything stays on the right hand: up along the shore, and back further out. */
const LAP: readonly Point[] = [
  [130, 108],
  [250, 112],
  [285, 190],
  [240, 262],
  [0, 250],
  [-240, 262],
  [-285, 190],
  [-250, 112],
];

/** Three long arms with boats of all sizes, from small near the shore road to big at the quay where the biggest one lies. */
function yachtMarina(h: Builder) {
  const front = 26;
  h.ground(-76, 76, front);
  h.way(0, 4.2, 9);
  h.floor(-30, 30, 9, 16, PATH.lot);
  h.put("drystack", -52, 11, 0, 1);
  h.put("clubdeck", 46, 11, 0, 1);
  for (let s = -28; s < 29; s += 2.9) if (h.rng.next() < 0.6) h.put("car", s, 12.4, 0, 1);
  for (const [s, d] of [
    [62, 6],
    [69, 14],
    [63, 20],
    [30, 21],
    [-26, 21],
  ] as const) {
    h.put("palm", s, d);
  }
  h.deck(-66, 66, front - 0.5, front + 4, PATH.planks);
  h.every("lamp", [-60, front + 1], [60, front + 1], 20, 1, 0);
  h.every("bench", [-50, front + 1], [50, front + 1], 20, 1, 0);

  // Left and right of each. The biggest ones only where there is room to turn.
  const small: Mix = { splashback: 5, bobber: 4, "jet-lag": 2 };
  const middle: Mix = { aquaholic: 5, splashback: 4, bobber: 2 };
  const big: Mix = { "knot-guilty": 4, aquaholic: 3, splashback: 2, "sea-ya": 2 };
  const arms: [s: number, left: Mix, right: Mix][] = [
    [-46, middle, small],
    [-13, middle, big],
    [26, middle, big],
  ];
  for (const [s, left, right] of arms) {
    h.deck(s - HALF, s + HALF, front + 3.8, 97.2, PATH.planks);
    h.deck(s - 6, s + 6, 97, 99.6, PATH.planks);
    h.side(left, s, -1, [front + 6, 95.6], 0.9);
    h.side(right, s, 1, [front + 6, 95.6], 0.9);
    h.put("lamp", s, 98.6);
    h.put("lamp", s, 62);
  }
  // Across the ends lie those that are too long for a place beside the others.
  h.boat("liquid-asset", -13, 102.6, 1, 0);
  h.boat("liquid-asset", 26, 102.6, 1, 0);
  // A quay of stone, for one that is as long as a street (feedback 301).
  h.deck(64, 75, front - 1, 100, PATH.quay);
  h.boat("tax-haven", 57.7, 64, 0, 1);
  h.every("bollard", [66.6, 34], [66.6, 90], 8, -1, 0);
  h.every("lamp", [73.6, 32], [73.6, 92], 20, -1, 0);
  h.every("palm", [70, 40], [70, 80], 20);
  h.put("pump", 66, 97);
  h.put("kiosk", 70.6, 95, -1, 0);

  h.wall([
    [-72, 24],
    [-75, 86],
    [-66, 108],
    [-44, 119],
    [38, 121],
  ]);
  h.wall([
    [71, 98],
    [71, 110],
  ]);
}

/** Metres that a small pier is long, at least and at most. */
const PIER = [22, 30] as const;
/** A wooden pier with three or four boats, all of another size (feedback 309). A path leads there from the road. */
export function smallPier(h: Builder) {
  const { water, road } = h.behind(0);
  const long = h.rng.range(...PIER);
  h.trodden(-road - 1, -water + 0.5);
  h.deck(-1.1, 1.1, -water - 2.5, long, PATH.planks);
  h.put("lamp", 0.7, long - 0.7);
  if (h.rng.next() < 0.6) h.put(h.rng.next() < 0.5 ? "crate" : "barrel", -0.6, long - 1);
  const pick = (...names: Moored[]) => names[h.rng.int(names.length)] as Moored;
  const all: Moored[] = [
    pick("aquaholic", "knot-guilty", "sea-ya"),
    pick("bobber", "jet-lag", "shallow-grave"),
    "splashback",
    pick("bobber", "aquaholic"),
  ];
  const first = h.rng.next() < 0.5 ? 1 : -1;
  const from = [long - 0.5, long - 0.5];
  for (const [n, name] of all.slice(0, h.rng.next() < 0.6 ? 4 : 3).entries()) {
    const own = n % 2;
    const side = own === 0 ? first : -first;
    const [size, wide] = SIZES[name];
    const d = (from[own] as number) - wide / 2;
    h.boat(name, side * (1.1 + 0.6 + size / 2), d, side, 0);
    from[own] = d - wide / 2 - BESIDE;
  }
}

export const PLANS: readonly Plan[] = [
  {
    ...{ kind: "boats", left: 96, right: 92, deep: 134, from: 260, draw: boatHarbour },
    fits: { industry: 1, waterfront: 1, "poor-side": 0.9, downtown: 0.6, suburbs: 0.4 },
  },
  {
    ...{ kind: "race", left: 94, right: 76, deep: 96, from: 420, draw: raceCorner },
    fits: { "leisure-coast": 1, waterfront: 0.8, suburbs: 0.6, "poor-side": 0.5, parks: 0.5 },
  },
  {
    ...{ kind: "yachts", left: 84, right: 84, deep: 132, from: 420, draw: yachtMarina },
    fits: { "rich-side": 1, "leisure-coast": 0.8, downtown: 0.7, waterfront: 0.6, suburbs: 0.5 },
  },
];
