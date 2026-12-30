/**
 * Who stands in the holes, and what tells you what he is worth. A head has its neck at 0, 0, 0 and looks to the player; what hangs
 * below is his uniform. Head and uniform are two things: he looks up at you, and his uniform hangs straight down in the hole.
 */
import type { Colour, Point } from "@games/stage";
import type { Hammer, HammerId } from "./hammers";
import { cap, HATS, type HatId } from "./hats";
import { balls, bent, INK, inside, type Piece, WHITE } from "./pieces";
import { ball, joined, lathe, moved, ring, rod, type Shape, star } from "./shapes";

/** How far from its middle to its edge the big button is. */
export const BUTTON_WIDE = 4.7;
/** From the neck to the top of the head, without a cap, and where a cap stands on it. */
export const HEAD_HIGH = 12.2;
export const CAP_AT = 10;

export interface Paint {
  uniform: Colour;
  riot: Colour;
  nurse: Colour;
  gold: Colour;
}
export const PAINT: Paint = {
  ...{ uniform: "#33508c", riot: "#2a3038", nurse: "#e7a3b4", gold: "#e9b03c" },
};
/** What somebody took from their shelf. */
export interface Dress {
  hammer: Hammer;
  hat: HatId;
}

/** What a bonk can be worth, as brass numbers in front of a hole. */
export const WORTHS = [10, 20, 40, 50, 100, 200] as const;
export type Worth = (typeof WORTHS)[number];
type Bodies = "copbody" | "riotbody" | "chiefbody" | "nursebody";
type Faces = "awake" | "kind" | "scared" | "out";
type Caps = "cap" | "helmet" | "goldcap" | "nursecap";
export type Name =
  | ("cop" | "riot" | "chief" | "nurse")
  | (Bodies | Faces | Caps)
  | ("hand" | "hammer" | "star" | "bit" | "heart" | "gauge" | "button" | "buttonlit")
  | `n${Worth}`;

/** Something that a drawer has besides, so one drawer can show all hammers or hats. */
export type Extra = `hammer ${HammerId}` | `hat ${HatId}`;

const torso = (colour: Colour, gold: Colour): Piece[] => [
  {
    colour,
    shape: lathe([
      [5.1, -26],
      [5.5, -12],
      [5.5, -7],
      [4.9, -3.4],
      [3.6, -1.2],
      [3.1, 0.6],
      [3.1, 3],
    ]),
  },
  {
    colour: gold,
    cloth: "gold",
    shape: balls(
      [-6.5, -10, -13.5].map((y) => [[0, y, 5.5], 0.6] as const),
      10,
    ),
  },
];
const badge = (gold: Colour): Piece => ({
  colour: gold,
  cloth: "gold",
  shape: moved(star(1.5, 0.5), [-2.9, -7.4, 4.9]),
});
const HEAD: Piece[] = [
  {
    colour: "#ffffff",
    cloth: "skin",
    shape: joined([
      ball([0, 6.2, 0], [5.7, 6, 5.4], 30),
      ball([-5.6, 6, 0], [1.1, 1.7, 1.3], 14),
      ball([5.6, 6, 0], [1.1, 1.7, 1.3], 14),
    ]),
  },
  // A nose that you can see from far away.
  { colour: "#e58b76", cloth: "rubber", shape: ball([0, 5.2, 5.9], [1.45, 1.3, 1.4], 16) },
];

const eyes = (white: Point, black: number, look: number): Piece[] => [
  {
    colour: WHITE,
    cloth: "rubber",
    shape: balls(
      [-2.15, 2.15].map((x) => [[x, 7.6, 4.4], white] as const),
      16,
    ),
  },
  {
    colour: INK,
    cloth: "ink",
    shape: balls(
      [-2.05, 2.05].map((x) => [[x, 7.6 + look, 4.4 + white[2] - 0.12], black] as const),
      12,
    ),
  },
];
const brows = (in_: number, out: number): Piece => ({
  colour: "#4a3324",
  shape: joined(
    [-1, 1].map((s) => rod([s * 1, in_, 5.6], [s * 3.5, out, 4.5], 0.42, { around: 8 })),
  ),
});
const heart = (size: number, at: Point, thick = 0.68): Shape =>
  joined([
    ball([at[0] - 0.7 * size, at[1] + 0.5 * size, at[2]], [size, size, size * thick], 16),
    ball([at[0] + 0.7 * size, at[1] + 0.5 * size, at[2]], [size, size, size * thick], 16),
    moved(
      lathe([
        [0, -1.65 * size],
        [0.62 * size, -0.85 * size],
        [1.3 * size, 0],
        [0.9 * size, 0.7 * size],
        [0, 0.85 * size],
      ]),
      at,
    ),
  ]);

const STAR: Piece[] = [{ colour: "#ffd23f", cloth: "rubber", shape: star(1.7, 0.6) }];

/** The top of a button, that lies flat. */
const dome = lathe(
  Array.from({ length: 10 }, (_, k) => {
    const a = (k / 9) * (Math.PI / 2);
    return [Math.cos(a) * BUTTON_WIDE, Math.sin(a) * 3.4] as const;
  }),
  40,
);

/** Digits of bent brass, 3 cm high, with their middle at 0. */
const DIGITS: Record<string, readonly (readonly [number, number])[]> = {
  "0": Array.from({ length: 13 }, (_, k) => {
    const a = (k / 12) * Math.PI * 2;
    return [Math.sin(a) * 0.85, Math.cos(a) * 1.5] as const;
  }),
  "1": [
    [-0.55, 0.9],
    [0.15, 1.5],
    [0.15, -1.5],
  ],
  "2": [
    [-0.8, 0.8],
    [-0.45, 1.4],
    [0.3, 1.5],
    [0.8, 0.9],
    [0.6, 0.1],
    [-0.8, -1.5],
    [0.85, -1.5],
  ],
  "4": [
    [0.45, -1.5],
    [0.45, 1.5],
    [-0.9, -0.55],
    [0.95, -0.55],
  ],
  "5": [
    [0.75, 1.5],
    [-0.7, 1.5],
    [-0.75, 0.2],
    [0.2, 0.4],
    [0.8, -0.2],
    [0.75, -0.95],
    [0.1, -1.5],
    [-0.8, -1.2],
  ],
};
const numeral = (n: number): Piece[] => {
  const text = String(n);
  const shape = joined(
    [...text].map((digit, k) => {
      const x = (k - (text.length - 1) / 2) * 2.45;
      return bent(
        (DIGITS[digit] ?? []).map(([dx, dy]): Point => [x + dx, dy, 0]),
        0.36,
      );
    }),
  );
  return [{ colour: "#ffffff", cloth: "glow", shape }];
};

export function toys(paint: Paint, { hammer, hat }: Dress): Record<Name, Piece[]> {
  const { uniform, riot, nurse, gold } = paint;
  return {
    copbody: [...torso(uniform, gold), badge(gold)],
    riotbody: torso(riot, "#59626d"),
    chiefbody: [
      ...torso(uniform, gold),
      badge(gold),
      {
        colour: gold,
        cloth: "gold",
        shape: balls(
          [-4.6, 4.6].map(
            (x) =>
              [
                [x, -3.2, 0],
                [1.6, 0.7, 2.4],
              ] as const,
          ),
          12,
        ),
      },
    ],
    nursebody: torso(nurse, WHITE),
    cop: HEAD,
    riot: [
      ...HEAD,
      // The strap of his helmet.
      {
        colour: riot,
        shape: bent(
          [
            [-5, 4, 1.4],
            [-3, 1, 3.4],
            [0, 0.2, 4],
            [3, 1, 3.4],
            [5, 4, 1.4],
          ],
          0.4,
        ),
      },
    ],
    chief: [
      ...HEAD,
      {
        colour: "#8d8378",
        shape: bent(
          [
            [-4, 3.1, 4.4],
            [-2, 3.9, 5.6],
            [0, 3.6, 6],
            [2, 3.9, 5.6],
            [4, 3.1, 4.4],
          ],
          0.85,
        ),
      },
    ],
    nurse: [
      ...HEAD,
      // Two buns of hair, so you know her from her outline too.
      {
        colour: "#a4502a",
        shape: joined([
          ball([-6.2, 9, -0.8], 2.7, 18),
          ball([6.2, 9, -0.8], 2.7, 18),
          ball([0, 7.3, -1.3], [6, 5.1, 5.2], 26),
        ]),
      },
      {
        colour: "#e58b76",
        shape: balls(
          [-3.7, 3.7].map(
            (x) =>
              [
                [x, 4.7, 4.1],
                [1, 0.8, 0.6],
              ] as const,
          ),
          12,
        ),
      },
    ],
    awake: [
      ...eyes([1.5, 1.7, 1.1], 0.75, 0),
      brows(9.4, 10),
      {
        colour: "#7c2f2a",
        shape: bent(
          [
            [-1.9, 3, 5],
            [-0.9, 2.3, 5.4],
            [0.9, 2.3, 5.4],
            [1.9, 3, 5],
          ],
          0.36,
        ),
      },
    ],
    // The nurse means well, and you have to see that at once.
    kind: [
      ...eyes([1.4, 1.75, 1.1], 0.95, 0.1),
      {
        colour: "#7a3b1f",
        shape: joined(
          [-1, 1].map((s) =>
            bent(
              [
                [s * 1.3, 10.4, 5],
                [s * 2.4, 10.9, 4.5],
                [s * 3.6, 10.2, 3.9],
              ],
              0.28,
            ),
          ),
        ),
      },
      {
        colour: "#c23b4e",
        cloth: "rubber",
        shape: bent(
          [
            [-2.5, 3.6, 4.7],
            [-1.4, 2.4, 5.2],
            [0, 2, 5.4],
            [1.4, 2.4, 5.2],
            [2.5, 3.6, 4.7],
          ],
          0.42,
        ),
      },
    ],
    // He sees it coming.
    scared: [
      ...eyes([1.9, 2.2, 1.2], 0.5, 0.9),
      brows(10.6, 9.6),
      { colour: "#5d1f1d", cloth: "ink", shape: ball([0, 2.3, 5], [1.3, 1.1, 0.6], 14) },
    ],
    // Two crosses, and his tongue out.
    out: [
      {
        colour: INK,
        cloth: "ink",
        shape: joined(
          [-2.3, 2.3].flatMap((x) => [
            rod([x - 1.2, 6.4, 5.1], [x + 1.2, 8.8, 4.7], 0.4, { around: 8 }),
            rod([x + 1.2, 6.4, 5.1], [x - 1.2, 8.8, 4.7], 0.4, { around: 8 }),
          ]),
        ),
      },
      { colour: "#5d1f1d", cloth: "ink", shape: ball([0, 2.5, 5], [1.9, 1.1, 0.6], 14) },
      { colour: "#e9788a", cloth: "rubber", shape: ball([0.5, 1.6, 5.5], [0.9, 1.4, 0.6], 14) },
    ],
    cap: HATS[hat].pieces(),
    goldcap: cap(WHITE, gold, gold),
    // The visor is up, or you would not see his face.
    helmet: [
      inside(6.2, -0.55),
      {
        colour: riot,
        cloth: "rubber",
        shape: lathe([
          [6.2, -0.6],
          [6.5, 0.6],
          [6.1, 2.6],
          [4.6, 4.5],
          [2.2, 5.6],
          [0, 5.9],
        ]),
      },
      { colour: "#8fd0ee", cloth: "rubber", shape: ball([0, 2.3, 3.8], [5.3, 1.6, 3.6], 24) },
      {
        colour: WHITE,
        shape: lathe([
          [6.32, -0.5],
          [6.56, 0.5],
        ]),
      },
    ],
    // A heart and no cross: that one is a protected sign.
    nursecap: [
      inside(4.6, -0.35),
      {
        colour: WHITE,
        shape: lathe([
          [4.6, -0.4],
          [5, 2.6],
          [4.5, 3.4],
          [0, 3.7],
        ]),
      },
      { colour: "#d8434e", cloth: "rubber", shape: heart(0.85, [0, 1.5, 4.7], 0.55) },
    ],
    hand: [
      {
        colour: WHITE,
        shape: balls(
          [
            [
              [0, 0.3, 0],
              [2, 1.3, 1.5],
            ],
            [
              [-1.3, 0, 1.3],
              [0.72, 0.85, 1],
            ],
            [
              [0, 0, 1.3],
              [0.72, 0.85, 1],
            ],
            [
              [1.3, 0, 1.3],
              [0.72, 0.85, 1],
            ],
          ],
          14,
        ),
      },
    ],
    hammer: hammer.pieces,
    star: STAR,
    /** What comes off this hammer. */
    bit: hammer.bit ?? STAR,
    heart: [{ colour: "#ef4458", cloth: "rubber", shape: heart(1.75, [0, 0, 0]) }],
    /** The big one: dull as long as it is not loaded, and then it gives light. */
    button: [{ colour: "#a3271c", cloth: "rubber", shape: dome }],
    buttonlit: [{ colour: "#ffffff", cloth: "glow", shape: dome }],
    /** It fills up around the hole while he climbs. Its size is that of a hole: the drawer sets it. */
    gauge: [{ colour: "#ffffff", cloth: "glow", shape: ring(1, 0.075, 56) }],
    ...(Object.fromEntries(WORTHS.map((n) => [`n${n}`, numeral(n)])) as Record<
      `n${Worth}`,
      Piece[]
    >),
  };
}
