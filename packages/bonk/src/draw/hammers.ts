/**
 * What comes down on them. A hammer has its grip at 0, 0, 0 and its head 27 cm away from the player, with the side that hits below.
 * Every one feels and sounds in its own way, and none of them is better: a record stays a record.
 */
import type { Colour, Point } from "@games/stage";
import {
  CRUST,
  DOUGH,
  type Feel,
  GOLD,
  HEAVY,
  METAL,
  PUNCH,
  QUACK,
  RUBBER,
  SQUEAKY,
  WET,
  WOOD,
} from "../feel";
import { away, balls, bent, INK, type Piece, WHITE, WOODEN } from "./pieces";
import { ball, joined, lathe, moved, rod, type Shape, sized } from "./shapes";

/** How far the middle of its head is from the grip. */
export const LONG = 27;

export interface Hammer {
  id: string;
  name: string;
  feel: Feel;
  /** How high its head is. */
  high: number;
  pieces: Piece[];
}

const R = 5.4;
/** A round block of wood or rubber that hits with its flat end. */
const drum = (r: number, high: number, waist = 0.93): Shape => {
  const half = high / 2;
  return joined([
    lathe([
      [0, -half],
      [r - 0.7, -half],
      [r - 0.15, -half + 0.25],
      [r, -half + 0.9],
    ]),
    lathe([
      [r, -half + 0.9],
      [r * waist, 0],
      [r, half - 0.9],
    ]),
    lathe([
      [r, half - 0.9],
      [r - 0.15, half - 0.25],
      [r - 0.7, half],
      [0, half],
    ]),
  ]);
};
const band = (r: number, y: number, wide = 0.7): Shape =>
  lathe([
    [r - 0.2, y - wide - 0.2],
    [r + 0.2, y - wide],
    [r + 0.2, y + wide],
    [r - 0.2, y + wide + 0.2],
  ]);
/** A stick with something soft around it where you hold it. */
const stick = (colour: Colour, grip: Colour, to = 3, r = 1.15): Piece[] => [
  { colour, cloth: "rubber", shape: rod([0, 0, 2], [0, 0, -LONG + to], r, { around: 16 }) },
  { colour: grip, cloth: "rubber", shape: rod([0, 0, 2.4], [0, 0, -5], r + 0.3, { around: 16 }) },
];
const mallet = (
  head: Colour,
  bands: Colour,
  wood: Colour,
  cloth: Piece["cloth"] = "rubber",
): Piece[] => [
  { colour: head, cloth, shape: away(drum(R, 12), LONG) },
  { colour: bands, cloth, shape: away(joined([band(R, -3.4), band(R, 3.4)]), LONG) },
  ...stick(wood, head),
];

/** A toy with folds, that lets its air out. */
const bellows = (): Piece[] => {
  const folds: [number, number][] = [];
  for (let k = 0; k <= 8; k++) folds.push([k % 2 === 0 ? 4.3 : 5.5, -3.4 + (k / 8) * 6.8]);
  return [
    { colour: "#f7c431", cloth: "rubber", shape: away(lathe(folds, 32), LONG) },
    {
      colour: "#2f9fd8",
      cloth: "rubber",
      shape: away(joined([-1, 1].map((s) => moved(drum(5.6, 2.8, 1), [0, s * 4.5, 0]))), LONG),
    },
    ...stick("#e8503c", "#2f9fd8"),
  ];
};

const pan = (): Piece[] => [
  {
    colour: "#3a3e45",
    cloth: "gold",
    shape: away(
      joined([
        lathe(
          [
            [0, -1.3],
            [6.4, -1.3],
            [7.3, -0.6],
            [8, 1.9],
          ],
          36,
        ),
        lathe(
          [
            [8, 1.9],
            [7.6, 1.9],
            [6.9, -0.4],
            [6.2, -0.8],
            [0, -0.8],
          ],
          36,
        ),
      ]),
      LONG,
    ),
  },
  {
    colour: "#3a3e45",
    cloth: "gold",
    shape: rod([0, 0.6, -6], [0, 0.9, -19.5], 0.8, { around: 12 }),
  },
  {
    colour: "#6b3f22",
    cloth: "rubber",
    shape: rod([0, 0, 2.4], [0, 0.5, -8], 1.3, { around: 14 }),
  },
  // Somebody was having breakfast.
  {
    colour: "#fbf8f0",
    cloth: "rubber",
    shape: away(ball([0.5, -0.5, 0.4], [3.5, 0.5, 3], 20), LONG),
  },
  {
    colour: "#f7b521",
    cloth: "rubber",
    shape: away(ball([0.4, -0.2, 0.2], [1.5, 0.9, 1.5], 16), LONG),
  },
];

const baguette = (): Piece[] => {
  const long = 22;
  const crumb: Shape = rod([0, 0, 1.5], [0, 0, -long * 1.5], 1, { around: 20 });
  return [
    { colour: "#c98a3e", shape: sized(crumb, [2.9, 2.6, 1]) },
    {
      colour: "#f1d9a6",
      shape: joined(
        Array.from({ length: 5 }, (_, k) => {
          const z = -9 - k * 5;
          return bent(
            [
              [-1.9, 1.9, z + 1.2],
              [0, 2.55, z],
              [1.9, 1.9, z - 1.2],
            ],
            0.42,
          );
        }),
      ),
    },
  ];
};

const fish = (): Piece[] => [
  { colour: "#5f8fb0", cloth: "rubber", shape: ball([0, 0, -LONG + 3], [3, 4.2, 10.5], 26) },
  { colour: "#dfe9ee", cloth: "rubber", shape: ball([0, -1.1, -LONG + 3], [2.7, 3.4, 9.8], 26) },
  {
    colour: "#3f6f92",
    cloth: "rubber",
    shape: joined([
      ball([0, 4.2, -LONG + 3], [0.6, 3, 2.6], 14),
      ball([0, 0, -7.5], [0.6, 4.6, 2.2], 14),
      rod([0, 0, 2.4], [0, 0, -15], 1.3, { around: 14 }),
    ]),
  },
  {
    colour: WHITE,
    cloth: "rubber",
    shape: balls([
      [[-2.5, 1.4, -LONG - 3.4], 1.1],
      [[2.5, 1.4, -LONG - 3.4], 1.1],
    ]),
  },
  {
    colour: INK,
    cloth: "ink",
    shape: balls(
      [
        [[-3.3, 1.5, -LONG - 3.6], 0.5],
        [[3.3, 1.5, -LONG - 3.6], 0.5],
      ],
      10,
    ),
  },
];

const gavel = (): Piece[] => [
  { colour: "#6e3b1e", cloth: "rubber", shape: away(drum(4.3, 11, 0.8), LONG) },
  {
    colour: "#e4b14a",
    cloth: "gold",
    shape: away(joined([band(3.9, -2.1, 0.4), band(3.9, 2.1, 0.4)]), LONG),
  },
  {
    colour: "#6e3b1e",
    cloth: "rubber",
    shape: joined([
      rod([0, 0, 1], [0, 0, -LONG + 3], 0.85, { around: 14 }),
      ball([0, 0, 2], 1.5, 16),
    ]),
  },
];

const donut = (): Piece[] => {
  const round = (r: number, thick: number, high: number, up: number, from: number, to: number) =>
    lathe(
      Array.from({ length: 13 }, (_, k) => {
        const a = from + ((to - from) * k) / 12;
        return [r + Math.cos(a) * thick, up + Math.sin(a) * high] as const;
      }),
      36,
    );
  const sprinkles: [Colour, number][] = [
    ["#ffd23f", 0],
    ["#4fb3e8", 1],
    ["#ffffff", 2],
  ];
  return [
    { colour: "#d39a52", shape: away(round(4.6, 2.9, 2.6, 0, -Math.PI, Math.PI), LONG) },
    {
      colour: "#ef7fae",
      cloth: "rubber",
      shape: away(round(4.6, 3.05, 2.75, 0.15, 0.1, Math.PI - 0.1), LONG),
    },
    ...sprinkles.map(
      ([colour, k]): Piece => ({
        colour,
        cloth: "rubber",
        shape: away(
          joined(
            Array.from({ length: 5 }, (_, n) => {
              const a = ((n * 3 + k) / 15) * Math.PI * 2;
              const [x, z, t] = [
                Math.cos(a) * (4.2 + (n % 2)),
                Math.sin(a) * (4.2 + (n % 2)),
                a * 2.7,
              ];
              const [dx, dz] = [Math.cos(t) * 0.55, Math.sin(t) * 0.55];
              return rod([x - dx, 2.85, z - dz], [x + dx, 2.85, z + dz], 0.24, { around: 7 });
            }),
          ),
          LONG,
        ),
      }),
    ),
    ...stick("#f3ead8", "#ef7fae", 6.5, 0.9),
  ];
};

const glove = (): Piece[] => {
  const coil: Point[] = Array.from({ length: 41 }, (_, k) => {
    const a = (k / 40) * Math.PI * 12;
    return [Math.cos(a) * 1.9, Math.sin(a) * 1.9, -7 - (k / 40) * 12];
  });
  return [
    {
      colour: "#d23a2e",
      cloth: "rubber",
      shape: joined([
        ball([0, 0, -LONG - 0.6], [5.1, 5, 5.6], 26),
        ball([4.2, 0.6, -LONG + 2.6], [2, 2.4, 3], 18),
      ]),
    },
    {
      colour: WHITE,
      cloth: "rubber",
      shape: joined([
        rod([0, 0, -LONG + 7.4], [0, 0, -LONG + 4.2], 3.4, { flat: true, around: 22 }),
      ]),
    },
    { colour: "#b9c0c8", cloth: "gold", shape: bent(coil, 0.42, 7) },
    {
      colour: "#3b3f49",
      cloth: "rubber",
      shape: rod([0, 0, 2.4], [0, 0, -7], 1.5, { around: 14 }),
    },
  ];
};

const duck = (): Piece[] => [
  {
    colour: "#ffd33d",
    cloth: "rubber",
    shape: away(
      balls(
        [
          [
            [0, -1, 0],
            [4.8, 4.4, 5.8],
          ],
          [
            [0, 4.6, 2.6],
            [3.4, 3.3, 3.3],
          ],
          [
            [0, 0.8, -5.6],
            [1.8, 1.4, 2.2],
          ],
        ],
        22,
      ),
      LONG,
    ),
  },
  { colour: "#f0862c", cloth: "rubber", shape: away(ball([0, 4, 6], [2, 0.75, 1.9], 14), LONG) },
  {
    colour: INK,
    cloth: "ink",
    shape: away(
      balls(
        [
          [[-1.7, 5.7, 5.1], 0.5],
          [[1.7, 5.7, 5.1], 0.5],
        ],
        10,
      ),
      LONG,
    ),
  },
  ...stick("#4fb3e8", "#f0862c", 6, 0.95),
];

/** Round, and it says nothing: a sign of a real street has eight corners and a word. */
const sign = (): Piece[] => [
  { colour: "#c7ccd2", cloth: "gold", shape: away(drum(7.6, 1.6, 1), LONG) },
  { colour: "#d8362c", cloth: "rubber", shape: away(ball([0, 0.7, 0], [7, 0.3, 7], 34), LONG) },
  {
    colour: WHITE,
    cloth: "rubber",
    shape: away(rod([-4.4, 0.85, 0], [4.4, 0.85, 0], 0.9, { around: 12 }), LONG),
  },
  {
    colour: "#9aa1a9",
    cloth: "gold",
    shape: rod([0, 0, 2.4], [0, 0, -LONG + 6], 0.9, { around: 12 }),
  },
];

export const HAMMERS = {
  rubber: {
    name: "Rubber mallet",
    feel: RUBBER,
    high: 12,
    pieces: () => mallet("#d8483a", "#f3ead8", "#e2c08a"),
  },
  squeaky: { name: "Squeaky toy", feel: SQUEAKY, high: 11.6, pieces: bellows },
  heavy: {
    name: "Big wooden one",
    feel: HEAVY,
    high: 13.6,
    pieces: () => [
      { colour: "#a9713c", shape: away(drum(6.4, 13.6, 0.98), LONG) },
      {
        colour: "#5b626b",
        cloth: "gold",
        shape: away(joined([band(6.4, -4.2, 0.9), band(6.4, 4.2, 0.9)]), LONG),
      },
      ...stick(WOODEN, "#5a3a22", 4, 1.5),
    ],
  },
  pan: { name: "Frying pan", feel: METAL, high: 3, pieces: pan },
  baguette: { name: "Old bread", feel: CRUST, high: 5.2, pieces: baguette },
  donut: { name: "Doughnut", feel: DOUGH, high: 5.4, pieces: donut },
  fish: { name: "Wet fish", feel: WET, high: 8.4, pieces: fish },
  gavel: { name: "Judge's gavel", feel: WOOD, high: 11, pieces: gavel },
  duck: { name: "Bath duck", feel: QUACK, high: 10.8, pieces: duck },
  glove: { name: "Boxing glove", feel: PUNCH, high: 10, pieces: glove },
  sign: { name: "Road sign", feel: METAL, high: 1.6, pieces: sign },
  gold: {
    name: "Gold hammer",
    feel: GOLD,
    high: 12,
    pieces: () => mallet("#f0bd45", "#fff1c4", "#8c5a24", "gold"),
  },
} as const satisfies Record<
  string,
  { name: string; feel: Feel; high: number; pieces: () => Piece[] }
>;
export type HammerId = keyof typeof HAMMERS;

export const hammerOf = (id: HammerId): Hammer => {
  const { pieces, ...rest } = HAMMERS[id];
  return { id, ...rest, pieces: pieces() };
};
