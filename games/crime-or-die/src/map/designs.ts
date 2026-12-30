/**
 * The building designs: which boxes a building is made of, and in which zones it stands. What they
 * look like (colours, windows, roofs) is in `draw/art.ts` under the same name. The game can use the
 * boxes as walls.
 */
import { MANSIONS } from "./mansiondesigns";
import type { Rng } from "./num";
import { ZONES, type ZoneName } from "./settings";
import { THEMES } from "./themes";

/** One box. Places are parts of the building's own width and depth, seen from the street. */
export interface Part {
  /** Left, right, front, back: 0 to 1 over the footprint. */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** From and to, as a part of the height. */
  z0: number;
  z1: number;
  /** Starts this many metres up: a canopy, or a sign on a wall. */
  low?: number;
  /** Extra metres on top of `z1`. */
  up?: number;
  /** At most this many metres high. */
  cap?: number;
  /** Metres the ridge of a pitched roof stands above the walls. It runs along the street. */
  ridge?: number;
  /** The ridge runs away from the street instead. */
  turned?: boolean;
  /** 0 the design's own wall, 1 plain concrete, 2 dark metal, 4 glass. */
  skin?: number;
  /** Shop windows along the street on the ground floor. */
  shop?: boolean;
  /** Only when the building is at least this many metres high. */
  from?: number;
}

export interface Design {
  name: string;
  /** How often it stands in a zone, compared with the other designs there. */
  zones: Partial<Record<ZoneName, number>>;
  /** Needs a footprint of at least this width and depth. */
  room?: [number, number];
  /** Looks silly on a footprint wider than this. */
  widest?: number;
  /** Never higher than this many floors. */
  most?: number;
  /** Compared with the height the zone gives it. */
  tall?: number;
  /** The flat piece of roof where a terrace fits: on top of part number `part`. */
  deck?: Pick<Part, "x0" | "x1" | "y0" | "y1"> & { part: number };
  /** The front of the footprint is a car park for the shops behind it. 0 to 1 of the depth. */
  park?: number;
  parts: Part[];
}

const deck = (x0: number, x1: number, y0: number, y1: number, part = 0): Design["deck"] => ({
  x0,
  x1,
  y0,
  y1,
  part,
});

const box = (x0: number, x1: number, y0: number, y1: number, more: Partial<Part> = {}): Part => ({
  x0,
  x1,
  y0,
  y1,
  z0: 0,
  z1: 1,
  ...more,
});
/** Something small on the roof, `up` metres high. */
const roof = (x0: number, x1: number, y0: number, y1: number, up: number, skin = 1): Part =>
  box(x0, x1, y0, y1, { z0: 1, up, skin });

export const DESIGNS: Design[] = [
  // Downtown
  {
    name: "tower",
    zones: { downtown: 26 },
    deck: deck(0.02, 0.98, 0, 0.12),
    parts: [
      box(0, 1, 0, 1, { cap: 14, shop: true }),
      box(0.13, 0.87, 0.12, 0.88, { from: 20 }),
      { ...roof(0.36, 0.64, 0.36, 0.64, 5), from: 30 },
    ],
  },
  {
    name: "slab-tower",
    zones: { downtown: 18, "leisure-coast": 6 },
    deck: deck(0.02, 0.98, 0, 0.29),
    room: [30, 24],
    parts: [
      box(0, 1, 0, 1, { cap: 9, shop: true }),
      box(0.04, 0.96, 0.3, 0.72, { from: 14 }),
      { ...roof(0.16, 0.34, 0.4, 0.62, 4), from: 20 },
      { ...roof(0.68, 0.78, 0.42, 0.58, 6, 2), from: 20 },
    ],
  },
  {
    name: "twin-towers",
    zones: { downtown: 13 },
    deck: deck(0.02, 0.98, 0, 0.14),
    room: [42, 26],
    parts: [
      box(0, 1, 0, 1, { cap: 14, shop: true }),
      box(0.05, 0.43, 0.14, 0.86, { from: 22 }),
      box(0.57, 0.95, 0.14, 0.86, { z1: 0.8, from: 22 }),
      { ...roof(0.18, 0.3, 0.42, 0.58, 5), from: 30 },
    ],
  },
  {
    name: "stepped-tower",
    zones: { downtown: 17 },
    deck: deck(0.02, 0.98, 0, 0.12),
    parts: [
      box(0, 1, 0, 1, { z1: 0.42, shop: true }),
      box(0.12, 0.88, 0.12, 0.88, { z1: 0.72 }),
      box(0.25, 0.75, 0.25, 0.75),
      { ...roof(0.42, 0.58, 0.42, 0.58, 12, 2), from: 40 },
    ],
  },
  {
    name: "office-court",
    zones: { downtown: 11, "rich-side": 5 },
    room: [36, 28],
    most: 14,
    parts: [
      box(0, 0.32, 0, 1, { shop: true }),
      box(0.68, 1, 0, 1, { shop: true }),
      box(0.32, 0.68, 0.5, 1),
      roof(0.42, 0.58, 0.66, 0.84, 3),
    ],
  },
  {
    name: "parking-garage",
    zones: { downtown: 9, "poor-side": 2, "leisure-coast": 5 },
    room: [34, 26],
    most: 6,
    parts: [box(0, 1, 0, 1), roof(0.02, 0.14, 0.03, 0.2, 3), roof(0.86, 0.98, 0.8, 0.97, 3)],
  },
  {
    // The highest building of an island. It never comes up by chance.
    name: "landmark-tower",
    zones: {},
    parts: [
      box(0, 1, 0, 1, { cap: 18, shop: true }),
      box(0.12, 0.88, 0.12, 0.88, { z1: 0.62 }),
      box(0.22, 0.78, 0.22, 0.78, { z1: 0.86 }),
      box(0.33, 0.67, 0.33, 0.67),
      roof(0.47, 0.53, 0.47, 0.53, 40, 2),
    ],
  },
  // Old waterfront
  {
    name: "warehouse",
    zones: { waterfront: 26, industry: 8 },
    parts: [box(0, 1, 0, 1, { ridge: 5, shop: true })],
  },
  {
    name: "warehouse-row",
    zones: { waterfront: 26 },
    room: [30, 18],
    most: 5,
    parts: [
      box(0, 1, 0, 1, { cap: 5, shop: true }),
      box(0.01, 0.33, 0.03, 1, { ridge: 5, turned: true }),
      box(0.34, 0.66, 0.03, 1, { ridge: 5, turned: true }),
      box(0.67, 0.99, 0.03, 1, { ridge: 5, turned: true }),
    ],
  },
  {
    name: "market-hall",
    zones: { waterfront: 12, "poor-side": 3 },
    room: [32, 24],
    most: 2,
    parts: [
      box(0, 1, 0, 1, { cap: 5, shop: true }),
      box(0.06, 0.94, 0.1, 0.9, { cap: 8, ridge: 6, skin: 4 }),
    ],
  },
  {
    name: "loft",
    zones: { waterfront: 28, "poor-side": 6, downtown: 6 },
    deck: deck(0.3, 0.98, 0.54, 0.98),
    parts: [
      box(0, 1, 0, 1, { shop: true }),
      roof(0.14, 0.26, 0.58, 0.78, 5, 2),
      roof(0.6, 0.76, 0.3, 0.5, 3),
    ],
  },
  // Rich side
  {
    name: "terrace-flats",
    zones: { "rich-side": 24, "leisure-coast": 10 },
    deck: deck(0.02, 0.98, 0, 0.2),
    parts: [box(0, 1, 0, 1), roof(0.16, 0.84, 0.2, 0.8, 3.5, 0)],
  },
  {
    name: "corner-flats",
    zones: { "rich-side": 20, "leisure-coast": 8 },
    deck: deck(0.02, 0.44, 0.52, 0.98, 1),
    room: [22, 20],
    parts: [box(0, 1, 0, 0.5), box(0, 0.46, 0.5, 1, { z1: 0.8 }), roof(0.62, 0.78, 0.16, 0.36, 3)],
  },
  {
    name: "villa",
    zones: { "rich-side": 20, countryside: 12 },
    most: 2,
    parts: [
      box(0, 0.6, 0.12, 1, { ridge: 3.4 }),
      box(0.6, 1, 0, 0.62, { ridge: 2.8, turned: true }),
      box(0.2, 0.4, 0, 0.14, { cap: 4 }),
    ],
  },
  {
    name: "courtyard-block",
    zones: { "rich-side": 18, "poor-side": 8 },
    room: [32, 28],
    most: 7,
    parts: [
      box(0, 1, 0, 0.3),
      box(0, 1, 0.72, 1),
      box(0, 0.24, 0.3, 0.72),
      box(0.76, 1, 0.3, 0.72),
    ],
  },
  // Poor side
  {
    name: "brick-block",
    zones: { "poor-side": 24, waterfront: 6 },
    deck: deck(0.34, 0.98, 0.06, 0.94),
    parts: [box(0, 1, 0, 1, { shop: true }), roof(0.12, 0.24, 0.6, 0.76, 4, 2)],
  },
  {
    name: "terrace",
    zones: { "poor-side": 24, waterfront: 8 },
    room: [24, 10],
    most: 5,
    parts: [
      box(0, 0.26, 0.02, 1, { z1: 0.86, shop: true }),
      box(0.26, 0.5, 0, 0.94, { shop: true }),
      box(0.5, 0.76, 0.02, 1, { z1: 0.78, shop: true }),
      box(0.76, 1, 0, 0.96, { z1: 0.94, shop: true }),
      roof(0.34, 0.4, 0.4, 0.5, 1.6, 2),
    ],
  },
  {
    name: "slab-flats",
    zones: { "poor-side": 17, suburbs: 1.5 },
    deck: deck(0.24, 0.76, 0.14, 0.7),
    room: [28, 14],
    tall: 1.8,
    parts: [box(0, 1, 0.12, 0.72), roof(0.1, 0.2, 0.3, 0.55, 3), roof(0.8, 0.9, 0.3, 0.55, 3)],
  },
  {
    name: "tenement",
    zones: { "poor-side": 19 },
    room: [24, 20],
    parts: [
      box(0, 1, 0, 0.46, { shop: true }),
      box(0, 0.32, 0.46, 1),
      box(0.68, 1, 0.46, 1, { z1: 0.85 }),
      roof(0.44, 0.56, 0.14, 0.3, 3),
    ],
  },
  {
    name: "church",
    zones: { "poor-side": 0.8, suburbs: 0.15, waterfront: 1, "rich-side": 0.6 },
    room: [14, 18],
    most: 3,
    parts: [
      box(0.24, 0.76, 0.16, 1, { cap: 9, ridge: 7, turned: true }),
      box(0.36, 0.64, 0, 0.17, { cap: 8, up: 11, ridge: 6 }),
    ],
  },
  // Suburbs
  {
    name: "house-garage",
    zones: { suburbs: 30, countryside: 10 },
    parts: [box(0, 0.68, 0, 1, { ridge: 3.6 }), box(0.68, 1, 0.16, 0.78, { cap: 3.2, ridge: 1.6 })],
  },
  {
    name: "corner-house",
    zones: { suburbs: 26, "rich-side": 4 },
    parts: [
      box(0, 1, 0.42, 1, { ridge: 3.2 }),
      box(0, 0.42, 0, 0.44, { ridge: 3, turned: true }),
      box(0.72, 1, 0.1, 0.44, { cap: 3 }),
    ],
  },
  {
    name: "bungalow",
    zones: { suburbs: 24, "leisure-coast": 3 },
    most: 1,
    parts: [box(0, 0.74, 0.08, 0.92, { ridge: 2.4 }), box(0.74, 1, 0.3, 0.92, { cap: 2.8 })],
  },
  {
    name: "twin-house",
    zones: { suburbs: 20, "poor-side": 4 },
    parts: [
      box(0.1, 0.5, 0, 1, { ridge: 3.4, turned: true }),
      box(0.5, 0.9, 0, 1, { ridge: 3.4, turned: true }),
      box(0, 0.1, 0.3, 0.8, { cap: 2.6 }),
      box(0.9, 1, 0.3, 0.8, { cap: 2.6 }),
    ],
  },
  // Industry
  {
    name: "factory",
    zones: { industry: 24 },
    parts: [
      box(0, 0.78, 0, 1, { ridge: 3 }),
      box(0.82, 1, 0.05, 0.4, { z1: 0.7, skin: 1 }),
      box(0.86, 0.93, 0.6, 0.68, { up: 18, skin: 2 }),
    ],
  },
  {
    name: "saw-tooth-hall",
    zones: { industry: 24 },
    room: [40, 24],
    most: 1,
    parts: [
      box(0, 0.2, 0, 1, { ridge: 4, turned: true }),
      box(0.2, 0.4, 0, 1, { ridge: 4, turned: true }),
      box(0.4, 0.6, 0, 1, { ridge: 4, turned: true }),
      box(0.6, 0.8, 0, 1, { ridge: 4, turned: true }),
      box(0.8, 1, 0, 1, { ridge: 4, turned: true }),
    ],
  },
  {
    name: "distribution-hall",
    zones: { industry: 15 },
    room: [40, 30],
    most: 1,
    parts: [
      box(0, 1, 0.08, 1, { up: 2 }),
      box(0.04, 0.24, 0, 0.09, { cap: 7 }),
      box(0.42, 0.5, 0, 0.09, { cap: 4, skin: 1 }),
      box(0.58, 0.66, 0, 0.09, { cap: 4, skin: 1 }),
      box(0.74, 0.82, 0, 0.09, { cap: 4, skin: 1 }),
    ],
  },
  {
    name: "power-works",
    zones: { industry: 14 },
    room: [36, 30],
    parts: [
      box(0, 0.55, 0, 0.7, { up: 4 }),
      box(0.55, 1, 0.1, 0.5, { z1: 0.6, ridge: 3 }),
      box(0.62, 0.7, 0.66, 0.76, { up: 30, skin: 1 }),
      box(0.8, 0.88, 0.66, 0.76, { up: 30, skin: 1 }),
      box(0.1, 0.45, 0.74, 1, { cap: 6, skin: 2 }),
    ],
  },
  // Leisure coast
  {
    name: "hotel",
    zones: { "leisure-coast": 22, downtown: 18, waterfront: 20, "rich-side": 10, "poor-side": 9 },
    room: [31, 20],
    deck: deck(0.04, 0.96, 0.46, 0.96),
    parts: [box(0, 1, 0, 1, { shop: true }), roof(0.4, 0.6, 0.1, 0.4, 4)],
  },
  {
    name: "hotel-court",
    zones: { "leisure-coast": 20, "rich-side": 5, waterfront: 3 },
    room: [30, 22],
    deck: deck(0.27, 0.73, 0.63, 0.99, 2),
    parts: [
      box(0, 0.26, 0, 1),
      box(0.74, 1, 0, 1),
      box(0.26, 0.74, 0.62, 1),
      box(0.26, 0.74, 0.5, 0.62, { cap: 4 }),
    ],
  },
  {
    name: "arcade",
    zones: { "leisure-coast": 20 },
    most: 2,
    deck: deck(0.04, 0.96, 0.16, 0.96),
    parts: [
      box(0, 1, 0, 1, { cap: 7, shop: true }),
      box(0.3, 0.7, 0, 0.1, { cap: 7, up: 4, skin: 2 }),
    ],
  },
  {
    name: "motel",
    zones: { "leisure-coast": 13, suburbs: 2.4, industry: 6, "poor-side": 5, countryside: 5 },
    room: [30, 22],
    most: 2,
    parts: [box(0, 1, 0.68, 1), box(0, 0.24, 0, 0.68), box(0.8, 1, 0, 0.24, { cap: 4 })],
  },
  // Shops
  {
    name: "department-store",
    zones: { downtown: 8, "rich-side": 3 },
    room: [34, 28],
    most: 6,
    deck: deck(0.04, 0.96, 0.04, 0.36),
    parts: [box(0, 1, 0, 1, { shop: true }), roof(0.38, 0.62, 0.44, 0.66, 3.5)],
  },
  {
    name: "cinema",
    zones: { downtown: 5, "poor-side": 2, "leisure-coast": 5 },
    room: [24, 26],
    most: 3,
    parts: [
      box(0, 1, 0, 1, { cap: 13, shop: true }),
      box(0.3, 0.7, 0, 0.1, { cap: 13, up: 7, skin: 2 }),
    ],
  },
  {
    name: "boutiques",
    zones: { "rich-side": 15, waterfront: 7, downtown: 4 },
    room: [24, 12],
    most: 4,
    deck: deck(0.34, 0.66, 0.1, 0.96, 1),
    parts: [
      box(0, 0.33, 0, 1, { z1: 0.82, shop: true }),
      box(0.33, 0.67, 0, 1, { shop: true }),
      box(0.67, 1, 0, 0.94, { z1: 0.7, shop: true }),
    ],
  },
  {
    name: "strip-mall",
    zones: { suburbs: 5, "poor-side": 5, industry: 3, "leisure-coast": 4 },
    most: 1,
    park: 0.56,
    parts: [
      box(0, 1, 0, 1, { cap: 5, shop: true }),
      box(0.36, 0.64, 0, 0.3, { cap: 5, up: 2.4, skin: 1 }),
    ],
  },
  {
    name: "supermarket",
    zones: { suburbs: 4, "poor-side": 4, industry: 4 },
    most: 1,
    park: 0.46,
    parts: [
      box(0, 1, 0, 1, { cap: 7.5, shop: true }),
      box(0.4, 0.6, 0, 0.12, { cap: 7.5, up: 2, skin: 2 }),
    ],
  },
  {
    name: "diner",
    zones: { suburbs: 4, "poor-side": 2, industry: 5, "leisure-coast": 6 },
    most: 1,
    park: 0.6,
    parts: [
      box(0.12, 0.88, 0, 1, { cap: 4.2, shop: true }),
      box(0.4, 0.6, 0.1, 0.5, { cap: 4.2, up: 4, skin: 2 }),
    ],
  },
  // Countryside
  {
    name: "barn",
    zones: { countryside: 30 },
    parts: [box(0, 0.62, 0, 1, { ridge: 5 }), box(0.7, 1, 0.1, 0.6, { z1: 0.8, ridge: 3 })],
  },
  {
    name: "farmhouse",
    zones: { countryside: 28 },
    parts: [
      box(0, 0.44, 0, 0.6, { ridge: 3.4 }),
      box(0.56, 1, 0.2, 1, { ridge: 5, turned: true }),
      box(0.1, 0.36, 0.76, 1, { cap: 3, ridge: 1.6 }),
    ],
  },
  {
    name: "greenhouses",
    zones: { countryside: 20 },
    room: [20, 12],
    most: 1,
    parts: [
      box(0, 0.3, 0, 1, { cap: 3, ridge: 2, turned: true, skin: 4 }),
      box(0.35, 0.65, 0, 1, { cap: 3, ridge: 2, turned: true, skin: 4 }),
      box(0.7, 1, 0, 1, { cap: 3, ridge: 2, turned: true, skin: 4 }),
    ],
  },
];

// The places a player looks for. All of them have a flat roof, for the sign on it.
DESIGNS.push(
  {
    name: "bank",
    zones: {},
    parts: [
      box(0.04, 0.96, 0.1, 1),
      box(0, 1, 0, 0.12, { z1: 0.86, skin: 1 }),
      box(0, 1, 0.94, 1, { up: 0.8, skin: 1 }),
    ],
  },
  {
    name: "safehouse",
    zones: {},
    parts: [
      box(0, 1, 0.08, 1),
      box(0.1, 0.34, 0, 0.1, { cap: 3.4 }),
      box(0.62, 0.9, 0, 0.1, { cap: 3, skin: 2 }),
    ],
  },
  {
    name: "hospital",
    zones: {},
    parts: [
      box(0, 1, 0.12, 1),
      box(0.3, 0.7, 0, 0.14, { cap: 5, skin: 4 }),
      box(0, 0.12, 0.16, 0.5, { up: 3.4 }),
      box(0.88, 1, 0.16, 0.5, { up: 3.4 }),
    ],
  },
  {
    name: "police-station",
    zones: {},
    parts: [
      box(0, 1, 0.1, 1),
      box(0.36, 0.64, 0, 0.12, { cap: 5 }),
      box(0.03, 0.1, 0.84, 0.94, { up: 13, skin: 2 }),
    ],
  },
  {
    name: "chop-shop",
    zones: {},
    parts: [
      box(0, 1, 0.06, 1),
      box(0.08, 0.44, 0, 0.08, { cap: 4.6, skin: 2 }),
      box(0.56, 0.92, 0, 0.08, { cap: 4.6, skin: 2 }),
    ],
  },
  {
    name: "respray",
    zones: {},
    parts: [
      box(0, 1, 0.2, 1),
      box(0, 1, 0, 0.22, { cap: 4.6, skin: 2 }),
      box(0.03, 0.12, 0.84, 0.94, { up: 5, skin: 2 }),
    ],
  },
  {
    name: "store",
    zones: {},
    parts: [box(0, 1, 0.04, 1, { shop: true }), box(0.2, 0.8, 0, 0.06, { cap: 5, up: 2, skin: 2 })],
  },
);

// The airport and the landmarks put these up themselves, so they are in no zone.
DESIGNS.push(
  {
    name: "mall",
    zones: {},
    parts: [
      box(0, 1, 0, 1, { shop: true }),
      box(0.02, 0.2, 0.06, 0.94, { up: 4 }),
      box(0.8, 0.98, 0.06, 0.94, { up: 4 }),
      box(0.2, 0.8, 0.42, 0.58, { up: 2, ridge: 3, skin: 4 }),
      box(0.4, 0.6, 0.24, 0.76, { up: 6, ridge: 5, turned: true, skin: 4 }),
      box(0.44, 0.56, -0.02, 0.06, { up: 5, skin: 2 }),
    ],
  },
  // Malls you can walk through: see `malls.ts`. The glass runs over the hall in the middle.
  {
    name: "mall-grand",
    zones: {},
    parts: [
      box(0, 1, 0, 1),
      box(0.03, 0.97, 0.42, 0.58, { up: 2, ridge: 3, skin: 4 }),
      box(0.41, 0.59, 0.2, 0.8, { up: 5, ridge: 5, turned: true, skin: 4 }),
      roof(0.03, 0.2, 0.06, 0.3, 3),
      roof(0.8, 0.97, 0.7, 0.94, 3),
      roof(0.72, 0.8, 0.1, 0.24, 4, 2),
    ],
  },
  {
    name: "mall-low",
    zones: {},
    parts: [
      box(0, 1, 0, 1),
      box(0.04, 0.96, 0.43, 0.57, { up: 1, ridge: 2, skin: 4 }),
      box(0.42, 0.58, 0, 0.43, { up: 1.6, ridge: 2, turned: true, skin: 4 }),
      roof(0.08, 0.22, 0.7, 0.9, 1.6, 2),
      roof(0.76, 0.9, 0.1, 0.28, 1.6, 2),
    ],
  },
  {
    name: "mall-flats",
    zones: {},
    parts: [
      box(0, 1, 0, 1, { cap: 15 }),
      box(0.05, 0.38, 0.14, 0.86, { from: 18 }),
      box(0.62, 0.95, 0.14, 0.86, { z1: 0.86, from: 18 }),
      { ...roof(0.14, 0.28, 0.4, 0.6, 3), from: 18 },
    ],
  },
  {
    name: "terminal",
    zones: {},
    parts: [
      box(0, 1, 0.1, 0.9, { z1: 0.62 }),
      box(0, 1, 0, 0.12, { cap: 6, skin: 4 }),
      box(0.02, 0.98, 0.88, 1, { z1: 0.8, skin: 4 }),
      box(0.08, 0.92, 0.22, 0.78, { ridge: 3 }),
      box(0.4, 0.6, 0.02, 0.98, { z1: 1.12, ridge: 4, turned: true, skin: 4 }),
    ],
  },
  {
    name: "concourse",
    zones: {},
    parts: [box(0, 1, 0, 1, { ridge: 2.4 }), box(0.02, 0.98, 0.36, 0.64, { up: 3, skin: 4 })],
  },
  {
    name: "hangar",
    zones: {},
    parts: [
      box(0, 1, 0.05, 1, { ridge: 7, turned: true }),
      box(0.08, 0.92, 0, 0.06, { z1: 0.86, skin: 2 }),
    ],
  },
  {
    name: "control-tower",
    zones: {},
    parts: [
      box(0, 1, 0, 1, { cap: 9 }),
      box(0.32, 0.68, 0.32, 0.68, { z1: 0.84 }),
      box(0.2, 0.8, 0.2, 0.8, { z0: 0.84, z1: 0.96, skin: 4 }),
      box(0.26, 0.74, 0.26, 0.74, { z0: 0.96, skin: 2 }),
      roof(0.48, 0.52, 0.48, 0.52, 9, 2),
    ],
  },
);

/** A row of shops in one design: a door and windows on the street. */
const shop = { shop: true };
// A busier city: neon downtown, big stores with a car park, and shops made for one thing. New ones go at
// the end, because a building remembers its design by its number.
DESIGNS.push(
  {
    name: "crown-tower",
    zones: { downtown: 9 },
    parts: [
      box(0, 1, 0, 1, { cap: 10, ...shop }),
      box(0.1, 0.9, 0.12, 0.88, { z1: 0.9, from: 20 }),
      box(0.2, 0.8, 0.22, 0.78, { z0: 0.9, up: 6, skin: 4, from: 20 }),
    ],
  },
  {
    name: "blade-tower",
    zones: { downtown: 8 },
    parts: [
      box(0, 1, 0, 1, { cap: 7, ...shop }),
      box(0.2, 0.8, 0.1, 0.9, { from: 16 }),
      box(0.14, 0.2, 0.02, 0.12, { low: 8, z1: 0.9, skin: 2, from: 16 }),
    ],
  },
  {
    name: "stack-tower",
    zones: { downtown: 8 },
    deck: deck(0.02, 0.98, 0.01, 0.13),
    parts: [
      box(0, 1, 0, 1, { z1: 0.3, ...shop }),
      box(0.06, 0.8, 0.14, 1, { z0: 0.3, z1: 0.62 }),
      box(0.26, 0.98, 0.06, 0.82, { z0: 0.62 }),
      roof(0.5, 0.7, 0.3, 0.5, 4),
    ],
  },
  {
    name: "plaza-tower",
    zones: { downtown: 6 },
    room: [34, 34],
    parts: [
      box(0.3, 0.7, 0.2, 0.42, { cap: 8, skin: 4 }),
      box(0.12, 0.88, 0.4, 1),
      roof(0.3, 0.5, 0.56, 0.8, 5),
    ],
  },
  {
    name: "pencil-row",
    zones: { downtown: 14, "leisure-coast": 3 },
    room: [30, 18],
    most: 12,
    parts: [
      box(0, 0.25, 0, 0.9, { z1: 0.8, ...shop }),
      box(0.25, 0.5, 0.02, 1, shop),
      box(0.5, 0.75, 0, 0.94, { z1: 0.6, ...shop }),
      box(0.75, 1, 0.03, 1, { z1: 0.92, ...shop }),
      roof(0.32, 0.4, 0.5, 0.62, 4, 2),
    ],
  },
  {
    name: "karaoke-tower",
    zones: { downtown: 6, "leisure-coast": 3 },
    most: 14,
    parts: [box(0, 1, 0, 1, shop), box(0.04, 0.12, -0.03, 0.02, { low: 5, z1: 0.95, skin: 2 })],
  },
  {
    name: "screen-corner",
    zones: { downtown: 6 },
    room: [30, 26],
    most: 10,
    parts: [box(0, 1, 0, 1, shop), roof(0.7, 0.86, 0.5, 0.7, 4)],
  },
  {
    name: "theatre",
    zones: { downtown: 6, "leisure-coast": 2 },
    room: [26, 30],
    most: 4,
    parts: [
      box(0, 1, 0, 0.66, shop),
      box(0.08, 0.92, 0.66, 1, { up: 9 }),
      box(0.22, 0.78, -0.1, 0.02, { low: 4.4, cap: 5.4, skin: 2 }),
    ],
  },
  {
    name: "casino",
    zones: { downtown: 4, "leisure-coast": 7 },
    room: [40, 30],
    most: 5,
    parts: [
      box(0, 1, 0.16, 1, shop),
      box(0.3, 0.7, 0, 0.2, { low: 4.8, cap: 6, skin: 2 }),
      box(0.06, 0.14, 0.04, 0.16, { up: 14, skin: 2 }),
      roof(0.3, 0.7, 0.4, 0.8, 5, 4),
    ],
  },
  {
    name: "grand-hotel",
    zones: { downtown: 18, "leisure-coast": 5, "rich-side": 5 },
    room: [34, 28],
    deck: deck(0.38, 0.62, 0.06, 0.48),
    parts: [
      box(0, 1, 0, 1, { cap: 8, ...shop }),
      box(0.02, 0.36, 0.06, 0.96, { from: 14 }),
      box(0.64, 0.98, 0.06, 0.96, { from: 14 }),
      box(0.36, 0.64, 0.5, 0.95, { from: 14 }),
      box(0.38, 0.62, -0.09, 0.02, { low: 4, cap: 4.8, skin: 2 }),
    ],
  },
  {
    name: "shopping-arcade",
    zones: { downtown: 8, "rich-side": 4, waterfront: 4 },
    room: [30, 26],
    most: 4,
    parts: [
      box(0, 0.42, 0, 1, shop),
      box(0.58, 1, 0, 1, shop),
      box(0.42, 0.58, 0, 1, { cap: 9, ridge: 2.5, turned: true, skin: 4 }),
    ],
  },
  {
    name: "shop-row",
    zones: { downtown: 12, "poor-side": 6, "leisure-coast": 4 },
    room: [28, 12],
    most: 2,
    parts: [
      box(0, 0.24, 0, 1, shop),
      box(0.24, 0.5, 0.03, 1, { up: 1.4, ...shop }),
      box(0.5, 0.74, 0, 0.94, shop),
      box(0.74, 1, 0.02, 1, { up: 0.8, ...shop }),
    ],
  },
  {
    name: "night-club",
    zones: { downtown: 6, waterfront: 4, "leisure-coast": 4 },
    most: 3,
    parts: [box(0, 1, 0.08, 1, { up: 2, ...shop }), box(0.36, 0.64, 0, 0.1, { cap: 5, skin: 2 })],
  },
  {
    name: "garage-shops",
    zones: { downtown: 5, "leisure-coast": 2 },
    room: [34, 26],
    most: 6,
    parts: [
      box(0, 1, 0, 1, { cap: 5, ...shop }),
      box(0.01, 0.99, 0.04, 0.99),
      roof(0.86, 0.98, 0.8, 0.97, 3),
    ],
  },
  {
    name: "news-tower",
    zones: { downtown: 4 },
    room: [30, 26],
    parts: [
      box(0, 1, 0, 1, { cap: 16, ...shop }),
      box(-0.01, 1.01, -0.01, 1.01, { low: 10, cap: 12.4, skin: 2 }),
      box(0.18, 0.82, 0.18, 0.82, { from: 24 }),
      roof(0.46, 0.54, 0.46, 0.54, 22, 2),
    ],
  },
  {
    name: "food-hall",
    zones: { downtown: 5, waterfront: 5, "poor-side": 3 },
    room: [28, 22],
    most: 1,
    parts: [
      box(0, 1, 0, 1, { up: 2, ...shop }),
      box(0.1, 0.36, 0.24, 0.94, { up: 3, ridge: 3, turned: true, skin: 4 }),
      box(0.4, 0.64, 0.24, 0.94, { up: 3, ridge: 3, turned: true, skin: 4 }),
      box(0.68, 0.92, 0.24, 0.94, { up: 3, ridge: 3, turned: true, skin: 4 }),
    ],
  },
  {
    name: "drugstore",
    zones: { downtown: 5, "rich-side": 4, "poor-side": 3 },
    most: 2,
    parts: [box(0, 1, 0, 1, shop), roof(0.08, 0.2, 0.08, 0.2, 7, 2)],
  },
  {
    name: "capsule-hotel",
    zones: { downtown: 13 },
    room: [37, 18],
    most: 12,
    parts: [
      box(0.08, 0.92, 0.08, 0.92, shop),
      box(0, 0.3, 0, 0.3, { z0: 0.3, z1: 0.86 }),
      box(0.7, 1, 0.02, 0.32, { z0: 0.42, z1: 0.95 }),
      box(0.02, 0.32, 0.7, 1, { z0: 0.5, z1: 0.92 }),
    ],
  },
  // With a car park in front.
  {
    name: "gas-station",
    zones: { suburbs: 9, "poor-side": 7, industry: 8 },
    room: [22, 31],
    widest: 44,
    most: 1,
    park: 0.6,
    parts: [
      box(0.14, 0.86, 0.3, 1, { cap: 4.4, ...shop }),
      box(0.2, 0.8, -0.9, -0.05, { low: 4.6, cap: 5.4, skin: 1 }),
      box(0.23, 0.25, -0.78, -0.74, { cap: 4.6, skin: 2 }),
      box(0.75, 0.77, -0.78, -0.74, { cap: 4.6, skin: 2 }),
    ],
  },
  {
    name: "drive-through",
    zones: { suburbs: 5, "poor-side": 2, industry: 4, "leisure-coast": 4 },
    room: [22, 28],
    widest: 50,
    most: 1,
    park: 0.5,
    parts: [
      box(0.18, 0.74, 0.1, 0.9, { cap: 4.6, ...shop }),
      box(0.74, 0.8, 0.4, 0.6, { cap: 3.4, skin: 4 }),
      roof(0.3, 0.6, 0.4, 0.7, 2.4, 2),
    ],
  },
  {
    name: "big-box",
    zones: { suburbs: 20, industry: 26, "poor-side": 10 },
    room: [33, 40],
    most: 1,
    park: 0.42,
    parts: [
      box(0, 1, 0, 0.96, { up: 4, ...shop }),
      box(0.38, 0.62, -0.05, 0.08, { up: 6.5, skin: 4 }),
      box(0.8, 0.96, 0.96, 1, { up: 1.5, skin: 1 }),
    ],
  },
  {
    name: "warehouse-club",
    zones: { industry: 34, suburbs: 14, "poor-side": 5 },
    room: [41, 43],
    most: 1,
    park: 0.42,
    parts: [
      box(0, 0.86, 0, 1, { up: 6, ...shop }),
      box(0.86, 1, 0.4, 0.8, { cap: 5, skin: 1 }),
      roof(0.1, 0.76, 0.3, 0.36, 1, 4),
      roof(0.1, 0.76, 0.6, 0.66, 1, 4),
    ],
  },
  {
    name: "furniture-store",
    zones: { industry: 26, suburbs: 12, "poor-side": 5 },
    room: [36, 41],
    most: 2,
    park: 0.4,
    parts: [
      box(0, 1, 0, 1, { up: 4, ...shop }),
      box(0.2, 0.4, -0.05, 0.08, { cap: 8, skin: 4 }),
      box(0.9, 0.95, -0.3, -0.25, { up: 14, skin: 2 }),
    ],
  },
  // The rest of the city.
  {
    name: "corner-shop",
    zones: { "poor-side": 12, waterfront: 5, suburbs: 1.5, "rich-side": 3 },
    most: 4,
    deck: deck(0.4, 0.96, 0.06, 0.64),
    parts: [
      box(0, 1, 0, 0.7, shop),
      box(0.3, 1, 0.7, 1, { cap: 4, skin: 1 }),
      roof(0.12, 0.24, 0.3, 0.44, 2.4, 2),
    ],
  },
  {
    name: "wash-block",
    zones: { "poor-side": 9 },
    room: [22, 16],
    most: 5,
    parts: [
      box(0, 1, 0, 0.6, shop),
      box(0, 0.4, 0.6, 1, { z1: 0.7 }),
      box(0.7, 0.8, 0.6, 0.72, { skin: 2 }),
    ],
  },
  {
    name: "tyre-shop",
    zones: { industry: 6, "poor-side": 5, suburbs: 1 },
    most: 1,
    parts: [
      box(0, 1, 0.04, 1, { up: 1.5, ...shop }),
      box(0.04, 0.24, 0, 0.05, { cap: 4.4, skin: 2 }),
      box(0.76, 0.96, 0, 0.05, { cap: 4.4, skin: 2 }),
    ],
  },
  {
    name: "bowling-hall",
    zones: { "leisure-coast": 6, suburbs: 2, "poor-side": 2 },
    room: [28, 28],
    most: 1,
    parts: [
      box(0, 1, 0.14, 1, { up: 3 }),
      box(0.12, 0.88, 0, 0.16, { cap: 5, ...shop }),
      box(0.44, 0.56, 0.06, 0.16, { up: 12, skin: 2 }),
    ],
  },
  {
    name: "beach-club",
    zones: { "leisure-coast": 9 },
    room: [28, 22],
    most: 2,
    parts: [
      box(0, 0.26, 0, 1, { cap: 4.4 }),
      box(0.74, 1, 0, 1, { cap: 4.4 }),
      box(0.26, 0.74, 0.66, 1, shop),
    ],
  },
  {
    name: "brewery",
    zones: { waterfront: 10, industry: 4 },
    room: [28, 20],
    most: 3,
    parts: [
      box(0, 0.64, 0, 1, { ridge: 4, ...shop }),
      box(0.64, 1, 0.1, 0.9, { z1: 0.8, skin: 4 }),
      box(0.7, 0.78, 0.92, 1, { up: 12, skin: 1 }),
    ],
  },
  {
    name: "gallery",
    zones: { "rich-side": 7, waterfront: 3, downtown: 2 },
    most: 3,
    parts: [
      box(0, 1, 0, 0.22, { cap: 7, skin: 4 }),
      box(0, 0.48, 0.22, 1),
      box(0.52, 1, 0.22, 0.9, { z1: 0.7 }),
    ],
  },
  {
    name: "garden-centre",
    zones: { suburbs: 2.5, countryside: 14, "poor-side": 1 },
    room: [22, 20],
    most: 1,
    parts: [
      box(0, 1, 0, 0.5, { cap: 5, ...shop }),
      box(0.02, 0.32, 0.52, 1, { cap: 3.4, ridge: 2, turned: true, skin: 4 }),
      box(0.35, 0.65, 0.52, 1, { cap: 3.4, ridge: 2, turned: true, skin: 4 }),
      box(0.68, 0.98, 0.52, 1, { cap: 3.4, ridge: 2, turned: true, skin: 4 }),
    ],
  },
  {
    name: "roadhouse",
    zones: { countryside: 14, industry: 9, suburbs: 1 },
    room: [16, 10],
    most: 1,
    parts: [box(0, 1, 0.04, 0.8, { up: 1, ...shop }), box(0.62, 0.94, 0.8, 1, { cap: 3, skin: 1 })],
  },
);

/** Houses against each other, each with its own gable to the street. */
const rowOf = (count: number, ridge: number, shift: number): Part[] =>
  Array.from({ length: count }, (_, k) =>
    box(k / count, (k + 1) / count, k % 2 === 0 ? 0 : shift, 1 - (k % 3) * shift, {
      z1: 0.86 + ((k * 5) % 3) * 0.07,
      ridge,
      turned: true,
    }),
  );
// What the themes at the end of `themes.ts` are known for.
DESIGNS.push(
  {
    name: "lantern-block",
    zones: {},
    room: [14, 12],
    most: 8,
    parts: [
      box(0, 1, 0, 1, { z1: 0.62, shop: true }),
      box(-0.02, 1.02, -0.05, 0.08, { low: 4.2, cap: 4.8, skin: 2 }),
      box(0.08, 0.92, 0.1, 0.9, { z0: 0.62, z1: 0.86 }),
      box(0.04, 0.96, 0.06, 0.94, { z0: 0.86, z1: 0.86, up: 0.6, ridge: 2.6 }),
      box(0.3, 0.7, 0.3, 0.7, { up: 2.4, ridge: 1.8 }),
    ],
  },
  {
    name: "column-hall",
    zones: {},
    room: [18, 16],
    most: 9,
    parts: [
      box(0, 1, 0.12, 1, { shop: true }),
      box(0.18, 0.82, 0.02, 0.14, { z1: 0.86, up: 0, ridge: 2.4, turned: true, skin: 1 }),
      box(0.06, 0.94, 0.2, 0.92, { up: 2.4 }),
      box(0.36, 0.64, 0.38, 0.72, { up: 7, skin: 4 }),
    ],
  },
  {
    name: "garden-tower",
    zones: {},
    room: [18, 18],
    parts: [
      box(0, 1, 0, 1, { cap: 9, shop: true }),
      box(0.08, 0.92, 0.08, 0.92, { z1: 0.36, from: 18 }),
      box(0.08, 0.7, 0.2, 0.92, { z1: 0.66, from: 18 }),
      box(0.24, 0.7, 0.36, 0.92, { from: 18 }),
      box(0.36, 0.56, 0.5, 0.76, { up: 4, skin: 4, from: 18 }),
    ],
  },
  { name: "row-houses", zones: {}, room: [16, 8], most: 3, parts: rowOf(6, 2.6, 0.04) },
  { name: "painted-houses", zones: {}, room: [14, 9], most: 4, parts: rowOf(5, 3.4, 0.07) },
  {
    name: "step-flats",
    zones: {},
    room: [18, 14],
    most: 9,
    parts: [
      box(0, 1, 0, 1, { z1: 0.28 }),
      box(0, 1, 0.22, 1, { z1: 0.52 }),
      box(0, 1, 0.44, 1, { z1: 0.76 }),
      box(0, 1, 0.66, 1),
      box(0.44, 0.56, 0.62, 0.96, { up: 3, skin: 1 }),
    ],
  },
  {
    // Three towers on one low base, turned to the sun.
    name: "round-flats",
    zones: {},
    room: [26, 16],
    most: 10,
    parts: [
      box(0, 1, 0.2, 0.8, { cap: 4 }),
      box(0.02, 0.28, 0.1, 0.9),
      box(0.37, 0.63, 0, 0.8, { z1: 0.84 }),
      box(0.72, 0.98, 0.2, 1),
    ],
  },
);

// Schools and hospitals with a block of their own: see `campus.ts`.
DESIGNS.push(
  {
    name: "school-comb",
    zones: {},
    parts: [
      box(0, 1, 0.72, 1, { ridge: 3 }),
      box(0, 0.16, 0, 0.72, { z1: 0.86, ridge: 2.4, turned: true }),
      box(0.28, 0.44, 0.06, 0.72, { z1: 0.86, ridge: 2.4, turned: true }),
      box(0.56, 0.72, 0.06, 0.72, { z1: 0.86, ridge: 2.4, turned: true }),
      box(0.84, 1, 0, 0.72, { z1: 0.86, ridge: 2.4, turned: true }),
      box(0.45, 0.55, 0.66, 0.74, { up: 5, skin: 4 }),
    ],
  },
  { name: "school-wing", zones: {}, parts: [box(0, 1, 0, 1, { ridge: 2.2 })] },
  {
    name: "school-high",
    zones: {},
    parts: [
      box(0, 1, 0.08, 1),
      box(0.66, 0.97, 0.3, 0.94, { up: 4.4, ridge: 2 }),
      box(0.34, 0.6, 0, 0.14, { up: 2.4, skin: 4 }),
      box(0.08, 0.28, 0.4, 0.7, { up: 1.4, skin: 4 }),
    ],
  },
  {
    name: "school-old",
    zones: {},
    parts: [
      box(0, 0.24, 0, 1, { ridge: 4, turned: true }),
      box(0.76, 1, 0, 1, { ridge: 4, turned: true }),
      box(0.24, 0.76, 0.7, 1, { ridge: 4 }),
      box(0.44, 0.56, 0.6, 0.82, { up: 9, ridge: 3 }),
    ],
  },
  {
    name: "hospital-tower",
    zones: {},
    parts: [
      box(0, 1, 0, 1, { cap: 11 }),
      box(0.06, 0.44, 0.26, 0.84, { z1: 0.82 }),
      box(0.56, 0.94, 0.16, 0.84),
      box(0.44, 0.56, 0.44, 0.6, { z0: 0.5, z1: 0.62, skin: 4 }),
      box(0.36, 0.64, -0.1, 0.02, { low: 4.4, cap: 5.4, skin: 4 }),
    ],
  },
  {
    // From above it is its own sign.
    name: "hospital-cross",
    zones: {},
    parts: [
      box(0.34, 0.66, 0, 1),
      box(0, 0.34, 0.34, 0.66),
      box(0.66, 1, 0.34, 0.66),
      box(0.38, 0.62, 0.38, 0.62, { up: 3.4 }),
      box(0.4, 0.6, -0.08, 0.02, { low: 4.4, cap: 5.4, skin: 4 }),
    ],
  },
  {
    name: "hospital-park",
    zones: {},
    parts: [
      box(0, 1, 0.3, 1, { z1: 0.7 }),
      box(0.3, 0.7, 0.36, 0.94),
      box(0.05, 0.25, 0, 0.3, { cap: 5, skin: 1 }),
      box(0.4, 0.6, 0.12, 0.3, { cap: 5, skin: 4 }),
    ],
  },
);

// The mansions of the rich island, and what stands in their gardens.
DESIGNS.push(...MANSIONS);

// The prison of the rough island: its yard is a hole in the middle. As in `shops/prisonplans.ts`.
DESIGNS.push({
  name: "prison",
  zones: {},
  parts: [
    box(0, 1, 0, 0.28),
    box(0, 0.3, 0.28, 0.574),
    box(0.7, 1, 0.28, 0.574),
    box(0, 1, 0.574, 1),
    // Glass over the day rooms of both wings.
    box(0.08, 0.18, 0.3, 0.7, { up: 1.4, skin: 4 }),
    box(0.82, 0.92, 0.3, 0.7, { up: 1.4, skin: 4 }),
  ],
});
// And what stands round it: the lodge in the wall, the wall itself, and a tower with a room of glass on every corner.
DESIGNS.push(
  { name: "prison-gate", zones: {}, parts: [box(0, 1, 0, 1), box(0.34, 0.66, 0, 0.5, { up: 2 })] },
  { name: "prison-wall", zones: {}, parts: [box(0, 1, 0, 1)] },
  {
    name: "prison-tower",
    zones: {},
    // As wide as its place all the way down, so there is no gap beside the wall. The room of glass sticks out.
    parts: [box(0, 1, 0, 1, { z1: 0.72 }), box(-0.1, 1.1, -0.1, 1.1, { z0: 0.72, skin: 4 })],
  },
);

export const LANDMARK = DESIGNS.findIndex((d) => d.name === "landmark-tower");

/** The first design of each zone, for a map without variety. */
const FIRST = ZONES.map((zone) => DESIGNS.findIndex((d) => (d.zones[zone] ?? 0) > 0));

/** Per theme: how often each design comes up when a building is one of the theme's own. */
const THEMED = THEMES.map((t) => DESIGNS.map((d) => t.designs[d.name] ?? 0));

/** One of the designs a theme is known for, or -1 when none fits here. */
export function pickThemed(
  theme: number,
  width: number,
  depth: number,
  last: [number, number],
  rng: Rng,
): number {
  const weights = (THEMED[theme] as number[]).map((w, i) => {
    const room = (DESIGNS[i] as Design).room;
    if (room && (width < room[0] || depth < room[1])) return 0;
    if (last[0] === i && last[1] === i) return 0;
    return w * (last[0] === i ? 0.5 : 1);
  });
  let roll = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i] as number;
    if (roll < 0) return i;
  }
  return -1;
}

/**
 * Picks a design that fits. `last` holds the designs of the two buildings before it: three of the
 * same in a row looks like a copy.
 */
export function pickDesign(
  zone: number,
  width: number,
  depth: number,
  variety: number,
  last: [number, number],
  rng: Rng,
  /** A shop with a car park in front of it, and nothing else. */
  mall = false,
): number {
  const name = ZONES[zone] as ZoneName;
  if (rng.next() >= variety) return FIRST[zone] as number;
  const weights = DESIGNS.map((d, i) => {
    if ((d.park !== undefined) !== mall) return 0;
    if (d.room && (width < d.room[0] || depth < d.room[1])) return 0;
    if (d.widest && width > d.widest) return 0;
    if (last[0] === i && last[1] === i) return 0;
    return (d.zones[name] ?? 0) * (last[0] === i ? 0.4 : 1);
  });
  let roll = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i] as number;
    if (roll < 0) return i;
  }
  return FIRST[zone] as number;
}
