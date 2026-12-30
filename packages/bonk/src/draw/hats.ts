/**
 * What an ordinary policeman has on his head. 0 is where it stands. Whoever you have to know at once keeps his own: the helmet,
 * the gold cap and the cap of the nurse.
 */
import type { Colour, Point } from "@games/stage";
import { balls, INK, type Piece, WHITE } from "./pieces";
import { ball, joined, lathe, moved, ring, rod, type Shape, sized, star } from "./shapes";

/** The dark inside: a hat flies, and then you see it from below. */
export const inside = (r: number, y: number): Piece => ({
  colour: "#241d1a",
  shape: lathe([
    [0, y],
    [r, y],
  ]),
});

/** A cap with a peak. It stands a bit to the back, so his eyes stay free. */
export const cap = (cloth: Colour, band: Colour, gold: Colour): Piece[] => [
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
  { colour: "#1c1a1c", cloth: "rubber", shape: ball([0, 0.2, 4], [4, 0.5, 2.3]) },
  { colour: gold, cloth: "gold", shape: moved(star(1.5, 0.6), [0, 1.3, 5.5]) },
];

const cone = (r: number, high: number, from = 0): [number, number][] =>
  Array.from({ length: 7 }, (_, k) => [r * (1 - k / 6) + 0.25, from + (high * k) / 6]);
/** A stripe that lies around a cone. */
const stripe = (r: number, high: number, from: number, to: number): Shape => {
  const at = (y: number) => r * (1 - y / high) + 0.25 + 0.12;
  return lathe([
    [at(from), from],
    [at(to), to],
  ]);
};

const party = (): Piece[] => [
  inside(4.3, 0),
  { colour: "#e8529a", cloth: "rubber", shape: lathe(cone(4.4, 9.5)) },
  {
    colour: "#ffd84a",
    cloth: "rubber",
    shape: joined([stripe(4.4, 9.5, 1, 2.4), stripe(4.4, 9.5, 4.1, 5.4), stripe(4.4, 9.5, 7, 8)]),
  },
  { colour: "#5fd0e6", shape: ball([0, 9.9, 0], 1.35, 16) },
];
const traffic = (): Piece[] => [
  inside(4.4, 0.1),
  { colour: "#f2701d", cloth: "rubber", shape: lathe(cone(4.2, 10, 0.6)) },
  {
    colour: WHITE,
    cloth: "rubber",
    shape: joined([stripe(4.3, 10.4, 3, 4.9), stripe(4.3, 10.4, 6.7, 8.1)]),
  },
  {
    colour: "#d95c10",
    cloth: "rubber",
    shape: joined(
      [-1, 1].flatMap((s) => [
        rod([-5.6, 0.4, s * 5.6], [5.6, 0.4, s * 5.6], 0.55, { around: 10 }),
        rod([s * 5.6, 0.4, -5.6], [s * 5.6, 0.4, 5.6], 0.55, { around: 10 }),
        sized(ball([0, 0, 0], 1, 20), [5.6, 0.45, 5.6]),
      ]),
    ),
  },
];
const chef = (): Piece[] => [
  inside(4.5, -0.4),
  {
    colour: WHITE,
    shape: joined([
      lathe([
        [4.6, -0.5],
        [4.7, 3.2],
      ]),
      ...Array.from({ length: 6 }, (_, k) => {
        const a = (k / 6) * Math.PI * 2;
        return ball([Math.cos(a) * 3.2, 4.8, Math.sin(a) * 3.2], [2.8, 2.5, 2.8], 16);
      }),
      ball([0, 6, 0], [3.8, 2.4, 3.8], 18),
    ]),
  },
];
const flowerpot = (): Piece[] => [
  inside(4.6, -0.5),
  {
    colour: "#c4633a",
    shape: joined([
      lathe([
        [4.7, -0.5],
        [5, 1.2],
        [4.7, 1.3],
        [3.6, 5.6],
        [0, 5.7],
      ]),
    ]),
  },
  {
    colour: "#3f9a4c",
    cloth: "rubber",
    shape: joined([
      rod([0, 5.4, 0], [0.4, 9.2, 0.3], 0.35, { around: 8 }),
      ball([1.5, 7, 0.2], [1.3, 0.4, 0.7], 10),
    ]),
  },
  {
    colour: "#ff7fb0",
    cloth: "rubber",
    shape: balls(
      Array.from({ length: 6 }, (_, k): [Point, number] => {
        const a = (k / 6) * Math.PI * 2;
        return [[0.4 + Math.cos(a) * 1.45, 9.8 + Math.sin(a) * 1.45, 0.4], 0.95];
      }),
      12,
    ),
  },
  { colour: "#ffd84a", cloth: "rubber", shape: ball([0.4, 9.8, 1], 0.95, 12) },
];
const propeller = (): Piece[] => [
  inside(4.8, -0.5),
  ...(["#e2453a", "#f6c431", "#3f86d8", "#48a860"] as const).map((colour, k): Piece => {
    // Four quarters of half a ball.
    const { points, triangles } = lathe(
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * (Math.PI / 2);
        return [Math.cos(a) * 4.9, -0.5 + Math.sin(a) * 4.6] as const;
      }),
      32,
    );
    const quarter = triangles.filter((_, i) => {
      const first = triangles.slice(i - (i % 3), i - (i % 3) + 3);
      const [x, z] = [0, 2].map((c) =>
        first.reduce((s, t) => s + (points[t * 6 + c] as number), 0),
      );
      return (
        Math.floor(((Math.atan2(z as number, x as number) + Math.PI * 2) / (Math.PI / 2)) % 4) === k
      );
    });
    return { colour, shape: { points, triangles: quarter } };
  }),
  {
    colour: "#d3d8de",
    cloth: "gold",
    shape: joined([rod([0, 4, 0], [0, 5.6, 0], 0.3, { around: 8 }), ball([0, 5.7, 0], 0.6, 10)]),
  },
  {
    colour: "#f6c431",
    cloth: "rubber",
    shape: balls([
      [
        [-2.3, 5.7, 0.3],
        [2.3, 0.28, 0.8],
      ],
      [
        [2.3, 5.7, -0.3],
        [2.3, 0.28, 0.8],
      ],
    ]),
  },
];
const tophat = (): Piece[] => [
  inside(4.3, -0.3),
  {
    colour: "#26222a",
    shape: joined([
      lathe([
        [4.2, -0.35],
        [6.7, -0.1],
        [6.8, 0.25],
        [4.3, 0.4],
      ]),
      lathe([
        [4.3, 0.3],
        [4.1, 3.6],
        [4.6, 7.4],
      ]),
      lathe([
        [4.6, 7.4],
        [0, 7.5],
      ]),
    ]),
  },
  {
    colour: "#b3312d",
    cloth: "rubber",
    shape: lathe([
      [4.42, 0.5],
      [4.3, 2.1],
    ]),
  },
];
/** It fell on his head. */
const icecream = (): Piece[] => [
  {
    colour: "#f6b7c8",
    cloth: "rubber",
    shape: joined([
      ball([0, 0.9, 0], [5, 3.6, 5], 24),
      ball([3.1, -0.6, 3], [1.2, 1.9, 1], 12),
      ball([-3.6, -0.4, 2.2], [1.1, 1.5, 1], 12),
    ]),
  },
  {
    colour: "#d9a157",
    shape: moved(
      lathe([
        [4.1, 0],
        [3.3, 2.6],
        [2.2, 5.6],
        [0.2, 9.8],
      ]),
      [0, 3.1, 0],
    ),
  },
  {
    colour: "#b87f3a",
    shape: joined(
      [3.4, 5.6, 7.8].map((y) => moved(ring(4.2 * (1 - (y - 3.1) / 9.9), 0.16, 20), [0, y, 0])),
    ),
  },
];
const duckling = (): Piece[] => [
  {
    colour: "#ffd33d",
    cloth: "rubber",
    shape: balls(
      [
        [
          [0, 1.6, -0.4],
          [4.2, 2.9, 4.6],
        ],
        [[0, 5.3, 1.6], 2.6],
        [
          [0, 2.4, -4.6],
          [1.4, 1.1, 1.8],
        ],
      ],
      20,
    ),
  },
  { colour: "#f0862c", cloth: "rubber", shape: ball([0, 4.9, 4.3], [1.5, 0.6, 1.4], 12) },
  {
    colour: INK,
    cloth: "ink",
    shape: balls(
      [
        [[-1.3, 6.2, 3.6], 0.4],
        [[1.3, 6.2, 3.6], 0.4],
      ],
      10,
    ),
  },
];
const crown = (): Piece[] => [
  inside(4.5, -0.3),
  {
    colour: "#f0bd45",
    cloth: "gold",
    shape: joined([
      lathe([
        [4.5, -0.4],
        [4.8, 2.8],
      ]),
      ring(4.6, 0.35, 28),
      ...Array.from({ length: 7 }, (_, k) => {
        const a = (k / 7) * Math.PI * 2 + Math.PI / 2;
        const at: Point = [Math.cos(a) * 4.75, 2.4, Math.sin(a) * 4.75];
        return joined([
          moved(
            lathe(
              [
                [1.5, 0],
                [0.75, 1.6],
                [0.1, 3.4],
              ],
              12,
            ),
            at,
          ),
          ball([at[0], 6, at[2]], 0.55, 10),
        ]);
      }),
    ]),
  },
  { colour: "#c5343e", shape: ball([0, 1.6, 0], [4.3, 2.6, 4.3], 20) },
  { colour: "#3fa7e0", cloth: "rubber", shape: ball([0, 1.2, 4.75], [0.85, 0.85, 0.5], 12) },
];

export const HATS = {
  cap: { name: "Police cap", pieces: () => cap("#33508c", "#1d2c52", "#e9b03c") },
  party: { name: "Party hat", pieces: party },
  cone: { name: "Traffic cone", pieces: traffic },
  chef: { name: "Chef", pieces: chef },
  flowerpot: { name: "Flowerpot", pieces: flowerpot },
  propeller: { name: "Propeller", pieces: propeller },
  tophat: { name: "Top hat", pieces: tophat },
  icecream: { name: "Ice cream", pieces: icecream },
  duckling: { name: "Duckling", pieces: duckling },
  crown: { name: "Crown", pieces: crown },
} as const satisfies Record<string, { name: string; pieces: () => Piece[] }>;
export type HatId = keyof typeof HATS;
/** How far it sticks out above a head. */
export const hatHigh = (id: HatId): number =>
  Math.max(...HATS[id].pieces().flatMap(({ shape }) => shape.points.filter((_, i) => i % 6 === 1)));
