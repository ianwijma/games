/** What grows, stands and lies about in wild land: see `map/nature.ts`. */
import { DARK, flat, PAPER, type Prop, STEEL } from "./palette";
import { type Colour, PATTERN } from "./solids";

const BARK: Colour = [98, 74, 58];
const PALE: Colour = [206, 196, 180];
const RUST: Colour = [164, 78, 44];

export const NATURE = {
  /** A flat crown that stands alone, with a round shadow. */
  acacia: {
    solids: (s) => s.box([-0.25, 0.25], [-0.25, 0.25], [0, 4.4], BARK),
    sprites: [flat("acacia", 9.5, 9.5, { height: 4.6, vary: 0.28, shadow: true })],
  },
  gum: {
    solids: (s) => s.box([-0.25, 0.25], [-0.25, 0.25], [0, 5], PALE),
    sprites: [flat("gum", 7.6, 7.6, { height: 5, vary: 0.3, shadow: true })],
  },
  /** Rings of dark needles, each smaller than the one below it. */
  pine: {
    solids: (s, dice) => {
      const size = 0.8 + dice * 0.45;
      const tone = 0.85 + ((dice * 7) % 1) * 0.35;
      s.box([-0.22, 0.22], [-0.22, 0.22], [0, 1.4], BARK);
      for (let k = 0; k < 4; k++) {
        const c: Colour = [30 * tone + k * 9, 66 * tone + k * 15, 48 * tone + k * 8];
        s.round(0, 0, (2.5 - k * 0.62) * size, [(1.2 + k * 1.7) * size, (3 + k * 1.7) * size], c);
      }
    },
  },
  deadtree: {
    solids: (s, dice) => {
      const c: Colour = dice < 0.5 ? [150, 138, 126] : [104, 92, 88];
      s.box([-0.2, 0.2], [-0.2, 0.2], [0, 3.4], c);
      for (let k = 0; k < 4; k++) {
        const a = dice * 6 + k * 1.7;
        const far = 1.4 + ((dice * 13 + k * 0.4) % 1);
        s.beam([0, 0, 2 + k * 0.4], [Math.cos(a) * far, Math.sin(a) * far, 3.2 + k * 0.5], 0.16, c);
      }
    },
  },
  stump: {
    solids: (s, dice) => {
      const r = 0.35 + dice * 0.25;
      s.round(0, 0, r, [0, 0.45], BARK);
      s.round(0, 0, r * 0.8, [0.45, 0.48], [206, 168, 118]);
    },
  },
  /** Trunks on a pile beside the track. */
  logs: {
    solids: (s) => {
      for (const [b, z] of [
        [-1.1, 0],
        [0, 0],
        [1.1, 0],
        [-0.55, 0.8],
        [0.55, 0.8],
      ] as const) {
        s.box([-3.4, 3.4], [b - 0.48, b + 0.48], [z, z + 0.85], [128 + b * 8, 92, 66]);
        s.box([3.4, 3.46], [b - 0.36, b + 0.36], [z + 0.1, z + 0.75], [214, 176, 124]);
        s.box([-3.46, -3.4], [b - 0.36, b + 0.36], [z + 0.1, z + 0.75], [214, 176, 124]);
      }
    },
  },
  reeds: {
    solids: (s, dice) => {
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4 + dice * 6;
        const r = 0.25 + ((k * 0.37 + dice) % 1) * 1.15;
        const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
        const high = 1.1 + ((k * 0.61 + dice) % 1) * 0.8;
        s.box([x - 0.07, x + 0.07], [y - 0.07, y + 0.07], [0, high], [112, 134, 70]);
        if (k % 3 === 0) {
          s.box([x - 0.1, x + 0.1], [y - 0.1, y + 0.1], [high, high + 0.3], [122, 82, 52]);
        }
      }
    },
  },
  cactus: {
    solids: (s, dice) => {
      const c: Colour = [84, 132 + dice * 22, 78];
      const high = 2.4 + dice * 1.6;
      s.round(0, 0, 0.34, [0, high], c);
      for (const side of dice < 0.7 ? [-1, 1] : [1]) {
        const at = high * (side > 0 ? 0.5 : 0.36);
        s.beam([0, 0, at], [0, side * 0.95, at], 0.34, c);
        s.round(0, side * 0.95, 0.22, [at, at + 0.9 + dice * 0.5], c);
      }
      s.round(0, 0, 0.16, [high, high + 0.12], [226, 110, 150]);
    },
  },
  tuft: { sprites: [flat("tuft", 1.5, 1.5, { height: 0.35, vary: 0.4 })] },
  /** They stand still: nobody pays for the wind here. */
  turbine: {
    big: true,
    solids: (s, dice) => {
      s.round(0, 0, 1.7, [0, 1], [196, 194, 200]);
      s.round(0, 0, 1.1, [1, 18], PAPER);
      s.round(0, 0, 0.8, [18, 36], PAPER);
      s.box([-2.4, 1.8], [-0.9, 0.9], [36, 38], PAPER);
      s.round(2.1, 0, 0.8, [36.4, 37.6], [210, 208, 214]);
      for (let k = 0; k < 3; k++) {
        const a = dice * 2 + (k * Math.PI * 2) / 3;
        const tip = [2.2, Math.cos(a) * 17, 37 + Math.sin(a) * 17] as const;
        s.beam([2.2, 0, 37], tip, 0.4, PAPER, PATTERN.plain, 1.1);
      }
      s.box([-2, -1.6], [-0.2, 0.2], [38, 38.5], [255, 70, 60], PATTERN.light);
    },
    glow: [255, 90, 80, 60, 20, 0],
  },
  termite: {
    solids: (s, dice) => {
      const k = 0.8 + dice * 0.5;
      s.round(0, 0, 0.9 * k, [0, 0.8], [156, 96, 62]);
      s.round(0.1, 0, 0.62 * k, [0.8, 1.7], [172, 108, 70]);
      s.round(0.05, 0.1, 0.34 * k, [1.7, 2.5 * k], [188, 122, 80]);
    },
  },
  /** A pump that nods over its hole. */
  oilpump: {
    solids: (s, dice) => {
      const nod = Math.sin(dice * 9) * 0.7;
      s.box([-3.4, 2.4], [-0.7, 0.7], [0, 0.4], [150, 146, 150]);
      for (const b of [-0.55, 0.55]) {
        s.beam([-1, b, 0.4], [0, b * 0.4, 3.6], 0.22, STEEL);
        s.beam([1, b, 0.4], [0, b * 0.4, 3.6], 0.22, STEEL);
      }
      s.beam([-2.4, 0, 3.7 + nod], [2.5, 0, 3.7 - nod], 0.4, RUST, PATTERN.plain, 0.5);
      s.box([2.4, 3], [-0.32, 0.32], [2.9 - nod, 4.3 - nod], RUST);
      s.beam([2.8, 0, 0.3], [2.8, 0, 3 - nod], 0.1, DARK);
      s.box([-3, -2], [-0.6, 0.6], [0.4, 1.7 + nod], DARK);
    },
  },
  bones: {
    solids: (s) => {
      const c: Colour = [232, 224, 204];
      s.box([-1.5, 1.2], [-0.08, 0.08], [0.2, 0.36], c);
      for (let k = 0; k < 5; k++) {
        const a = -1.1 + k * 0.5;
        for (const b of [-1, 1]) s.beam([a, 0, 0.32], [a - 0.1, b * 0.62, 0.05], 0.1, c);
      }
      s.box([1.3, 1.95], [-0.24, 0.24], [0.08, 0.5], c);
      for (const b of [-1, 1]) s.beam([1.5, b * 0.2, 0.45], [1.4, b * 0.75, 0.75], 0.1, c);
    },
  },
  redrock: {
    sprites: [
      flat("rock", 4.4, 4.4, {
        height: 1.4,
        vary: 0.55,
        shadow: true,
        colours: [
          [214, 106, 66],
          [196, 88, 54],
          [226, 128, 82],
        ],
      }),
    ],
  },
  /** A red gate with a green roof over the street, and lit lanterns under it. */
  lanterngate: {
    big: true,
    solids: (s) => {
      const [red, green]: [Colour, Colour] = [
        [186, 44, 44],
        [46, 122, 96],
      ];
      for (const b of [-5.4, 5.4]) {
        s.box([-0.6, 0.6], [b - 0.6, b + 0.6], [0, 8], red);
        s.box([-0.9, 0.9], [b - 0.9, b + 0.9], [0, 0.8], [196, 190, 184]);
      }
      s.box([-0.5, 0.5], [-7, 7], [6.4, 7.2], [232, 186, 74]);
      for (const [wide, z] of [
        [2.4, 8],
        [1.7, 9.2],
        [0.8, 10.2],
      ] as const) {
        s.box([-wide, wide], [-8.4, 8.4], [z, z + 0.5], green, PATTERN.ribs);
      }
      s.box([-0.3, 0.3], [-8.6, 8.6], [10.7, 11.1], [240, 200, 90]);
      for (const b of [-3.6, -1.2, 1.2, 3.6]) {
        for (const a of [-2.9, 2.9]) s.round(a, b, 0.6, [6.6, 7.8], [255, 96, 60], PATTERN.light);
      }
    },
    glow: [255, 120, 70, 170, 26, 0],
  },
  /** Ribs of steel with trees behind the glass. */
  glassdome: {
    big: true,
    solids: (s) => {
      const glass: Colour = [150, 206, 200];
      s.round(0, 0, 17, [0, 3], [214, 220, 222], PATTERN.windows);
      for (let k = 0; k < 7; k++) {
        const a = k * 2.4;
        const r = k === 0 ? 0 : 7 + (k % 3) * 2.4;
        s.round(Math.cos(a) * r, Math.sin(a) * r, 3.2, [3, 7 + (k % 3)], [48, 112 + k * 6, 62]);
      }
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const [c, n] = [Math.cos(a), Math.sin(a)];
        s.beam([c * 17, n * 17, 3], [c * 13, n * 13, 9.5], 0.4, PAPER);
        s.beam([c * 13, n * 13, 9.5], [c * 4, n * 4, 14.4], 0.4, PAPER);
        s.beam(
          [c * 15, n * 15, 6.4],
          [Math.cos(a + 0.52) * 15, Math.sin(a + 0.52) * 15, 6.4],
          0.26,
          glass,
        );
        s.beam(
          [c * 9, n * 9, 12],
          [Math.cos(a + 0.52) * 9, Math.sin(a + 0.52) * 9, 12],
          0.26,
          glass,
        );
      }
      s.round(0, 0, 4.2, [14.2, 14.9], glass, PATTERN.light);
    },
    glow: [160, 240, 200, 130, 48, 0],
  },
  /** What is left of a temple: a column, whole or broken. */
  column: {
    solids: (s, dice) => {
      const c: Colour = [214, 190, 148];
      const high = dice < 0.35 ? 1.2 + dice * 3 : 5;
      s.box([-0.8, 0.8], [-0.8, 0.8], [0, 0.5], [194, 168, 128]);
      s.round(0, 0, 0.58, [0.5, high], c, PATTERN.ribs);
      if (high > 4) s.box([-0.8, 0.8], [-0.8, 0.8], [high, high + 0.45], c);
      else s.beam([1.6, -1.4, 0.45], [4, 0.4, 0.45], 0.9, c);
    },
  },
} satisfies Record<string, Prop>;
