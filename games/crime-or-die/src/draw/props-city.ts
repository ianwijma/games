/** What stands in the storm channel, at the airport, on the hills and at the landmarks. */
import {
  BEACON,
  BLUE,
  CONCRETE,
  DARK,
  flat,
  GLASS,
  LEAVES,
  one,
  PAPER,
  type Prop,
  RED,
  STEEL,
  WARM,
  WOOD,
  YELLOW,
} from "./palette";
import { type Colour, PATTERN, type Solids } from "./solids";

/** The colours of the airlines: tail and stripe. */
const TAILS: Colour[] = [
  [206, 70, 58],
  [52, 104, 172],
  [226, 158, 50],
  [70, 146, 116],
  [128, 72, 148],
  [44, 58, 96],
];

/** Wings to both sides: from the body, back and out to the tip. */
function wings(
  s: Solids,
  [a0, b0, z0]: readonly [number, number, number],
  [a1, b1, z1]: readonly [number, number, number],
  wide: number,
  c: Colour,
) {
  for (const side of [-1, 1]) {
    const half = [(a0 + a1) / 2, (b0 + b1) / 2, (z0 + z1) / 2] as const;
    s.beam([a0, b0 * side, z0], [half[0], half[1] * side, half[2]], wide, c, PATTERN.plain, 0.5);
    s.beam([half[0], half[1] * side, half[2]], [a1, b1 * side, z1], wide * 0.68, c, 0, 0.4);
  }
}

export const CITY = {
  /** The mouth of a sewer, where the storm channel begins. It looks down the channel. */
  culvert: {
    solids: (s) => {
      s.box([-4, 0], [-9, 9], [0, 5.4], CONCRETE);
      for (const b of [-5, 0, 5]) {
        s.box([0, 0.3], [b - 1.7, b + 1.7], [0.3, 3.4], DARK);
        for (const k of [-0.9, 0, 0.9]) {
          s.box([0.3, 0.5], [b + k - 0.12, b + k + 0.12], [0.3, 3.4], STEEL);
        }
      }
      s.box([-4.4, 0.6], [-9.4, 9.4], [5.4, 5.8], [156, 148, 160], PATTERN.planks);
    },
  },

  boulder: {
    sprites: [flat("rock", 3.4, 3.4, { height: 0.9, vary: 0.5, shadow: true, colours: LEAVES })],
  },
  /** A steel mast with red lights, held up by wires. You see it from the whole island. */
  radiomast: {
    big: true,
    solids: (s) => {
      s.box([-4, 4], [-3, 3], [0, 3.4], PAPER, PATTERN.ribs);
      s.box([-1.1, 1.1], [-1.1, 1.1], [0, 30], RED, PATTERN.lattice);
      s.box([-0.9, 0.9], [-0.9, 0.9], [30, 52], PAPER, PATTERN.lattice);
      s.box([-0.5, 0.5], [-0.5, 0.5], [52, 70], RED, PATTERN.lattice);
      for (let k = 0; k < 3; k++) {
        const [a, b] = [Math.cos(k * 2.1 + 0.5) * 12, Math.sin(k * 2.1 + 0.5) * 12];
        s.beam([a, b, 0], [0, 0, 50], 0.16, DARK);
      }
      for (const z of [30, 52, 70]) {
        s.box([-0.8, 0.8], [-0.8, 0.8], [z, z + 0.9], BEACON, PATTERN.light);
      }
      for (const b of [-1.6, 1.6]) s.round(0, b, 1.1, [38, 39.4], PAPER);
    },
    glow: [255, 90, 80, 90, 34, 0],
  },
  /** A white dome with a slit for the telescope, and a lower wing on both sides. */
  observatory: {
    big: true,
    solids: (s) => {
      s.box([-15, 15], [-3.6, 3.6], [0, 4], PAPER, PATTERN.windows);
      s.box([-15.4, 15.4], [-4, 4], [4, 4.4], [150, 128, 118]);
      for (const a of [-13, 13]) s.round(a, 0, 3.6, [0, 6.4], PAPER);
      for (const a of [-13, 13]) s.round(a, 0, 2.6, [6.4, 7.6], [96, 132, 124]);
      s.round(0, 0, 8, [0, 7], PAPER, PATTERN.windows);
      s.round(0, 0, 8.6, [7, 7.6], [150, 128, 118]);
      const dome: Colour = [104, 146, 136];
      for (const [r, z] of [
        [7.6, 9.6],
        [6.6, 11.4],
        [5, 13],
        [2.8, 14],
      ] as const) {
        s.round(0, 0, r, [7.6, z], dome);
      }
      s.box([-0.9, 7.4], [-0.9, 0.9], [7.6, 14.2], DARK);
    },
    glow: [255, 226, 170, 130, 52, 0],
  },
  telescope: {
    solids: (s) => {
      s.box([-0.15, 0.15], [-0.15, 0.15], [0, 1.2], STEEL);
      s.beam([-0.5, 0, 1.2], [0.6, 0, 1.6], 0.4, BLUE);
    },
  },
  cabin: {
    solids: (s, dice) => {
      s.box([-3.6, 3.6], [-2.6, 2.6], [0, 2.7], WOOD, PATTERN.planks);
      s.gable(
        [-4.1, 4.1],
        [-3.2, 3.2],
        [2.7, 4.8],
        one(
          [
            [92, 64, 54],
            [74, 82, 78],
          ],
          dice,
        ),
      );
      s.box([1.8, 2.6], [0.6, 1.4], [3, 5.8], [120, 110, 118]);
      s.box([-0.8, 0.4], [2.6, 2.7], [0.8, 1.8], WARM, PATTERN.light);
      s.box([-3.6, 3.6], [2.6, 4.2], [0, 0.3], WOOD, PATTERN.planks);
    },
    glow: [255, 200, 120, 90, 12, 0],
  },

  /** Eight metres of the bridge that takes planes over a road and over water. It hangs in the air. */
  taxideck: {
    big: true,
    solids: (s) => {
      s.box([-4.4, 4.4], [-16, 16], [-1.4, 0], [74, 68, 84]);
      s.box([-4.4, 4.4], [-10, 10], [0, 0.05], [60, 52, 73]);
      s.box([-4.4, 4.4], [-0.3, 0.3], [0.05, 0.1], YELLOW);
      for (const b of [-15.6, 15.6]) s.box([-4.4, 4.4], [b - 0.4, b + 0.4], [0, 1.1], PAPER);
    },
  },
  /** An airliner of 38 m, nose in its own direction. */
  jet: {
    big: true,
    solids: (s, dice) => {
      const tail = one(TAILS, dice);
      const body: Colour = [232, 230, 234];
      const wing: Colour = [186, 186, 196];
      wings(s, [5, 1.6, 2.8], [-7.5, 18, 3.8], 6.4, wing);
      for (const side of [-1, 1]) {
        s.box([1, 5.4], [side * 6.6 - 1, side * 6.6 + 1], [1, 2.9], [128, 128, 140]);
        s.box([5.4, 5.6], [side * 6.6 - 0.8, side * 6.6 + 0.8], [1.2, 2.7], DARK);
        s.box([-7.9, -6.9], [side * 18 - 0.3, side * 18 + 0.3], [3.8, 5.4], tail);
      }
      s.box([-13, 14], [-2, 2], [1.8, 5.6], body);
      s.box([-13, 14], [-1.3, 1.3], [5.6, 6], body);
      s.box([14, 17], [-1.6, 1.6], [2, 5.2], body);
      s.box([17, 18.8], [-0.9, 0.9], [2.4, 4.4], body);
      s.box([15.4, 16.6], [-1.3, 1.3], [5.2, 5.5], GLASS);
      s.box([-17, -13], [-1.5, 1.5], [2.6, 5.8], body);
      s.box([-19.6, -17], [-0.8, 0.8], [3.6, 5.8], tail);
      for (const b of [-2.05, 2.05]) s.box([-12, 13], [b - 0.05, b + 0.05], [3.6, 4.2], tail);
      wings(s, [-15, 1, 5.2], [-19, 7, 5.6], 3, wing);
      s.box([-19.4, -13.4], [-0.35, 0.35], [5.8, 12], tail, PATTERN.plain, 7);
      s.box([-0.3, 0.3], [-0.3, 0.3], [6, 6.4], BEACON, PATTERN.light);
    },
  },
  /** A small plane with one propeller. */
  propplane: {
    solids: (s, dice) => {
      const c = one([PAPER, RED, BLUE, YELLOW], dice);
      const stripe = one([RED, BLUE, DARK], dice, 3);
      s.box([-1.2, 0.8], [-5.6, 5.6], [2, 2.3], c);
      s.box([-2.4, 2.6], [-0.65, 0.65], [0.8, 2], c);
      s.box([-0.4, 1.2], [-0.55, 0.55], [2.3, 2.6], GLASS);
      s.box([2.6, 3.4], [-0.45, 0.45], [0.9, 1.7], stripe);
      s.beam([-2.4, 0, 1.5], [-5, 0, 1.7], 0.6, c);
      s.box([-5.4, -4.4], [-1.7, 1.7], [1.7, 1.9], stripe);
      s.box([-5.5, -4.5], [-0.12, 0.12], [1.8, 3.3], stripe);
      s.beam([3.5, -1, 0.9], [3.5, 1, 1.8], 0.16, DARK);
    },
  },
  heli: {
    solids: (s, dice) => {
      const c = one([RED, BLUE, [70, 80, 90], YELLOW] as Colour[], dice);
      s.box([-1.6, 2.4], [-1.1, 1.1], [0.6, 2.7], c);
      s.box([1.6, 2.9], [-0.95, 0.95], [0.9, 2.3], GLASS);
      s.beam([-1.6, 0, 2.1], [-6.6, 0, 2.5], 0.5, c);
      s.box([-7, -6], [-0.1, 0.1], [2.1, 4], c);
      for (const b of [-1.2, 1.2]) s.box([-1.8, 2], [b - 0.1, b + 0.1], [0, 0.25], DARK);
      const angle = dice * 3;
      const [x, y] = [Math.cos(angle) * 5.6, Math.sin(angle) * 5.6];
      s.beam([-x, -y, 3.3], [x, y, 3.3], 0.4, DARK, PATTERN.plain, 0.1);
      s.beam([y, -x, 3.3], [-y, x, 3.3], 0.4, DARK, PATTERN.plain, 0.1);
    },
  },
  /** The arm from the building to the door of a plane. */
  jetbridge: {
    solids: (s) => {
      s.beam([-4, 0, 6], [13, -4.5, 4.4], 3, [176, 176, 188], PATTERN.ribs, 2.8);
      s.box([11.6, 15], [-6.6, -3], [2.9, 6], [152, 154, 168]);
      s.box([6.4, 7.6], [-3.4, -2.2], [0, 3.6], DARK);
    },
  },
  /** A tug with three carts full of cases. */
  baggage: {
    solids: (s, dice) => {
      s.box([3.4, 5.6], [-0.7, 0.7], [0.2, 1.4], YELLOW);
      s.box([3.6, 4.3], [-0.6, 0.6], [1.4, 2.1], GLASS);
      for (let k = 0; k < 3; k++) {
        const a = 1 - k * 2.8;
        s.box([a - 1, a + 1.1], [-0.8, 0.8], [0.3, 0.7], STEEL);
        const c = one([RED, BLUE, [92, 70, 58], [70, 116, 96]] as Colour[], dice, k + 2);
        s.box([a - 0.8, a + 0.8], [-0.65, 0.65], [0.7, 1.5], c);
      }
    },
  },
  stairs: {
    solids: (s) => {
      s.box([-2.4, 1.6], [-0.9, 0.9], [0.2, 0.9], PAPER);
      s.beam([-2.2, 0, 1], [2, 0, 3.8], 1.6, [168, 168, 180], PATTERN.ribs, 0.3);
      s.box([1.6, 2.8], [-0.9, 0.9], [3.6, 3.8], YELLOW);
    },
  },
  fueltruck: {
    solids: (s) => {
      s.box([-4.4, 4], [-1, 1], [0.4, 1], DARK);
      s.beam([-4.3, 0, 2.1], [1.4, 0, 2.1], 2.1, PAPER, PATTERN.plain, 2);
      s.box([-4.4, 1.5], [-0.2, 0.2], [3.1, 3.3], RED);
      s.box([1.9, 4], [-1.05, 1.05], [0.6, 2.7], RED);
      s.box([3.3, 4.05], [-0.9, 0.9], [1.7, 2.5], GLASS);
    },
  },
  runlight: {
    solids: (s) => s.box([-0.3, 0.3], [-0.3, 0.3], [0, 0.4], [255, 240, 200], PATTERN.light),
    glow: [255, 226, 160, 90, 7, 0],
  },
  windsock: {
    solids: (s) => {
      s.box([-0.15, 0.15], [-0.15, 0.15], [0, 7], PAPER);
      s.beam([0, 0, 6.8], [4.6, 1.2, 6.2], 1, [232, 112, 46], PATTERN.stripes);
    },
  },
  /** A dish that turns, on a steel tower. */
  radar: {
    big: true,
    solids: (s, dice) => {
      s.box([-3, 3], [-3, 3], [0, 3], CONCRETE);
      s.box([-1.4, 1.4], [-1.4, 1.4], [3, 15], STEEL, PATTERN.lattice);
      s.box([-2, 2], [-2, 2], [15, 15.6], DARK);
      const angle = dice * 6;
      const [x, y] = [Math.cos(angle) * 5, Math.sin(angle) * 5];
      s.beam([-x, -y, 17.4], [x, y, 17.4], 1, [206, 84, 62], PATTERN.lattice, 2.8);
      s.box([-0.3, 0.3], [-0.3, 0.3], [19, 19.6], BEACON, PATTERN.light);
    },
    glow: [255, 190, 150, 60, 18, 0],
  },
} satisfies Record<string, Prop>;
