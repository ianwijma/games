/**
 * The shelves: what stands where, and how many balls a good player needs. Every `best` is proven: `proofs.ts` has
 * throws with the first ball that do it, and a test plays them. Centimetres; the lowest shelf of a place is y = 0.
 */
import type { Layout, Shelf, Stand } from "./stall";
import { THINGS, type ThingName } from "./things";

const high = (what: ThingName) => {
  const t = THINGS[what];
  return t.can ? t.high : t.size[1];
};
const wide = (what: ThingName) => {
  const t = THINGS[what];
  return t.can ? t.wide : t.size[0];
};
type Can = "fair" | "drink" | "full";
interface Spot {
  x?: number;
  /** What it stands on. */
  y?: number;
  z?: number;
}
const row = (
  what: Can,
  many: number,
  { x = 0, y = 0, z = 0, gap = 0.5 }: Spot & { gap?: number } = {},
) =>
  Array.from(
    { length: many },
    (_, i): Stand => ({ what, x: x + (i - (many - 1) / 2) * (wide(what) + gap), y, z }),
  );
const tower = (what: Can, many: number, { x = 0, y = 0, z = 0 }: Spot = {}) =>
  Array.from({ length: many }, (_, i): Stand => ({ what, x, y: y + high(what) * i, z }));
/** Rows on each other, each one can shorter. `to`: how many the top row has. */
const pyramid = (
  what: Can,
  many: number,
  { x = 0, y = 0, z = 0, to = 1 }: Spot & { to?: number } = {},
) =>
  Array.from({ length: many - to + 1 }, (_, i) =>
    row(what, many - i, { x, y: y + i * high(what), z }),
  ).flat();
/** A plank or a crate. */
const lay = (what: "short" | "plank" | "long" | "crate", x: number, y: number): Stand => ({
  ...{ what, x, y },
});
const both = (x: number, make: (x: number) => readonly Stand[]) => [...make(-x), ...make(x)];

/** Heights that come back all the time: a fair can, a drink can, a plank and a crate. */
const [F, D, P, C] = [high("fair"), high("drink"), high("plank"), high("crate")];

export interface ShelfOf {
  name: string;
  /** With this many turns you get three stars. */
  best: number;
  things: readonly Stand[];
}
export interface Place {
  id: "table" | "fence" | "fair";
  name: string;
  planks: readonly Shelf[];
  /** How far its two sides are from the middle, if it has any. */
  sides?: number;
  shelves: readonly ShelfOf[];
}

/** A plank on a can, with as much on both ends. */
const scale = (x: number, y: number, load: (x: number, y: number) => readonly Stand[]) => [
  ...tower("fair", 2, { x, y }),
  lay("long", x, y + 2 * F),
  ...both(20, (at) => load(x + at, y + 2 * F + P)),
];
/** A small table: a short plank on two drink cans. */
const table = (x: number, y = 0) => [
  ...both(9, (at) => tower("drink", 1, { x: x + at, y })),
  lay("short", x, y + D),
];

/** The upper shelf at the fair. */
const UP = 44;

export const PLACES: readonly Place[] = [
  {
    id: "table",
    name: "The table",
    planks: [{ x: 0, y: 0, wide: 92, deep: 28 }],
    sides: 60,
    shelves: [
      { name: "Six", best: 2, things: pyramid("fair", 3) },
      { name: "Two towers", best: 2, things: both(20, (x) => tower("fair", 4, { x })) },
      {
        name: "Small table",
        best: 1,
        things: [
          ...table(0),
          ...row("fair", 2, { y: D + P }),
          ...tower("fair", 1, { y: D + P + F }),
        ],
      },
      { name: "The stall", best: 3, things: pyramid("fair", 4) },
      { name: "Wall of tin", best: 2, things: pyramid("drink", 6, { to: 4 }) },
      {
        name: "Bridge",
        best: 3,
        things: [
          ...row("drink", 2, { gap: 24 }),
          lay("plank", 0, D),
          ...row("fair", 3, { y: D + P }),
          ...both(36, (x) => tower("fair", 2, { x })),
        ],
      },
      {
        name: "A full one",
        best: 3,
        things: [
          ...row("fair", 4).map((t, i): Stand => (i === 1 ? { ...t, what: "full" } : t)),
          ...row("fair", 3, { y: F }),
          ...row("fair", 2, { y: 2 * F }),
        ],
      },
      {
        name: "Floors",
        best: 1,
        things: [
          ...[0, 1, 2].flatMap((n) => [
            ...row("drink", 2, { y: n * (D + P), gap: 21 }),
            lay("plank", 0, n * (D + P) + D),
          ]),
          ...tower("fair", 1, { y: 3 * (D + P) }),
        ],
      },
      {
        name: "The scale",
        best: 3,
        things: [
          ...scale(0, 0, (x, y) => pyramid("drink", 3, { x, y })),
          ...both(36, (x) => tower("fair", 1, { x })),
        ],
      },
      { name: "Big stack", best: 3, things: pyramid("drink", 6) },
    ],
  },
  {
    id: "fence",
    name: "The fence",
    planks: [{ x: 0, y: 0, wide: 98, deep: 16 }],
    shelves: [
      { name: "Far apart", best: 3, things: [-36, 0, 36].flatMap((x) => tower("fair", 1, { x })) },
      {
        name: "Steps",
        best: 4,
        things: [-36, -13, 11, 35].flatMap((x, i) => tower("fair", i + 1, { x })),
      },
      {
        name: "Two tables",
        best: 2,
        things: both(23, (x) => [...table(x), ...pyramid("fair", 2, { x, y: D + P })]),
      },
      { name: "Lighthouse", best: 1, things: tower("fair", 6) },
      {
        name: "On a crate",
        best: 3,
        things: [
          lay("crate", 0, 0),
          ...tower("drink", 3, { y: C }),
          ...both(30, (x) => pyramid("fair", 2, { x })),
        ],
      },
      {
        name: "The gate",
        best: 2,
        things: [
          ...both(25, (x) => tower("fair", 3, { x })),
          lay("long", 0, 3 * F),
          ...pyramid("drink", 5, { y: 3 * F + P, to: 3 }),
        ],
      },
      {
        name: "Two full",
        best: 4,
        things: [
          ...row("fair", 5).map((t, i): Stand => (i % 4 === 0 ? { ...t, what: "full" } : t)),
          ...row("fair", 4, { y: F }),
          ...row("fair", 3, { y: 2 * F }),
        ],
      },
      {
        name: "Tiny scales",
        best: 2,
        things: both(25, (x) => [
          ...tower("fair", 2, { x }),
          lay("plank", x, 2 * F),
          ...both(14, (at) => tower("drink", 2, { x: x + at, y: 2 * F + P })),
        ]),
      },
      {
        name: "Two scales",
        best: 3,
        things: [
          ...tower("fair", 1),
          lay("long", 0, F),
          ...both(24, (x) => pyramid("drink", 2, { x, y: F + P })),
          ...tower("fair", 2, { y: F + P }),
          lay("plank", 0, 3 * F + P),
          ...both(13, (x) => pyramid("drink", 2, { x, y: 3 * F + 2 * P })),
          ...both(41, (x) => tower("fair", 1, { x })),
        ],
      },
      { name: "Fence full", best: 5, things: pyramid("drink", 12, { to: 10 }) },
    ],
  },
  {
    id: "fair",
    name: "The fair",
    planks: [
      { x: 0, y: 0, wide: 92, deep: 26 },
      { x: 0, y: UP, wide: 66, deep: 20 },
    ],
    sides: 60,
    shelves: [
      {
        name: "Upstairs",
        best: 4,
        things: [...both(24, (x) => pyramid("fair", 2, { x })), ...pyramid("drink", 3, { y: UP })],
      },
      {
        name: "Hiding",
        best: 4,
        things: [
          ...both(20, (x) => [{ ...lay("crate", x, 0), z: 6 }]),
          ...both(20, (x) => tower("fair", 3, { x, z: -7 })),
          ...row("drink", 2, { y: UP }),
        ],
      },
      {
        name: "Odd scale",
        best: 3,
        things: [
          ...tower("fair", 1),
          lay("long", 0, F),
          ...tower("full", 1, { x: -13, y: F + P }),
          ...pyramid("fair", 2, { x: 20.9, y: F + P }),
          ...pyramid("drink", 3, { y: UP }),
        ],
      },
      {
        name: "Corners",
        best: 5,
        things: [
          ...both(39, (x) => tower("fair", 1, { x })),
          ...both(26, (x) => tower("fair", 1, { x, y: UP })),
          ...pyramid("drink", 3),
        ],
      },
      {
        name: "Table stack",
        best: 3,
        things: [
          ...both(22, (x) => tower("drink", 1, { x })),
          lay("long", 0, D),
          ...pyramid("drink", 7, { y: D + P, to: 6 }),
          ...pyramid("drink", 4, { y: UP }),
        ],
      },
      {
        name: "Half full",
        best: 6,
        things: [
          ...row("fair", 5, { gap: 3 }).map((t, i): Stand => (i % 2 ? { ...t, what: "full" } : t)),
          ...row("fair", 3, { y: UP }).map((t, i): Stand => (i % 2 ? { ...t, what: "full" } : t)),
          ...row("drink", 2, { y: UP + F }),
        ],
      },
      {
        name: "With a loft",
        best: 4,
        things: [
          ...tower("fair", 1),
          lay("long", 0, F),
          ...both(22, (x) => pyramid("drink", 2, { x, y: F + P })),
          ...pyramid("drink", 6, { y: UP, to: 4 }),
        ],
      },
      {
        name: "High house",
        best: 5,
        things: [
          ...both(28, (x) => [
            ...table(x),
            ...table(x, D + P),
            ...tower("fair", 1, { x, y: 2 * (D + P) }),
          ]),
          ...both(12, (x) => tower("fair", 2, { x, y: UP })),
          ...tower("fair", 2),
        ],
      },
      {
        name: "Two floors",
        best: 6,
        things: [...pyramid("fair", 5, { to: 4 }), ...pyramid("fair", 3, { y: UP, to: 2 })],
      },
      {
        name: "The last",
        best: 7,
        things: [...pyramid("drink", 10, { to: 8 }), ...pyramid("drink", 6, { y: UP, to: 4 })],
      },
    ],
  },
];

/** All of them, one after the other. */
export const SHELVES = PLACES.flatMap((place) =>
  place.shelves.map((shelf) => ({ ...shelf, place })),
);
export type FullShelf = (typeof SHELVES)[number];
export const layoutOf = ({ place: { planks, sides }, things }: FullShelf): Layout => ({
  ...{ shelves: planks, things },
  ...(sides !== undefined && { sides }),
});
