/** The designs that came later, for the zones and for the themes. Their place in `DESIGNS` of `map/designs.ts` never changes. */
import type { Design, Part } from "../designparts";
import { box, deck, roof } from "./boxes";

/** A row of shops in one design: a door and windows on the street. */
const shop = { shop: true };
/** A busier city: neon downtown, big stores with a car park, and shops made for one thing. */
export const BUSIER: readonly Design[] = [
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
];

/** Houses against each other, each with its own gable to the street. */
const rowOf = (count: number, ridge: number, shift: number): Part[] =>
  Array.from({ length: count }, (_, k) =>
    box(k / count, (k + 1) / count, k % 2 === 0 ? 0 : shift, 1 - (k % 3) * shift, {
      z1: 0.86 + ((k * 5) % 3) * 0.07,
      ridge,
      turned: true,
    }),
  );
/** What the themes at the end of `themes.ts` are known for. */
export const KNOWN_FOR: readonly Design[] = [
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
];
