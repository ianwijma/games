/** What stands and floats in the harbour. Ships lie with their bow in their own direction. */
import {
  BEACON,
  BLUE,
  BOXES,
  CARS,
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
import { type Colour, PATTERN, type Solids } from "./solids";

const HULLS: Colour[] = [
  [126, 48, 46],
  [40, 58, 92],
  [44, 44, 54],
  [54, 92, 84],
];
const ROOF: Colour[] = [
  [122, 112, 124],
  [104, 72, 66],
  [92, 104, 112],
  [134, 120, 104],
];
const DECK: Colour = [112, 78, 66];

/** A hull with a pointed bow: from `back` to `front`, `half` wide to each side. */
function hull(s: Solids, back: number, front: number, half: number, high: number, c: Colour) {
  const nose = half * 1.4;
  s.box([back, front - nose], [-half, half], [0, high], c);
  s.box([front - nose, front - nose * 0.45], [-half * 0.74, half * 0.74], [0, high + 0.2], c);
  s.box([front - nose * 0.45, front], [-half * 0.38, half * 0.38], [0, high + 0.4], c);
}

export const HARBOUR = {
  /** A long shed with doors on both sides. */
  hall: {
    big: true,
    solids: (s, dice) => {
      const c = one(ROOF, dice);
      s.box([-30, 30], [-12, 12], [0, 7], [c[0] * 0.8, c[1] * 0.76, c[2] * 0.74], PATTERN.ribs);
      s.gable([-30.6, 30.6], [-12.6, 12.6], [7, 10.4], c, PATTERN.ribs);
      for (let a = -24; a <= 24; a += 12) {
        s.box([a - 2.2, a + 2.2], [12, 12.15], [0.2, 4.4], dice < 0.5 ? DARK : WARM, PATTERN.plain);
        if (a % 24 === 0) s.box([a - 1.4, a + 1.4], [-1, 1], [10.2, 11.4], CONCRETE);
      }
    },
  },
  mast: {
    solids: (s) => {
      s.box([-0.3, 0.3], [-0.3, 0.3], [0, 18], STEEL);
      s.box([-1.6, 1.6], [-0.5, 0.5], [18, 18.5], [255, 240, 214], PATTERN.light);
    },
    glow: [255, 224, 176, 110, 46, 0],
  },
  /** The portal crane of a shipyard, over the whole dock. */
  goliath: {
    big: true,
    solids: (s) => {
      for (const b of [-24, 24]) {
        s.beam([-7, b, 0], [-1.4, b, 38], 1.8, BLUE);
        s.beam([7, b, 0], [1.4, b, 38], 1.8, BLUE);
        s.box([-9, 9], [b - 1.2, b + 1.2], [0, 2], DARK);
      }
      s.box([-2.4, 2.4], [-30, 30], [38, 42], BLUE, PATTERN.ribs);
      s.box([-3, 3], [-8, -2], [42, 45], PAPER);
      s.beam([0, -5, 16], [0, -5, 38], 0.3, DARK);
      for (const b of [-29, 29])
        s.box([-0.5, 0.5], [b - 0.5, b + 0.5], [42, 42.9], BEACON, PATTERN.light);
    },
    glow: [255, 224, 176, 110, 40, 0],
  },
  coal: { big: true, solids: (s, d) => heaps(s, d, [44, 40, 50]) },
  ore: { big: true, solids: (s, d) => heaps(s, d, [142, 74, 50]) },
  gravel: { big: true, solids: (s, d) => heaps(s, d, [158, 142, 122]) },
  scrap: {
    big: true,
    solids: (s, dice) => {
      heaps(s, dice, [112, 88, 80]);
      for (let k = 0; k < 9; k++) {
        const [a, b] = [Math.cos(k * 2.4) * (3 + k), Math.sin(k * 2.4) * (2 + k * 0.7)];
        const c = one([...CARS, STEEL, RED], dice + k * 0.07);
        s.box([a - 1.3, a + 1.3], [b - 0.8, b + 0.8], [2 + (k % 3), 4.4 + (k % 3)], c);
      }
    },
  },
  conveyor: {
    big: true,
    solids: (s) => {
      s.beam([-30, 0, 1.4], [26, 0, 9], 1.6, STEEL, PATTERN.lattice, 1.6);
      for (const a of [-12, 4, 18])
        s.box([a - 0.3, a + 0.3], [-0.6, 0.6], [0, 3 + (a + 30) * 0.13], DARK);
      s.box([25, 28], [-1.6, 1.6], [7, 10.6], YELLOW);
    },
  },
  bigtank: {
    big: true,
    solids: (s, dice) => {
      const c = one([PAPER, PAPER, CONCRETE, [168, 150, 134]] as Colour[], dice);
      s.round(0, 0, 14, [0, 13], c, PATTERN.planks);
      s.round(0, 0, 13.2, [13, 13.5], [188, 182, 184]);
      s.beam([14.4, -6, 0], [14.4, 6, 13], 1, DARK, PATTERN.plain, 0.4);
      s.box([-0.8, 0.8], [-0.8, 0.8], [13.5, 14.4], DARK);
      s.beam([0, 0, 13.7], [13.6, 0, 13.7], 0.6, STEEL);
    },
  },
  wagon: {
    solids: (s, dice) => {
      s.box([-7, 7], [-1.3, 1.3], [0.5, 1.2], DARK);
      if (dice < 0.45)
        s.box([-6.2, 6.2], [-1.25, 1.25], [1.2, 3.8], one(BOXES, dice, 3), PATTERN.ribs);
      else if (dice < 0.7) {
        s.box([-6.6, 6.6], [-1.3, 1.3], [1.2, 3], [98, 72, 62], PATTERN.ribs);
        s.box([-6.2, 6.2], [-1, 1], [3, 3.2], [40, 36, 46]);
      } else
        s.beam(
          [-6.4, 0, 2.6],
          [6.4, 0, 2.6],
          2.6,
          one([DARK, PAPER, STEEL], dice, 5),
          PATTERN.plain,
          2.8,
        );
    },
  },
  loco: {
    solids: (s, dice) => {
      const c = one([RED, BLUE, YELLOW], dice);
      s.box([-8, 8], [-1.4, 1.4], [0.5, 1.3], DARK);
      s.box([-7.6, 4.4], [-1, 1], [1.3, 3.4], c, PATTERN.ribs);
      s.box([4.4, 7.6], [-1.4, 1.4], [1.3, 4.1], c);
      s.box([7.5, 7.7], [-1.1, 1.1], [2.8, 3.8], GLASS);
      s.box([7.6, 7.8], [-1, -0.5], [1.5, 1.9], WARM, PATTERN.light);
      s.box([7.6, 7.8], [0.5, 1], [1.5, 1.9], WARM, PATTERN.light);
    },
  },
  /** Six new cars side by side, all in one colour or two. */
  newcars: {
    sprites: [flat("newcars", 16.4, 5, { height: 0.7, colours: CARS })],
  },
  /** Concrete with a striped board and a lamp on it, across a road that ends at the edge. */
  roadblock: {
    solids: (s) => {
      s.box([-0.45, 0.45], [-1.5, 1.5], [0, 0.45], CONCRETE);
      s.box([-0.2, 0.2], [-1.5, 1.5], [0.45, 1.1], CONCRETE);
      s.box([-0.3, -0.2], [-1.4, 1.4], [0.9, 1.7], RED, PATTERN.stripes);
      s.box([-0.12, 0.12], [-0.12, 0.12], [1.7, 2], WARM, PATTERN.light);
    },
    glow: [255, 120, 70, 120, 7, 0],
  },
  /** A roof over the lanes, with booths and barriers. */
  gate: {
    solids: (s) => {
      for (const b of [-6.6, 0, 6.6]) {
        s.box([-1.6, 1.6], [b - 0.8, b + 0.8], [0, 2.6], PAPER);
        s.box([1.6, 1.7], [b - 0.5, b + 0.5], [1.2, 2.2], WARM, PATTERN.light);
      }
      s.box([-3, 3], [-9, 9], [4.6, 5.2], STEEL, PATTERN.ribs);
      for (const b of [-5.4, 1.2]) s.box([3.4, 3.6], [b, b + 4], [1, 1.2], RED, PATTERN.stripes);
    },
    glow: [255, 220, 160, 100, 22, 0],
  },
  beacon: {
    big: true,
    solids: (s, dice) => {
      const c: Colour = dice < 0.5 ? RED : [70, 140, 96];
      s.round(0, 0, 3.4, [0, 1.2], CONCRETE);
      s.round(0, 0, 1.3, [1.2, 8], c);
      s.round(0, 0, 0.8, [8, 9.4], dice < 0.5 ? BEACON : [120, 255, 170], PATTERN.light);
    },
    glow: [255, 180, 130, 110, 26, 0],
  },

  /** Low in the water, with pipes and domes on a long flat deck. */
  tanker: {
    big: true,
    solids: (s, dice) => {
      const c = one(HULLS, dice);
      hull(s, -62, 62, 10, 5, c);
      s.box([-61, 48], [-9.2, 9.2], [5, 5.3], [126, 60, 52], PATTERN.planks);
      s.box([-59, -46], [-8.4, 8.4], [5, 17], PAPER, PATTERN.windows);
      s.box([-56, -49], [-11, 11], [17, 20], PAPER, PATTERN.windows);
      s.box([-61, -58.6], [-2.4, 2.4], [5, 20], c);
      s.beam([-44, 0, 6.6], [44, 0, 6.6], 1.4, STEEL);
      for (const b of [-3, 3]) s.beam([-44, b, 6.2], [44, b, 6.2], 0.6, PAPER);
      for (let a = -36; a < 44; a += 18) {
        s.box([a - 0.6, a + 0.6], [-8.4, 8.4], [5.3, 6.4], STEEL);
        for (const b of [-6, 6]) s.round(a + 9, b, 1.5, [5.3, 6.6], YELLOW);
      }
    },
  },
  /** A white cruise ship: rows of cabins, a pool on top and a funnel. */
  cruiser: {
    big: true,
    solids: (s, dice) => {
      hull(s, -92, 92, 13, 7, [226, 222, 226]);
      s.box([-92, 60], [-13.1, 13.1], [1, 2.4], one([BLUE, RED, [44, 58, 96]] as Colour[], dice));
      s.box([-88, 62], [-12, 12], [7, 17], [232, 228, 230], PATTERN.windows);
      s.box([-84, 50], [-10.4, 10.4], [17, 23], [238, 234, 236], PATTERN.windows);
      s.box([-83, 49], [-9.4, 9.4], [23, 23.3], [176, 142, 108], PATTERN.planks);
      s.box([-6, 16], [-4, 4], [23.3, 23.5], [86, 176, 214], PATTERN.light);
      s.box([-34, -20], [-3, 3], [23.3, 23.5], [86, 176, 214], PATTERN.light);
      s.box([38, 50], [-12.6, 12.6], [23, 27], [232, 228, 230], PATTERN.windows);
      s.box([-62, -48], [-4, 4], [23, 34], one([BLUE, RED, YELLOW], dice, 3));
      s.box([-61, -49], [-3.2, 3.2], [34, 35], DARK);
      for (let a = -76; a < 34; a += 9) {
        for (const b of [-10.9, 10.9])
          s.box([a, a + 6], [b - 0.9, b + 0.9], [17, 19], [238, 140, 54]);
      }
      s.round(26, 0, 3, [23.3, 27], [226, 222, 226]);
    },
    glow: [255, 230, 180, 120, 90, 0],
  },
  /** Brings cars and trucks: a box with a ramp at the back. */
  ferry: {
    big: true,
    solids: (s, dice) => {
      const c = one([BLUE, [62, 120, 104], RED] as Colour[], dice);
      hull(s, -58, 60, 11.4, 8, c);
      s.box([-57, 40], [-11, 11], [8, 17], PAPER, PATTERN.ribs);
      s.box([-56, 39], [-10.2, 10.2], [17, 17.3], [146, 138, 148]);
      s.box([20, 36], [-11.6, 11.6], [17, 21.5], PAPER, PATTERN.windows);
      s.box([-44, -34], [-3.4, 3.4], [17.3, 26], c);
      for (let a = -28; a < 14; a += 14) s.round(a, 6, 1.4, [17.3, 19], CONCRETE);
      s.beam([-58, 0, 5], [-70, 0, 0.6], 9, STEEL, PATTERN.ribs, 0.4);
    },
  },
  trawler: {
    solids: (s, dice) => {
      const c = one([BLUE, RED, [62, 120, 104], [44, 58, 96]] as Colour[], dice);
      hull(s, -12, 13, 3.4, 2.4, c);
      s.box([-11.4, 7.6], [-2.8, 2.8], [2.4, 2.6], WOOD, PATTERN.planks);
      s.box([0, 6], [-2.2, 2.2], [2.4, 5.8], PAPER);
      s.box([5.9, 6.1], [-1.8, 1.8], [4.2, 5.4], GLASS);
      s.beam([-3, 0, 2.6], [-3, 0, 11], 0.35, STEEL);
      s.beam([-3, 0, 10], [-10, 2.6, 6], 0.25, STEEL);
      s.beam([-3, 0, 10], [-10, -2.6, 6], 0.25, STEEL);
      s.box([-10.4, -5], [-2, 2], [2.6, 3.2], [70, 124, 112]);
    },
  },
  tug: {
    solids: (s, dice) => {
      const c = one([RED, [44, 58, 96], [40, 40, 50]] as Colour[], dice);
      hull(s, -11, 12, 4.4, 2.6, c);
      s.box([-10.4, 6], [-3.8, 3.8], [2.6, 2.8], DECK);
      s.box([-1, 6], [-2.8, 2.8], [2.6, 5.4], PAPER);
      s.box([0.6, 5], [-2.3, 2.3], [5.4, 7.6], PAPER, PATTERN.windows);
      s.box([-4, -2], [-0.9, 0.9], [2.6, 7.4], YELLOW);
      for (const b of [-4.4, 4.4]) s.box([-10, 6], [b - 0.3, b + 0.3], [1.4, 2.4], DARK);
    },
  },
  /** An open barge, empty or full. */
  barge: {
    solids: (s, dice) => {
      s.box([-22, 19], [-4.6, 4.6], [0, 2.4], one(HULLS, dice));
      s.box([19, 21.6], [-3.2, 3.2], [0, 2.6], one(HULLS, dice));
      const load = one(
        [
          [44, 40, 50],
          [142, 74, 50],
          [158, 142, 122],
          [82, 74, 84],
        ] as Colour[],
        dice,
        5,
      );
      s.box([-15, 17], [-3.8, 3.8], [2.4, 2.6], load);
      s.box([-10, 12], [-2.6, 2.6], [2.6, 3.4], load);
      s.box([-21, -17], [-3.4, 3.4], [2.4, 5], PAPER, PATTERN.windows);
    },
  },
} satisfies Record<string, Prop>;

/** Two heaps that run into each other. */
function heaps(s: Solids, dice: number, c: Colour) {
  const r = 11 + dice * 4;
  s.heap(-7, (dice - 0.5) * 3, r, 6 + dice * 3, c);
  s.heap(8, (0.5 - dice) * 3, r * 0.84, 5 + dice * 2.4, [c[0] * 0.94, c[1] * 0.94, c[2] * 0.94]);
}
