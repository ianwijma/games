/** Cars of your own that could be real. You look at them from behind and above, so that is where the detail is. */
import { MINE } from "../drive";
import { BLUE, BRASS, CREAM, c, DARK, GOLD, RED, type Rgb, STEEL, WHITE, WOOD } from "./kit";
import type { Tools } from "./mine";

const { wide, long } = MINE;
const [half, back] = [wide / 2, long / 2];
const ORANGE = c("#ff7a1f");
const YELLOW = c("#ffd23c");
const MUD = c("#7d5b3c");
const HAY = c("#e3bb4d");
const SKIN = c("#f0b78c");
const JEANS = c("#3f62a8");
/** The sign on a sack of money, and a banknote. */
const [MONEY, CASH] = [c("#2c7a48"), c("#86d694")];

const bumper = ({ put }: Tools) => put(0, 0.27, back - 0.02, [wide - 0.3, 0.17, 0.1], DARK);
/** A low car with a cabin. Many others begin with it. */
function shell(t: Tools) {
  const { put, paint, glass, glow } = t;
  put(0, 0.22, 0, [wide, 0.5, long], paint, { round: 0.2, narrow: [0.94, 0.97], glow });
  put(0, 0.7, 0.25, [wide - 0.2, 0.48, 2.1], glass, { round: 0.12, narrow: [0.8, 0.66] });
  put(0, 1.14, 0.25, [(wide - 0.2) * 0.82, 0.09, 1.4], paint, { round: 0.05, glow });
  bumper(t);
  t.wheels(0.33, [-1.35, 1.35]);
  t.lights([half, 0.47, back - 0.03], [0.44, 0.17]);
}
/** Something flat and round, out of blocks. */
export function oval(
  { put }: Tools,
  y: number,
  z: number,
  [w, h, l]: Rgb,
  colour: Rgb,
  glow = 0.1,
) {
  put(0, y, z, [w, h, l * 0.55], colour, { glow, round: 0.03 });
  put(0, y, z, [w * 0.8, h, l * 0.8], colour, { glow, round: 0.03 });
  put(0, y, z, [w * 0.5, h, l], colour, { glow, round: 0.03 });
}

export const MODELS = {
  wedge(t: Tools) {
    const { put, pair, paint, second, glow } = t;
    shell(t);
    pair(0.55, 0.7, 1.95, [0.08, 0.24, 0.2], DARK);
    put(0, 0.92, 1.98, [wide - 0.05, 0.07, 0.42], paint, { round: 0.03, glow });
    put(0, 0.72, -1.2, [0.34, 0.02, 1.7], second, { round: 0 });
    put(0, 1.22, 0.25, [0.3, 0.03, 1.36], second, { round: 0 });
  },
  taxi(t: Tools) {
    const { put, pair, second } = t;
    shell(t);
    put(0, 1.23, 0.1, [0.72, 0.22, 0.28], second, { glow: 1.3, round: 0.04 });
    // Checkers along both sides and over the back.
    for (let k = 0; k < 8; k++) {
      const square = k % 2 ? DARK : WHITE;
      pair(half - 0.01, 0.46, -1.4 + k * 0.4, [0.06, 0.14, 0.4], square, { round: 0 });
      put(-0.77 + k * 0.22, 0.73, back - 0.32, [0.22, 0.03, 0.36], square, { round: 0 });
    }
  },
  /** Small and round, with a suitcase on the back. */
  bubble(t: Tools) {
    const { put, pair, paint, second, glass } = t;
    put(0, 0.3, 0.05, [1.66, 0.62, 3.7], paint, { round: 0.3, soft: true, narrow: [0.92, 0.88] });
    put(0, 0.86, 0, [1.5, 0.42, 2.2], glass, { round: 0.18, soft: true, narrow: [0.84, 0.76] });
    put(0, 1.23, 0, [1.18, 0.1, 1.5], second, { round: 0.05, soft: true });
    put(0, 0.52, 1.88, [1.5, 0.1, 0.06], second);
    put(0, 0.92, 1.4, [1.05, 0.32, 0.6], WOOD, { round: 0.04 });
    pair(0.3, 0.91, 1.4, [0.1, 0.35, 0.63], CREAM, { round: 0.02 });
    put(0, 0.3, 1.9, [1.6, 0.1, 0.12], STEEL);
    t.wheels(0.3, [-1.15, 1.2], second);
    t.lights([0.84, 0.58, 1.87], [0.24, 0.22]);
  },
  /** Still warm. */
  pizza(t: Tools) {
    const { put, second } = t;
    shell(t);
    oval(t, 1.24, 0.25, [1.62, 0.09, 1.62], c("#c98643"));
    oval(t, 1.32, 0.25, [1.36, 0.04, 1.36], second, 0.3);
    for (const [x, z] of [
      ...[
        [-0.35, -0.1],
        [0.3, 0.05],
        [-0.15, 0.4],
        [0.35, 0.6],
        [-0.42, 0.65],
      ],
      ...[[0.02, 0.8]],
    ] as [number, number][]) {
      put(x, 1.35, z, [0.24, 0.04, 0.24], RED, { round: 0.02 });
    }
    // White boxes on the back, for the next street.
    for (const k of [0, 1, 2])
      put(0, 0.73 + k * 0.1, 1.72, [0.7, 0.09, 0.6], k % 2 ? CREAM : WHITE);
  },
  pickup(t: Tools) {
    const { put, pair, paint, second, glass } = t;
    put(0, 0.32, 0, [wide, 0.42, long], paint, { round: 0.12 });
    put(0, 0.74, -0.75, [wide - 0.1, 0.52, 1.5], glass, { round: 0.1, narrow: [0.86, 0.74] });
    put(0, 1.22, -0.75, [wide - 0.34, 0.08, 1.05], paint, { round: 0.04 });
    pair(half - 0.07, 0.72, 1.1, [0.14, 0.28, 2.05], paint, { round: 0.04 });
    put(0, 0.72, back - 0.07, [wide, 0.28, 0.12], second, { round: 0.04 });
    put(0, 0.72, 1.05, [wide - 0.3, 0.03, 1.9], DARK);
    put(-0.3, 0.75, 0.75, [0.72, 0.42, 0.72], WOOD, { round: 0.04 });
    put(0.42, 0.75, 1.35, [0.6, 0.3, 0.6], WOOD, { round: 0.04 });
    bumper(t);
    t.wheels(0.38, [-1.35, 1.35]);
    t.lights([half, 0.46, back - 0.03], [0.44, 0.17]);
  },
  /** No roof, a surfboard and a ball. */
  beach(t: Tools) {
    const { put, pair, paint, second, glass } = t;
    put(0, 0.24, 0, [wide, 0.46, long], paint, { round: 0.2, narrow: [0.95, 0.97] });
    put(0, 0.69, 0.35, [1.42, 0.03, 2.1], DARK);
    pair(0.36, 0.7, 0.15, [0.52, 0.46, 0.18], CREAM, { round: 0.08, turn: [0, 0.15, 0] });
    put(0, 0.7, 1.15, [1.42, 0.34, 0.2], CREAM, { round: 0.08 });
    put(0, 0.66, -0.85, [1.5, 0.44, 0.07], glass, { turn: [0, 0.5, 0] });
    put(0.44, 1.0, 0.95, [0.5, 0.08, 2.7], second, { turn: [0.1, -0.1, 0], round: 0.04 });
    put(0.44, 1.07, 0.95, [0.12, 0.03, 2.6], WHITE, { turn: [0.1, -0.1, 0], round: 0 });
    put(-0.4, 0.72, 0.78, [0.54, 0.54, 0.54], WHITE, { round: 0.24, soft: true });
    put(-0.4, 0.71, 0.78, [0.2, 0.56, 0.56], RED, { round: 0.24, soft: true });
    bumper(t);
    t.wheels(0.33, [-1.35, 1.35], CREAM);
    t.lights([half, 0.46, back - 0.03], [0.4, 0.17]);
  },
  /** All of it is engine. */
  muscle(t: Tools) {
    const { put, pair, paint, second, glass } = t;
    put(0, 0.24, 0, [wide, 0.54, long], paint, { round: 0.16, narrow: [0.96, 0.98] });
    put(0, 0.77, 0.45, [1.6, 0.42, 1.9], glass, { round: 0.1, narrow: [0.84, 0.62] });
    put(0, 1.16, 0.45, [1.3, 0.09, 1.15], paint, { round: 0.04 });
    put(0, 0.77, -1.25, [0.6, 0.18, 0.75], DARK, { round: 0.05 });
    pair(0.3, 0.775, -1.2, [0.28, 0.02, 1.8], second, { round: 0 });
    pair(0.3, 1.24, 0.45, [0.28, 0.02, 1.15], second, { round: 0 });
    pair(0.3, 0.775, 1.75, [0.28, 0.02, 0.75], second, { round: 0 });
    pair(0.72, 0.76, 1.98, [0.08, 0.14, 0.2], second);
    put(0, 0.9, 1.98, [1.74, 0.07, 0.34], second, { round: 0.03 });
    pair(0.5, 0.2, back + 0.03, [0.22, 0.13, 0.16], STEEL, { round: 0.05 });
    bumper(t);
    t.wheels(0.38, [-1.35, 1.35], STEEL);
    t.lights([half, 0.5, back - 0.02], [0.62, 0.14]);
  },
  oldtimer(t: Tools) {
    const { put, pair, paint, second, glass, tyre } = t;
    put(0, 0.36, -0.1, [wide - 0.5, 0.5, long - 0.5], paint, { round: 0.2 });
    put(0, 0.84, 0.35, [wide - 0.42, 0.44, 1.8], paint, { round: 0.18, narrow: [0.86, 0.84] });
    put(0, 0.94, 1.16, [0.86, 0.22, 0.2], glass, { round: 0.05 });
    // Round mudguards, with a board to step on between them.
    for (const at of [-1.35, 1.35]) {
      pair(half - 0.2, 0.42, at, [0.4, 0.36, 1.05], second, { round: 0.18 });
    }
    pair(half - 0.2, 0.3, 0, [0.34, 0.07, 1.7], second);
    put(0, 0.42, back - 0.12, [0.66, 0.66, 0.2], tyre, { round: 0.3 });
    put(0, 0.6, back - 0.03, [0.3, 0.3, 0.12], STEEL, { round: 0.15 });
    put(0, 0.28, back + 0.02, [wide - 0.2, 0.09, 0.08], STEEL);
    t.wheels(0.37, [-1.35, 1.35], STEEL);
    t.lights([half, 0.47, back - 0.03], [0.44, 0.17]);
  },
  /** Mud, a number and a wing. */
  rally(t: Tools) {
    const { put, pair, paint, second, glass } = t;
    put(0, 0.28, 0, [wide, 0.52, long - 0.1], paint, { round: 0.16, narrow: [0.96, 0.98] });
    put(0, 0.78, 0.4, [1.62, 0.46, 2.5], glass, { round: 0.1, narrow: [0.84, 0.78] });
    put(0, 1.2, 0.4, [1.34, 0.09, 1.9], paint, { round: 0.04 });
    put(0, 1.28, -0.2, [0.46, 0.13, 0.4], DARK, { round: 0.03 });
    put(0, 1.285, 0.65, [0.8, 0.02, 0.9], WHITE, { round: 0 });
    pair(0.12, 1.3, 0.65, [0.09, 0.02, 0.6], DARK, { round: 0 });
    pair(0.62, 0.95, 1.8, [0.07, 0.36, 0.22], paint);
    put(0, 1.3, 1.85, [1.66, 0.07, 0.42], second, { round: 0.02 });
    pair(half - 0.01, 0.42, -0.05, [0.05, 0.34, 0.66], WHITE, { round: 0 });
    pair(half - 0.01, 0.28, 0.75, [0.05, 0.16, 1.4], MUD, { round: 0 });
    put(0, 0.3, back - 0.06, [wide - 0.2, 0.14, 0.08], MUD);
    pair(0.72, 0.06, 1.86, [0.34, 0.32, 0.05], RED);
    t.wheels(0.37, [-1.35, 1.4], GOLD);
    t.lights([half, 0.52, back - 0.07], [0.3, 0.26]);
  },
  buggy(t: Tools) {
    const { put, pair, paint, second, time } = t;
    put(0, 0.42, 0, [1.05, 0.3, 3.2], paint, { round: 0.12, narrow: [0.86, 0.9] });
    put(0, 0.72, 1.1, [0.62, 0.36, 0.62], STEEL, { round: 0.06 });
    pair(0.5, 0.7, 0.62, [0.08, 0.6, 0.08], second);
    pair(0.5, 0.7, -0.55, [0.08, 0.5, 0.08], second);
    pair(0.5, 1.22, 0.05, [0.08, 0.08, 1.25], second);
    pair(0.24, 0.7, 0.2, [0.36, 0.42, 0.14], DARK, { round: 0.05 });
    put(0, 1.22, 0.62, [1.08, 0.08, 0.08], second);
    // A little flag that waves.
    put(-0.46, 0.7, 1.35, [0.04, 1.15, 0.04], STEEL);
    const wave = Math.sin(time * 19) * 0.05;
    put(-0.46 + wave, 1.62, 1.6, [0.05, 0.22, 0.44], second, { round: 0.02 });
    t.wheels(0.46, [-1.3, 1.3], second);
    t.lights([0.62, 0.52, 1.6], [0.22, 0.16]);
  },
  /**
   * A stolen police car. From behind you have to see at once that this is not the police: its roof is sawn off, a robber drives it,
   * the loot sits beside them, and only one of its lights still works.
   */
  borrowed(t: Tools) {
    const { put, pair, paint, second, glass, time } = t;
    put(0, 0.24, 0, [wide, 0.46, long], paint, { round: 0.2, narrow: [0.95, 0.97] });
    put(0, 0.69, -1.5, [1.62, 0.03, 1.1], second, { round: 0 });
    put(0, 0.69, 1.74, [1.62, 0.03, 0.66], second, { round: 0 });
    pair(half - 0.01, 0.36, 0.15, [0.05, 0.24, 1.5], second, { round: 0 });
    put(0, 0.69, 0.3, [1.44, 0.03, 1.9], DARK, { round: 0 });
    put(0, 0.66, -0.9, [1.5, 0.42, 0.07], glass, { turn: [0, 0.5, 0] });
    // What is left of the lights: blue still turns, and red hangs down.
    const on = Math.floor(time * 3) % 2 === 0;
    put(0, 1.02, -0.68, [1.3, 0.06, 0.2], STEEL);
    put(0.36, 1.08, -0.68, [0.5, 0.16, 0.22], BLUE, { glow: on ? 2.4 : 0.15 });
    put(-0.52, 1.0, -0.62, [0.4, 0.13, 0.2], c("#6b2320"), { turn: [0, 0, 0.5] });
    if (on) t.shine(0.36, 1.16, -0.68, 2.2, BLUE, 0.4);
    // The robber: stripes, a mask with a knot behind it, and a hat.
    const x = -0.38;
    for (let k = 0; k < 5; k++) {
      const stripe = k % 2 ? DARK : WHITE;
      put(x, 0.7 + k * 0.09, 0.2, [0.62 - k * 0.03, 0.09, 0.4], stripe, { round: 0 });
      for (const side of [-1, 1]) {
        put(x + side * 0.34, 0.84, 0.14 - k * 0.12, [0.15, 0.15, 0.12], stripe, { round: 0 });
      }
    }
    put(x, 1.14, 0.16, [0.34, 0.2, 0.34], SKIN, { round: 0.04 });
    put(x, 1.19, 0.16, [0.37, 0.09, 0.37], DARK, { round: 0 });
    const wave = Math.sin(time * 15) * 0.25;
    put(x + 0.06, 1.18, 0.48, [0.07, 0.05, 0.34], DARK, { turn: [wave, -0.15, 0] });
    put(x, 1.3, 0.16, [0.4, 0.07, 0.4], RED, { round: 0.02 });
    put(x, 1.36, 0.16, [0.34, 0.12, 0.34], RED, { round: 0.05, narrow: [0.7, 0.7] });
    // The loot, and what flies out of it.
    const sack = c("#c9a66b");
    put(0.4, 0.7, 0.36, [0.78, 0.6, 0.7], sack, { round: 0.16, soft: true, narrow: [0.74, 0.74] });
    put(0.4, 1.27, 0.36, [0.3, 0.05, 0.3], WOOD);
    put(0.4, 1.31, 0.36, [0.24, 0.13, 0.24], sack, { narrow: [1.5, 1.5] });
    for (const [dx, y, w, h] of [
      [0, 0.75, 0.05, 0.46],
      [0, 0.8, 0.3, 0.06],
      [0, 0.94, 0.3, 0.06],
      [0, 1.08, 0.3, 0.06],
      [-0.12, 0.98, 0.06, 0.12],
      [0.12, 0.84, 0.06, 0.12],
    ] as const) {
      put(0.4 + dx, y, 0.72, [w, h, 0.05], MONEY, { round: 0, glow: 0.2 });
    }
    for (let k = 0; k < 4; k++) {
      const old = (time * 0.9 + k / 4) % 1;
      // More to the side, or they cover the sign.
      const at = 0.72 + Math.sin(k * 5 + old * 6) * 0.16;
      put(at, 1.2 - old * old * 0.5, 0.8 + old * 1.6, [0.24, 0.03, 0.14], CASH, {
        ...{ round: 0, glow: 0.35, turn: [k + old * 5, old * 4, 0] },
      });
    }
    bumper(t);
    t.wheels(0.33, [-1.35, 1.35]);
    t.lights([half, 0.46, back - 0.03], [0.4, 0.17]);
  },
  /** A ladder, a hose, and always in a hurry. */
  fire(t: Tools) {
    const { put, pair, paint, second, glass, time } = t;
    put(0, 0.3, 0, [wide, 0.6, long], paint, { round: 0.1 });
    put(0, 0.9, -1.3, [1.7, 0.4, 1.4], glass, { round: 0.06, narrow: [0.92, 0.88] });
    put(0, 1.28, -1.3, [1.5, 0.08, 1.15], paint, { round: 0.03 });
    put(0, 0.9, 0.85, [1.7, 0.24, 2.5], paint, { round: 0.04 });
    put(0, 0.5, 0, [wide + 0.03, 0.13, long + 0.03], second, { round: 0, glow: 0.35 });
    for (const z of [0.05, 0.85, 1.65]) pair(half - 0.03, 0.68, z, [0.05, 0.4, 0.62], STEEL);
    pair(0.27, 1.22, 0.5, [0.09, 0.1, 3.3], STEEL);
    for (let k = 0; k < 8; k++) put(0, 1.24, -1 + k * 0.42, [0.5, 0.06, 0.09], STEEL);
    put(0, 0.66, back - 0.02, [0.62, 0.4, 0.14], CREAM, { round: 0.18, soft: true });
    put(0, 0.79, back + 0.04, [0.22, 0.14, 0.08], paint);
    const first = Math.floor(time * 3) % 2 === 0;
    put(-0.52, 1.35, -1.35, [0.34, 0.12, 0.28], BLUE, { glow: first ? 2.4 : 0.2 });
    put(0.52, 1.35, -1.35, [0.34, 0.12, 0.28], BLUE, { glow: first ? 0.2 : 2.4 });
    bumper(t);
    t.wheels(0.38, [-1.4, 1.35], STEEL);
    t.lights([half, 0.68, back - 0.02], [0.24, 0.2]);
  },
  /** Its engine is outside, and there is fire on its paint. */
  hotrod(t: Tools) {
    const { put, pair, paint, second, glass } = t;
    put(0, 0.32, 0.45, [1.34, 0.5, 3.1], paint, { round: 0.12, narrow: [0.94, 0.96] });
    put(0, 0.8, 0.6, [1.24, 0.34, 1.3], glass, { round: 0.08, narrow: [0.88, 0.8] });
    put(0, 1.1, 0.6, [1.1, 0.09, 1.05], paint, { round: 0.04 });
    put(0, 0.36, -1.4, [0.74, 0.4, 0.95], STEEL);
    put(0, 0.76, -1.4, [0.42, 0.2, 0.5], DARK);
    put(0, 0.92, -1.4, [0.56, 0.16, 0.36], second);
    put(0, 0.3, -2.02, [0.66, 0.62, 0.12], STEEL);
    for (let k = 0; k < 4; k++) pair(0.56, 0.6, -1.75 + k * 0.22, [0.34, 0.09, 0.1], STEEL);
    pair(0.76, 0.34, 0.05, [0.12, 0.13, 1.7], STEEL, { round: 0.05 });
    // The fire: over the back and along both sides.
    put(0, 0.815, 1.62, [1.16, 0.02, 0.66], ORANGE, { round: 0, glow: 0.4 });
    pair(0.36, 0.83, 1.5, [0.16, 0.02, 0.44], YELLOW, { round: 0, glow: 0.5 });
    put(0, 0.83, 1.62, [0.18, 0.02, 0.66], YELLOW, { round: 0, glow: 0.5 });
    pair(0.67, 0.44, -0.55, [0.04, 0.32, 0.8], ORANGE, { round: 0, glow: 0.4 });
    pair(0.67, 0.5, 0.05, [0.04, 0.15, 0.6], YELLOW, { round: 0, glow: 0.5 });
    put(0, 0.36, 2.02, [0.9, 0.12, 0.06], STEEL);
    t.wheels(0.32, [-1.55], STEEL);
    t.wheels(0.5, [1.25], STEEL);
    t.lights([0.66, 0.54, 1.99], [0.18, 0.18]);
  },
  /** Three metres of floor and somebody who holds on. */
  kart(t: Tools) {
    const { put, pair, paint, second, time } = t;
    put(0, 0.16, 0, [1.05, 0.14, 3.5], DARK);
    pair(0.72, 0.2, 0.1, [0.32, 0.34, 1.6], paint, { round: 0.08 });
    put(0, 0.2, -1.8, [1.3, 0.3, 0.6], paint, { round: 0.08, narrow: [0.86, 0.7] });
    put(0, 0.3, -1.1, [0.5, 0.24, 0.9], paint, { round: 0.08, narrow: [0.8, 1] });
    put(0, 0.22, 1.98, [1.7, 0.26, 0.2], paint, { round: 0.06 });
    put(0, 0.25, 2.09, [1.1, 0.16, 0.05], second, { round: 0 });
    put(0, 0.3, 0.68, [0.8, 0.62, 0.16], DARK, { round: 0.06, turn: [0, 0.2, 0] });
    put(0, 0.32, 0.38, [0.6, 0.6, 0.42], second, { round: 0.12 });
    pair(0.34, 0.62, 0, [0.16, 0.16, 0.6], second, { round: 0.06, turn: [0.3, 0, 0] });
    put(0, 0.6, -0.32, [0.44, 0.3, 0.07], DARK, { turn: [0, 0.4, 0] });
    put(0, 0.93, 0.36, [0.48, 0.44, 0.5], paint, { round: 0.16, soft: true });
    put(0, 1.36, 0.36, [0.14, 0.03, 0.44], second, { round: 0 });
    put(0, 1.06, 0.1, [0.4, 0.16, 0.06], DARK);
    // Its scarf goes behind it.
    const wave = Math.sin(time * 17) * 0.16;
    put(-0.1, 0.86, 0.86, [0.16, 0.07, 0.62], YELLOW, { turn: [wave, -0.15, wave], glow: 0.3 });
    put(0.5, 0.3, 1.3, [0.5, 0.42, 0.6], STEEL, { round: 0.05 });
    put(0.62, 0.42, 1.8, [0.12, 0.12, 0.5], BRASS);
    t.wheels(0.27, [-1.3, 1.45], second);
    t.lights([0.84, 0.5, 2.0], [0.24, 0.12]);
  },
  /** Not in a field. The farmer keeps the hat on. */
  tractor(t: Tools) {
    const { put, pair, paint, second } = t;
    put(0, 0.5, -0.95, [0.82, 0.55, 2.2], paint, { round: 0.1, narrow: [0.92, 0.98] });
    put(0, 0.56, -2.03, [0.66, 0.42, 0.08], DARK);
    put(0, 0.44, 0.7, [0.9, 0.4, 1.4], paint, { round: 0.06 });
    pair(0.72, 1.16, 1.05, [0.42, 0.07, 1.25], paint, { round: 0.03 });
    pair(0.72, 0.8, 1.64, [0.42, 0.4, 0.07], paint, { round: 0.03 });
    put(0, 0.82, 1.05, [0.56, 0.4, 0.1], second, { round: 0.04 });
    put(0, 0.8, 0.75, [0.5, 0.44, 0.34], JEANS, { round: 0.1 });
    put(0, 1.18, 0.75, [0.26, 0.2, 0.26], SKIN, { round: 0.08 });
    put(0, 1.34, 0.75, [0.66, 0.05, 0.66], HAY);
    put(0, 1.37, 0.75, [0.32, 0.12, 0.32], HAY, { round: 0.04 });
    put(0, 0.98, 0.1, [0.4, 0.06, 0.4], DARK, { turn: [0, 0.4, 0] });
    put(0.26, 1.03, -1.2, [0.09, 0.44, 0.09], DARK);
    put(0, 0.34, 1.86, [0.86, 0.6, 0.5], HAY, { round: 0.04 });
    pair(0.22, 0.33, 1.86, [0.05, 0.62, 0.53], WOOD, { round: 0 });
    t.wheels(0.36, [-1.45], second);
    t.wheels(0.6, [1.05], second);
    t.lights([half + 0.03, 0.96, 1.69], [0.22, 0.14]);
  },
  racer(t: Tools) {
    const { put, pair, paint, second, brake } = t;
    put(0, 0.24, 0, [0.78, 0.42, long], paint, { round: 0.18, narrow: [0.7, 0.92] });
    put(0, 0.2, 0.55, [1.35, 0.32, 1.5], paint, { round: 0.14, narrow: [0.8, 0.8] });
    put(0, 0.62, 0.85, [0.3, 0.42, 1], second, { round: 0.1, narrow: [0.7, 0.6] });
    put(0, 0.62, 0.02, [0.36, 0.34, 0.38], WHITE, { round: 0.16 });
    put(0, 0.24, -back + 0.12, [1.6, 0.07, 0.42], second);
    pair(0.7, 0.5, back - 0.2, [0.06, 0.5, 0.5], second);
    put(0, 0.94, back - 0.2, [1.46, 0.07, 0.46], second);
    put(0, 0.3, back + 0.02, [0.22, 0.24, 0.08], RED, { glow: brake ? 1.7 : 0.7 });
    t.wheels(0.36, [-1.45, 1.4], second);
  },
  /** Its wheels do most of it. */
  monster(t: Tools) {
    const { put, pair, paint, second, glass } = t;
    for (const z of [-1.3, 1.3]) {
      put(0, 0.48, z, [1.3, 0.14, 0.14], STEEL);
      pair(0.48, 0.5, z + 0.2, [0.12, 0.3, 0.12], GOLD);
    }
    put(0, 0.76, 0, [1.52, 0.32, 4.15], paint, { round: 0.08 });
    put(0, 1.06, -0.5, [1.4, 0.32, 1.3], glass, { round: 0.06, narrow: [0.88, 0.76] });
    put(0, 1.35, -0.5, [1.18, 0.08, 0.95], paint, { round: 0.03 });
    put(0, 1.07, 1.05, [1.24, 0.03, 1.8], DARK);
    pair(0.7, 1.06, 1.05, [0.12, 0.2, 1.95], paint, { round: 0.03 });
    put(0, 1.06, 2.0, [1.5, 0.2, 0.12], second, { round: 0.03 });
    pair(0.6, 1.06, 0.3, [0.08, 0.36, 0.08], STEEL);
    put(0, 1.4, 0.3, [1.28, 0.08, 0.08], STEEL);
    pair(0.77, 0.82, -1.2, [0.04, 0.22, 1.2], second, { round: 0, glow: 0.3 });
    pair(0.77, 0.86, -0.3, [0.04, 0.12, 0.8], YELLOW, { round: 0, glow: 0.3 });
    pair(0.3, 0.62, back - 0.05, [0.16, 0.14, 0.3], STEEL);
    t.wheels(0.57, [-1.3, 1.3], second);
    t.lights([0.78, 0.84, back - 0.08], [0.32, 0.15]);
  },
  /** A motorbike, and a dog that comes along: so it is as wide as the rules say. */
  sidecar(t: Tools) {
    const { put, paint, second, glass, tyre, time } = t;
    const x = -0.46;
    for (const z of [-1.62, 1.5]) {
      put(x, 0, z, [0.24, 0.76, 0.76], tyre, { round: 0.3, soft: true });
      put(x, 0.22, z, [0.27, 0.32, 0.32], STEEL, { round: 0.14, soft: true });
    }
    put(x, 0.36, 0, [0.42, 0.36, 1.7], STEEL, { round: 0.05 });
    put(x - 0.24, 0.3, 1.0, [0.1, 0.1, 1.9], STEEL);
    put(x, 0.7, -0.35, [0.42, 0.32, 0.9], paint, { round: 0.12, narrow: [0.7, 0.9] });
    put(x, 0.7, 1.5, [0.34, 0.14, 1], paint, { round: 0.06 });
    put(x, 0.74, -1.62, [0.3, 0.1, 0.8], paint, { round: 0.05 });
    put(x, 0.4, -1.42, [0.3, 0.7, 0.1], STEEL, { turn: [0, 0.35, 0] });
    put(x, 1.0, -1.05, [0.94, 0.08, 0.08], STEEL);
    put(x, 0.72, 0.5, [0.44, 0.14, 0.9], DARK, { round: 0.05 });
    // Who drives it: a jacket, a helmet, and a scarf in the wind.
    put(x, 0.8, 0.4, [0.52, 0.44, 0.38], JEANS, { round: 0.1, turn: [0, -0.2, 0] });
    for (const side of [-1, 1]) {
      put(x + side * 0.3, 0.98, -0.3, [0.13, 0.13, 0.95], JEANS, { turn: [side * 0.12, 0, 0] });
      put(x + side * 0.24, 0.42, 0.1, [0.16, 0.36, 0.7], DARK, { round: 0.05 });
    }
    put(x, 1.14, 0.22, [0.38, 0.35, 0.42], second, { round: 0.14, soft: true });
    const wave = Math.sin(time * 17) * 0.18;
    put(x, 1.08, 0.72, [0.16, 0.07, 0.6], RED, { turn: [wave, -0.15, wave] });
    // The sidecar, and who sits in it. Its ears fly.
    put(0.44, 0.3, 0.1, [0.8, 0.44, 2.5], paint, { round: 0.2, soft: true, narrow: [0.94, 0.9] });
    put(0.44, 0.72, 0.3, [0.68, 0.07, 1.3], second, { round: 0.03 });
    put(0.44, 0.75, 0.3, [0.52, 0.05, 1.12], DARK, { round: 0 });
    put(0.44, 0.76, -0.42, [0.58, 0.3, 0.06], glass, { turn: [0, 0.4, 0] });
    put(0.44, 0.38, 1.36, [0.56, 0.56, 0.14], tyre, { round: 0.26, soft: true });
    put(0.44, 0.54, 1.42, [0.24, 0.24, 0.1], STEEL, { round: 0.1, soft: true });
    put(0.92, 0, 0.35, [0.18, 0.62, 0.62], tyre, { round: 0.28, soft: true });
    put(0.92, 0.5, 0.35, [0.24, 0.1, 0.8], second, { round: 0.04 });
    put(0.44, 0.72, 0.45, [0.4, 0.36, 0.4], HAY, { round: 0.1 });
    put(0.44, 1.02, 0.38, [0.38, 0.34, 0.42], HAY, { round: 0.1, soft: true });
    put(0.44, 1.17, 0.37, [0.41, 0.08, 0.45], DARK, { round: 0.02 });
    const flap = Math.sin(time * 13) * 0.2;
    for (const side of [-1, 1]) {
      put(0.44 + side * 0.22, 1.12, 0.62, [0.08, 0.16, 0.36], MUD, {
        turn: [side * (0.3 + flap), -0.2, 0],
      });
    }
    t.lights([0.84, 0.44, 1.98], [0.26, 0.16]);
  },
};
