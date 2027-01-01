/** The designs that stand in no zone, because something else puts them up. Their place in `DESIGNS` of `map/designs.ts` never changes. */
import type { Design } from "../designparts";
import { box, roof } from "./boxes";

/** The places a player looks for. All of them have a flat roof, for the sign on it. */
export const SIGNED: readonly Design[] = [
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
];

/** The airport and the landmarks put these up themselves, so they are in no zone. */
export const PUT_UP: readonly Design[] = [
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
];

/** Schools and hospitals with a block of their own: see `campus.ts`. */
export const CAMPUS: readonly Design[] = [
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
];

/** The prison of the rough island: its yard is a hole in the middle. As in `shops/prisonplans.ts`. */
export const PRISON: readonly Design[] = [
  {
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
  },
  // And what stands round it: the lodge in the wall, the wall itself, and a tower with a room of glass on every corner.
  { name: "prison-gate", zones: {}, parts: [box(0, 1, 0, 1), box(0.34, 0.66, 0, 0.5, { up: 2 })] },
  { name: "prison-wall", zones: {}, parts: [box(0, 1, 0, 1)] },
  {
    name: "prison-tower",
    zones: {},
    // As wide as its place all the way down, so there is no gap beside the wall. The room of glass sticks out.
    parts: [box(0, 1, 0, 1, { z1: 0.72 }), box(-0.1, 1.1, -0.1, 1.1, { z0: 0.72, skin: 4 })],
  },
];
