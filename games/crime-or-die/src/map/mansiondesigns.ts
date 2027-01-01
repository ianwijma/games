/**
 * The eleven houses of the rich island and the small buildings in their gardens (rows 502 and 512). Everything is in metres, as in part 12
 * of docs/crime-or-die/research/57-mansions-and-their-plots.md: from the left and from the front, seen from the street. What they look like
 * is in `draw/paint/mansions.ts` under the same name. Where they stand, and what is round them, is in `mansions.ts`.
 *
 * A part that hangs in the air has `low`. You walk and drive under it, so a court behind one is a real court.
 */
import type { Design, Part } from "./designparts";

interface More {
  /** Metres up where it begins. */
  low?: number;
  /** Metres that the ridge of the roof stands above the walls. It runs along the street, or away from it when it is turned. */
  ridge?: number;
  turned?: boolean;
  /** 1 concrete or stone, 2 dark metal, 4 glass. Without it: the wall of the house. */
  skin?: 1 | 2 | 4;
}
type Piece = [left: number, right: number, front: number, back: number, top: number, more?: More];

/** Which plots a house may stand on: 2 is best, 1 is possible. */
export type Site = "water" | "inland" | "golf";
export type GardenName = "sun" | "palm" | "straight" | "terraces" | "park" | "still";

export interface House {
  name: string;
  wide: number;
  deep: number;
  pieces: Piece[];
  sites: Partial<Record<Site, number>>;
  gardens: GardenName[];
  /** The front door, and the doors of the garage. The drive goes there. */
  door: [left: number, front: number];
  garage?: [left: number, front: number];
  /** Paving between its walls: a court to drive into. */
  court?: [left: number, right: number, front: number, back: number];
  /** The gate stands right before the door, with trees along the drive. For the others it stands to the side. */
  formal?: boolean;
  /** At most so many on an island. */
  most?: number;
}

const stone: More = { skin: 1 };
const glass: More = { skin: 4 };
const along = (ridge: number, more: More = {}): More => ({ ridge, ...more });
const away = (ridge: number, more: More = {}): More => ({ ridge, turned: true, ...more });

export const HOUSES: readonly House[] = [
  {
    name: "glass-bar",
    wide: 60,
    deep: 33,
    sites: { water: 2, golf: 1 },
    gardens: ["still", "sun"],
    door: [26, 6],
    garage: [51, 0],
    pieces: [
      [0, 60, 12, 30, 4.6],
      [42, 60, 0, 13, 3.8],
      [8, 50, 10, 26, 8.6, { low: 4.6 }],
      [20, 32, 6, 14, 8.6, glass],
      [2, 58, 30, 33, 4.6, { low: 4.1, skin: 1 }],
      [2, 8, 15, 27, 5, glass],
      [30, 32, 22, 26, 10, stone],
      [38, 48, 14, 20, 9.8, { low: 8.6, skin: 2 }],
    ],
  },
  {
    name: "court-of-palms",
    wide: 48,
    deep: 48,
    sites: { water: 2, inland: 1, golf: 1 },
    gardens: ["palm", "sun"],
    door: [24, 0],
    pieces: [
      [0, 48, 4, 15, 8, along(2.6)],
      [0, 12, 14, 35, 7.4, away(2.4)],
      [36, 48, 14, 45, 4.6, away(2.2)],
      [0, 37, 34, 45, 8, along(2.6)],
      [0, 11, 4, 15, 13, along(2.2)],
      [19, 29, 0, 4, 4.8, away(1.4, { low: 4.2 })],
      [4, 32, 45, 48, 4.2, { low: 3.7, skin: 1 }],
      [12, 36, 15, 18, 3.6, { low: 3.1, skin: 1 }],
      [12, 36, 31, 34, 3.6, { low: 3.1, skin: 1 }],
      [12, 15, 18, 31, 3.6, { low: 3.1, skin: 1 }],
      [33, 36, 18, 31, 3.6, { low: 3.1, skin: 1 }],
      [19.4, 20.2, 0.3, 1.1, 4.2, stone],
      [27.8, 28.6, 0.3, 1.1, 4.2, stone],
    ],
  },
  {
    name: "old-money",
    wide: 66,
    deep: 36,
    sites: { inland: 2 },
    gardens: ["straight", "park"],
    door: [33, 0],
    formal: true,
    most: 5,
    pieces: [
      [15, 51, 6, 29, 10],
      [18, 48, 9, 26, 12, along(1.6)],
      [26, 40, 1, 6, 9.4, away(2.4, { low: 8, skin: 1 })],
      ...[26, 30, 35, 39].map((x): Piece => [x, x + 1, 1, 2, 8, stone]),
      [30, 36, 0, 1, 0.6, stone],
      [0, 16, 9, 26, 5.5, away(2, glass)],
      [50, 66, 3, 36, 6.5, away(2.6)],
      [28, 38, 29, 33, 5.5, stone],
      [29, 37, 13, 20, 15, along(1, { low: 12, skin: 4 })],
    ],
  },
  {
    name: "little-palace",
    wide: 64,
    deep: 44,
    sites: { inland: 2 },
    gardens: ["straight"],
    door: [32, 20],
    court: [10, 54, 0, 21],
    formal: true,
    most: 3,
    pieces: [
      [10, 54, 26, 40, 9, along(7)],
      [26, 38, 23, 41, 10.5, away(7.5)],
      [0, 12, 24, 42, 10, away(8)],
      [52, 64, 24, 42, 10, away(8)],
      [1, 10, 2, 24, 5.5, away(4.5)],
      [54, 63, 2, 24, 5.5, away(4.5)],
      [28, 36, 20, 23, 0.8, stone],
      [12, 52, 41, 44, 0.8, stone],
      [17, 18.6, 31, 35, 18, stone],
      [45.4, 47, 31, 35, 18, stone],
    ],
  },
  {
    name: "driftwood",
    wide: 54,
    deep: 30,
    sites: { water: 2 },
    gardens: ["sun", "park"],
    door: [24, 4],
    garage: [49, 0],
    pieces: [
      [4, 45, 8, 20, 5.5, along(5.5)],
      [6, 18, 4, 25, 5.5, away(5)],
      [30, 42, 5, 26, 5.5, away(5)],
      [44, 54, 0, 15, 3.4, away(3.6)],
      [18, 30, 20, 25, 3.4, { low: 3, skin: 1 }],
      [20, 28, 4, 8, 3.4, { low: 3, skin: 1 }],
      [0, 7, 16, 23, 9, along(3.5)],
      [2, 46, 26, 30, 0.6],
      [23, 24.6, 13, 15.4, 13, stone],
    ],
  },
  {
    name: "step-house",
    wide: 50,
    deep: 40,
    sites: { golf: 2, inland: 1 },
    gardens: ["terraces"],
    door: [25, 0],
    garage: [11, 0],
    pieces: [
      [0, 50, 0, 16, 4],
      [3, 47, 13, 30, 8],
      [10, 40, 26, 40, 12],
      [21, 29, 9, 27, 12.6, glass],
      [8, 42, 23, 40, 12.5, { low: 12, skin: 1 }],
      [30, 46, 9, 13, 7.6, { low: 7.2, skin: 1 }],
      [0, 3, 16, 30, 6, stone],
      [47, 50, 16, 30, 6, stone],
    ],
  },
  {
    name: "quarry-block",
    wide: 54,
    deep: 46,
    sites: { water: 1, inland: 1, golf: 2 },
    gardens: ["still", "terraces"],
    door: [26, 30],
    court: [14, 38, 0, 32],
    pieces: [
      [0, 14, 8, 44, 5.5],
      [38, 54, 8, 44, 5.5],
      [14, 38, 32, 44, 5.5],
      [3, 51, 2, 14, 10.5, { low: 5.5 }],
      [40, 48, 24, 34, 15],
      [4, 6, 18, 40, 6.3, glass],
      [22, 30, 35, 41, 6.3, glass],
      [16, 18, 4, 12, 5.5, stone],
    ],
  },
  {
    name: "long-roof",
    wide: 72,
    deep: 38,
    sites: { inland: 2, golf: 2 },
    gardens: ["park", "still"],
    door: [34, 0],
    garage: [64, 4],
    pieces: [
      [8, 62, 14, 25, 3.6, along(2)],
      [26, 42, 10, 28, 6.8, along(2.2)],
      [28, 40, 25, 38, 3.8, away(2)],
      [0, 12, 8, 34, 3.4, away(2)],
      [56, 72, 4, 19, 3.4, along(2.2)],
      [25, 43, 0, 10, 3.7, { low: 3.2, skin: 1 }],
      [36, 39, 17, 20, 11, stone],
      [12, 28, 25, 29, 3.1, { low: 2.8, skin: 1 }],
    ],
  },
  {
    name: "white-liner",
    wide: 50,
    deep: 28,
    sites: { water: 2 },
    gardens: ["palm", "sun"],
    door: [24, 0],
    garage: [39.5, 4],
    pieces: [
      [3, 47, 4, 25, 4.4],
      [0, 50, 9, 20, 4.4],
      [8, 41, 6, 22, 8.2],
      [5, 44, 10, 18, 8.2],
      [16, 32, 9, 19, 11.4],
      [18, 30, 19, 20.5, 11, { low: 8.2, skin: 4 }],
      [20, 28, 0, 5, 3.6, { low: 3.1, skin: 1 }],
      [8, 42, 25, 28, 3.6, { low: 3.2, skin: 1 }],
      [23.6, 24.4, 11, 11.8, 19, { skin: 2 }],
    ],
  },
  {
    name: "black-barns",
    wide: 62,
    deep: 44,
    sites: { water: 1, inland: 2, golf: 1 },
    gardens: ["park", "still"],
    door: [16, 24],
    court: [12, 50, 7, 22],
    pieces: [
      [0, 12, 6, 34, 4.6, away(5)],
      [20, 46, 22, 34, 4.6, along(5)],
      [50, 62, 2, 30, 4.6, away(5)],
      [24, 42, 38, 44, 3.4, along(2.8)],
      [12, 20, 25, 31, 3.2, glass],
      [46, 50, 24, 29, 3.2, glass],
      [31, 35, 34, 38, 3, glass],
      [40, 41.6, 27, 29.4, 12, { skin: 2 }],
    ],
  },
  {
    name: "fools-fort",
    wide: 48,
    deep: 44,
    sites: { inland: 1, golf: 1 },
    gardens: ["straight", "palm"],
    door: [24, 0],
    formal: true,
    most: 2,
    pieces: [
      [6, 42, 8, 38, 9],
      [0, 10, 4, 14, 15],
      [38, 48, 4, 14, 12],
      [0, 10, 32, 42, 12],
      [38, 48, 32, 42, 18],
      [17, 21, 3, 9, 11],
      [27, 31, 3, 9, 11],
      [21, 27, 4, 8, 8, { low: 5 }],
      [16, 32, 17, 29, 9.8, glass],
      [21, 27, 0, 4, 0.4, { skin: 2 }],
    ],
  },
];

/** What else stands on a plot, and how wide and deep it is: part 13 of the study. */
export const SMALL = {
  "guest-house": [16, 10],
  "pool-house": [14, 6],
  "gate-lodge": [9, 7],
  "car-gallery": [28, 8],
  "garden-temple": [6, 6],
  "plant-house": [12, 6],
  stables: [28, 26],
} as const;
export type SmallName = keyof typeof SMALL;
const pillar = (left: number, front: number, top: number): Piece => [
  left,
  left + 0.6,
  front,
  front + 0.6,
  top,
  stone,
];
const SMALL_PIECES: Record<SmallName, Piece[]> = {
  "guest-house": [
    [0, 16, 2, 10, 3.6, along(2)],
    [3, 13, 0, 2, 3, { low: 2.7, skin: 1 }],
  ],
  "pool-house": [[0, 7, 0, 6, 3.4], [7, 14, 0, 6, 3.4, { low: 3, skin: 1 }], pillar(13.4, 0, 3)],
  "gate-lodge": [
    [0, 9, 1, 7, 4, along(2.4)],
    [3, 6, 0, 1.2, 3.4, away(1)],
  ],
  "car-gallery": [
    [0, 28, 0.6, 8, 4],
    [1, 27, 0, 0.6, 3.6, glass],
  ],
  "garden-temple": [
    [0, 6, 0, 6, 4.8, along(1.4, { low: 4, skin: 1 })],
    ...[0.2, 5.2].flatMap((a) => [0.2, 5.2].map((b) => pillar(a, b, 4))),
  ],
  "plant-house": [[0, 12, 0, 6, 3, along(2, glass)]],
  stables: [
    [0, 28, 18, 26, 4.5, along(3)],
    [0, 8, 0, 18, 4.5, away(3)],
    [12, 16, 20, 24, 9, along(1.6)],
  ],
};

/** What belongs to everybody, or to nobody: see `richplaces.ts`. */
const PUBLIC: readonly Pick<House, "name" | "wide" | "deep" | "pieces">[] = [
  {
    // One wing for golf and one to eat in, with the hall and a clock between them, and a glass wall that looks over the course.
    name: "country-club",
    wide: 60,
    deep: 34,
    pieces: [
      [20, 40, 3, 25, 9, along(4)],
      [0, 22, 6, 22, 5.4, along(3.4)],
      [38, 60, 6, 22, 5.4, along(3.4)],
      [26, 34, 0, 4, 5, away(1.8, { low: 4.4 })],
      [27, 33, 11, 17, 17, along(3)],
      [21, 39, 25, 28, 7, glass],
      [0, 60, 25, 27.4, 3.6, { low: 3.2, skin: 1 }],
      pillar(26.3, 0.3, 4.4),
      pillar(33.1, 0.3, 4.4),
    ],
  },
  {
    name: "palm-house",
    wide: 50,
    deep: 20,
    pieces: [
      [0, 50, 3, 17, 5.4, along(4.6, glass)],
      [17, 33, 0, 20, 9, away(5, glass)],
      [22, 28, 7, 13, 16, along(2, glass)],
    ],
  },
];

/** Metres that a building stands up without its roof: what its highest part needs. */
const tallest = (pieces: readonly Piece[]): number => Math.max(...pieces.map((p) => p[4]));
const partOf =
  (wide: number, deep: number) =>
  ([left, right, front, back, top, more = {}]: Piece): Part => ({
    ...{ x0: left / wide, x1: right / wide, y0: front / deep, y1: back / deep },
    ...{ z0: 0, z1: 1, cap: top },
    ...more,
  });

type Drawn = Pick<House, "name" | "wide" | "deep" | "pieces">;
const all: readonly Drawn[] = [
  ...HOUSES,
  ...(Object.keys(SMALL) as SmallName[]).map((name): Drawn => {
    const [wide, deep] = SMALL[name];
    return { name, wide, deep, pieces: SMALL_PIECES[name] };
  }),
  ...PUBLIC,
];
const heights = new Map(all.map(({ name, pieces }) => [name, tallest(pieces)]));
/** How high a building of this name has to be put up, or its parts lose their top. */
export const heightOf = (name: string): number => heights.get(name) ?? 8;

/** They never come up by chance: only `mansions.ts` puts them up. */
export const MANSIONS: Design[] = all.map(({ name, wide, deep, pieces }) => ({
  name,
  zones: {},
  parts: pieces.map(partOf(wide, deep)),
}));
