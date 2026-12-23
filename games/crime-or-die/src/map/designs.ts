/**
 * The building designs: which boxes a building is made of, and in which zones it stands. What they
 * look like (colours, windows, roofs) is in `draw/art.ts` under the same name. The game can use the
 * boxes as walls.
 */
import type { Rng } from "./num";
import { ZONES, type ZoneName } from "./settings";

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
    zones: { downtown: 11, "rich-side": 5, campus: 18 },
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
    zones: { "rich-side": 26, countryside: 12 },
    most: 2,
    parts: [
      box(0, 0.6, 0.12, 1, { ridge: 3.4 }),
      box(0.6, 1, 0, 0.62, { ridge: 2.8, turned: true }),
      box(0.2, 0.4, 0, 0.14, { cap: 4 }),
    ],
  },
  {
    name: "courtyard-block",
    zones: { "rich-side": 18, "poor-side": 8, "city-blocks": 14 },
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
    zones: { "poor-side": 17, suburbs: 1.5, apartments: 26 },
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
    zones: {
      "poor-side": 0.8,
      suburbs: 0.15,
      waterfront: 1,
      "rich-side": 0.6,
      "old-town": 1.2,
      "city-blocks": 0.8,
    },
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
    zones: { industry: 26 },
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
    zones: { "leisure-coast": 22 },
    deck: deck(0.04, 0.96, 0.46, 0.96),
    parts: [box(0, 1, 0, 1, { shop: true }), roof(0.4, 0.6, 0.1, 0.4, 4)],
  },
  {
    name: "hotel-court",
    zones: { "leisure-coast": 20 },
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
    zones: { "leisure-coast": 13, suburbs: 1, industry: 3 },
    room: [30, 22],
    most: 2,
    parts: [box(0, 1, 0.68, 1), box(0, 0.24, 0, 0.68), box(0.8, 1, 0, 0.24, { cap: 4 })],
  },
  // Shops
  {
    name: "department-store",
    zones: { downtown: 8, "rich-side": 3, shopping: 10 },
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
    zones: { suburbs: 5, "poor-side": 5, industry: 3, "leisure-coast": 4, shopping: 24 },
    most: 1,
    park: 0.56,
    parts: [
      box(0, 1, 0, 1, { cap: 5, shop: true }),
      box(0.36, 0.64, 0, 0.3, { cap: 5, up: 2.4, skin: 1 }),
    ],
  },
  {
    name: "supermarket",
    zones: { suburbs: 4, "poor-side": 4, industry: 4, shopping: 24 },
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
  // Old town: narrow and deep, each a bit higher or lower than its neighbours
  {
    name: "canal-houses",
    zones: { "old-town": 40 },
    room: [22, 8],
    most: 5,
    parts: [
      box(0, 0.2, 0, 0.94, { z1: 0.9, ridge: 3.6, turned: true }),
      box(0.2, 0.41, 0, 1, { ridge: 4.2, turned: true }),
      box(0.41, 0.59, 0, 0.9, { z1: 0.82, ridge: 3.4, turned: true }),
      box(0.59, 0.8, 0, 1, { z1: 0.96, ridge: 4, turned: true }),
      box(0.8, 1, 0, 0.92, { z1: 0.86, ridge: 3.6, turned: true }),
    ],
  },
  {
    name: "merchant-houses",
    zones: { "old-town": 26 },
    room: [18, 8],
    most: 5,
    parts: [
      box(0, 0.36, 0, 1, { ridge: 3 }),
      box(0.36, 0.62, 0, 0.92, { z1: 0.84, ridge: 3.8, turned: true }),
      box(0.62, 1, 0, 0.96, { z1: 0.94 }),
      roof(0.76, 0.82, 0.4, 0.52, 1.8, 2),
    ],
  },
  {
    name: "old-shops",
    zones: { "old-town": 24 },
    most: 4,
    parts: [
      box(0, 0.3, 0, 1, { z1: 0.86, ridge: 3.4, turned: true, shop: true }),
      box(0.3, 0.68, 0, 0.94, { ridge: 2.8, shop: true }),
      box(0.68, 1, 0, 1, { z1: 0.92, ridge: 3.8, turned: true, shop: true }),
    ],
  },
  // City blocks: closed along the street, a court behind
  {
    name: "street-flats",
    zones: { "city-blocks": 34 },
    parts: [
      box(0, 1, 0, 0.62, { shop: true }),
      box(0, 0.3, 0.62, 1, { z1: 0.9 }),
      roof(0.4, 0.56, 0.2, 0.36, 3),
    ],
  },
  {
    name: "mansard-flats",
    zones: { "city-blocks": 30, "old-town": 3 },
    parts: [box(0, 1, 0, 0.72, { ridge: 3.4, shop: true }), box(0.34, 0.66, 0.72, 1, { z1: 0.8 })],
  },
  {
    name: "balcony-flats",
    zones: { "city-blocks": 22 },
    deck: deck(0.06, 0.94, 0.1, 0.6),
    parts: [
      box(0, 1, 0.06, 0.7, { shop: true }),
      box(0.14, 0.34, 0, 0.08, { z1: 0.9 }),
      box(0.66, 0.86, 0, 0.08, { z1: 0.9 }),
    ],
  },
  // Row houses: one long roof along the street
  {
    name: "row-houses",
    zones: { "row-houses": 46 },
    most: 3,
    parts: [
      box(0, 1, 0.1, 0.86, { ridge: 3.2 }),
      box(0.04, 0.13, 0, 0.12, { cap: 3 }),
      box(0.29, 0.38, 0, 0.12, { cap: 3 }),
      box(0.54, 0.63, 0, 0.12, { cap: 3 }),
      box(0.79, 0.88, 0, 0.12, { cap: 3 }),
      box(0.12, 0.3, 0.86, 1, { cap: 3 }),
      box(0.6, 0.8, 0.86, 1, { cap: 3 }),
    ],
  },
  {
    name: "stepped-row",
    zones: { "row-houses": 32 },
    most: 3,
    parts: [
      box(0, 0.34, 0.08, 0.94, { ridge: 3 }),
      box(0.34, 0.67, 0, 0.88, { ridge: 3 }),
      box(0.67, 1, 0.08, 0.94, { ridge: 3 }),
    ],
  },
  // Apartment blocks: slabs and towers that stand loose on the grass
  {
    name: "gallery-flats",
    zones: { apartments: 40 },
    parts: [
      box(0, 1, 0.3, 0.66),
      box(0, 0.07, 0.2, 0.34, { up: 2.6, skin: 1 }),
      box(0.93, 1, 0.2, 0.34, { up: 2.6, skin: 1 }),
      roof(0.44, 0.56, 0.4, 0.56, 3),
    ],
  },
  {
    name: "point-block",
    zones: { apartments: 24 },
    tall: 1.5,
    parts: [
      box(0.26, 0.74, 0.14, 0.86),
      box(0.2, 0.8, 0.34, 0.66, { z1: 0.96 }),
      roof(0.42, 0.58, 0.4, 0.6, 3.4),
    ],
  },
  // Schools and hospitals
  {
    name: "school",
    zones: { campus: 36 },
    most: 3,
    parts: [
      box(0, 1, 0.06, 0.3),
      box(0, 0.2, 0.3, 0.86, { z1: 0.8 }),
      box(0.4, 0.6, 0.3, 0.86, { z1: 0.8 }),
      box(0.8, 1, 0.3, 1, { cap: 8, ridge: 2 }),
      box(0.42, 0.58, 0, 0.08, { cap: 4, skin: 1 }),
    ],
  },
  {
    name: "hospital",
    zones: { campus: 26 },
    room: [40, 30],
    tall: 1.3,
    parts: [
      box(0, 1, 0, 1, { cap: 5 }),
      box(0.04, 0.3, 0.06, 0.94),
      box(0.7, 0.96, 0.06, 0.94),
      box(0.3, 0.7, 0.38, 0.6, { z1: 0.86 }),
      roof(0.12, 0.22, 0.4, 0.56, 3.4),
    ],
  },
  // Shopping centre
  {
    name: "big-box",
    zones: { shopping: 44 },
    most: 1,
    park: 0.44,
    parts: [
      box(0, 0.62, 0, 1, { cap: 10, shop: true }),
      box(0.62, 1, 0.08, 1, { cap: 8, shop: true }),
      box(0.22, 0.4, 0, 0.1, { cap: 10, up: 2.6, skin: 2 }),
    ],
  },
  // Desert town: flat roofs at different heights round small courts. There are at most 64 designs.
  {
    name: "courtyard-house",
    zones: { medina: 46 },
    parts: [
      box(0, 1, 0, 0.3, { shop: true }),
      box(0, 0.34, 0.3, 1, { z1: 0.8 }),
      box(0.72, 1, 0.3, 1),
      box(0.34, 0.72, 0.76, 1, { z1: 0.66 }),
      roof(0.76, 0.92, 0.36, 0.52, 2.2, 0),
    ],
  },
  {
    name: "mud-houses",
    zones: { medina: 40, village: 6 },
    parts: [
      box(0, 0.46, 0, 0.56, { z1: 0.72 }),
      box(0.46, 1, 0, 0.5),
      box(0, 0.6, 0.56, 1),
      box(0.6, 1, 0.5, 1, { z1: 0.6 }),
      roof(0.1, 0.3, 0.68, 0.86, 2, 0),
    ],
  },
  // Shanty town: small boxes of all sizes, on and against each other
  {
    name: "shacks",
    zones: { "shanty-town": 50 },
    parts: [
      box(0, 0.38, 0, 0.46, { cap: 3, ridge: 0.5 }),
      box(0.38, 0.72, 0.04, 0.5, { z1: 0.8 }),
      box(0.72, 1, 0, 0.42, { cap: 3.2 }),
      box(0.04, 0.5, 0.46, 1, { cap: 3.6, ridge: 0.6, turned: true }),
      box(0.5, 0.96, 0.5, 0.96),
    ],
  },
  {
    name: "stacked-shacks",
    zones: { "shanty-town": 42 },
    parts: [
      box(0, 0.56, 0, 0.6),
      box(0.56, 1, 0.05, 0.52, { z1: 0.62 }),
      box(0.08, 0.44, 0.6, 1, { z1: 0.7 }),
      box(0.44, 0.94, 0.54, 0.96, { z1: 0.86 }),
      roof(0.12, 0.4, 0.14, 0.44, 2.4, 2),
    ],
  },
  // Village: huts under steep thatched roofs
  {
    name: "huts",
    zones: { village: 56 },
    most: 1,
    parts: [
      box(0, 0.44, 0.06, 0.6, { cap: 2.4, ridge: 3 }),
      box(0.58, 1, 0, 0.44, { cap: 2.4, ridge: 2.8, turned: true }),
      box(0.36, 0.72, 0.66, 1, { cap: 2, ridge: 2.2 }),
    ],
  },
];

export const LANDMARK = DESIGNS.findIndex((d) => d.name === "landmark-tower");

/** The first design of each zone, for a map without variety. */
const FIRST = ZONES.map((zone) => DESIGNS.findIndex((d) => (d.zones[zone] ?? 0) > 0));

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
