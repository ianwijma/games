/** What stands in the harbours of `map/quays.ts`. Everything looks along its own direction: `a` is to its front, `b` to its side. */
import { colourOf, vehicleOf } from "../drive/vehicles";
import {
  BEACON,
  BLUE,
  CLOTH,
  CONCRETE,
  DARK,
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
import { type Colour, PATTERN, type Solids } from "./solids";
import { drawVehicle } from "./vehicles";

const ICE: Colour = [196, 214, 222];
const GREEN: Colour = [74, 128, 104];
/** Tarred boards, as sheds at a harbour have. */
const TAR: Colour[] = [
  [64, 54, 60],
  [122, 56, 50],
  [58, 86, 96],
];

const HOMES: Colour[] = [
  [134, 92, 60],
  [92, 120, 104],
  [150, 78, 70],
];

/** A boat on land, held up at both ends. */
function onStand(s: Solids, name: string, dice: number, c: Colour) {
  const v = vehicleOf(name);
  for (const a of [-v.long * 0.28, v.long * 0.24]) {
    s.box([a - 0.25, a + 0.25], [-v.wide * 0.72, v.wide * 0.72], [0, 0.3], c);
    for (const b of [-0.66 * v.wide, 0.66 * v.wide]) {
      s.box([a - 0.16, a + 0.16], [b - 0.16, b + 0.16], [0, 1.1], c);
    }
  }
  drawVehicle(s, v, { colour: colourOf(v, (dice * 91) % 1), dice, plain: true });
}

export const QUAYS = {
  /** Where the fish goes: no windows, and big white boxes on the roof that keep it cold. */
  icehouse: {
    big: true,
    solids: (s) => {
      s.box([-13, 13], [-7, 7], [0, 6.4], ICE, PATTERN.ribs);
      s.box([-13.3, 13.3], [-7.3, 7.3], [6.4, 6.9], [150, 170, 182]);
      for (const a of [-8, -1, 6]) {
        s.box([a - 2, a + 2], [-4.6, -1], [6.9, 8.3], PAPER, PATTERN.ribs);
        s.round(a, -2.8, 1.1, [8.3, 8.5], DARK);
      }
      s.box([8, 11], [1, 4.6], [6.9, 7.3], BLUE);
      for (const a of [-9, 0, 9]) s.box([a - 1.6, a + 1.6], [-7.2, -7], [0.2, 3.6], DARK);
    },
    glow: [214, 236, 255, 90, 20, 0],
  },
  netshed: {
    big: true,
    solids: (s, dice) => {
      const c = one(TAR, dice);
      const roof: Colour = [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8];
      s.box([-9, 9], [-6, 6], [0, 4.4], c, PATTERN.planks);
      s.gable([-9.5, 9.5], [-6.5, 6.5], [4.4, 7.4], roof, PATTERN.ribs);
      s.box([9, 9.15], [-2.2, 2.2], [0.2, 3.4], DARK);
    },
  },
  /** The house of the club, or of who runs the harbour, with a deck in front of it. */
  clubdeck: {
    big: true,
    solids: (s, dice) => {
      const c = one([BLUE, RED, GREEN] as Colour[], dice);
      s.box([-6.5, 2.6], [-10, 10], [0, 4.2], PAPER, PATTERN.windows);
      s.box([-7, 3.1], [-10.5, 10.5], [4.2, 4.8], c, PATTERN.ribs);
      s.box([-5, 0.4], [-4, 4], [4.8, 7.6], PAPER, PATTERN.windows);
      s.box([-5.4, 0.8], [-4.4, 4.4], [7.6, 8], c, PATTERN.ribs);
      s.box([2.6, 6.5], [-10, 10], [0, 0.3], WOOD, PATTERN.planks);
      for (const b of [-7.4, -2.5, 2.5, 7.4]) {
        s.round(4.6, b, 0.62, [0.3, 1.1], WOOD);
        s.round(4.6, b, 1.35, [2.5, 2.7], one(CLOTH, dice + b + 8, 3));
      }
      s.box([-2.4, -2.2], [6.6, 6.8], [4.8, 13], STEEL);
      s.box([-2.4, -2.2], [6.8, 9.2], [11.6, 13], c);
    },
    glow: [255, 214, 150, 120, 18, 6],
  },
  /** Boats on shelves. Open to the front, where the forklift comes. */
  drystack: {
    big: true,
    solids: (s, dice) => {
      s.box([-10, -9.4], [-20, 20], [0, 9.6], STEEL, PATTERN.ribs);
      for (let k = 0; k <= 8; k++) {
        const b = -20 + k * 5;
        s.box([-9.4, 9.4], [b - 0.14, b + 0.14], [0, 9.6], [88, 96, 112]);
      }
      for (let k = 0; k < 8; k++) {
        for (const z of [0.5, 3.4, 6.3]) {
          if ((dice * 71 + k * 0.37 + z * 0.21) % 1 < 0.14) continue;
          const c = one(CLOTH, dice + k * 0.11 + z, 3);
          const b = -17.5 + k * 5;
          s.box([-3, 8.2], [b - 1.2, b + 1.2], [z, z + 1.1], c);
          s.box([8.2, 9.8], [b - 0.7, b + 0.7], [z, z + 1], c);
        }
      }
      // Only over the back half, so you see from above what is on the shelves.
      s.box([-10.4, 1.6], [-20.6, 20.6], [9.6, 10.1], [92, 116, 140], PATTERN.ribs);
      s.box([9, 9.3], [-20, 20], [9.6, 10], [88, 96, 112]);
    },
    glow: [255, 226, 180, 90, 26, 8],
  },
  /** The blue portal that carries a boat out of the water in two slings. */
  boatlift: {
    big: true,
    solids: (s) => {
      for (const b of [-4.6, 4.6]) {
        for (const a of [-5, 5]) {
          s.box([a - 0.35, a + 0.35], [b - 0.35, b + 0.35], [0.8, 7.6], BLUE);
          s.box([a - 0.9, a + 0.9], [b - 0.4, b + 0.4], [0, 1.4], DARK);
        }
        s.box([-5.6, 5.6], [b - 0.4, b + 0.4], [7.4, 8.1], BLUE);
      }
      s.box([-5.4, -4.6], [-4.6, 4.6], [7.4, 8.1], BLUE);
      for (const a of [-2.4, 2.2]) s.box([a - 0.3, a + 0.3], [-4.4, 4.4], [6.9, 7.1], YELLOW);
      s.box([-5.8, -4.4], [4.9, 5.9], [1, 3], YELLOW);
    },
  },
  boatstand: {
    solids: (s, dice) =>
      onStand(s, one(["aquaholic", "knot-guilty", "splashback"], dice, 5), dice, BLUE),
  },
  racetrailer: {
    solids: (s, dice) => {
      s.box([-3.4, 2.4], [-0.9, 0.9], [0.1, 0.28], STEEL);
      s.beam([2.4, 0, 0.2], [4.6, 0, 0.2], 0.2, STEEL);
      onStand(s, one(["tunnel-vision", "tunnel-vision", "shallow-grave"], dice, 5), dice, STEEL);
    },
  },
  /** Nets that lie to dry, in long folds. */
  nets: {
    solids: (s, dice) => {
      const colours: Colour[] = [
        [62, 138, 130],
        [206, 120, 60],
        [58, 98, 154],
      ];
      for (let k = 0; k < 5; k++) {
        const b = -2.2 + k * 1.1;
        const c = one(colours, dice + k * 0.31);
        const off = ((dice * 37 + k * 0.7) % 1) * 1.4;
        s.beam([-4.6 + off, b, 0.12], [4 + off, b + 0.7, 0.12], 0.8, c, PATTERN.planks, 0.22);
        s.round(4.2 + off, b + 0.7, 0.3, [0.1, 0.5], YELLOW);
      }
    },
  },
  /** Somebody lives on it. It never sails. */
  houseboat: {
    solids: (s, dice) => {
      const c = one(HOMES, dice, 3);
      s.box([-10, 10], [-2.6, 2.6], [0, 0.9], DARK);
      s.box([-9.8, 9.8], [-2.45, 2.45], [0.9, 1], WOOD, PATTERN.planks);
      s.box([-8.6, 5.4], [-2, 2], [1, 3.6], c, PATTERN.windows);
      s.box([-9, 5.8], [-2.3, 2.3], [3.6, 3.9], [112, 104, 110], PATTERN.ribs);
      // A garden on the roof, and a table on the deck in front.
      s.box([-7.6, -3.4], [-1.7, 1.7], [3.9, 4.1], [84, 132, 72]);
      s.box([-1.6, 1.4], [-1.2, 1.2], [3.9, 4.1], GLASS);
      s.round(3.6, 0.9, 0.3, [3.9, 5], STEEL);
      s.round(7.4, 0, 0.6, [1, 1.7], WOOD);
      s.round(7.4, 0, 1.3, [2.9, 3.1], one(CLOTH, dice, 7));
    },
    glow: [255, 206, 140, 100, 12, 0],
  },
  /** A small crane that puts a boat in the water. */
  davit: {
    big: true,
    solids: (s) => {
      s.box([-0.8, 0.8], [-0.8, 0.8], [0, 0.6], CONCRETE);
      s.round(0, 0, 0.45, [0.6, 5.2], YELLOW);
      s.beam([-1.2, 0, 5.2], [6.4, 0, 6.4], 0.5, YELLOW);
      s.box([-1.8, -0.9], [-0.5, 0.5], [4.8, 5.8], DARK);
      s.beam([6.2, 0, 6.2], [6.2, 0.05, 3], 0.12, DARK);
    },
  },
  /** Open to the front. The cloth has two colours, so a row of them looks like a paddock. */
  pittent: {
    big: true,
    solids: (s, dice) => {
      const c = one([RED, BLUE, YELLOW, GREEN, [214, 116, 54]] as Colour[], dice, 11);
      for (const a of [-4.6, 4.6]) {
        for (const b of [-4.6, 4.6]) s.box([a - 0.1, a + 0.1], [b - 0.1, b + 0.1], [0, 3], STEEL);
      }
      s.box([-4.8, -4.65], [-4.8, 4.8], [0, 3], PAPER);
      s.box([-4.8, 1.2], [-4.8, 4.8], [3, 3.2], c, PATTERN.stripes);
      s.gable([-4.8, 1.2], [-4.8, 4.8], [3.2, 4.4], c, PATTERN.stripes);
      s.box([1.2, 4.8], [-4.8, 4.8], [3, 3.12], PAPER);
      s.box([-3.8, -2.8], [-3.6, 3.6], [0, 1], [70, 72, 86]);
    },
    glow: [255, 234, 200, 80, 11, 4],
  },
  /** For who comes to see it. They look out over the water. */
  racestand: {
    big: true,
    solids: (s, dice) => {
      const [seats, side] = [7, 22];
      for (let k = 0; k < seats; k++) {
        const a = 5.6 - k * 1.7;
        const c: Colour = k % 2 ? [84, 98, 126] : [172, 170, 180];
        s.box([a - 1.7, a], [-side, side], [0, 0.7 + k * 0.72], c, PATTERN.planks);
        for (let n = 0; n < 22; n++) {
          const roll = (dice * 41 + n * 0.6180339 + k * 0.377) % 1;
          if (roll < 0.36) continue;
          const b = -side + 1 + n * ((side * 2 - 2) / 21) + roll * 0.7;
          const z = 0.7 + k * 0.72;
          s.box([a - 1.1, a - 0.6], [b - 0.24, b + 0.24], [z, z + 0.62], one(CLOTH, roll, 7));
          s.box([a - 1, a - 0.7], [b - 0.13, b + 0.13], [z + 0.62, z + 0.9], [150, 108, 84]);
        }
      }
      for (const b of [-side, -7.4, 7.4, side]) {
        s.box([-6.5, -6.1], [b - 0.2, b + 0.2], [0, 8.4], STEEL);
      }
      s.box([-7, -3.6], [-side - 0.6, side + 0.6], [8.4, 8.8], RED, PATTERN.stripes);
    },
    glow: [255, 236, 200, 110, 34, 4],
  },
  /** Three lamps on a pole, at both ends of the pontoon where they start. */
  startlights: {
    solids: (s) => {
      s.box([-0.12, 0.12], [-0.12, 0.12], [0, 4.4], STEEL);
      s.box([-0.25, 0.25], [-0.9, 0.9], [4.4, 5.1], DARK);
      for (const b of [-0.6, 0, 0.6]) s.round(0.05, b, 0.22, [5.1, 5.2], BEACON, PATTERN.light);
    },
    glow: [255, 80, 60, 90, 9, 0],
  },
  buoy: {
    big: true,
    solids: (s) => {
      const c: Colour = [240, 112, 40];
      s.round(0, 0, 2, [0, 0.9], c);
      s.round(0, 0, 1.6, [0.9, 2.3], c);
      s.round(0, 0, 1.2, [2.3, 3.4], PAPER);
      s.round(0, 0, 0.8, [3.4, 4.3], c);
      s.round(0, 0, 0.35, [4.3, 4.8], WARM, PATTERN.light);
    },
    glow: [255, 190, 110, 120, 16, 0],
  },
} satisfies Record<string, Prop>;
