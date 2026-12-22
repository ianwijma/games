/** What tells you from above that there is a shop or a café, and what stands on roofs. */
import {
  BLUE,
  CLOTH,
  CONCRETE,
  DARK,
  flat,
  GLASS,
  one,
  PAPER,
  PINK,
  type Prop,
  RED,
  SKY,
  STEEL,
  WARM,
  WOOD,
  YELLOW,
} from "./palette";
import { type Colour, PATTERN } from "./solids";

export const SHOPS = {
  /** A café table with chairs round it. The parasol is a thing of its own. */
  terrace: { sprites: [flat("terrace", 2.3, 2.3, { height: 0.7, colours: CLOTH })] },
  /** A neon sign that sticks out over the pavement. */
  sign: {
    solids: (s, dice) => {
      const c = one([PINK, SKY, WARM, [130, 255, 170], RED] as Colour[], dice);
      s.box([-0.16, 0.16], [0, 2], [3.8, 6.4], DARK);
      s.box([-0.3, 0.3], [0.2, 1.8], [4, 6.2], c, PATTERN.light);
    },
    glow: [255, 170, 210, 70, 9, 0],
  },
  icecream: {
    solids: (s, dice) => {
      const c = one(CLOTH, dice);
      s.box([-1.1, 1.1], [-0.6, 0.6], [0.3, 1.3], PAPER);
      s.box([-1.1, 1.1], [0.6, 0.65], [0.5, 1.1], c);
      s.round(0, 0, 1.3, [2.2, 2.5], c, PATTERN.stripes);
      s.box([-0.06, 0.06], [-0.06, 0.06], [1.3, 2.2], STEEL);
    },
  },
  /** Clothes on a rail, outside the door. */
  rack: { sprites: [flat("rack", 1.8, 1.1, { height: 1.2, colours: CLOTH })] },
  /** Crates of fruit in a slanted row. */
  fruit: { sprites: [flat("fruit", 2.2, 1.3, { height: 0.8 })] },
  billboard: {
    big: true,
    solids: (s, dice) => {
      const c = one([PINK, SKY, WARM, [236, 120, 74], [120, 200, 150]] as Colour[], dice);
      for (const a of [-4, 4]) s.box([a - 0.25, a + 0.25], [-0.25, 0.25], [0, 5], STEEL);
      s.box([-7, 7], [-0.6, 0], [3, 9], DARK);
      s.box([-6.7, 6.7], [0, 0.15], [3.3, 8.7], c, PATTERN.light);
      s.beam([-6, 0, 3.2], [-6, 2, 3], 0.2, STEEL);
      s.beam([6, 0, 3.2], [6, 2, 3], 0.2, STEEL);
    },
    glow: [255, 200, 220, 110, 24, -5],
  },
} satisfies Record<string, Prop>;

export const ROOFS = {
  aircon: {
    solids: (s, dice) => {
      s.box([-1.5, 1.5], [-1, 1], [0, 1.4], CONCRETE, PATTERN.ribs);
      s.round(-0.7, 0, 0.55, [1.4, 1.55], DARK);
      if (dice > 0.4) s.round(0.7, 0, 0.55, [1.4, 1.55], DARK);
    },
  },
  solar: { sprites: [flat("solar", 6, 4, { height: 0.7 })] },
  /** A wooden tank on legs with a pointed roof. */
  watertower: {
    solids: (s, dice) => {
      const c: Colour = dice < 0.6 ? [128, 88, 60] : [112, 74, 62];
      for (const a of [-1.5, 1.5])
        for (const b of [-1.5, 1.5]) s.beam([a, b, 0], [a * 0.9, b * 0.9, 4], 0.3, DARK);
      s.round(0, 0, 2.2, [4, 7.6], c, PATTERN.planks);
      s.round(0, 0, 2.4, [7.6, 8.1], [176, 138, 104]);
      s.round(0, 0, 1.5, [8.1, 8.9], [204, 166, 128]);
      s.round(0, 0, 0.5, [8.9, 9.4], [226, 196, 160]);
    },
  },
  helipad: {
    sprites: [flat("helipad", 15, 15, { height: 0.3 })],
    glow: [150, 220, 255, 70, 20, 0],
  },
  /** A bar under a roof with strings of light round it. */
  roofbar: {
    solids: (s, dice) => {
      const c = one(CLOTH, dice);
      s.box([-3, 3], [-1, 1], [0, 1.1], WOOD, PATTERN.planks);
      s.box([-2.6, 2.6], [-0.5, 0.5], [1.1, 1.2], WARM, PATTERN.light);
      for (const a of [-3.2, 3.2])
        for (const b of [-1.6, 1.6]) s.box([a - 0.1, a + 0.1], [b - 0.1, b + 0.1], [0, 2.7], DARK);
      s.box([-3.6, 3.6], [-2, 2], [2.7, 2.95], c, PATTERN.stripes);
    },
    glow: [255, 200, 130, 150, 15, 0],
  },
  poolroof: { sprites: [flat("pool", 10, 5, { height: 0.2 })], glow: [90, 190, 255, 90, 14, 0] },
  hottub: {
    solids: (s) => {
      s.round(0, 0, 1.4, [0, 0.8], WOOD);
      s.round(0, 0, 1.15, [0.8, 0.86], [96, 190, 226], PATTERN.light);
    },
  },
  dish: {
    solids: (s, dice) => {
      s.box([-0.15, 0.15], [-0.15, 0.15], [0, 1.4], STEEL);
      s.round(0, 0, 1.2 + dice * 0.8, [1.4, 1.7], PAPER);
      s.round(0, 0, 0.3, [1.7, 2.2], one([RED, BLUE, YELLOW, GLASS] as Colour[], dice));
    },
  },
} satisfies Record<string, Prop>;
