/** What the districts are known by. All of them are big: you see them from far away. */
import {
  BEACON,
  BLUE,
  CONCRETE,
  DARK,
  GLASS,
  legs,
  one,
  PAPER,
  PINK,
  type Prop,
  RED,
  SKY,
  STEEL,
  WARM,
  YELLOW,
} from "./palette";
import { type Colour, PATTERN, type Solids } from "./solids";

const STONE: Colour = [186, 164, 138];
const COPPER: Colour = [92, 156, 138];
const BRICK: Colour = [142, 78, 62];
const ROOF: Colour = [112, 70, 62];

/** A dome in steps, with a small tower on top. */
function dome(s: Solids, a: number, b: number, r: number, z: number, high: number, c: Colour) {
  const steps = 6;
  for (let k = 0; k < steps; k++) {
    const t = k / steps;
    const shade = 0.78 + t * 0.34;
    const tint: Colour = [c[0] * shade, c[1] * shade, c[2] * shade];
    s.round(a, b, r * Math.sqrt(1 - t * t), [z + high * t, z + high * (t + 1 / steps)], tint);
  }
}

export const LANDMARKS = {
  /** A needle of 52 m with a gold tip. */
  obelisk: {
    big: true,
    solids: (s) => {
      s.box([-5, 5], [-5, 5], [0, 1], CONCRETE);
      s.box([-3.6, 3.6], [-3.6, 3.6], [1, 5], PAPER);
      for (let k = 0; k < 5; k++) {
        const w = 2.5 - k * 0.3;
        s.box([-w, w], [-w, w], [5 + k * 9, 14 + k * 9], k % 2 === 0 ? PAPER : [206, 198, 190]);
      }
      s.box([-0.9, 0.9], [-0.9, 0.9], [50, 54], YELLOW);
    },
    glow: [255, 226, 170, 150, 26, 0],
  },
  /** A wall of light, 34 m high, that you see from three districts away. */
  bigsign: {
    big: true,
    solids: (s, dice) => {
      const c = one([PINK, SKY, YELLOW] as Colour[], dice);
      const d = one([SKY, PINK, WARM] as Colour[], dice);
      s.box([-3, 3], [-13, 13], [0, 7], DARK);
      for (const b of [-11, -4, 4, 11])
        s.box([-0.8, 0.8], [b - 0.6, b + 0.6], [7, 31], STEEL, PATTERN.lattice);
      s.box([-1.2, 1.2], [-13, 13], [10, 20], c, PATTERN.light);
      s.box([-1.3, 1.3], [-10, 10], [12, 18], DARK);
      s.box([-1.4, 1.4], [-8.6, 8.6], [13.4, 16.6], d, PATTERN.light);
      s.box([-1.2, 1.2], [-8, 8], [22, 28], d, PATTERN.light);
      s.box([-1.3, 1.3], [-6, 6], [23.6, 26.4], c, PATTERN.light);
      s.round(0, 0, 3, [29, 34], c, PATTERN.light);
    },
    glow: [255, 120, 200, 210, 60, 0],
  },
  /** The old customs house: stone, with a green copper dome. */
  customsdome: {
    big: true,
    solids: (s) => {
      s.box([-18, 18], [-10, 10], [0, 13], STONE, PATTERN.windows);
      s.box([-19, 19], [-11, 11], [13, 14], PAPER);
      s.box([-7, 7], [-14, 14], [0, 14], STONE, PATTERN.windows);
      s.gable([-7.4, 7.4], [-14.4, 14.4], [14, 18], ROOF);
      for (const b of [-13.6, 13.6])
        for (const a of [-5, -1.7, 1.7, 5])
          s.box([a - 0.6, a + 0.6], [b - 0.6, b + 0.6], [0, 12], PAPER);
      s.round(0, 0, 8.4, [14, 19], STONE, PATTERN.windows);
      dome(s, 0, 0, 8.6, 19, 9, COPPER);
      s.round(0, 0, 1.6, [28, 31], PAPER);
      s.box([-0.2, 0.2], [-0.2, 0.2], [31, 36], YELLOW);
    },
  },
  /** The fish market, with a clock tower on one end. */
  clockhall: {
    big: true,
    solids: (s) => {
      s.box([-26, 20], [-9, 9], [0, 7], BRICK, PATTERN.windows);
      s.gable([-27, 21], [-10.4, 10.4], [7, 13], [122, 128, 140], PATTERN.ribs);
      s.box([-22, 16], [-1.4, 1.4], [12, 14], GLASS, PATTERN.windows);
      s.box([20, 28], [-4, 4], [0, 26], BRICK);
      s.box([19.4, 28.6], [-4.6, 4.6], [26, 27], PAPER);
      s.box([20.6, 27.4], [-3.4, 3.4], [27, 32], PAPER);
      for (const [a, b] of [
        [24, 3.5],
        [24, -3.5],
        [20.5, 0],
        [27.5, 0],
      ] as const)
        s.box([a - 1.6, a + 1.6], [b - 1.6, b + 1.6], [28, 31], WARM, PATTERN.light);
      s.box([21.8, 26.2], [-2.2, 2.2], [32, 36], COPPER);
      s.box([23.4, 24.6], [-0.6, 0.6], [36, 41], COPPER);
    },
    glow: [255, 220, 150, 130, 30, 0],
  },
  /** A white villa with a dome, for someone who wants to be seen. */
  domedvilla: {
    big: true,
    solids: (s) => {
      s.box([-14, 14], [-6, 7], [0, 8], PAPER, PATTERN.windows);
      s.box([-14.6, 14.6], [-6.6, 7.6], [8, 8.8], [240, 234, 226]);
      for (const a of [-17, 17]) {
        s.box([a - 5, a + 5], [-9, 5], [0, 6], PAPER, PATTERN.windows);
        s.gable([a - 5.4, a + 5.4], [-9.4, 5.4], [6, 8.6], ROOF);
      }
      for (const a of [-4.5, -1.5, 1.5, 4.5]) s.round(a, -8, 0.5, [0, 8], [240, 234, 226]);
      s.box([-5.6, 5.6], [-9, -6], [8, 9], [240, 234, 226]);
      s.round(0, 0.6, 5.4, [8.8, 11.6], PAPER, PATTERN.windows);
      dome(s, 0, 0.6, 5.6, 11.6, 5.4, [214, 176, 96]);
      s.box([-0.15, 0.15], [0.45, 0.75], [17, 20], YELLOW);
    },
  },
  /** A tower full of books, 46 m high. */
  library: {
    big: true,
    solids: (s) => {
      s.box([-10, 10], [-8, 8], [0, 8], STONE, PATTERN.windows);
      s.box([-10.6, 10.6], [-8.6, 8.6], [8, 9], PAPER);
      s.box([-5.4, 5.4], [-5.4, 5.4], [9, 30], STONE, PATTERN.windows);
      s.box([-6, 6], [-6, 6], [30, 31], PAPER);
      s.box([-4, 4], [-4, 4], [31, 38], STONE, PATTERN.windows);
      s.box([-3, 3], [-3, 3], [38, 41], COPPER);
      s.box([-1.6, 1.6], [-1.6, 1.6], [41, 45], COPPER);
      s.box([-0.3, 0.3], [-0.3, 0.3], [45, 50], YELLOW);
    },
  },
  /** A roof of glass and steel over the stalls, open at the sides. */
  marketroof: {
    big: true,
    solids: (s) => {
      for (const a of [-24, -12, 0, 12, 24])
        for (const b of [-11, 0, 11]) s.box([a - 0.3, a + 0.3], [b - 0.3, b + 0.3], [0, 8], DARK);
      for (let k = -2; k <= 2; k++) {
        const c: Colour = k % 2 === 0 ? [206, 74, 62] : [226, 190, 120];
        s.gable([k * 12 - 6, k * 12 + 6], [-14, 14], [8, 12.6], c, PATTERN.ribs);
      }
      s.box([-30, 30], [-1, 1], [12, 13.4], GLASS, PATTERN.windows);
      s.box([-31, -30], [-6, 6], [8, 12], WARM, PATTERN.light);
      s.box([30, 31], [-6, 6], [8, 12], WARM, PATTERN.light);
    },
    glow: [255, 206, 130, 120, 40, 0],
  },
  /** One arch of an old railway bridge, 12 m long. They stand in a row. */
  archway: {
    big: true,
    solids: (s) => {
      for (const a of [-5, 5]) s.box([a - 1, a + 1], [-4.6, 4.6], [0, 7], BRICK);
      s.box([-4, 4], [-4.4, 4.4], [6, 7], [98, 54, 46]);
      s.box([-6.05, 6.05], [-4.8, 4.8], [7, 9.4], BRICK);
      s.box([-6.05, 6.05], [-3.6, 3.6], [9.4, 9.6], [104, 92, 96]);
      for (const b of [-4.6, 4.6])
        s.box([-6.05, 6.05], [b - 0.3, b + 0.3], [9.4, 10.6], [172, 104, 84]);
      for (const b of [-0.8, 0.8]) s.box([-6.05, 6.05], [b - 0.1, b + 0.1], [9.6, 9.8], STEEL);
    },
  },
  /** A long block of flats that somebody painted from end to end. */
  paintedslab: {
    big: true,
    solids: (s, dice) => {
      const colours: Colour[] = [
        [222, 92, 84],
        [232, 164, 72],
        [106, 176, 150],
        [92, 132, 196],
        [190, 104, 170],
      ];
      for (let k = 0; k < 7; k++) {
        const c = colours[(k + Math.floor(dice * 5)) % 5] as Colour;
        const a = -35 + k * 10;
        s.box([a, a + 10.05], [-6, 6], [0, 36], c, PATTERN.windows);
      }
      for (const a of [-24, 4, 26]) s.box([a - 2.4, a + 2.4], [-2.4, 2.4], [36, 39.4], CONCRETE);
      s.box([-35, 35], [-6.5, 6.5], [36, 36.8], PAPER);
    },
  },
  /** A real car, 17 m up in the air. */
  carpole: {
    big: true,
    solids: (s, dice) => {
      const c = one([RED, YELLOW, BLUE] as Colour[], dice);
      s.box([-2, 2], [-2, 2], [0, 1], CONCRETE);
      s.box([-0.5, 0.5], [-0.5, 0.5], [1, 17], STEEL);
      s.box([-0.3, 0.3], [-5, 5], [9, 13], WARM, PATTERN.light);
      s.box([-4, 4], [-1.8, 1.8], [17.4, 19], c);
      s.box([-1.9, 1.6], [-1.6, 1.6], [19, 20.4], GLASS);
      s.box([-1.6, 1.3], [-1.6, 1.6], [20.4, 20.6], c);
      for (const a of [-2.6, 2.6])
        for (const b of [-1.9, 1.9])
          s.box([a - 0.8, a + 0.8], [b - 0.25, b + 0.25], [16.8, 18.2], DARK);
    },
    glow: [255, 200, 120, 130, 20, 0],
  },
  /** Eight posts and a pointed roof, for music on Sunday. */
  bandstand: {
    big: true,
    solids: (s) => {
      s.round(0, 0, 5.4, [0, 1.1], PAPER);
      for (let k = 0; k < 8; k++) {
        const t = (k / 8) * Math.PI * 2;
        s.round(Math.cos(t) * 4.6, Math.sin(t) * 4.6, 0.2, [1.1, 5], PAPER);
      }
      for (let k = 0; k < 5; k++)
        s.round(
          0,
          0,
          6 - k * 1.2,
          [5 + k * 0.8, 5.9 + k * 0.8],
          k % 2 === 0 ? COPPER : [112, 182, 160],
        );
      s.box([-0.15, 0.15], [-0.15, 0.15], [9, 11], YELLOW);
    },
    glow: [255, 220, 150, 120, 14, 0],
  },
  /** 60 m of seats under a roof, looking at the track. */
  grandstand: {
    big: true,
    solids: (s) => {
      for (let k = 0; k < 5; k++)
        s.box(
          [-6 + k * 2.2, 5],
          [-30, 30],
          [k * 2, k * 2 + 2],
          k % 2 === 0 ? CONCRETE : [168, 78, 78],
        );
      s.box([5, 8], [-30, 30], [0, 13], PAPER, PATTERN.windows);
      for (let b = -28; b <= 28; b += 14) s.beam([6, b, 13], [-5, b, 15.4], 0.5, STEEL);
      s.box([-7, 8], [-31, 31], [15.4, 16], [206, 74, 62]);
      for (const b of [-20, 0, 20]) s.box([0, 0.3], [b - 0.15, b + 0.15], [16, 22], STEEL);
    },
  },
  /** A water tower on legs with a big painted star on it. */
  filmtank: {
    big: true,
    solids: (s) => {
      legs(s, 5, 24, 0.8, STEEL);
      for (const z of [8, 16]) {
        for (const b of [-5, 5]) s.beam([-5, b, z], [5, b, z], 0.4, STEEL);
        for (const a of [-5, 5]) s.beam([a, -5, z], [a, 5, z], 0.4, STEEL);
      }
      s.round(0, 0, 8, [24, 34], PAPER, PATTERN.planks);
      s.round(0, 0, 8.2, [27, 31], RED);
      dome(s, 0, 0, 8, 34, 4.4, [196, 190, 186]);
      s.box([-3, 3], [-0.7, 0.7], [38.4, 38.7], YELLOW);
      s.box([-0.7, 0.7], [-3, 3], [38.4, 38.7], YELLOW);
      s.box([-0.3, 0.3], [-0.3, 0.3], [38.4, 41], BEACON, PATTERN.light);
    },
  },
  /** An excavator with a wheel of buckets on a long arm. */
  bucketwheel: {
    big: true,
    solids: (s) => {
      for (const b of [-6, 6]) s.box([-8, 8], [b - 1.8, b + 1.8], [0, 2.4], DARK);
      s.box([-6, 6], [-5, 5], [2.4, 6], YELLOW);
      s.box([-5, 1], [-3.6, 3.6], [6, 10], [206, 150, 60], PATTERN.windows);
      s.beam([0, 0, 9], [30, 0, 7], 2.4, YELLOW, PATTERN.lattice, 2.6);
      s.beam([0, 0, 10], [-24, 0, 14], 2.4, YELLOW, PATTERN.lattice, 2.4);
      s.box([-27, -22], [-3, 3], [11, 15], CONCRETE);
      s.box([-0.6, 0.6], [-0.6, 0.6], [10, 24], YELLOW, PATTERN.lattice);
      s.beam([0, 0, 24], [28, 0, 8.4], 0.3, DARK);
      s.beam([0, 0, 24], [-23, 0, 15], 0.3, DARK);
      for (let k = 0; k < 8; k++) {
        const t = (k / 8) * Math.PI * 2;
        const [a, z] = [32 + Math.cos(t) * 5, 6.4 + Math.sin(t) * 5];
        s.beam([32, 0, 6.4], [a, 0, z], 0.5, STEEL, PATTERN.plain, 0.6);
        s.box([a - 0.9, a + 0.9], [-1.4, 1.4], [z - 0.9, z + 0.9], RED);
      }
    },
  },
} satisfies Record<string, Prop>;
