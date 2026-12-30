/**
 * What stands on top of the board with the name, so a machine is more than other colours. 0, 0, 0 is the middle of its upper edge,
 * and everything looks to the player.
 */
import type { Colour, Material, Point } from "@games/stage";
import { drum } from "./handles";
import { bent } from "./pieces";
import { ball, block, joined, lathe, moved, ring, rod, type Shape, sized, tilted } from "./shapes";
import { about } from "./turns";

interface Topping {
  /** How far it sticks out above the board. It has to fit in the picture too. */
  high: number;
  /** `last`: the number of the last bulb under the name, and that one is on when a record falls. */
  made: (last: number) => { shape: Shape; material: Material }[];
}
const plain = (colour: Colour): Material => ({ kind: "plain", colour });
const both = (x: number, each: (at: number) => Shape) => joined([each(-x), each(x)]);

const candy = () => {
  const swirl = (x: number): Shape => {
    const line = Array.from({ length: 40 }, (_, k): Point => {
      const a = (k / 39) * Math.PI * 4.6;
      const r = 0.3 + (k / 39) * 3.3;
      return [x + Math.cos(a) * r, 4.6 + Math.sin(a) * r, 1];
    });
    return bent(line, 0.42, 7);
  };
  const upright = tilted(drum(4.2, 1.7, 1.02), about(0, Math.PI / 2));
  const drops: [number, Colour][] = [
    [-13, "#ffd24a"],
    [-6.5, "#7fd6c2"],
    [0, "#f05a93"],
    [6.5, "#8fc7f2"],
    [13, "#ffd24a"],
  ];
  return [
    { shape: both(21, (x) => rod([x, -1, 0], [x, 4, 0], 0.5)), material: plain("#fffaf2") },
    { shape: both(21, (x) => moved(upright, [x, 4.6, 0])), material: plain("#ef4d8c") },
    { shape: both(21, swirl), material: plain("#fff3f8") },
    ...drops.map(([x, colour]) => ({
      shape: moved(
        lathe([
          [2, -0.4],
          [1.9, 1],
          [1.2, 2.5],
          [0, 3],
        ]),
        [x, 0, 0],
      ),
      material: plain(colour),
    })),
  ];
};

const sirens = (last: number) => {
  const lamp = (x: number) =>
    moved(
      lathe([
        [2.7, 0],
        [2.6, 2],
        [1.8, 3.6],
        [0, 4.2],
      ]),
      [x, 0.9, 0],
    );
  return [
    { shape: block([-13, -0.6, -2.4], [13, 1, 2.4], 0.6), material: plain("#e9edf2") },
    {
      shape: both(9, (x) => moved(ring(2.8, 0.45), [x, 1, 0])),
      material: { kind: "metal", colour: "#c9d1da" } as const,
    },
    {
      shape: lamp(-9),
      material: { kind: "lamp", colour: "#ff3b30", dark: "#8c1f1c", lamp: last } as const,
    },
    {
      shape: lamp(9),
      material: { kind: "lamp", colour: "#4aa0ff", dark: "#1d4286", lamp: last - 1 } as const,
    },
    // And a horn between them.
    {
      shape: tilted(
        lathe([
          [0.7, -2],
          [0.9, 0],
          [2.4, 2.2],
        ]),
        about(0, Math.PI / 2),
      ),
      material: { kind: "metal", colour: "#e9b03c" } as const,
    },
  ].map((it, k) => (k === 4 ? { ...it, shape: moved(it.shape, [0, 2.9, 0.6]) } : it));
};

const pumpkins = (last: number) => {
  const pumpkin = (x: number, r: number): Shape =>
    joined(
      Array.from({ length: 8 }, (_, k) => {
        const a = (k / 8) * Math.PI * 2;
        const at: Point = [x + Math.cos(a) * r * 0.45, r * 0.8, Math.sin(a) * r * 0.45];
        return ball(at, [r * 0.62, r * 0.84, r * 0.62], 14);
      }),
    );
  /** Holes with a light behind them. */
  const face = (x: number, r: number): Shape => {
    const eye = tilted(
      sized(
        lathe(
          [
            [0, -0.5],
            [1, -0.5],
            [1, 0.5],
            [0, 0.5],
          ],
          3,
        ),
        [1, 1, 1],
      ),
      about(0, Math.PI / 2),
    );
    const size = r * 0.24;
    const eyes = [-1, 1].map((s) =>
      moved(tilted(sized(eye, [size, size, 0.6]), about(2, Math.PI / 6)), [
        x + s * r * 0.36,
        r * 1.05,
        r * 0.94,
      ]),
    );
    const mouth = Array.from({ length: 7 }, (_, k): Point => {
      const t = k / 6 - 0.5;
      return [x + t * r * 1.1, r * (0.5 + t * t * 0.8 + (k % 2) * 0.12), r * (1.08 - t * t * 0.7)];
    });
    return joined([...eyes, bent(mouth, r * 0.085, 6)]);
  };
  const candles: [number, number][] = [
    [-9.5, 3.4],
    [-7, 2.2],
    [7.4, 2.6],
    [10, 3.8],
  ];
  const all: [number, number][] = [
    [-19.5, 3.9],
    [0, 3.1],
    [19.5, 3.9],
  ];
  return [
    { shape: joined(all.map(([x, r]) => pumpkin(x, r))), material: plain("#ec7a24") },
    {
      shape: joined(
        all.map(([x, r]) => rod([x, r * 1.5, 0], [x + r * 0.2, r * 1.95, 0], r * 0.13)),
      ),
      material: plain("#4f7a35"),
    },
    {
      shape: joined(all.map(([x, r]) => face(x, r))),
      material: { kind: "lamp", colour: "#ffd24a", dark: "#b5641a", lamp: last } as const,
    },
    {
      shape: joined(
        candles.map(([x, high]) => rod([x, -0.4, 0], [x, high, 0], 0.75, { flat: true })),
      ),
      material: plain("#f3ead2"),
    },
    {
      shape: joined(candles.map(([x, high]) => ball([x, high + 1, 0], [0.45, 1, 0.45], 10))),
      material: { kind: "lamp", colour: "#ffdf80", dark: "#d99a3c", lamp: 0 } as const,
    },
  ];
};

const crown = () => {
  const gold = { kind: "metal", colour: "#f2c14e", dark: "#9a6a1a" } as const;
  const points = Array.from({ length: 9 }, (_, k) => {
    const a = (k / 9) * Math.PI * 2 + Math.PI / 2;
    const [x, z] = [Math.cos(a) * 5.4, Math.sin(a) * 3.2];
    return joined([
      moved(
        lathe(
          [
            [1.7, 0],
            [0.8, 2],
            [0.1, 4.2],
          ],
          12,
        ),
        [x, 2.8, z],
      ),
      ball([x, 7.2, z], 0.7, 12),
    ]);
  });
  const wide = (shape: Shape) => sized(shape, [1, 1, 0.6]);
  return [
    {
      shape: joined([
        wide(
          lathe([
            [5.2, -0.4],
            [5.5, 3.4],
          ]),
        ),
        wide(moved(ring(5.3, 0.6), [0, 0, 0])),
        ...points,
        both(21, (x) => ball([x, 1.5, 0], 2, 20)),
        both(21, (x) => moved(ring(1.4, 0.5), [x, 0, 0])),
      ]),
      material: gold,
    },
    { shape: ball([0, 2.4, 0], [4.9, 3.4, 2.8], 20), material: plain("#9c2233") },
    {
      shape: joined([-3, 0, 3].map((x) => ball([x, 1.5, 3.4 - Math.abs(x) * 0.17], 0.75, 12))),
      material: plain("#3fa7e0"),
    },
  ];
};

export const TOPPINGS = {
  candy: { high: 8.9, made: candy },
  sirens: { high: 5.4, made: sirens },
  pumpkins: { high: 8.2, made: pumpkins },
  crown: { high: 8, made: crown },
} as const satisfies Record<string, Topping>;
export type ToppingId = keyof typeof TOPPINGS;
