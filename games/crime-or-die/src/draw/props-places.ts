/** The signs on the roofs of banks and hospitals, jumps, and the way out of a safehouse. */
import {
  CONCRETE,
  DARK,
  flat,
  GLASS,
  one,
  PAPER,
  type Prop,
  RED,
  STEEL,
  WARM,
  WOOD,
  YELLOW,
} from "./palette";
import { type Colour, PATTERN } from "./solids";
import type { Picture } from "./sprites";

/** Not taller than the roof is wide, on nearly every building. */
const sign = (picture: Picture): Prop => ({ sprites: [flat(picture, 11, 11, { height: 0.4 })] });
const EARTH: Colour = [128, 92, 64];

export const PLACES = {
  markbank: sign("markbank"),
  marksafe: sign("marksafe"),
  markhospital: sign("markhospital"),
  markpolice: sign("markpolice"),
  markchop: sign("markchop"),
  markspray: sign("markspray"),
  markstore: sign("markstore"),
  /** A car transporter with its ramp down. You drive up from behind and fly over the cab. */
  ramptruck: {
    big: true,
    solids: (s, dice) => {
      const c = one([RED, [66, 104, 150], [206, 150, 60]] as Colour[], dice);
      s.box([6.4, 9], [-1.25, 1.25], [0.5, 2.5], c);
      s.box([7.4, 8.8], [-1.1, 1.1], [1.6, 2.4], GLASS);
      s.box([-7.5, 6], [-1.7, 1.7], [0.05, 0.3], STEEL, PATTERN.stripes, 2.9);
      for (const b of [-1.75, 1.75])
        s.box([-7.5, 6], [b - 0.12, b + 0.12], [0.1, 0.5], YELLOW, PATTERN.plain, 3.1);
      for (const a of [1, 4.6]) s.box([a - 0.2, a + 0.2], [-1.4, 1.4], [0, 1.6], DARK);
      for (const a of [2.8, 7])
        for (const b of [-1.3, 1.3]) s.box([a - 0.5, a + 0.5], [b - 0.2, b + 0.2], [0, 1], DARK);
    },
  },
  /** A heap of earth that somebody drove smooth, with old tyres along it. */
  dirtramp: {
    big: true,
    solids: (s) => {
      s.box([-6, 3.4], [-3, 3], [0, 0.15], EARTH, PATTERN.plain, 2.3);
      s.box([3.4, 5], [-3.4, 3.4], [0, 1.6], [104, 74, 52]);
      for (const b of [-3.5, 3.5])
        for (const a of [-4, -1.4, 1.2, 3.6]) s.round(a, b, 0.6, [0, 0.7], DARK);
    },
  },
  /** A jetty with a lit door: the way in by boat. */
  waterdoor: {
    big: true,
    solids: (s, dice) => {
      s.box([-3, 14], [-2, 2], [0.2, 0.8], WOOD, PATTERN.planks);
      s.box([10, 14], [-6, 6], [0.2, 0.8], WOOD, PATTERN.planks);
      for (const a of [2, 7, 12]) for (const b of [-2, 2]) s.round(a, b, 0.25, [-2, 1.8], DARK);
      s.box([-4, 0], [-2.6, 2.6], [0, 3.4], CONCRETE);
      s.box([-0.1, 0.2], [-1.4, 1.4], [0.8, 3], WARM, PATTERN.light);
      s.box([-4.4, 0.6], [-3, 3], [3.4, 3.8], [106, 74, 130]);
      // The boat that waits there.
      const c = one([RED, PAPER, [70, 120, 170]] as Colour[], dice, 3);
      s.box([4, 9.6], [3, 5], [-0.6, 0.6], c);
      s.box([5, 7], [3.3, 4.7], [0.6, 1.4], GLASS);
    },
    glow: [255, 206, 140, 130, 16, 0],
  },

  /** 12 m long, with its nose in its own direction. */
  bus: {
    solids: (s, dice) => {
      const c = one(
        [
          [214, 164, 72],
          [96, 142, 176],
          [186, 84, 74],
        ] as Colour[],
        dice,
      );
      s.box([-6, 6], [-1.27, 1.27], [0.3, 2.9], c, PATTERN.windows);
      s.box([-5.8, 5.8], [-1.15, 1.15], [2.9, 3.15], c);
      s.box([-3.4, 2], [-0.6, 0.6], [3.15, 3.4], PAPER);
      s.box([5, 6.05], [-1.15, 1.15], [1.2, 2.6], DARK);
    },
  },
  /** The hall of the bus station: 22 m of glass and a clock. */
  bushall: {
    big: true,
    solids: (s) => {
      s.box([-8, 8], [-11, 11], [0, 6], [150, 120, 112], PATTERN.windows);
      s.box([-9.4, 9.4], [-12.4, 12.4], [6, 6.7], [96, 88, 120]);
      s.box([-6, 6], [-8, 8], [6.7, 7], [128, 118, 146], PATTERN.ribs);
      s.box([-2, 2], [-2, 2], [6.7, 12], PAPER);
      s.box([-2.2, 2.2], [-1.4, 1.4], [8.4, 11.2], WARM, PATTERN.light);
      s.box([-1.4, 1.4], [-2.2, 2.2], [8.4, 11.2], WARM, PATTERN.light);
      s.box([-2.4, 2.4], [-2.4, 2.4], [12, 12.5], [96, 88, 120]);
    },
    glow: [255, 226, 170, 130, 34, 0],
  },
  /** A piece of roof over the platform, 14 m long. They stand in a row. */
  buscanopy: {
    big: true,
    solids: (s) => {
      for (const b of [-2.6, 2.6]) s.box([-0.15, 0.15], [b - 0.15, b + 0.15], [0, 3.6], STEEL);
      s.box([-6.8, 6.8], [-4.4, 4.4], [3.6, 3.9], [104, 122, 132], PATTERN.ribs);
      s.box([-6.8, 6.8], [-0.3, 0.3], [3.9, 4.2], GLASS);
      s.box([-3, 3], [-0.2, 0.2], [3.3, 3.5], WARM, PATTERN.light);
    },
    glow: [255, 226, 170, 80, 16, 0],
  },
} satisfies Record<string, Prop>;
