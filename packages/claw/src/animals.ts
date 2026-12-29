/**
 * Toys that every game with a claw machine may use: what they are made of for the physics, and how they look
 * with colours of the game. About 14 cm high, as in a real machine for small toys.
 *
 * The bear, the rabbit, the duck and the ball are those of the grey test that the owner played: their limbs
 * are also in `engine/src/bin/check/toys.rs`.
 */
import type { Colour, Point } from "@games/stage";
import type { Cloth, Piece, ToyLook } from "./draw/look";
import type { Limb, ToyShape } from "./engine";

const ball = (x: number, y: number, z: number, r: number): Limb => ({ a: [x, y, z], r });
const rod = (a: Point, b: Point, r: number): Limb => ({ a, b, r });
/** The same on the left and on the right. */
const both = (limb: Limb): Limb[] => {
  const flip = ([x, y, z]: Point): Point => [-x, y, z];
  return [{ ...limb, a: flip(limb.a), ...(limb.b && { b: flip(limb.b) }) }, limb];
};

/** The colours of one toy: most of it, its light parts, and its beak or feet. */
export interface Dress {
  main: Colour;
  light: Colour;
  extra?: Colour;
  /** Default: `plush`, and `rubber` for the ball. */
  cloth?: Cloth;
}

export interface Animal {
  shape: ToyShape;
  look(dress: Dress): ToyLook;
}

const EYE: Colour = "#1d1917";
const PLUSH = { grip: 0.55, rolls: 0.08 } as const;

/** Eyes with a small light in them. */
const eyes = (x: number, y: number, z: number, r = 0.46): Piece[] => [
  ...both(ball(x, y, z, r)).map((limb): Piece => ({ limbs: [limb], colour: EYE, cloth: "rubber" })),
  ...[-x, x].map(
    (at): Piece => ({
      limbs: [ball(at + r * 0.3, y + r * 0.42, z + r * 0.72, r * 0.3)],
      colour: "#ffffff",
      cloth: "rubber",
    }),
  ),
];
const each = (limbs: readonly Limb[], colour: Colour, cloth?: Cloth): Piece[] =>
  limbs.map((limb) => ({ limbs: [limb], colour, cloth }));

const animal = (
  weight: number,
  limbs: Record<string, readonly Limb[]>,
  dress: (
    limbs: Record<string, readonly Limb[]>,
    colours: Dress & { extra: Colour },
  ) => readonly Piece[],
): Animal => ({
  shape: { limbs: Object.values(limbs).flat(), weight, ...PLUSH },
  look: (colours) => ({
    pieces: dress(limbs, { ...colours, extra: colours.extra ?? colours.light }).map((piece) => ({
      // Eyes and beaks have a cloth of their own.
      cloth: colours.cloth,
      ...Object.fromEntries(Object.entries(piece).filter(([, v]) => v !== undefined)),
    })) as Piece[],
  }),
});

export const BEAR = animal(
  90,
  {
    body: [rod([0, -1.7, 0], [0, 0.3, 0], 3.9), ball(0, 5.6, 0.3, 3.2)],
    ears: both(ball(2.6, 8, 0.1, 1.3)),
    nose: [ball(0, 5, 2.9, 1.3)],
    arms: both(rod([3.2, 2, 0.4], [5.2, -0.8, 1.4], 1.35)),
    legs: both(rod([2, -4.2, 0.8], [2.8, -4.4, 4.2], 1.6)),
  },
  ({ body = [], ears = [], nose = [], arms = [], legs = [] }, { main, light }) => [
    { limbs: [...body, ...ears, ...arms, ...legs], colour: main },
    ...each([...nose, ball(0, -0.9, 2.2, 2.35)], light),
    ...each(both(ball(2.62, 8.05, 0.75, 0.85)), light),
    ...each(both(ball(2.86, -4.42, 5.05, 1.02)), light),
    ...eyes(1.25, 6.35, 3.15),
    { limbs: [rod([-0.28, 5.5, 4.05], [0.28, 5.5, 4.05], 0.36)], colour: EYE, cloth: "rubber" },
  ],
);

export const RABBIT = animal(
  75,
  {
    body: [rod([0, -2, 0], [0, -0.2, 0], 3.5), ball(0, 4.4, 0.3, 2.8)],
    ears: both(rod([1.1, 6.6, 0], [1.9, 11.2, -0.5], 0.9)),
    arms: both(rod([2.8, 0.8, 0.8], [4, -1.4, 2], 1)),
    legs: both(rod([1.8, -4.2, 0.4], [2.2, -4.2, 4], 1.3)),
    tail: [ball(0, -3.6, -3.4, 1.3)],
  },
  ({ body = [], ears = [], arms = [], legs = [], tail = [] }, { main, light, extra }) => [
    { limbs: [...body, ...ears, ...arms, ...legs], colour: main },
    ...each([...tail, ball(0, -1.2, 1.75, 2.2)], light),
    ...each(both(rod([1.3, 7.5, 0.42], [1.86, 10.9, 0.05], 0.5)), extra),
    ...each(both(ball(0.62, 3.72, 2.62, 0.85)), light),
    ...eyes(1.15, 5.1, 2.68, 0.44),
    { limbs: [ball(0, 4.25, 3.3, 0.38)], colour: extra, cloth: "rubber" },
  ],
);

export const DUCK = animal(
  70,
  {
    body: [
      rod([0, 0, -2.2], [0, 0, 1.8], 4.1),
      ball(0, 5.4, 2.8, 3),
      rod([0, 1.6, -5.4], [0, 3.2, -7.2], 1),
    ],
    beak: [rod([-0.8, 4.9, 6], [0.8, 4.9, 6], 0.7)],
    wings: both(rod([3.8, 0.6, 1], [4.1, 1.2, -2.6], 1.1)),
    feet: both(rod([1.8, -3.2, -1.6], [1.8, -3.2, 2], 1.3)),
  },
  ({ body = [], beak = [], wings = [], feet = [] }, { main, light, extra }) => [
    { limbs: body, colour: main },
    ...each(wings, light),
    ...each([...beak, ...feet], extra),
    ...eyes(1.55, 6.3, 5.15, 0.48),
  ],
);

export const BALL: Animal = {
  shape: { limbs: [ball(0, 0, 0, 5)], weight: 60, grip: 0.35, rolls: 0.03 },
  look: ({ main, light, extra = light, cloth = "rubber" }) => ({
    pieces: [
      { limbs: [ball(0, 0, 0, 5)], colour: main, cloth, panels: { colour: light, count: 4 } },
      ...each([ball(0, 3.62, 0, 1.52), ball(0, -3.62, 0, 1.52)], extra, cloth),
    ],
  }),
};

export const CAT = animal(
  78,
  {
    body: [rod([0, -2.2, -0.3], [0, -0.4, 0], 3.5), ball(0, 4.7, 0.5, 3.1)],
    ears: [
      ...both(rod([1.75, 6.7, 0.4], [1.95, 7.3, 0.35], 1.1)),
      ...both(ball(2.35, 8.55, 0.25, 0.5)),
    ],
    legs: both(rod([1.6, -4.4, 0.8], [1.8, -4.5, 3.8], 1.25)),
    arms: both(rod([1.7, 0.2, 2.2], [1.6, -2.4, 3.4], 1.05)),
    tail: [
      rod([1.2, -4.2, -3.2], [4.6, -3.6, -3.8], 0.85),
      rod([4.6, -3.6, -3.8], [6, -0.4, -3.4], 0.85),
    ],
  },
  ({ body = [], ears = [], legs = [], arms = [], tail = [] }, { main, light, extra }) => [
    { limbs: [...body, ...ears, ...legs, ...arms, ...tail], colour: main },
    ...each(both(ball(0.72, 3.75, 3.15, 0.95)), light),
    ...each([ball(0, -0.6, 1.95, 1.9)], light),
    ...each(both(rod([1.86, 6.95, 1.22], [2.18, 8, 0.72], 0.34)), extra),
    ...eyes(1.4, 5.35, 3.2, 0.5),
    { limbs: [ball(0, 4.35, 3.85, 0.34)], colour: extra, cloth: "rubber" },
  ],
);

export const FROG = animal(
  72,
  {
    body: [rod([-1.3, -1.2, 0], [1.3, -1.2, 0], 4), rod([-1.2, 2.7, 0.9], [1.2, 2.7, 0.9], 3)],
    eyes: both(ball(2.2, 5.6, 1.2, 1.5)),
    legs: both(rod([4.2, -3.4, 0.2], [5.4, -3.6, 3.6], 1.35)),
    arms: both(rod([2.6, -1.6, 3.2], [2.8, -4.2, 4.6], 0.95)),
  },
  ({ body = [], eyes: bulbs = [], legs = [], arms = [] }, { main, light, extra }) => [
    { limbs: [...body, ...bulbs, ...legs, ...arms], colour: main },
    ...each([rod([-0.7, -1.3, 1.9], [0.7, -1.3, 1.9], 2.55)], light),
    ...each(both(ball(2.35, 5.75, 2.05, 0.98)), "#fffdf4", "rubber"),
    ...each(both(ball(2.42, 5.75, 2.72, 0.5)), EYE, "rubber"),
    ...each(both(ball(3.05, 2.6, 2.85, 0.62)), extra),
    // A wide mouth.
    ...each(
      [
        rod([-1.7, 2.35, 3.52], [0, 2.02, 3.82], 0.16),
        rod([0, 2.02, 3.82], [1.7, 2.35, 3.52], 0.16),
      ],
      EYE,
      "rubber",
    ),
  ],
);

export const PENGUIN = animal(
  82,
  {
    body: [rod([0, -2, 0], [0, 1.2, 0], 4), ball(0, 5.4, 0.2, 3)],
    beak: [rod([0, 5, 2.6], [0, 4.8, 4], 0.7)],
    wings: both(rod([4, 1.6, 0], [5.4, -2.2, 0.4], 0.95)),
    feet: both(rod([1.8, -5.2, 0.8], [2.2, -5.2, 3.4], 1.1)),
  },
  ({ body = [], beak = [], wings = [], feet = [] }, { main, light, extra }) => [
    { limbs: [...body, ...wings], colour: main },
    ...each(
      [rod([0, -1.9, 1.35], [0, 0.9, 1.2], 3.15), ...both(ball(1.05, 5.35, 1.5, 1.95))],
      light,
    ),
    ...each([...beak, ...feet], extra),
    ...eyes(1.25, 6.1, 3.0, 0.44),
  ],
);

/** Eight arms: the claw nearly always gets hold of something, and then it is only one arm. */
const arms: Limb[] = Array.from({ length: 8 }, (_, k) => {
  const a = ((k + 0.5) / 8) * Math.PI * 2;
  const at = (r: number, y: number): Point => [Math.sin(a) * r, y, Math.cos(a) * r];
  return [rod(at(2.4, -1.6), at(4.6, -4), 1.15), rod(at(4.6, -4), at(6.6, -3.6), 0.95)];
}).flat();

export const OCTOPUS = animal(
  80,
  { head: [rod([0, 1.4, 0], [0, 3, 0], 4.1)], arms },
  ({ head = [], arms = [] }, { main, light, extra }) => [
    { limbs: [...head, ...arms], colour: main },
    ...each(both(ball(1.62, 2.55, 3.35, 1.1)), "#fffdf4", "rubber"),
    ...each(both(ball(1.66, 2.5, 4.08, 0.55)), EYE, "rubber"),
    ...each(both(ball(2.95, 1.05, 2.8, 0.62)), extra),
    ...each([rod([-0.55, 0.75, 4.05], [0.55, 0.75, 4.05], 0.17)], EYE, "rubber"),
    // Spots on its head.
    ...each(
      [ball(-1.5, 6.2, 0.9, 0.72), ball(0.9, 6.55, -0.6, 0.86), ball(2.35, 5.45, 0.6, 0.6)],
      light,
    ),
  ],
);
