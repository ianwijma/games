/**
 * What stands in the holes, and what comes down on it. A head has its neck at 0, 0, 0 and looks to the player; what hangs below
 * is his uniform. A hammer has its grip there, and its head lies 27 cm away from the player.
 */
import type { Colour, Point } from "@games/stage";
import { ball, joined, lathe, moved, rod, type Shape, sized, star } from "./shapes";

/** `skin` takes the colour of whoever it is. */
export type Cloth = "plush" | "rubber" | "gold" | "skin" | "ink";
export interface Piece {
  shape: Shape;
  colour: Colour;
  cloth?: Cloth;
}

/** How far the middle of the hammer's head is from the grip, how high it is and how thick. */
export const HAMMER = { long: 27, high: 12, r: 5.4 } as const;
/** From the neck to the top of the head, without a cap. */
export const HEAD_HIGH = 12.2;
/** Where a cap stands on it. */
export const CAP_AT = 10;

export interface Paint {
  uniform: Colour;
  riot: Colour;
  nurse: Colour;
  gold: Colour;
  hammer: readonly [head: Colour, bands: Colour, handle: Colour];
}
export const PAINT: Paint = {
  uniform: "#33508c",
  riot: "#2a3038",
  nurse: "#e7a3b4",
  gold: "#e9b03c",
  hammer: ["#d8483a", "#f3ead8", "#e2c08a"],
};

const WHITE: Colour = "#f6f2ea";
const INK: Colour = "#17130f";
const SKIN: Colour = "#ffffff";

const round = (at: Point, size: number | Point, around?: number) => ball(at, size, around);
/** A bent line of little rods, for a mouth or a moustache. */
const bent = (points: readonly Point[], r: number) =>
  joined(points.slice(1).map((p, i) => rod(points[i] as Point, p, r, { around: 8 })));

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
    shape: joined([-6.5, -10, -13.5].map((y) => round([0, y, 5.5], 0.6, 10))),
  },
];
const head: Piece[] = [
  {
    colour: SKIN,
    cloth: "skin",
    shape: joined([
      round([0, 6.2, 0], [5.7, 6, 5.4], 30),
      round([-5.6, 6, 0], [1.1, 1.7, 1.3], 14),
      round([5.6, 6, 0], [1.1, 1.7, 1.3], 14),
    ]),
  },
  // A nose that you can see from far away.
  { colour: "#e58b76", cloth: "rubber", shape: round([0, 5.2, 5.9], [1.45, 1.3, 1.4], 16) },
];
const badge = (gold: Colour): Piece => ({
  colour: gold,
  cloth: "gold",
  shape: moved(star(1.5, 0.5), [-2.9, -7.4, 4.9]),
});

const eyes = (white: Point, black: number, look: number): Piece[] => [
  {
    colour: WHITE,
    cloth: "rubber",
    shape: joined([-2.15, 2.15].map((x) => round([x, 7.6, 4.4], white, 16))),
  },
  {
    colour: INK,
    cloth: "ink",
    shape: joined(
      [-2.05, 2.05].map((x) => round([x, 7.6 + look, 4.4 + white[2] - 0.12], black, 12)),
    ),
  },
];
const brows = (in_: number, out: number): Piece => ({
  colour: "#4a3324",
  shape: joined(
    [-1, 1].map((s) => rod([s * 1, in_, 5.6], [s * 3.5, out, 4.5], 0.42, { around: 8 })),
  ),
});

/** A head and what is below it are two things: he looks up at you, and his uniform hangs straight down in the hole. */
export type Name =
  | "cop"
  | "riot"
  | "chief"
  | "nurse"
  | "copbody"
  | "riotbody"
  | "chiefbody"
  | "nursebody"
  | "awake"
  | "kind"
  | "scared"
  | "out"
  | "cap"
  | "helmet"
  | "goldcap"
  | "nursecap"
  | "hand"
  | "hammer"
  | "star"
  | "heart";

/** The dark inside of a cap: it flies, and then you see it from below. */
const inside = (r: number, y: number): Piece => ({
  colour: "#241d1a",
  shape: lathe([
    [0, y],
    [r, y],
  ]),
});
/** A cap with a peak: 0 is where it stands on the head. It stands a bit to the back, so his eyes stay free. */
const cap = (cloth: Colour, band: Colour, gold: Colour): Piece[] => [
  inside(4.5, -0.55),
  {
    colour: cloth,
    shape: lathe([
      [4.5, -0.6],
      [4.6, 1.3],
      [6.1, 2.5],
      [6, 3.4],
      [4, 4.1],
      [0, 4.3],
    ]),
  },
  {
    colour: band,
    cloth: "rubber",
    shape: lathe([
      [4.68, -0.5],
      [4.72, 1.1],
    ]),
  },
  {
    colour: "#1c1a1c",
    cloth: "rubber",
    shape: moved(sized(round([0, 0, 0], 1), [4, 0.5, 2.3]), [0, 0.2, 4]),
  },
  { colour: gold, cloth: "gold", shape: moved(star(1.5, 0.6), [0, 1.3, 5.5]) },
];

export function toys(paint: Paint = PAINT): Record<Name, Piece[]> {
  const { uniform, riot, nurse, gold } = paint;
  const [red, bands, wood] = paint.hammer;
  const { long, high, r } = HAMMER;
  const half = high / 2;
  return {
    copbody: [...torso(uniform, gold), badge(gold)],
    riotbody: torso(riot, "#59626d"),
    chiefbody: [
      ...torso(uniform, gold),
      badge(gold),
      {
        colour: gold,
        cloth: "gold",
        shape: joined([-4.6, 4.6].map((x) => round([x, -3.2, 0], [1.6, 0.7, 2.4], 12))),
      },
    ],
    nursebody: torso(nurse, WHITE),
    cop: head,
    riot: [
      ...head,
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
      ...head,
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
      ...head,
      // Two buns of hair, so you know her from her outline too.
      {
        colour: "#a4502a",
        shape: joined([
          round([-6.2, 9, -0.8], 2.7, 18),
          round([6.2, 9, -0.8], 2.7, 18),
          moved(sized(round([0, 0, 0], 1, 26), [6, 5.1, 5.2]), [0, 7.3, -1.3]),
        ]),
      },
      {
        colour: "#e58b76",
        shape: joined([-3.7, 3.7].map((x) => round([x, 4.7, 4.1], [1, 0.8, 0.6], 12))),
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
          [-1, 1].flatMap((s) => [
            rod([s * 1.3, 10.4, 5], [s * 2.4, 10.9, 4.5], 0.28, { around: 8 }),
            rod([s * 2.4, 10.9, 4.5], [s * 3.6, 10.2, 3.9], 0.28, { around: 8 }),
          ]),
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
      { colour: "#5d1f1d", cloth: "ink", shape: round([0, 2.3, 5], [1.3, 1.1, 0.6], 14) },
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
      { colour: "#5d1f1d", cloth: "ink", shape: round([0, 2.5, 5], [1.9, 1.1, 0.6], 14) },
      { colour: "#e9788a", cloth: "rubber", shape: round([0.5, 1.6, 5.5], [0.9, 1.4, 0.6], 14) },
    ],
    cap: cap(uniform, "#1d2c52", gold),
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
      {
        colour: "#8fd0ee",
        cloth: "rubber",
        shape: moved(sized(round([0, 0, 0], 1, 24), [5.3, 1.6, 3.6]), [0, 2.3, 3.8]),
      },
      {
        colour: WHITE,
        shape: lathe([
          [6.32, -0.5],
          [6.56, 0.5],
        ]),
      },
    ],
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
      {
        colour: "#d8434e",
        cloth: "rubber",
        shape: joined([
          round([-0.62, 1.9, 4.75], [0.85, 0.8, 0.5], 12),
          round([0.62, 1.9, 4.75], [0.85, 0.8, 0.5], 12),
          rod([0, 0.8, 4.65], [0, 1.6, 4.75], 0.62, { around: 10 }),
        ]),
      },
    ],
    hand: [
      {
        colour: WHITE,
        shape: joined([
          round([0, 0.3, 0], [2, 1.3, 1.5], 16),
          ...[-1.3, 0, 1.3].map((x) => round([x, 0, 1.3], [0.72, 0.85, 1], 10)),
        ]),
      },
    ],
    hammer: [
      {
        colour: red,
        cloth: "rubber",
        shape: moved(
          joined([
            lathe([
              [0, -half],
              [r - 0.7, -half],
              [r - 0.15, -half + 0.25],
              [r, -half + 0.9],
            ]),
            lathe([
              [r, -half + 0.9],
              [r * 0.93, 0],
              [r, half - 0.9],
            ]),
            lathe([
              [r, half - 0.9],
              [r - 0.15, half - 0.25],
              [r - 0.7, half],
              [0, half],
            ]),
          ]),
          [0, 0, -long],
        ),
      },
      {
        colour: bands,
        cloth: "rubber",
        shape: moved(
          joined(
            [-1, 1].map((s) =>
              lathe([
                [r - 0.2, s * 3.4 - 0.8],
                [r + 0.2, s * 3.4 - 0.6],
                [r + 0.2, s * 3.4 + 0.6],
                [r - 0.2, s * 3.4 + 0.8],
              ]),
            ),
          ),
          [0, 0, -long],
        ),
      },
      {
        colour: wood,
        cloth: "rubber",
        shape: rod([0, 0, 2], [0, 0, -long + 3], 1.15, { around: 16 }),
      },
      { colour: red, cloth: "rubber", shape: rod([0, 0, 2.4], [0, 0, -5], 1.45, { around: 16 }) },
    ],
    star: [{ colour: "#ffd23f", cloth: "rubber", shape: star(1.7, 0.6) }],
    heart: [
      {
        colour: "#ef4458",
        cloth: "rubber",
        shape: joined([
          round([-1.25, 0.9, 0], [1.75, 1.75, 1.2], 18),
          round([1.25, 0.9, 0], [1.75, 1.75, 1.2], 18),
          lathe([
            [0, -2.9],
            [1.1, -1.5],
            [2.3, 0],
            [1.6, 1.2],
            [0, 1.5],
          ]),
        ]),
      },
    ],
  };
}
