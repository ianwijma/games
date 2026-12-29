/**
 * What lies in the claw machines, as real things: what they are made of for the physics of `@games/claw`, and how they look.
 * The pictures of them on a flat screen are in `prizeart.tsx`, and what they are worth in `casino/prizes.ts`. The middle of each
 * is about 0, 0, 0, it looks at the player, and it is about 14 cm high.
 */
import {
  type Animal,
  BEAR,
  type Block,
  type Cloth,
  type Colour,
  DUCK,
  type Limb,
  type Piece,
  type Point,
  type ToyLook,
  type ToyShape,
} from "@games/claw";
import { PRIZES, type PrizeId, prizeOf } from "../../casino/prizes";

export interface Thing {
  shape: ToyShape;
  look: ToyLook;
}

const [DARK, STEEL, GUN, GOLD] = ["#17101f", "#aeb6cc", "#59607c", "#ffcf4a"] as const;

const ball = (x: number, y: number, z: number, r: number): Limb => ({ a: [x, y, z], r });
const rod = (a: Point, b: Point, r: number): Limb => ({ a, b, r });
const block = (at: Point, size: Point, r: number, lean = 0): Block => ({ at, size, r, lean });
/** The same on the left and on the right. */
const both = ({ a, b, r }: Limb): Limb[] => {
  const flip = ([x, y, z]: Point): Point => [-x, y, z];
  return [
    { a: flip(a), ...(b && { b: flip(b) }), r },
    { a, ...(b && { b }), r },
  ];
};
/** Limbs that do not flow over into each other. */
const each = (limbs: readonly Limb[], colour: Colour, cloth: Cloth): Piece[] =>
  limbs.map((limb) => ({ limbs: [limb], colour, cloth }));

/**
 * How well a claw holds it. Plush is 0.55: what slips sooner in the rules, does here. All of it is a toy, or lies in a machine for
 * toys: nothing is as smooth or as heavy as the real one, or nobody would ever win it.
 */
const gripOf = (id: PrizeId): number => 0.62 - 0.2 * (PRIZES.find((p) => p.id === id)?.slips ?? 0);
const made = (
  id: PrizeId,
  weight: number,
  parts: { limbs?: readonly Limb[]; blocks?: readonly Block[]; rolls?: number },
  pieces: readonly Piece[],
): Thing => {
  const { limbs = [], blocks, rolls = 0.06 } = parts;
  return {
    shape: { limbs, ...(blocks && { blocks }), weight, grip: gripOf(id), rolls },
    look: { pieces },
  };
};

/** A bear that is so many times as big, with a cross where its left eye was. */
function bear(id: PrizeId, main: Colour, light: Colour, size = 1, more: readonly Piece[] = []) {
  const by = (p: Point): Point => [p[0] * size, p[1] * size, p[2] * size];
  const grown = (limb: Limb): Limb => ({
    a: by(limb.a),
    ...(limb.b && { b: by(limb.b) }),
    r: limb.r * size,
  });
  const { shape } = BEAR satisfies Animal;
  const own = BEAR.look({ main, light }).pieces;
  // Both the eye and the light in it: they are the only small round things on that side of its face.
  const eye = ({ limbs = [] }: Piece) =>
    limbs.length === 1 &&
    limbs.every(({ a: [x, y, z], r }) => x > 0.8 && x < 1.9 && y > 6 && z > 3 && r < 0.5);
  const cross = [
    rod([0.8, 5.9, 3.4], [1.75, 6.85, 3.25], 0.2),
    rod([1.75, 5.9, 3.4], [0.8, 6.85, 3.25], 0.2),
  ];
  const pieces = [
    ...own.filter((piece) => !eye(piece)),
    ...each(cross, DARK, "rubber"),
    ...more,
  ].map((piece) => ({ ...piece, ...(piece.limbs && { limbs: piece.limbs.map(grown) }) }));
  return made(id, size > 1 ? 95 : 90, { limbs: shape.limbs.map(grown), rolls: 0.08 }, pieces);
}

// ---- eight legs, so the claw nearly always gets hold of one
const legs = [-2.4, -0.8, 0.8, 2.4].flatMap((z) => [
  ...both(rod([2.2, 0.6, z], [6, 3, z * 1.7], 0.72)),
  ...both(rod([6, 3, z * 1.7], [8.6, -3, z * 2.5], 0.72)),
]);
const spider = [ball(0, 0.6, -1.6, 3.6), ball(0, 1, 3, 2.5)];

const bottle = (x: number): Limb[] => [
  rod([x, -3.4, 0], [x, 0.6, 0], 2.7),
  rod([x, 2.4, 0], [x, 5.6, 0], 1.15),
];
const bottles = [...bottle(-2.9), ...bottle(2.9)];

const tooth = [
  ...both(ball(2, 2.2, 0, 3.3)),
  // The roots stand apart, so there is something to get hold of.
  ...both(rod([2, 0.4, 0], [3.8, -4.8, 0.4], 1.5)),
];
const bullets = {
  box: block([0, -1.2, 0], [10.4, 6.2, 6], 0.9),
  tips: [-3.2, 0, 3.2].map((x) => rod([x, 1.6, 0], [x, 4.6, 0], 1.4)),
};
const vest = [
  block([0, -1.6, 0], [11, 8.8, 5], 1.4),
  block([-3, 3.8, 0], [3, 4.2, 4.2], 0.6),
  block([3, 3.8, 0], [3, 4.2, 4.2], 0.6),
];
// Its strap is bent around something round, as in a shop. So it does not lie flat, and a claw gets under it.
const watch = [
  block([0, 0, 1.6], [8.6, 8.6, 3.4], 1.6),
  ...[-1, 1].flatMap((s) => [
    block([0, s * 5, 0.1], [4.6, 4, 2], 0.9),
    block([0, s * 5.9, -2.6], [4.6, 2, 5.4], 0.9),
  ]),
];
const pistol = {
  blocks: [
    block([0.4, 2.4, 0], [13, 4, 4.6], 1.2),
    block([-3.4, -2, 0], [4.2, 7.6, 4], 1.2, -0.25),
  ],
  guard: [rod([-1.8, -0.9, 0], [1.2, -1.1, 0], 0.45), rod([1.2, -1.1, 0], [1.6, 0.9, 0], 0.45)],
};
const grenade = {
  body: [rod([0, -2.6, 0], [0, -0.6, 0], 4.5)],
  neck: [rod([0, 3.4, 0], [0, 5.4, 0], 1.5)],
  lever: [rod([0.8, 6.4, 0], [3.6, 5.2, 0], 0.62), rod([3.6, 5.2, 0], [4.9, 0.6, 0], 0.62)],
  // The pin, with its ring.
  ring: [0, 1, 2, 3, 4, 5].map((k) => {
    const at = (n: number): Point => {
      const a = (n * Math.PI) / 3;
      return [-3.1 + Math.cos(a) * 1.6, 5.6 + Math.sin(a) * 1.6, 0.4];
    };
    return rod(at(k), at(k + 1), 0.4);
  }),
};
const bread = block([0, 0, 0], [11, 5.4, 10], 1.4);

/** By its place in `PRIZES`. */
const THINGS: Record<PrizeId, Thing> = {
  spider: made("spider", 50, { limbs: [...spider, ...legs], rolls: 0.08 }, [
    { limbs: [spider[0] as Limb], colour: "#38c46b", cloth: "rubber" },
    { limbs: [spider[1] as Limb], colour: "#5fe08a", cloth: "rubber" },
    ...each(legs, "#5fe08a", "rubber"),
    ...each(both(ball(1.05, 1.9, 5, 0.62)), DARK, "rubber"),
  ]),
  duck: {
    shape: { ...DUCK.shape, grip: gripOf("duck") },
    look: DUCK.look({ main: "#ffd23f", light: "#f0b13c", extra: "#ff8a2b", cloth: "rubber" }),
  },
  bear: bear("bear", "#b9743a", "#f0cfa0"),
  tooth: made("tooth", 75, { limbs: tooth }, [{ limbs: tooth, colour: GOLD, cloth: "gold" }]),
  watch: made("watch", 60, { blocks: watch }, [
    { blocks: watch.slice(1), colour: "#7a4d2a", cloth: "matt" },
    { blocks: watch.slice(0, 1), colour: GOLD, cloth: "gold" },
    { blocks: [block([0, 0, 2.6], [6.4, 6.4, 1.8], 0.8)], colour: "#f7f0e1", cloth: "matt" },
    ...each(
      [rod([0, 0, 3.5], [0, 2.2, 3.5], 0.36), rod([0, 0, 3.5], [1.6, -0.9, 3.5], 0.36)],
      DARK,
      "matt",
    ),
    { limbs: [ball(4.6, 0, 1.6, 0.7)], colour: GOLD, cloth: "gold" },
  ]),
  bullets: made("bullets", 70, { limbs: bullets.tips, blocks: [bullets.box] }, [
    { blocks: [bullets.box], colour: "#4d7a43", cloth: "matt" },
    { blocks: [block([0, 1, 0], [10.6, 1.8, 6.2], 0.85)], colour: "#6da35f", cloth: "matt" },
    { blocks: [block([0, -1.9, 0], [6.4, 1.5, 6.2], 0.4)], colour: "#f3ecf7", cloth: "matt" },
    ...each(bullets.tips, GOLD, "gold"),
  ]),
  vest: made("vest", 65, { blocks: vest }, [
    { blocks: vest, colour: "#3f6fb8", cloth: "matt" },
    { blocks: [block([0, -1.6, 0], [1, 8.4, 5.3], 0.45)], colour: "#24406e", cloth: "matt" },
    { blocks: [block([0, -3, 0], [11.2, 1.4, 5.2], 0.69)], colour: "#24406e", cloth: "matt" },
    // The ends of the straps.
    {
      blocks: [-3, 3].map((x) => block([x, 5.3, 0], [3.2, 1.2, 4.4], 0.59)),
      ...{ colour: "#24406e", cloth: "matt" },
    },
    // The hole.
    { limbs: [ball(2.6, 0.6, 1.95, 0.95)], colour: DARK, cloth: "matt" },
  ]),
  bottles: made("bottles", 75, { limbs: bottles }, [
    ...each(bottles, "#3f9a5a", "rubber"),
    ...each(
      [-2.9, 2.9].map((x) => rod([x, -2, 0], [x, -1, 0], 2.86)),
      GOLD,
      "matt",
    ),
    // The rags.
    ...[-2.9, 2.9].map(
      (x): Piece => ({
        limbs: [ball(x, 6.6, 0, 1.25), ball(x + 0.9, 7.9, 0.2, 0.85)],
        colour: "#f3ecf7",
        cloth: "matt",
      }),
    ),
  ]),
  pistol: made("pistol", 65, { limbs: pistol.guard, blocks: pistol.blocks }, [
    { blocks: pistol.blocks, colour: GUN, cloth: "gold" },
    { blocks: [block([0.4, 3.9, 0], [12.4, 1.2, 3.4], 0.5)], colour: STEEL, cloth: "gold" },
    { blocks: [block([-3.5, -2.4, 0], [2.6, 4.8, 4.2], 0.5, -0.25)], colour: DARK, cloth: "matt" },
    ...each(pistol.guard, GUN, "gold"),
  ]),
  grenades: made(
    "grenades",
    85,
    { limbs: [...grenade.body, ...grenade.neck, ...grenade.lever, ...grenade.ring] },
    [
      {
        ...{ limbs: grenade.body, colour: "#4d7a43", cloth: "matt" },
        panels: { colour: "#2f4e29", count: 6 },
      },
      ...each([...grenade.neck, ...grenade.lever], STEEL, "gold"),
      ...each(grenade.ring, GOLD, "gold"),
    ],
  ),
  bigbear: bear("bigbear", "#ff8ec4", "#ffe1ef", 1.42),
  sandwich: made("sandwich", 60, { blocks: [bread] }, [
    { blocks: [block([0, 1.6, 0], [11, 2.2, 10], 1)], colour: "#f7e3b5", cloth: "matt" },
    { blocks: [block([0, -1.6, 0], [11, 2.2, 10], 1)], colour: "#e2b56a", cloth: "matt" },
    { blocks: [block([0, 0.35, 0], [11.6, 0.9, 10.6], 0.42)], colour: "#5fb56b", cloth: "matt" },
    { blocks: [block([0, -0.45, 0], [11.3, 0.9, 10.3], 0.42)], colour: "#e0503f", cloth: "matt" },
  ]),
  teddy: bear("teddy", "#8f5f9e", "#e6cdf0", 1, [
    ...each(
      [-2.1, -0.7, 0.7, 2.1].map((x) => rod([x, -2.6, 4.2], [x, 1, 4.2], 0.78)),
      "#e0402f",
      "matt",
    ),
    ...each([rod([-2.6, -0.8, 4.7], [2.6, -0.8, 4.7], 0.5)], DARK, "matt"),
    ...each([ball(0, -0.8, 5.1, 0.85)], "#ffe14a", "rubber"),
  ]),
};

const bag = [block([0, -1, 0], [8.8, 9.2, 6.8], 1.5), block([0, 4.8, 0], [7.8, 3.8, 2.6], 1)];
/** A paper bag, rolled up at the top, with yellow tape around it. What is in it nobody knows. */
export const BAG: Thing = {
  shape: { limbs: [], blocks: bag, weight: 60, grip: 0.58, rolls: 0.06 },
  look: {
    pieces: [
      { blocks: bag, colour: "#b98a5a", cloth: "matt" },
      { blocks: [block([0, 6.1, 0], [7.6, 1.1, 3], 0.5)], colour: "#94693f", cloth: "matt" },
      { blocks: [block([0, -0.6, 0], [9.1, 2.5, 7.1], 1.2)], colour: "#ffd34d", cloth: "matt" },
      {
        blocks: [-2.4, 0, 2.4].map((x) => block([x, -0.6, 0], [1.1, 1.9, 7.2], 0.4)),
        ...{ colour: DARK, cloth: "matt" },
      },
    ],
  },
};
export const thingOf = (prize: number): Thing =>
  prize < 0 ? BAG : THINGS[prizeOf(prize).id as PrizeId];
