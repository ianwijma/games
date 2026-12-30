/**
 * Arcade machines, casino tables, slots, and what stands in a club. You look straight down, so each has to be
 * known by its top: ice with a puck, a claw over toys, a wheel that turns. They only play for themselves:
 * the games come later. Sizes are in `THING_SIZE`, the ideas in research 39.
 */
import type { Rgb } from "../shops/kinds";
import { type Colour, PATTERN, type Solids } from "./solids";

/**
 * What a drawing gets. `o` stands in the middle of the thing with its direction to the right for who stands
 * before it, so the front is at -b. `tone` picks one colour of the shop, or a mix of them.
 */
export interface Ask {
  o: Solids;
  /** Half its length and half its depth. */
  l: number;
  d: number;
  dice: number;
  tone: (k: number) => Colour;
  clock: number;
}
type Drawing = (ask: Ask) => void;

const DARK: Colour = [30, 28, 38];
const IRON: Colour = [84, 86, 98];
const STEEL: Colour = [176, 180, 192];
const WHITE: Colour = [238, 238, 242];
const GOLD: Colour = [232, 190, 84];
const WOOD: Colour = [128, 82, 52];
const RED: Colour = [214, 52, 60];
const BLUE: Colour = [60, 110, 214];
const GREEN: Colour = [34, 122, 80];
/** The cloth of poker, as on the table when you sit at it: see `designer/poker/look.ts`. */
const CLOTH: Colour = [42, 98, 160];
const PINK: Colour = [255, 92, 176];
const NEON: Colour[] = [PINK, [90, 230, 255], [150, 255, 120], [255, 214, 70], [186, 110, 255]];
const TOYS: Colour[] = [
  [240, 130, 60],
  [90, 170, 230],
  [246, 220, 110],
  [230, 110, 170],
  [140, 200, 110],
];

/** What goes around on the money wheel, as on the one that they play at: see `designer/wheel/look.ts`. */
const PAPER: Colour = [241, 228, 200];
const CLOVER: Colour = [31, 138, 85];
const WEDGES = [PAPER, CLOVER, PAPER, RED, PAPER, BLUE, PAPER, RED, PAPER, GOLD, PAPER, RED];
/** The six who run to the car, in the race machine: the same colours as `COLOURS` in `@games/race`. */
const CROOKS: Colour[] = [
  [207, 68, 54],
  [154, 79, 158],
  [239, 228, 203],
  [47, 98, 184],
  [168, 90, 38],
  [230, 185, 47],
];

const by = (c: Rgb, k: number): Colour => [
  Math.min(255, c[0] * k),
  Math.min(255, c[1] * k),
  Math.min(255, c[2] * k),
];
const pick = <T>(list: readonly T[], k: number): T =>
  list[((Math.floor(k) % list.length) + list.length) % list.length] as T;
const wave = (t: number) => Math.abs((((t % 2) + 2) % 2) - 1);

/** The body of a cabinet against a wall: dark sides, a lit screen, and the panel in front of it. */
function cabinet({ o, l, d, dice, clock }: Ask, high: number, c: Colour, panel = 0.35) {
  o.box([-l + 0.08, l - 0.08], [d - 0.45, d - 0.04], [0, high], c);
  o.box([-l + 0.08, l - 0.08], [d - 0.45 - panel, d - 0.45], [0, 0.95], by(c, 0.75));
  const beat = Math.floor(clock * 1.6 + dice * 9);
  const lit = pick(NEON, beat + dice * 5);
  o.box([-l + 0.16, l - 0.16], [d - 0.62, d - 0.46], [0.98, 1.03], lit, PATTERN.light);
  o.box(
    [-l + 0.12, l - 0.12],
    [d - 0.16, d - 0.08],
    [high, high + 0.03],
    by(lit, 0.8),
    PATTERN.light,
  );
}
const stick = (o: Solids, a: number, b: number, c: Colour) =>
  o.box([a - 0.05, a + 0.05], [b - 0.05, b + 0.05], [0.95, 1.1], c);
/** Two seats, or more, before something. */
const stools = (o: Solids, at: readonly (readonly [number, number])[], c: Colour) => {
  for (const [a, b] of at) o.round(a, b, 0.17, [0, 0.55], c);
};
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
/** Spins hard, slows down, and stands a while. */
const spin = (clock: number, dice: number, round = 9) => {
  const t = (clock + dice * 31) % round;
  const turns = Math.floor((clock + dice * 31) / round);
  const p = Math.min(1, t / (round * 0.6));
  return turns * 2.4 + (1 - (1 - p) ** 3) * 14;
};
/** A half round table with the dealer on the straight side, players on the other. */
function half({ o, dice, clock }: Ask, cloth: Colour) {
  o.box([-0.95, 0.95], [-0.1, 0.42], [0.7, 0.82], cloth);
  o.round(0, -0.1, 0.72, [0.7, 0.82], cloth);
  o.box([-1, 1], [0.42, 0.5], [0.7, 0.88], WOOD);
  o.box([-0.35, 0.35], [0.26, 0.38], [0.82, 0.88], [220, 200, 120]);
  for (let k = 0; k < 5; k++) {
    const t = Math.PI * (0.14 + k * 0.18);
    const [a, b] = [-Math.cos(t), -Math.sin(t)];
    stools(o, [[a * 1.02, b * 0.86 - 0.02]], [66, 52, 48]);
    // Cards come and go.
    if (Math.floor(clock * 0.5 + k * 0.7 + dice * 7) % 3 > 0) {
      o.box(
        [a * 0.55 - 0.05, a * 0.55 + 0.05],
        [b * 0.48 - 0.12, b * 0.48 + 0.02],
        [0.82, 0.84],
        WHITE,
      );
      o.box(
        [a * 0.55 + 0.03, a * 0.55 + 0.13],
        [b * 0.48 - 0.1, b * 0.48 + 0.04],
        [0.84, 0.86],
        WHITE,
      );
    }
    o.box(
      [a * 0.75 - 0.05, a * 0.75 + 0.05],
      [b * 0.66 - 0.05, b * 0.66 + 0.05],
      [0.82, 0.9],
      pick(TOYS, k),
    );
  }
}
/** Somebody in a sequin suit, a jacket or a hat, who walks and turns round a pole. */
function dancer(
  o: Solids,
  a: number,
  b: number,
  look: number,
  z: number,
  dice: number,
  clock: number,
) {
  const suit = pick(
    [PINK, GOLD, [120, 220, 255], [190, 60, 220], [240, 240, 250]] as Colour[],
    dice * 17,
  );
  const skin = pick(
    [
      [236, 196, 162],
      [198, 144, 102],
      [120, 78, 54],
    ] as Colour[],
    dice * 29,
  );
  const [c, s] = [Math.cos(look), Math.sin(look)];
  const p = (u: number, v: number) => [a + u * c - v * s, b + u * s + v * c] as const;
  const swing = Math.sin(clock * 3.4) * 0.12;
  // Broad, as everybody in the city, or you would not see them from above.
  const put = (u: number, v: number, half: number, h: [number, number], col: Colour) => {
    const [x, y] = p(u * 1.5, v * 1.5);
    const r = half * 1.6;
    o.box([x - r, x + r], [y - r, y + r], [z + h[0], z + h[1]], col);
  };
  put(swing, 0.09, 0.08, [0, 0.8], DARK);
  put(-swing, -0.09, 0.08, [0, 0.8], DARK);
  put(0, 0, 0.17, [0.8, 1.35], suit);
  put(0.12, 0.24, 0.06, [1.2 + swing, 1.5 + swing], skin);
  put(0.12, -0.24, 0.06, [1, 1.3], skin);
  put(0, 0, 0.13, [1.35, 1.65], skin);
  put(-0.03, 0, 0.17, [1.62, 1.74], dice > 0.5 ? DARK : suit);
}

export const GAMES = {
  // --- Screens, wheels and guns ---
  fighter(k) {
    cabinet(k, 1.8, [58, 40, 96]);
    stick(k.o, -0.22, -0.16, RED);
    stick(k.o, 0.22, -0.16, BLUE);
  },
  lightgun(k) {
    cabinet(k, 1.8, [40, 60, 66]);
    k.o.beam([-0.2, -0.05, 1], [-0.2, -0.4, 1], 0.09, RED);
    k.o.beam([0.2, -0.05, 1], [0.2, -0.4, 1], 0.09, BLUE);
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
  racer(k) {
    const { o, d, tone, dice } = k;
    cabinet({ ...k, d }, 1.9, tone(dice * 5));
    o.box([-0.24, 0.24], [-0.95, -0.35], [0.1, 0.5], DARK);
    o.box([-0.24, 0.24], [-0.98, -0.82], [0.5, 1.1], tone(dice * 5));
    o.round(0, 0.12, 0.15, [0.96, 1], DARK);
  },
  racers(k) {
    for (let n = 0; n < 4; n++) {
      const a = -1.5 + n;
      const c = pick([RED, BLUE, [240, 200, 60], [60, 170, 90]] as Colour[], n);
      const { o } = k;
      o.box([a - 0.44, a + 0.44], [0.5, 0.96], [0, 1.8], DARK);
      const lit = pick(NEON, Math.floor(k.clock * 1.6 + n));
      o.box([a - 0.36, a + 0.36], [0.36, 0.5], [0.98, 1.03], lit, PATTERN.light);
      o.box([a - 0.24, a + 0.24], [-0.9, -0.25], [0.1, 0.5], c);
      o.box([a - 0.24, a + 0.24], [-0.96, -0.8], [0.5, 1.1], c);
      o.round(a, 0.1, 0.15, [0.96, 1], DARK);
    }
    k.o.box([-1.95, 1.95], [0.7, 0.9], [1.8, 1.86], GOLD, PATTERN.light);
  },
  moto(k) {
    cabinet(k, 1.8, [150, 40, 40]);
    const lean = Math.sin(k.clock * 1.3 + k.dice * 9) * 0.12;
    k.o.beam([lean, -0.85, 0.7], [lean * 0.4, 0.2, 0.7], 0.3, RED, PATTERN.plain, 0.4);
    k.o.box([lean - 0.32, lean + 0.32], [0.02, 0.1], [0.92, 1], DARK);
    k.o.box([lean - 0.15, lean + 0.15], [-0.75, -0.35], [0.9, 0.98], DARK);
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
  gunbooth({ o, clock, dice }) {
    o.box([-0.95, 0.95], [-1.1, 1.2], [0, 2.3], [26, 24, 34]);
    o.box([-0.8, 0.8], [-0.9, 1], [2.3, 2.34], [70, 24, 34]);
    o.box([-0.7, 0.7], [-1.2, -1.1], [0.4, 0.5], pick(NEON, clock * 3 + dice * 5), PATTERN.light);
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
  // --- Tickets, throwing and hitting ---
  hammer({ o, clock, dice }) {
    o.box([-0.42, 0.42], [-0.35, 0.45], [0, 0.85], [230, 170, 50]);
    o.box([-0.42, 0.42], [0.32, 0.46], [0.85, 1.4], [50, 80, 160]);
    for (let k = 0; k < 5; k++) {
      const [a, b] = [-0.26 + (k % 3) * 0.26, k < 3 ? 0.12 : -0.14];
      const up = Math.floor(clock * 2.2 + dice * 9) % 5 === k ? 0.2 : 0.02;
      o.round(a, b, 0.09, [0.85, 0.86], DARK);
      if (up > 0.1) {
        o.round(a, b, 0.08, [0.86, 0.86 + up], [236, 190, 150]);
        o.round(a, b, 0.1, [0.86 + up, 0.92 + up], [36, 56, 120]);
      }
    }
    o.beam([0.3, -0.3, 0.9], [0.1, -0.45, 0.9], 0.12, RED);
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
  horserace({ o, clock, dice }) {
    o.box([-2.4, 2.4], [0.1, 1.4], [0, 1], [30, 110, 66]);
    for (let k = 0; k < 6; k++) {
      const b = 0.24 + k * 0.2;
      o.box([-2.3, 2.3], [b + 0.08, b + 0.1], [1, 1.02], WHITE);
      const t =
        (clock * (0.05 + pick([0.012, 0.02, 0.016, 0.008, 0.022, 0.014], k + dice * 6)) + dice) % 1;
      const a = -2.2 + t * 4.4;
      const hop = Math.abs(Math.sin(clock * 9 + k)) * 0.05;
      // Tin crooks: a head, a coat in their colour, and what they took on their back.
      const [low, high] = [1.05 + hop, 1.2 + hop];
      o.box([a - 0.07, a + 0.07], [b - 0.07, b + 0.07], [low, high], pick(CROOKS, k));
      o.round(a + 0.03, b, 0.045, [high, high + 0.08], [240, 201, 160]);
      o.round(a - 0.12, b, 0.06, [low + 0.03, high], [169, 130, 79]);
      stools(o, [[-2 + k * 0.8, -1]], RED);
      o.box([-2.25 + k * 0.8, -1.75 + k * 0.8], [-0.5, 0], [0, 0.9], [200, 150, 60]);
    }
  },
  // The same race in a cabinet for two: the track lies on top of it, so from above you see them run.
  derby({ o, clock, dice }) {
    o.box([-0.96, 0.96], [-0.3, 0.46], [0, 1.15], [120, 40, 52]);
    o.box([-0.9, 0.9], [-0.22, 0.42], [1.15, 1.2], [30, 110, 66]);
    for (let k = 0; k < 6; k++) {
      const b = -0.15 + k * 0.1;
      if (k > 0) o.box([-0.88, 0.88], [b - 0.055, b - 0.045], [1.2, 1.21], WHITE);
      const own = pick([0.05, 0.035, 0.045, 0.03, 0.055, 0.04], k + dice * 6);
      const a = -0.8 + ((clock * (0.06 + own) + dice + k * 0.13) % 1) * 1.6;
      const hop = Math.abs(Math.sin(clock * 9 + k)) * 0.03;
      o.box([a - 0.06, a + 0.06], [b - 0.04, b + 0.04], [1.21 + hop, 1.33 + hop], pick(CROOKS, k));
      o.round(a + 0.02, b, 0.03, [1.33 + hop, 1.39 + hop], [240, 201, 160]);
    }
    // The car they run to, a panel with buttons for each of the two, and the sign on the back.
    o.box([0.8, 0.92], [-0.22, 0.42], [1.2, 1.28], GOLD);
    for (const a of [-0.5, 0.5]) {
      o.box([a - 0.3, a + 0.3], [-0.5, -0.3], [0, 0.95], IRON);
      for (let k = 0; k < 3; k++) {
        const [p, q] = [a - 0.18 + k * 0.18, -0.4];
        o.round(p, q, 0.045, [0.95, 1], pick(CROOKS, k + (a > 0 ? 3 : 0)));
      }
    }
    const lit = pick(NEON, clock * 1.5 + dice * 5);
    o.box([-0.9, 0.9], [0.4, 0.5], [1.2, 1.7], DARK);
    o.box([-0.8, 0.8], [0.36, 0.4], [1.4, 1.62], lit, PATTERN.light);
  },
  // --- Claws, pushers and coins ---
  claw({ o, clock, dice }) {
    o.box(
      [-0.44, 0.44],
      [-0.44, 0.44],
      [0, 0.8],
      pick([PINK, [250, 210, 60], [90, 200, 220]] as Colour[], dice * 7),
    );
    for (let k = 0; k < 9; k++) {
      const [a, b] = [-0.28 + (k % 3) * 0.28, -0.26 + Math.floor(k / 3) * 0.28];
      o.box(
        [a - 0.11, a + 0.11],
        [b - 0.11, b + 0.11],
        [0.8, 0.95 + ((k * 0.37 + dice) % 0.12)],
        pick(TOYS, k * 3 + dice * 9),
      );
    }
    for (const [a, b] of [
      [-0.42, -0.42],
      [0.42, -0.42],
      [-0.42, 0.42],
      [0.42, 0.42],
    ] as const) {
      o.box([a - 0.03, a + 0.03], [b - 0.03, b + 0.03], [0.8, 1.9], STEEL);
    }
    const [a, b] = [
      wave(clock * 0.31 + dice * 9) * 0.5 - 0.25,
      wave(clock * 0.23 + dice * 5) * 0.5 - 0.25,
    ];
    const low = Math.max(0, Math.sin(clock * 0.8 + dice * 9) - 0.6) * 1.5;
    o.box([-0.42, 0.42], [b - 0.02, b + 0.02], [1.84, 1.88], STEEL);
    for (const s of [0, 1, 2]) {
      const t = s * 2.1 + 0.4;
      o.beam(
        [a, b, 1.7 - low],
        [a + Math.cos(t) * 0.12, b + Math.sin(t) * 0.12, 1.5 - low],
        0.05,
        WHITE,
      );
    }
  },
  claws(k) {
    k.o.box([-0.98, 0.98], [-0.46, 0.46], [0, 0.7], WHITE);
    const { o, l } = k;
    for (const s of [-1, 1]) {
      for (let n = 0; n < 6; n++) {
        const [a, b] = [s * l * 0.5 - 0.25 + (n % 3) * 0.25, n < 3 ? -0.16 : 0.16];
        o.box(
          [a - 0.1, a + 0.1],
          [b - 0.13, b + 0.13],
          [0.7, 0.92],
          pick(TOYS, n * 2 + s + k.dice * 9),
        );
      }
      const a = s * l * 0.5 + (wave(k.clock * 0.3 + s + k.dice * 7) - 0.5) * 0.5;
      o.round(a, 0, 0.1, [1.5, 1.6], s > 0 ? PINK : BLUE);
    }
    o.box([-0.98, 0.98], [0.42, 0.46], [0.7, 1.9], PINK, PATTERN.light);
  },
  giantclaw({ o, clock, dice }) {
    o.box([-1.2, 1.2], [-1.2, 1.2], [0, 0.6], [250, 200, 60]);
    for (let k = 0; k < 7; k++) {
      const t = k * 0.9 + dice * 9;
      const r = k === 0 ? 0 : 0.72;
      const [a, b] = [Math.cos(t) * r, Math.sin(t) * r];
      const c = pick(TOYS, k + dice * 5);
      o.round(a, b, 0.3, [0.6, 1.1], c);
      o.round(a, b, 0.2, [1.1, 1.4], by(c, 1.1));
    }
    for (const [a, b] of [
      [-1.15, -1.15],
      [1.15, -1.15],
      [-1.15, 1.15],
      [1.15, 1.15],
    ] as const) {
      o.box([a - 0.06, a + 0.06], [b - 0.06, b + 0.06], [0.6, 2.9], STEEL);
    }
    const [a, b] = [
      wave(clock * 0.2 + dice * 9) * 1.2 - 0.6,
      wave(clock * 0.15 + dice * 3) * 1.2 - 0.6,
    ];
    for (const s of [0, 1, 2, 3]) {
      const t = s * 1.57 + 0.4;
      o.beam([a, b, 2.5], [a + Math.cos(t) * 0.42, b + Math.sin(t) * 0.42, 1.9], 0.1, STEEL);
    }
  },
  capsules({ o, l, dice }) {
    o.box([-l, l], [-0.2, 0.22], [0, 1.4], RED);
    for (let k = 0; k < 6; k++) {
      const a = -l + 0.2 + k * ((2 * l - 0.4) / 5);
      o.round(a, 0, 0.14, [1.4, 1.5], pick(TOYS, k + dice * 9));
      o.box([a - 0.05, a + 0.05], [-0.24, -0.2], [0.8, 0.9], WHITE);
    }
  },
  pusher({ o, clock, dice }) {
    o.box([-0.44, 0.44], [-0.4, 0.44], [0, 0.9], [120, 40, 130]);
    const t = Math.sin(clock * 1.1 + dice * 9) * 0.1;
    o.box([-0.38, 0.38], [t, 0.4], [0.9, 0.98], [250, 214, 110]);
    o.box([-0.38, 0.38], [-0.32, 0.12], [0.9, 0.93], GOLD);
    for (let k = 0; k < 8; k++) {
      const [a, b] = [-0.3 + (k % 4) * 0.2, -0.22 + Math.floor(k / 4) * 0.16 + t * 0.4];
      o.round(a, b, 0.06, [0.93, 0.97], [255, 230, 140]);
    }
    o.box([0.1, 0.22], [-0.15, -0.05], [0.97, 1.02], STEEL);
    o.box([-0.44, 0.44], [0.4, 0.46], [0.9, 1.9], pick(NEON, clock + dice * 5), PATTERN.light);
  },
  roundpusher({ o, clock, dice }) {
    o.round(0, 0, 0.95, [0, 0.9], [150, 30, 60]);
    o.round(0, 0, 0.86, [0.9, 0.94], GOLD);
    const r = 0.52 + Math.sin(clock * 1.1 + dice * 9) * 0.07;
    o.round(0, 0, r, [0.94, 1.04], [255, 224, 130]);
    for (let k = 0; k < 6; k++) {
      const t = (k / 6) * Math.PI * 2;
      const [a, b] = [Math.cos(t) * 0.7, Math.sin(t) * 0.7];
      o.round(a, b, 0.07, [0.94, 1], [255, 240, 170]);
      o.beam([Math.cos(t) * 0.9, Math.sin(t) * 0.9, 1.4], [0, 0, 1.9], 0.05, STEEL);
    }
    const t = clock * 2;
    o.round(0, 0, 0.26, [1.1, 2.1], RED);
    o.box(
      [Math.cos(t) * 0.14 - 0.08, Math.cos(t) * 0.14 + 0.08],
      [Math.sin(t) * 0.14 - 0.08, Math.sin(t) * 0.14 + 0.08],
      [2.1, 2.2],
      [255, 240, 120],
      PATTERN.light,
    );
  },
  pennycarousel({ o, clock, dice }) {
    o.round(0, 0, 1.85, [0, 0.9], [190, 40, 50]);
    o.round(0, 0, 1.7, [0.9, 0.94], GOLD);
    o.round(0, 0, 1.2 + Math.sin(clock + dice * 9) * 0.08, [0.94, 1.05], [255, 224, 130]);
    for (let k = 0; k < 12; k++) {
      const t = (k / 12) * Math.PI * 2;
      const [a, b] = [Math.cos(t) * 1.45, Math.sin(t) * 1.45];
      o.round(a, b, 0.1, [0.94, 1.02], k % 4 === 0 ? [120, 190, 120] : [255, 240, 170]);
    }
    for (let k = 0; k < 8; k++) {
      const t = (k / 8) * Math.PI * 2 + clock * 0.15;
      o.beam(
        [0, 0, 2.3],
        [Math.cos(t) * 0.9, Math.sin(t) * 0.9, 2.1],
        0.34,
        k % 2 ? WHITE : RED,
        0,
        0.06,
      );
    }
    o.round(0, 0, 0.16, [2.3, 2.6], GOLD, PATTERN.light);
  },
  evidence(k) {
    GAMES.claw(k);
    for (const s of [-1, 1])
      k.o.beam([s * 0.44, -0.46, 0.5], [-s * 0.44, -0.46, 0.7], 0.07, [250, 214, 40]);
    k.o.box([-0.46, 0.46], [-0.02, 0.06], [1.9, 1.94], [250, 214, 40]);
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
  // --- Tables ---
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
  blackjack: (k) => half(k, k.tone(k.dice * 7)),
  roulette({ o, clock, dice }) {
    o.box([-1.35, 1.35], [-0.5, 0.5], [0.5, 0.8], WOOD);
    o.box([-1.28, 0.55], [-0.42, 0.42], [0.8, 0.82], GREEN);
    for (let k = 0; k < 18; k++) {
      const [a, b] = [-1.1 + (k % 6) * 0.24, -0.24 + Math.floor(k / 6) * 0.22];
      o.box([a - 0.1, a + 0.1], [b - 0.09, b + 0.09], [0.82, 0.83], k % 2 ? [150, 24, 30] : DARK);
    }
    const [a, r] = [0.92, 0.36];
    o.round(a, 0, r, [0.8, 0.86], WOOD);
    const t = clock * 1.4;
    for (let k = 0; k < 12; k++) {
      const p = (k / 12) * Math.PI * 2 + t;
      const [x, y] = [a + Math.cos(p) * r * 0.72, Math.sin(p) * r * 0.72];
      o.box(
        [x - 0.045, x + 0.045],
        [y - 0.045, y + 0.045],
        [0.86, 0.88],
        k === 0 ? GREEN : k % 2 ? [190, 30, 36] : DARK,
      );
    }
    o.round(a, 0, 0.09, [0.86, 0.98], GOLD);
    const q = -clock * 2.6 + dice * 6;
    o.round(a + Math.cos(q) * r * 0.9, Math.sin(q) * r * 0.9, 0.025, [0.88, 0.93], WHITE);
    stools(
      o,
      [
        [-1.05, -0.78],
        [-0.5, -0.78],
        [0.05, -0.78],
        [0.6, -0.78],
      ],
      RED,
    );
  },
  /** The long table of the salon, with a row of gold numbers. */
  baccarat({ o, clock, dice }) {
    o.box([-1.75, 1.75], [-0.4, 0.55], [0.4, 0.8], WOOD);
    o.box([-1.65, 1.65], [-0.32, 0.47], [0.8, 0.82], [96, 30, 60]);
    for (let k = 0; k < 7; k++) {
      const a = -1.44 + k * 0.48;
      o.box([a - 0.12, a + 0.12], [-0.24, -0.1], [0.82, 0.83], GOLD);
      if (Math.floor(clock * 0.4 + k * 0.6 + dice * 5) % 3 > 0) {
        o.box([a - 0.06, a + 0.06], [0.0, 0.1], [0.82, 0.9], pick(TOYS, k));
      }
    }
    for (const a of [-0.2, 0, 0.2]) o.box([a - 0.07, a + 0.07], [0.22, 0.42], [0.82, 0.84], WHITE);
    stools(
      o,
      [-1.4, -0.7, 0, 0.7, 1.4].map((a) => [a, -0.72] as const),
      GOLD,
    );
  },
  /** Where the boss of a pit watches: a desk with a screen and a lamp. */
  podium({ o, clock, dice }) {
    o.box([-0.4, 0.4], [-0.25, 0.3], [0, 1.05], [70, 42, 34]);
    o.box([-0.44, 0.44], [-0.3, 0.34], [1.05, 1.1], WOOD);
    const beat = Math.floor(clock * 0.6 + dice * 9);
    o.box([-0.3, 0.02], [0.04, 0.24], [1.1, 1.2], pick(NEON, beat), PATTERN.light);
    o.box([0.12, 0.32], [-0.18, 0.1], [1.1, 1.12], WHITE);
  },
  /** A red rope between two brass posts. */
  pitrope({ o, l }) {
    for (const s of [-1, 1]) {
      o.round(s * (l - 0.14), 0, 0.13, [0, 0.05], GOLD);
      o.round(s * (l - 0.14), 0, 0.05, [0.05, 0.95], GOLD);
      o.beam([s * (l - 0.16), 0, 0.85], [0, 0, 0.62], 0.09, [170, 26, 44]);
    }
  },
  /** A bar you can walk round: bottles in the middle, light along the edge. */
  roundbar({ o, clock, dice, tone }) {
    const c = tone(dice * 5);
    for (let k = 0; k < 16; k++) {
      const [t, u] = [(k / 16) * Math.PI * 2, ((k + 1) / 16) * Math.PI * 2];
      const [p, q] = [
        [Math.cos(t) * 2.05, Math.sin(t) * 2.05],
        [Math.cos(u) * 2.05, Math.sin(u) * 2.05],
      ] as [[number, number], [number, number]];
      o.beam([...p, 0.5], [...q, 0.5], 0.6, by(c, 0.8), 0, 1);
      o.beam([...p, 1.02], [...q, 1.02], 0.7, WOOD, 0, 0.06);
      const [v, w] = [Math.cos(t) * 2.42, Math.sin(t) * 2.42];
      const lit = pick(NEON, Math.floor(clock * 1.2) + (k % 2));
      o.box([v - 0.05, v + 0.05], [w - 0.05, w + 0.05], [0.96, 1.08], lit, PATTERN.light);
      if (k % 2 === 0) o.round(Math.cos(t) * 2.75, Math.sin(t) * 2.75, 0.19, [0, 0.7], RED);
    }
    o.round(0, 0, 0.62, [0, 0.9], DARK);
    o.round(0, 0, 0.42, [0.9, 1.5], by(c, 0.6));
    for (let k = 0; k < 14; k++) {
      const t = (k / 14) * Math.PI * 2;
      const r = k % 2 ? 0.3 : 0.52;
      const [a, b] = [Math.cos(t) * r, Math.sin(t) * r];
      const z = k % 2 ? 1.5 : 0.9;
      o.box([a - 0.045, a + 0.045], [b - 0.045, b + 0.045], [z, z + 0.3], pick(TOYS, k));
    }
    o.round(0, 0, 0.12, [1.5, 1.9], [255, 214, 130], PATTERN.light);
  },
  craps({ o, clock, dice }) {
    o.box([-1.75, 1.75], [-0.75, 0.75], [0.3, 0.95], WOOD);
    o.box([-1.6, 1.6], [-0.6, 0.6], [0.95, 0.96], [24, 106, 70]);
    for (const s of [-1, 1]) {
      o.box([s * 0.9 - 0.55, s * 0.9 + 0.55], [-0.44, -0.3], [0.96, 0.97], WHITE);
      o.box([s * 0.9 - 0.55, s * 0.9 + 0.55], [0.1, 0.3], [0.96, 0.97], [200, 40, 40]);
    }
    const t = (clock * 0.3 + dice) % 1;
    const p = Math.min(1, t * 3);
    const z = Math.abs(Math.sin(p * 9)) * (1 - p) * 0.6;
    for (const s of [0, 1]) {
      const a = 1.4 - p * 2.2 - s * 0.14;
      o.box([a - 0.05, a + 0.05], [s * 0.16 - 0.1, s * 0.16], [0.97 + z, 1.07 + z], WHITE);
    }
  },
  poker({ o, dice, clock }) {
    o.box([-0.7, 0.7], [-0.52, 0.52], [0.4, 0.78], WOOD);
    for (const s of [-1, 1]) o.round(s * 0.7, 0, 0.52, [0.4, 0.78], WOOD);
    o.box([-0.7, 0.7], [-0.42, 0.42], [0.78, 0.8], CLOTH);
    for (const s of [-1, 1]) o.round(s * 0.7, 0, 0.42, [0.78, 0.8], CLOTH);
    for (let k = 0; k < 5; k++)
      o.box([-0.3 + k * 0.13, -0.2 + k * 0.13], [-0.07, 0.07], [0.8, 0.81], WHITE);
    const pot = 1 + (Math.floor(clock * 0.3 + dice * 9) % 4);
    for (let k = 0; k < pot; k++)
      o.round(-0.2 + k * 0.13, 0.22, 0.05, [0.8, 0.86 + k * 0.02], pick(TOYS, k));
    const seats = [
      [-0.7, -0.78],
      [0, -0.78],
      [0.7, -0.78],
      [-0.7, 0.78],
      [0.7, 0.78],
      [-1.35, 0],
      [1.35, 0],
    ] as const;
    stools(o, seats, [60, 46, 50]);
  },
  moneywheel({ o, clock, dice }) {
    o.box([-0.9, 0.9], [-0.7, -0.3], [0.5, 0.85], WOOD);
    o.box([-0.82, 0.82], [-0.64, -0.36], [0.85, 0.87], GREEN);
    o.box([-0.12, 0.12], [0.4, 0.64], [0, 1.7], DARK);
    // As many wedges as on the one that they play at, with a peg between every two of them.
    const [b, r, z] = [0.52, 0.7, 1.7];
    o.round(0, b, r, [z, z + 0.08], WOOD);
    const [turn, many] = [spin(clock, dice, 12), 24];
    for (let k = 0; k < many; k++) {
      const to = (part: number, far: number): [number, number] => {
        const t = ((k + part) / many) * Math.PI * 2 + turn;
        return [Math.cos(t) * far, b + Math.sin(t) * far];
      };
      // Two beside each other are never as high, so it is clear which one lies on top where they touch.
      const high = z + (k % 2 ? 0.1 : 0.12);
      o.beam([...to(0, 0.3), high], [...to(0, 0.6), high], 0.125, pick(WEDGES, k), undefined, 0.04);
      const [pa, pb] = to(0.5, 0.65);
      o.box([pa - 0.02, pa + 0.02], [pb - 0.02, pb + 0.02], [z + 0.08, z + 0.18], GOLD);
    }
    o.round(0, b, 0.31, [z + 0.08, z + 0.15], by(WOOD, 0.8));
    o.round(0, b, 0.12, [z + 0.15, z + 0.24], GOLD);
    // The leather that it stops on.
    o.box([-0.035, 0.035], [b - r - 0.1, b - r + 0.1], [z + 0.18, z + 0.24], [176, 106, 53]);
  },
  sicbo({ o, clock, dice }) {
    o.box([-1.3, 1.3], [-0.6, 0.6], [0.4, 0.78], WOOD);
    o.box([-1.2, 1.2], [-0.5, 0.5], [0.78, 0.8], GREEN);
    // The fields, on both sides of the dome.
    for (let k = 0; k < 12; k++) {
      const [a, b] = [0.62 + (k % 3) * 0.2, -0.24 + Math.floor((k % 6) / 3) * 0.44];
      const at = k < 6 ? a : -a;
      o.box([at - 0.08, at + 0.08], [b - 0.17, b + 0.17], [0.8, 0.81], k % 2 ? GOLD : WHITE);
    }
    o.round(0, 0, 0.42, [0.8, 0.86], by(WOOD, 0.75));
    o.round(0, 0, 0.36, [0.86, 0.87], RED);
    // Now and then somebody lifts it, and there they lie.
    const t = (clock * 0.12 + dice) % 1;
    const up = 0.5 * Math.min(1, Math.max(0, Math.sin(t * Math.PI * 2)) * 3);
    if (up > 0) {
      for (const [a, b] of [
        [-0.12, -0.1],
        [0.14, -0.02],
        [-0.02, 0.15],
      ] as const) {
        o.box([a - 0.05, a + 0.05], [b - 0.05, b + 0.05], [0.87, 0.97], WHITE);
      }
    }
    const glass: Colour = [176, 204, 214];
    for (const [r, low, high] of [
      [0.36, 0.87, 0.91],
      [0.33, 0.91, 1.08],
      [0.27, 1.08, 1.17],
      [0.17, 1.17, 1.22],
    ] as const) {
      o.round(0, 0, r, [low + up, high + up], low < 0.9 ? GOLD : glass);
    }
    o.round(0, 0, 0.05, [1.22 + up, 1.3 + up], GOLD);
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
  // --- Slots ---
  slot({ o, clock, dice, tone }) {
    const c = tone(dice * 11);
    o.box([-0.36, 0.36], [-0.05, 0.42], [0, 1.6], c);
    o.box([-0.36, 0.36], [-0.28, -0.05], [0, 0.9], by(c, 0.7));
    const beat = Math.floor(clock * 2 + dice * 31);
    o.box([-0.3, 0.3], [-0.2, -0.06], [0.92, 0.96], pick(NEON, beat * 3 + dice * 5), PATTERN.light);
    o.box([-0.3, 0.3], [0.08, 0.34], [1.6, 1.63], pick(NEON, beat + 2), PATTERN.light);
    stools(o, [[0, -0.42]], [70, 34, 40]);
  },
  bandit({ o, clock, dice }) {
    o.box([-0.32, 0.3], [-0.15, 0.4], [0, 1.4], STEEL);
    o.box([-0.24, 0.22], [-0.2, -0.14], [0.9, 1.1], WHITE, PATTERN.light);
    o.box([-0.2, 0.2], [0, 0.3], [1.4, 1.44], RED);
    const t = (clock * 0.25 + dice) % 1;
    const pull = t < 0.15 ? Math.sin((t / 0.15) * Math.PI) : 0;
    o.beam([0.38, 0.1, 0.9], [0.38, 0.1 - pull * 0.4, 1.5 - pull * 0.5], 0.05, IRON);
    o.round(0.38, 0.1 - pull * 0.4, 0.07, [1.45 - pull * 0.5, 1.6 - pull * 0.5], RED);
    stools(o, [[0, -0.42]], [40, 40, 60]);
  },
  slotring(k) {
    const { o, clock, dice, tone } = k;
    o.round(0, 0, 0.55, [0, 2.4], DARK);
    for (let n = 0; n < 6; n++) {
      const t = (n / 6) * Math.PI * 2;
      const [c, s] = [Math.cos(t), Math.sin(t)];
      o.beam([c * 0.75, s * 0.75, 0.8], [c * 1.15, s * 1.15, 0.8], 0.7, tone(n + dice * 9), 0, 1.6);
      const lit = pick(NEON, Math.floor(clock * 2) + n);
      o.beam([c * 1.16, s * 1.16, 1], [c * 1.3, s * 1.3, 1], 0.56, lit, PATTERN.light, 0.06);
      stools(o, [[c * 1.68, s * 1.68]], RED);
    }
    for (let n = 0; n < 5; n++) {
      const t = (n / 5) * Math.PI * 2 + clock * 0.7;
      const [a, b] = [Math.cos(t) * 0.45, Math.sin(t) * 0.45];
      o.box([a - 0.11, a + 0.11], [b - 0.11, b + 0.11], [2.4, 2.8], GOLD, PATTERN.light);
    }
  },
  robotroulette({ o, clock, dice }) {
    o.round(0, 0, 0.85, [0, 0.8], [40, 40, 60]);
    o.round(0, 0, 0.5, [0.8, 0.9], WOOD);
    for (let k = 0; k < 10; k++) {
      const p = (k / 10) * Math.PI * 2 + clock * 1.3;
      const [x, y] = [Math.cos(p) * 0.36, Math.sin(p) * 0.36];
      o.box([x - 0.06, x + 0.06], [y - 0.06, y + 0.06], [0.9, 0.93], k % 2 ? [190, 30, 36] : DARK);
    }
    o.round(0, 0, 0.1, [0.9, 1], GOLD);
    const q = -clock * 2.4 + dice * 6;
    o.round(Math.cos(q) * 0.46, Math.sin(q) * 0.46, 0.03, [0.92, 0.98], WHITE);
    for (let k = 0; k < 8; k++) {
      const p = (k / 8) * Math.PI * 2 + 0.2;
      const [a, b] = [Math.cos(p), Math.sin(p)];
      o.beam(
        [a * 0.88, b * 0.88, 0.85],
        [a * 1.05, b * 1.05, 0.85],
        0.42,
        [60, 170, 120],
        PATTERN.light,
        0.05,
      );
      stools(o, [[a * 1.32, b * 1.32]], [90, 40, 50]);
    }
  },
  taxman({ o, clock, dice }) {
    o.box([-0.6, 0.6], [-0.35, 0.1], [0, 0.95], WOOD);
    o.box([-0.5, 0.5], [-0.3, 0.05], [0.95, 0.97], GREEN);
    const brass: Colour = [196, 150, 70];
    o.box([-0.22, 0.22], [0.2, 0.5], [0, 1.6], brass);
    o.round(0, 0.35, 0.16, [1.6, 1.95], brass);
    o.round(0, 0.35, 0.22, [1.95, 2], DARK);
    o.round(0, 0.35, 0.14, [2, 2.2], DARK);
    const t = Math.max(0, Math.sin(clock * 0.9 + dice * 9)) * 0.4;
    o.beam([0.26, 0.3, 1.2], [0.2 - t * 0.4, 0.05 - t * 0.5, 1.05], 0.09, brass);
  },
  // --- Clubs ---
  stage(k) {
    const { o, l, d, clock, dice } = k;
    o.box([-l + 0.1, l - 0.1], [-d + 0.1, d - 0.1], [0, 0.6], [48, 30, 56]);
    o.box([-l + 0.25, l - 0.25], [-d + 0.25, d - 0.25], [0.6, 0.63], [104, 52, 96]);
    // The edge runs round in light.
    for (let n = 0; n < 24; n++) {
      const t = n / 24;
      const side = Math.floor(t * 4);
      const p = (t * 4 - side) * 2 - 1;
      const [a, b] = pick(
        [
          [p * (l - 0.16), -d + 0.16],
          [l - 0.16, p * (d - 0.16)],
          [-p * (l - 0.16), d - 0.16],
          [-l + 0.16, -p * (d - 0.16)],
        ] as const,
        side,
      );
      const on = Math.floor(clock * 5 + dice * 9) % 4 === n % 4;
      const c = on ? PINK : ([110, 40, 90] as Colour);
      o.box([a - 0.07, a + 0.07], [b - 0.07, b + 0.07], [0.6, 0.66], c, on ? PATTERN.light : 0);
    }
    const poles = d > 2 ? [-d * 0.45, d * 0.35] : [0];
    poles.forEach((b, n) => {
      // A round spot of light on the floor under each of them.
      o.round(0, b, 0.95, [0.63, 0.65], [176, 92, 150], PATTERN.light);
      o.round(0, b, 0.045, [0.63, 2.9], STEEL);
      const own = (dice * 7 + n * 0.41) % 1;
      const t = clock * 1.1 + own * 9;
      // Round the pole, and now and then down the runway and back.
      const walk = Math.max(0, Math.sin(clock * 0.17 + own * 9)) * Math.min(1, l * 0.45);
      const r = 0.42 + walk;
      dancer(
        o,
        Math.cos(t) * r,
        b + Math.sin(t) * Math.min(r, 0.8),
        t + Math.PI / 2,
        0.63,
        own,
        clock + own * 5,
      );
    });
  },
  dancefloor({ o, l, d, clock, dice }) {
    const n = Math.round(l * 2);
    const m = Math.round(d * 2);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < m; j++) {
        const [a, b] = [-l + (i + 0.5) * ((2 * l) / n), -d + (j + 0.5) * ((2 * d) / m)];
        const beat = Math.floor(clock * 1.9 + dice * 9);
        const v = (i * 7 + j * 13 + beat * 5) % 11;
        const c = pick(NEON, i + j + beat);
        o.box(
          [a - 0.46, a + 0.46],
          [b - 0.46, b + 0.46],
          [0.01, 0.05],
          v < 4 ? c : by(c, 0.35),
          v < 4 ? PATTERN.light : 0,
        );
      }
    }
    for (let k = 0; k < n; k++) {
      const own = (dice * 13 + k * 0.618) % 1;
      const b = (((own * 7) % 1) - 0.5) * 2 * (d - 0.4);
      const a = -l + 0.5 + k * ((2 * l - 1) / Math.max(1, n - 1));
      dancer(o, a, b, own * 6 + Math.sin(clock * 2 + k) * 0.5, 0.05, own, clock + own * 3);
    }
  },
  djbooth({ o, clock, dice }) {
    o.box([-0.9, 0.9], [-0.4, 0.2], [0, 1], DARK);
    o.box([-0.8, 0.8], [-0.44, -0.4], [0.3, 0.8], pick(NEON, clock * 2 + dice * 5), PATTERN.light);
    for (const s of [-1, 1]) {
      o.round(s * 0.45, -0.1, 0.22, [1, 1.05], [20, 20, 24]);
      const t = clock * 3;
      o.box(
        [s * 0.45 + Math.cos(t) * 0.12 - 0.03, s * 0.45 + Math.cos(t) * 0.12 + 0.03],
        [-0.1 + Math.sin(t) * 0.12 - 0.03, -0.1 + Math.sin(t) * 0.12 + 0.03],
        [1.05, 1.07],
        WHITE,
      );
    }
    o.box([-0.1, 0.1], [-0.3, 0.1], [1, 1.06], STEEL);
    dancer(o, 0, 0.45, -Math.PI / 2, 0, dice, clock * 1.4);
  },
  velvet({ o, tone, dice }) {
    // A round booth, open to the room.
    const c = tone(dice * 3);
    for (let k = 0; k < 5; k++) {
      const t = Math.PI * (0.02 + k * 0.24);
      const [a, b] = [Math.cos(t) * 0.72, Math.sin(t) * 0.72];
      o.box([a - 0.26, a + 0.26], [b - 0.26, b + 0.26], [0, 0.5], c);
      o.box(
        [a * 1.22 - 0.2, a * 1.22 + 0.2],
        [b * 1.22 - 0.2, b * 1.22 + 0.2],
        [0.5, 0.95],
        by(c, 0.8),
      );
    }
    o.round(0, 0, 0.34, [0, 0.55], DARK);
    o.round(0, 0, 0.05, [0.55, 0.78], [255, 190, 110], PATTERN.light);
  },
} satisfies Record<string, Drawing>;
export type GameName = keyof typeof GAMES;

/** Every one of these moves, but for what only stands there. */
export const GAMES_STILL = new Set<string>([
  "capsules",
  "changer",
  "prizewall",
  "pool",
  "velvet",
] satisfies GameName[]);
