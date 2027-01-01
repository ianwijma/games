/** The designs of every zone. Their place in `DESIGNS` of `map/designs.ts` never changes. */
import type { Design } from "../designparts";
import { box, deck, roof } from "./boxes";

/** What stands in the zones, one zone after the other. */
export const USUAL: readonly Design[] = [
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
