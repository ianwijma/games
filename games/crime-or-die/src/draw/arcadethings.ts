/** What stands in an arcade, a bar or a casino and only plays for itself: nobody can sit down at it yet. What they can play is in `games/`. */
import {
  BLUE,
  by,
  cabinet,
  DARK,
  GOLD,
  GREEN,
  NEON,
  pick,
  RED,
  STEEL,
  spin,
  stools,
  TOYS,
  WHITE,
  WOOD,
  wave,
} from "./gameparts";
import { type Colour, PATTERN, type Solids } from "./solids";
import type { Things } from "./thing";

const stick = (o: Solids, a: number, b: number, c: Colour) =>
  o.box([a - 0.05, a + 0.05], [b - 0.05, b + 0.05], [0.95, 1.1], c);
/** A flat round wheel in colours, that turns now and then. */
function wheel(o: Solids, a: number, b: number, r: number, z: number, turn: number, n: number) {
  o.round(a, b, r, [z, z + 0.08], DARK);
  for (let k = 0; k < n; k++) {
    const t = (k / n) * Math.PI * 2 + turn;
    const [p, q] = [a + Math.cos(t) * r * 0.62, b + Math.sin(t) * r * 0.62];
    const s = r * 0.2;
    o.box([p - s, p + s], [q - s, q + s], [z + 0.08, z + 0.12], pick(TOYS, k));
  }
  o.round(a, b, r * 0.2, [z + 0.12, z + 0.2], GOLD);
}

export const ARCADE = {
  fighter(k) {
    cabinet(k, 1.8, [58, 40, 96]);
    stick(k.o, -0.22, -0.16, RED);
    stick(k.o, 0.22, -0.16, BLUE);
  },
  cocktail({ o, clock, dice }) {
    o.box([-0.3, 0.3], [-0.24, 0.24], [0, 0.7], DARK);
    o.box([-0.24, 0.24], [-0.18, 0.18], [0.7, 0.72], [16, 26, 60], PATTERN.light);
    const t = clock * 0.8 + dice * 9;
    const [a, b] = [wave(t) * 0.36 - 0.18, wave(t * 1.37) * 0.24 - 0.12];
    o.box([a - 0.03, a + 0.03], [b - 0.03, b + 0.03], [0.72, 0.74], [255, 230, 70], PATTERN.light);
    o.round(0.2, 0.12, 0.05, [0.72, 0.84], [240, 180, 60]);
    stools(
      o,
      [
        [0, -0.4],
        [0, 0.4],
      ],
      RED,
    );
  },
  jetski(k) {
    cabinet(k, 1.6, [30, 110, 150]);
    const t = Math.sin(k.clock * 1.7 + k.dice * 9) * 0.1;
    k.o.box([-0.45, 0.45], [-0.95, 0.35], [0, 0.04], [60, 160, 210]);
    k.o.beam([t, -0.85, 0.45], [t, 0.2, 0.55], 0.44, [250, 150, 40], PATTERN.plain, 0.4);
    k.o.box([t - 0.3, t + 0.3], [0.02, 0.1], [0.8, 0.9], WHITE);
  },
  dance({ o, clock, dice }) {
    o.box([-0.95, 0.95], [0.7, 1.2], [0, 2.1], [50, 34, 84]);
    const lit = pick(NEON, clock * 2 + dice * 5);
    o.box([-0.8, 0.8], [0.58, 0.7], [1, 1.05], lit, PATTERN.light);
    for (const s of [-1, 1]) {
      const beat = Math.floor(clock * 2.4 + (s > 0 ? 0.5 : 0) + dice * 9);
      for (let k = 0; k < 9; k++) {
        const [a, b] = [s * 0.48 + ((k % 3) - 1) * 0.29, -0.72 + Math.floor(k / 3) * 0.29];
        const on = k % 2 === 1 && (beat * 3) % 9 === k - 1;
        const c: Colour = k % 2 === 1 ? (on ? pick(NEON, k) : [96, 60, 130]) : [52, 48, 66];
        o.box([a - 0.13, a + 0.13], [b - 0.13, b + 0.13], [0.1, 0.14], c, on ? PATTERN.light : 0);
      }
      o.box([s * 0.48 - 0.4, s * 0.48 + 0.4], [-1.1, -1.04], [0.9, 0.96], STEEL);
    }
  },
  drums({ o, clock, dice }) {
    o.box([-0.7, 0.7], [0.3, 0.7], [0, 1.9], [170, 40, 40]);
    o.box([-0.55, 0.55], [0.16, 0.3], [1, 1.05], pick(NEON, clock * 2 + dice * 4), PATTERN.light);
    for (const s of [-1, 1]) {
      const hit = Math.floor(clock * 4 + (s > 0 ? 2 : 0) + dice * 9) % 4 === 0 ? 0.05 : 0;
      o.round(s * 0.36, -0.22, 0.31, [0, 0.8 - hit], s > 0 ? BLUE : RED);
      o.round(s * 0.36, -0.22, 0.25, [0.8 - hit, 0.84 - hit], [246, 236, 214]);
    }
  },
  photobooth({ o, clock, dice }) {
    o.box([-0.7, 0.7], [-0.45, 0.45], [0, 2], [196, 60, 90]);
    o.box([-0.6, 0.6], [-0.35, 0.35], [2, 2.04], [240, 220, 230]);
    const flash = (clock * 0.23 + dice) % 1 < 0.03;
    o.box(
      [-0.5, 0],
      [-0.5, -0.44],
      [0.6, 1.9],
      flash ? WHITE : [90, 30, 50],
      flash ? PATTERN.light : 0,
    );
  },
  roller({ o, clock, dice }) {
    o.box([-0.42, 0.42], [-1.45, 0.7], [0, 0.6], [150, 100, 60]);
    o.box([-0.3, 0.3], [-1.4, 0.65], [0.6, 0.62], [214, 170, 110]);
    o.box([-0.42, 0.42], [0.7, 1.45], [0, 1.1], [60, 50, 110]);
    for (const [r, c] of [
      [0.32, WHITE],
      [0.23, RED],
      [0.14, WHITE],
      [0.07, DARK],
    ] as const) {
      o.round(0, 1.08, r, [1.1, 1.14 + (0.32 - r) * 0.2], c);
    }
    const t = (clock * 0.45 + dice) % 1;
    if (t < 0.8) {
      const b = -1.3 + t * 2.7;
      o.round(0, b, 0.07, [b > 0.7 ? 1.14 : 0.62, b > 0.7 ? 1.26 : 0.76], [240, 240, 230]);
    }
  },
  hoops({ o, clock, dice }) {
    o.box([-0.45, 0.45], [1, 1.2], [0, 2.5], [40, 40, 60]);
    o.box([-0.42, 0.42], [-1.15, 1], [0.6, 0.66], [220, 220, 226], PATTERN.lattice);
    const a = Math.sin(clock * 0.9 + dice * 9) * 0.16;
    o.round(a, 0.82, 0.17, [2, 2.03], [255, 90, 40]);
    o.round(a, 0.82, 0.12, [2.03, 2.05], DARK);
    for (let k = 0; k < 4; k++) {
      const t = (clock * 0.35 + k / 4 + dice) % 1;
      o.round(-0.25 + k * 0.17, 0.8 - t * 1.8, 0.1, [0.66, 0.86], [236, 130, 40]);
    }
    const t = (clock * 0.7 + dice * 3) % 1;
    o.round(
      a * t,
      -1 + t * 1.8,
      0.1,
      [1 + 5 * t * (1 - t) + t, 1.2 + 5 * t * (1 - t) + t],
      [236, 130, 40],
    );
  },
  bigwheel({ o, clock, dice }) {
    o.box([-0.7, 0.7], [0.2, 0.46], [0, 1.2], [96, 30, 110]);
    wheel(o, 0, 0, 0.48, 1.3, spin(clock, dice), 12);
    o.box([-0.05, 0.05], [-0.5, -0.38], [1.45, 1.52], WHITE);
  },
  stopper({ o, clock, dice }) {
    o.round(0, 0, 0.62, [0, 0.9], [40, 34, 70]);
    o.round(0, 0, 0.2, [0.9, 1.9], [255, 200, 60], PATTERN.light);
    const at = Math.floor(clock * 14 + dice * 40) % 16;
    for (let k = 0; k < 16; k++) {
      const t = (k / 16) * Math.PI * 2;
      const [a, b] = [Math.cos(t) * 0.5, Math.sin(t) * 0.5];
      const c = k === at ? ([255, 255, 220] as Colour) : pick(NEON, k);
      o.box(
        [a - 0.05, a + 0.05],
        [b - 0.05, b + 0.05],
        [0.9, 0.95],
        k === at ? c : by(c, 0.5),
        k === at ? PATTERN.light : 0,
      );
    }
  },
  boxer({ o, clock, dice }) {
    o.box([-0.4, 0.4], [0.2, 0.7], [0, 2.1], [170, 34, 40]);
    o.beam([0, 0.3, 2.1], [0, -0.35, 2.1], 0.12, STEEL);
    const t = Math.exp(-((clock * 0.5 + dice) % 1) * 4) * Math.sin(clock * 9) * 0.25;
    o.round(0, -0.32 + t, 0.17, [1.35, 1.8], [220, 60, 50]);
    o.box([-0.3, 0.3], [0.1, 0.2], [1.6, 1.66], pick(NEON, clock * 3), PATTERN.light);
  },
  capsules({ o, l, dice }) {
    o.box([-l, l], [-0.2, 0.22], [0, 1.4], RED);
    for (let k = 0; k < 6; k++) {
      const a = -l + 0.2 + k * ((2 * l - 0.4) / 5);
      o.round(a, 0, 0.14, [1.4, 1.5], pick(TOYS, k + dice * 9));
      o.box([a - 0.05, a + 0.05], [-0.24, -0.2], [0.8, 0.9], WHITE);
    }
  },
  picklock({ o, clock, dice }) {
    o.box([-0.44, 0.44], [-0.3, 0.44], [0, 1.6], [70, 78, 84]);
    o.round(0, 0.05, 0.3, [1.6, 1.66], STEEL);
    const t = Math.sin(clock * 0.9 + dice * 9) * 3;
    o.beam([0, 0.05, 1.7], [Math.cos(t) * 0.24, 0.05 + Math.sin(t) * 0.24, 1.7], 0.07, DARK);
    const open = Math.floor(clock * 0.4 + dice * 5) % 5 === 0;
    o.box(
      [0.28, 0.38],
      [-0.26, -0.16],
      [1.6, 1.66],
      open ? [90, 255, 120] : [255, 60, 60],
      PATTERN.light,
    );
  },
  changer({ o }) {
    o.box([-0.4, 0.4], [-0.16, 0.2], [0, 1.5], [246, 200, 50]);
    o.box([-0.04, 0.04], [-0.1, 0.14], [1.5, 1.54], WHITE, PATTERN.light);
    o.box([-0.12, 0.12], [0.02, 0.08], [1.5, 1.54], WHITE, PATTERN.light);
    o.box([-0.12, 0.12], [-0.08, -0.02], [1.5, 1.54], WHITE, PATTERN.light);
  },
  prizewall({ o, l, dice }) {
    o.box([-l, l], [0.14, 0.24], [0, 2.1], [120, 50, 130]);
    for (let r = 0; r < 3; r++) {
      const [b, z] = [0.12 - r * 0.13, 1.5 - r * 0.55];
      o.box([-l, l], [b - 0.1, b + 0.04], [z - 0.05, z], WHITE);
      for (let k = 0; k < 9; k++) {
        const a = -l + 0.2 + k * ((2 * l - 0.4) / 8);
        const s = 0.07 + ((k * 0.37 + r * 0.21 + dice) % 1) * 0.06;
        o.box(
          [a - s, a + s],
          [b - 0.09, b + 0.03],
          [z, z + s * 3],
          pick(TOYS, k * 2 + r + dice * 9),
        );
      }
    }
  },
  hockey({ o, clock, dice }) {
    o.box([-0.6, 0.6], [-1.12, 1.12], [0, 0.82], [36, 60, 130]);
    o.box([-0.52, 0.52], [-1.04, 1.04], [0.82, 0.84], [236, 244, 250], PATTERN.light);
    o.box([-0.52, 0.52], [-0.02, 0.02], [0.84, 0.85], RED);
    o.round(0, 0, 0.18, [0.84, 0.85], [170, 200, 240]);
    const [a, b] = [
      wave(clock * 1.7 + dice * 9) * 0.84 - 0.42,
      wave(clock * 1.1 + dice * 5) * 1.8 - 0.9,
    ];
    o.round(a, b, 0.05, [0.85, 0.89], [20, 200, 120]);
    o.round(a * 0.7, -0.9, 0.08, [0.85, 0.96], RED);
    o.round(a * 0.7, 0.9, 0.08, [0.85, 0.96], BLUE);
  },
  pinball({ o, clock, dice, tone }) {
    o.box([-0.34, 0.34], [-0.7, 0.45], [0.4, 0.95], tone(dice * 5));
    o.box([-0.29, 0.29], [-0.62, 0.42], [0.95, 0.97], [26, 30, 70]);
    o.box([-0.36, 0.36], [0.45, 0.7], [0.4, 1.8], tone(dice * 5));
    o.box([-0.3, 0.3], [0.5, 0.6], [1.8, 1.84], pick(NEON, clock + dice * 7), PATTERN.light);
    for (let k = 0; k < 6; k++) {
      const [a, b] = [-0.18 + (k % 3) * 0.18, 0.24 - Math.floor(k / 3) * 0.22];
      const on = Math.floor(clock * 5 + dice * 9) % 6 === k;
      o.round(a, b, 0.05, [0.97, 1], on ? [255, 250, 200] : pick(NEON, k), on ? PATTERN.light : 0);
    }
    const t = clock * 1.3 + dice * 9;
    o.round(wave(t) * 0.44 - 0.22, wave(t * 0.77) * 0.9 - 0.55, 0.03, [0.98, 1.03], WHITE);
  },
  pool({ o, dice }) {
    o.box([-0.62, 0.62], [-1.12, 1.12], [0.5, 0.82], WOOD);
    o.box([-0.52, 0.52], [-1.02, 1.02], [0.82, 0.84], GREEN);
    for (const a of [-0.52, 0.52])
      for (const b of [-1.02, 0, 1.02]) o.round(a, b, 0.06, [0.82, 0.86], DARK);
    for (let k = 0; k < 8; k++) {
      const [p, q] = [(dice * 97 + k * 0.618) % 1, (dice * 53 + k * 0.381) % 1];
      o.round(p * 0.84 - 0.42, q * 1.7 - 0.85, 0.035, [0.84, 0.9], k === 0 ? WHITE : pick(TOYS, k));
    }
    o.beam([0.5, -0.9, 0.9], [-0.1, -0.2, 0.9], 0.03, [226, 190, 130]);
  },
  foosball({ o, clock, dice }) {
    o.box([-0.4, 0.4], [-0.68, 0.68], [0.3, 0.85], WOOD);
    o.box([-0.34, 0.34], [-0.6, 0.6], [0.85, 0.86], [50, 140, 80]);
    for (let k = 0; k < 6; k++) {
      const b = -0.5 + k * 0.2;
      const s = Math.sin(clock * 1.6 + k * 2 + dice * 9) * 0.07;
      o.box([-0.48, 0.48], [b - 0.012, b + 0.012], [0.96, 0.98], STEEL);
      for (const a of [-0.2, 0, 0.2]) {
        o.box([a + s - 0.03, a + s + 0.03], [b - 0.03, b + 0.03], [0.88, 1.02], k % 2 ? RED : BLUE);
      }
    }
  },
  darts({ o, clock, dice }) {
    o.box([-0.4, 0.4], [0.1, 0.24], [0.6, 2.1], DARK);
    o.round(0, 0.02, 0.3, [1.5, 1.6], [230, 214, 180]);
    o.round(0, 0.02, 0.2, [1.6, 1.62], RED);
    o.round(0, 0.02, 0.1, [1.62, 1.64], [40, 130, 70]);
    o.box([-0.38, 0.38], [0.12, 0.2], [2.1, 2.14], pick(NEON, clock + dice * 5), PATTERN.light);
  },
  twoup({ o, clock, dice }) {
    o.round(0, 0, 2.3, [0, 0.16], WOOD);
    o.round(0, 0, 2.1, [0.16, 0.18], [206, 176, 122]);
    const t = (clock * 0.28 + dice) % 1;
    const z = t < 0.45 ? 0.3 + 26 * t * (0.45 - t) : 0.2;
    for (const s of [-1, 1]) {
      const wide = t < 0.45 ? Math.abs(Math.sin(clock * 11 + s)) * 0.1 + 0.02 : 0.12;
      o.box([s * 0.25 - 0.12, s * 0.25 + 0.12], [-wide, wide], [z, z + 0.03], GOLD);
    }
    for (let k = 0; k < 8; k++) {
      const p = (k / 8) * Math.PI * 2;
      const [a, b] = [Math.cos(p) * 1.8, Math.sin(p) * 1.8];
      o.box([a - 0.08, a + 0.08], [b - 0.05, b + 0.05], [0.18, 0.2], [120, 170, 110]);
    }
  },
} satisfies Things;
/** These only stand there. All others move, so their room is drawn again in every picture: see `MOVES` in `shopthings.ts`. */
export const ARCADE_STILL = [
  "capsules",
  "changer",
  "prizewall",
  "pool",
] as const satisfies readonly (keyof typeof ARCADE)[];
