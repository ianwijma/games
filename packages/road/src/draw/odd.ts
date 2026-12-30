/** Things to drive that do not belong on a road. As big as a car, and most of them have something that moves. */
import { MINE } from "../drive";
import { oval } from "./cars";
import { AMBER, BRASS, CREAM, c, DARK, GOLD, RED, type Rgb, STEEL, WHITE, WOOD } from "./kit";
import type { Tools } from "./mine";

const { wide, long } = MINE;
const [half, back] = [wide / 2, long / 2];
const WATER = c("#59c3e6");
const YELLOW = c("#ffd23c");
const ORANGE = c("#ff8a2b");
const BROWN = c("#8c5a35");
const SACK = c("#a9764a");
const GREEN = c("#5fd06a");
const MOUSE = c("#9c9aa6");
const PINK = c("#f29ab5");

export const MODELS = {
  /** Black dots on red, and it looks where it goes. */
  ladybird(t: Tools) {
    const { put, pair, paint } = t;
    put(0, 0.34, 0.25, [1.78, 0.5, 3.6], paint, { round: 0.24, soft: true, narrow: [0.93, 0.92] });
    put(0, 0.8, 0.28, [1.6, 0.36, 3.1], paint, { round: 0.16, soft: true, narrow: [0.76, 0.78] });
    put(0, 1.13, 0.28, [0.09, 0.05, 2.3], DARK, { round: 0 });
    put(0, 0.5, 2.0, [0.09, 0.42, 0.08], DARK, { round: 0 });
    pair(0.36, 1.12, -0.25, [0.32, 0.06, 0.4], DARK, { round: 0.02 });
    pair(0.36, 1.12, 0.95, [0.32, 0.06, 0.4], DARK, { round: 0.02 });
    pair(0.75, 0.8, 0.35, [0.12, 0.3, 0.42], DARK, { round: 0.02 });
    pair(0.5, 0.58, 1.99, [0.32, 0.24, 0.1], DARK, { round: 0.02 });
    put(0, 0.36, -1.72, [1.3, 0.52, 0.9], DARK, { round: 0.2, soft: true });
    pair(0.4, 0.74, -1.72, [0.3, 0.26, 0.3], WHITE, { round: 0.1, soft: true });
    pair(0.24, 0.8, -1.95, [0.07, 0.55, 0.07], DARK, { turn: [0, -0.3, -0.35] });
    t.wheels(0.32, [-1.15, 1.3], null);
    t.lights([0.88, 0.36, 2.02], [0.26, 0.15]);
  },
  /** The water is still warm, and it is not alone in there. */
  bathtub(t: Tools) {
    const { put, pair, paint, second, time } = t;
    put(0, 0.36, 0, [1.7, 0.56, 4], paint, { round: 0.2, soft: true, narrow: [1.04, 1.02] });
    pair(0.82, 0.86, 0, [0.18, 0.13, 4.1], paint, { round: 0.06, soft: true, glow: 0.25 });
    for (const z of [-1.97, 1.97]) {
      put(0, 0.86, z, [1.8, 0.13, 0.18], paint, { round: 0.06, soft: true, glow: 0.25 });
    }
    put(0, 0.86, 0, [1.5, 0.05, 3.8], WATER, { round: 0, glow: 0.25 });
    const bob = (k: number) => Math.sin(time * 3 + k * 1.9) * 0.03;
    for (const [k, [x, z, size]] of (
      [
        ...[
          [-0.45, 1.5, 0.5],
          [0.4, 1.6, 0.42],
          [0.1, 1.2, 0.46],
          [0.5, -0.4, 0.4],
        ],
        ...[
          [-0.5, -0.7, 0.5],
          [-0.1, -1.1, 0.44],
          [0.5, 1.0, 0.34],
        ],
      ] as [number, number, number][]
    ).entries()) {
      put(x, 0.82 + bob(k), z, [size, size * 0.7, size], WHITE, {
        ...{ round: 0.15, soft: true, glow: 0.35 },
      });
    }
    // The duck.
    const up = 0.86 + bob(3) * 1.6;
    put(-0.3, up, 0.55, [0.44, 0.3, 0.66], YELLOW, { round: 0.12, soft: true, glow: 0.3 });
    put(-0.3, up + 0.24, 0.32, [0.32, 0.32, 0.34], YELLOW, { round: 0.12, soft: true, glow: 0.3 });
    put(-0.3, up + 0.32, 0.12, [0.18, 0.08, 0.16], ORANGE);
    put(0, 0.9, -1.86, [0.12, 0.42, 0.12], second);
    put(0, 1.26, -1.7, [0.12, 0.1, 0.42], second);
    pair(0.24, 1.08, -1.86, [0.24, 0.09, 0.09], second);
    t.wheels(0.3, [-1.3, 1.3], BRASS);
    t.lights([0.8, 0.5, 2.03], [0.28, 0.16]);
  },
  /** With holes, and somebody who found it first. */
  cheese(t: Tools) {
    const { put, pair, paint, second, time } = t;
    const slope = 0.14;
    const top = (z: number) => 1.08 + z * slope;
    put(0, 0.3, 0, [1.7, 0.5, 4], paint, { round: 0.05, glow: 0.2 });
    put(0, 0.56, 0, [1.7, 0.52, 4], paint, { round: 0.05, glow: 0.2, turn: [0, -slope, 0] });
    for (const [x, z, size] of [
      ...[
        [-0.45, 1.1, 0.42],
        [0.45, 1.5, 0.3],
        [0.5, 0.1, 0.4],
        [-0.5, -0.4, 0.3],
      ],
      ...[[0.1, -1.2, 0.36]],
    ] as [number, number, number][]) {
      put(x, top(z) - 0.03, z, [size, 0.05, size], second, { round: 0, turn: [0, -slope, 0] });
    }
    for (const [x, y, size] of [
      ...[
        [-0.5, 0.86, 0.36],
        [0.35, 0.95, 0.26],
        [0.1, 0.6, 0.3],
      ],
    ] as [number, number, number][]) {
      put(x, y, 2.0, [size, size, 0.09], second, { round: 0.02 });
    }
    pair(0.84, 0.5, 0.9, [0.05, 0.3, 0.4], second, { round: 0.02 });
    pair(0.84, 0.44, -0.6, [0.05, 0.24, 0.3], second, { round: 0.02 });
    // The mouse.
    const sniff = Math.sin(time * 11) * 0.015;
    put(0, 1.02, 0.35, [0.34, 0.26, 0.56], MOUSE, { round: 0.12, soft: true });
    put(0, 1.12 + sniff, 0, [0.26, 0.22, 0.28], MOUSE, { round: 0.1, soft: true });
    pair(0.14, 1.27 + sniff, 0.06, [0.17, 0.17, 0.06], PINK, { round: 0.06, soft: true });
    put(0.05, 1.12, 0.85, [0.06, 0.05, 0.6], PINK, { turn: [Math.sin(time * 7) * 0.4, -0.1, 0] });
    t.wheels(0.34, [-1.3, 1.3], second);
    t.lights([0.84, 0.36, 2.03], [0.3, 0.16]);
  },
  /** A few days late. */
  sleigh(t: Tools) {
    const { put, pair, paint, second, time } = t;
    pair(0.72, 0.06, 0, [0.12, 0.1, 4.1], second);
    pair(0.72, 0.1, -2.05, [0.12, 0.42, 0.12], second);
    for (const z of [-0.6, 1.5]) pair(0.72, 0.14, z, [0.1, 0.3, 0.1], second);
    put(0, 0.4, 0.65, [1.6, 0.42, 2.7], paint, { round: 0.1 });
    put(0, 0.42, -0.75, [1.6, 0.6, 0.2], paint, { round: 0.06, turn: [0, -0.3, 0] });
    put(0, 0.78, 1.92, [1.6, 0.36, 0.18], paint, { round: 0.05, turn: [0, 0.2, 0] });
    put(0, 1.1, 1.99, [1.68, 0.09, 0.2], second, { round: 0.03 });
    pair(0.79, 0.8, 0.55, [0.08, 0.08, 2.5], second);
    // The sack and what fell out of it.
    put(0.36, 0.8, 1.35, [0.8, 0.56, 0.72], SACK, { round: 0.2, soft: true, narrow: [0.7, 0.7] });
    put(0.36, 1.3, 1.35, [0.3, 0.14, 0.3], SACK, { round: 0.06, narrow: [1.4, 1.4] });
    const box = (x: number, z: number, size: Rgb, colour: Rgb, ribbon: Rgb) => {
      put(x, 0.8, z, size, colour, { round: 0.02 });
      put(x, 0.79, z, [0.1, size[1] + 0.03, size[2] + 0.02], ribbon, { round: 0 });
      put(x, 0.79, z, [size[0] + 0.02, size[1] + 0.03, 0.1], ribbon, { round: 0 });
    };
    box(-0.4, 1.4, [0.6, 0.54, 0.56], GREEN, RED);
    box(-0.34, 0.72, [0.7, 0.36, 0.56], WATER, WHITE);
    box(0.4, 0.66, [0.5, 0.46, 0.46], WHITE, RED);
    // The one with the nose. It runs.
    const jump = Math.abs(Math.sin(time * 9)) * 0.08;
    const step = Math.sin(time * 9) * 0.5;
    put(0, 0.52 + jump, -1.5, [0.42, 0.4, 0.95], BROWN, { round: 0.12 });
    put(0, 0.84 + jump, -1.95, [0.28, 0.32, 0.42], BROWN, { round: 0.1 });
    put(0, 0.92 + jump, -2.18, [0.13, 0.13, 0.12], RED, { glow: 2.4 });
    pair(0.15, 1.12 + jump, -1.9, [0.06, 0.34, 0.06], CREAM, { turn: [0, 0.1, -0.5] });
    pair(0.14, 0.12, -1.2, [0.1, 0.46, 0.1], BROWN, { turn: [0, step, 0] });
    pair(0.14, 0.12, -1.8, [0.1, 0.46, 0.1], BROWN, { turn: [0, -step, 0] });
    t.lights([0.8, 0.5, 2.06], [0.26, 0.16]);
  },
  /** What you see of it is the fin. */
  shark(t: Tools) {
    const { put, pair, paint, second, time } = t;
    const swim = Math.sin(time * 8) * 0.3;
    put(0, 0.4, -0.45, [1.6, 0.66, 2.9], paint, { round: 0.26, soft: true, narrow: [0.8, 0.94] });
    put(0, 0.32, -0.45, [1.52, 0.26, 2.8], second, { round: 0.1 });
    put(0, 0.44, -1.95, [1.24, 0.48, 0.5], paint, { round: 0.2, soft: true, narrow: [0.8, 0.7] });
    pair(0.72, 0.74, -1.35, [0.12, 0.17, 0.2], WHITE);
    pair(0.77, 0.77, -1.38, [0.08, 0.1, 0.1], DARK);
    for (const k of [0, 1, 2]) pair(0.78, 0.5, -0.85 + k * 0.2, [0.06, 0.36, 0.07], DARK);
    put(0, 1.0, 0.05, [0.13, 0.48, 0.95], paint, { narrow: [1, 0.35], turn: [0, 0.2, 0] });
    pair(0.84, 0.48, 0, [0.42, 0.08, 0.7], paint, { turn: [0.5, 0, -0.25] });
    put(swim * 0.25, 0.46, 1.3, [1, 0.5, 0.9], paint, {
      ...{ round: 0.18, soft: true, narrow: [0.8, 0.9], turn: [swim * 0.6, 0, 0] },
    });
    put(swim * 0.8, 0.52, 1.85, [0.5, 0.36, 0.6], paint, { round: 0.1, turn: [swim, 0, 0] });
    put(swim * 1.3, 0.6, 2.15, [0.12, 0.76, 0.42], paint, {
      ...{ narrow: [1, 0.6], turn: [swim, 0.35, 0] },
    });
    put(swim * 1.3, 0.26, 2.1, [0.14, 0.4, 0.36], second, { turn: [swim, 0, 0] });
    t.wheels(0.3, [-1.2, 0.9]);
    t.lights([0.66, 0.6, 1.72], [0.2, 0.15]);
  },
  toy(t: Tools) {
    const { put, paint, second, glass, time } = t;
    put(0, 0.26, 0, [wide - 0.14, 0.58, long - 0.3], paint, { round: 0.28 });
    put(0, 0.8, 0.1, [wide - 0.5, 0.42, 1.9], second, { round: 0.2, narrow: [0.86, 0.8] });
    put(0, 0.9, 1.02, [0.8, 0.2, 0.14], glass, { round: 0.05 });
    // The key that winds it up. It turns.
    const [s, co] = [Math.sin(time * 5), Math.cos(time * 5)];
    put(0, 0.52, back - 0.1, [0.12, 0.12, 0.5], STEEL, { round: 0.05 });
    for (const at of [-0.27, 0.27]) {
      put(at * co, 0.42 + at * s, back + 0.12, [0.34, 0.34, 0.1], BRASS, { round: 0.16 });
    }
    t.wheels(0.36, [-1.25, 1.25], GOLD);
    t.lights([half, 0.47, back - 0.03], [0.44, 0.17]);
  },
  /** Nobody has to get up. */
  sofa(t: Tools) {
    const { put, pair, paint, second, time } = t;
    put(0, 0.3, 0, [1.84, 0.1, long], c("#b5413a"), { round: 0.02 });
    pair(0.82, 0.39, 0, [0.09, 0.03, long], CREAM, { round: 0 });
    put(0, 0.4, 1.1, [1.6, 0.34, 1], paint, { round: 0.1 });
    put(0, 0.4, 1.76, [1.76, 0.84, 0.36], paint, { round: 0.12, soft: true });
    pair(0.77, 0.4, 1.2, [0.28, 0.56, 1.2], paint, { round: 0.1, soft: true });
    pair(0.36, 0.72, 1.4, [0.56, 0.4, 0.22], second, { round: 0.08, soft: true });
    // The cat has the best place.
    const tail = Math.sin(time * 4) * 0.5;
    put(-0.45, 1.22, 1.74, [0.62, 0.17, 0.28], DARK, { round: 0.08, soft: true });
    put(-0.8, 1.24, 1.72, [0.22, 0.2, 0.24], DARK, { round: 0.06, soft: true });
    put(-0.12, 1.0, 1.97, [0.07, 0.3, 0.07], DARK, { turn: [0, 0, tail] });
    // A lamp, a table, and something on television.
    put(0.72, 0.4, 0.35, [0.07, 0.74, 0.07], BRASS);
    put(0.72, 1.06, 0.35, [0.42, 0.32, 0.42], CREAM, { glow: 1.1, narrow: [0.6, 0.6] });
    t.shine(0.72, 1.2, 0.35, 2.2, AMBER, 0.35);
    put(-0.1, 0.4, -0.1, [0.9, 0.24, 0.6], WOOD);
    put(-0.25, 0.64, -0.1, [0.14, 0.16, 0.14], WHITE);
    put(0, 0.4, -1.7, [1.4, 0.24, 0.5], WOOD);
    put(0, 0.66, -1.72, [1.3, 0.74, 0.12], DARK);
    const film = Math.floor(time * 2.5) % 3;
    const picture = [WATER, PINK, GREEN][film] as Rgb;
    put(0, 0.72, -1.65, [1.16, 0.62, 0.04], picture, { glow: 0.8, round: 0 });
    put(-0.2 + film * 0.2, 0.74, -1.62, [0.3, 0.34, 0.03], WHITE, { glow: 0.9, round: 0 });
    t.wheels(0.26, [-1.5, 1.5], BRASS);
    t.lights([0.86, 0.5, 1.97], [0.28, 0.14]);
  },
  /** It left its rails a while ago. */
  train(t: Tools) {
    const { put, pair, paint, second, time } = t;
    put(0, 0.32, 0, [1.4, 0.2, 4.2], second);
    put(0, 0.5, -0.75, [1.12, 0.74, 2.5], paint, { round: 0.32, soft: true });
    for (const z of [-1.5, -0.4]) {
      put(0, 0.49, z, [1.16, 0.77, 0.1], BRASS, { round: 0.32, soft: true });
    }
    put(0, 1.18, -1.65, [0.26, 0.3, 0.26], DARK, { narrow: [1.6, 1.6] });
    put(0, 1.2, -0.85, [0.34, 0.2, 0.34], BRASS, { round: 0.12, soft: true });
    put(0, 0.5, 1.15, [1.6, 0.88, 1.3], paint, { round: 0.05 });
    put(0, 1.38, 1.15, [1.8, 0.09, 1.56], DARK, { round: 0.03 });
    pair(0.8, 0.92, 1.15, [0.05, 0.34, 0.66], AMBER, { glow: 0.5, round: 0 });
    pair(0.4, 0.94, 1.8, [0.42, 0.32, 0.05], AMBER, { glow: 0.5, round: 0 });
    put(0, 0.5, 1.95, [1.3, 0.34, 0.32], DARK, { round: 0.05 });
    put(0, 0.32, 2.12, [1.5, 0.14, 0.08], second);
    // Smoke out of its chimney.
    for (const k of [0, 1, 2]) {
      const old = (time * 1.6 + k / 3) % 1;
      const size = 0.16 + old * 0.24;
      put(0.05 * k, 1.44 - size * 0.9, -1.45 + old * 1.9, [size, size, size], WHITE, {
        ...{ round: 0.1, soft: true, glow: 0.2 },
      });
    }
    const [s, co] = [Math.sin(time * 14) * 0.12, Math.cos(time * 14) * 0.12];
    t.wheels(0.38, [-1.4, -0.4, 0.95], second);
    pair(half + 0.09, 0.34 + s, -0.25 + co, [0.06, 0.1, 2.6], STEEL);
    t.lights([0.78, 0.58, 1.86], [0.22, 0.18]);
  },
  /** Six at the back, and hope for the best. */
  dice(t: Tools) {
    const { put, pair, paint, second } = t;
    put(0, 0.2, 0, [1.3, 0.16, long], DARK);
    const [size, up] = [1.5, 0.3];
    const cube = (z: number, colour: Rgb) =>
      put(0, up, z, [size, 1.12, size], colour, { round: 0.14, soft: true, glow: 0.2 });
    cube(1.24, paint);
    cube(-0.9, second);
    const dot = 0.24;
    // Six at the back, three on top, two at each side.
    for (const y of [0.18, 0.46, 0.74]) {
      pair(0.4, up + y, 1.24 + size / 2, [dot, dot * 0.9, 0.04], second, { round: 0.02 });
    }
    for (const k of [-1, 0, 1]) {
      put(k * 0.42, up + 1.11, 1.24 + k * 0.42, [dot, 0.03, dot], second, { round: 0.02 });
      pair(size / 2, up + 0.46 + k * 0.28, 1.24 + k * 0.4, [0.04, dot, dot], second);
    }
    // And a five on top of the one in front.
    put(0, up + 1.11, -0.9, [dot, 0.03, dot], paint, { round: 0.02 });
    for (const z of [-1.32, -0.48]) pair(0.42, up + 1.11, z, [dot, 0.03, dot], paint);
    for (const k of [-1, 1]) pair(size / 2, up + 0.46, -0.9 + k * 0.4, [0.04, dot, dot], paint);
    t.wheels(0.33, [-1.4, 1.45], GOLD);
    t.lights([0.72, 0.2, back + 0.01], [0.3, 0.13]);
  },
  /** It does not touch the road, and somebody small steers it. */
  ufo(t: Tools) {
    const { put, pair, paint, second, time } = t;
    const up = 0.24 + Math.sin(time * 4) * 0.05;
    oval(t, up, 0, [1.4, 0.16, 3], DARK);
    oval(t, up + 0.14, 0, [2, 0.22, 4.2], paint, 0.2);
    oval(t, up + 0.34, 0, [1.56, 0.14, 3.2], STEEL, 0.2);
    // Lights that run around it.
    const now = Math.floor(time * 9);
    for (let k = 0; k < 12; k++) {
      const angle = ((k + 0.5) / 12) * Math.PI * 2;
      const [x, z] = [Math.sin(angle) * 0.84, Math.cos(angle) * 1.75];
      const on = (k + now) % 3 === 0;
      put(x, up + 0.33, z, [0.2, 0.1, 0.2], on ? YELLOW : second, { glow: on ? 2.4 : 0.5 });
    }
    put(0, up + 0.46, 0, [0.42, 0.34, 0.36], GREEN, { round: 0.12, soft: true, glow: 0.35 });
    put(0, up + 0.72, 0, [0.56, 0.36, 0.44], GREEN, { round: 0.16, soft: true, glow: 0.35 });
    pair(0.16, up + 0.86, -0.22, [0.16, 0.14, 0.05], DARK);
    // The edge of its window, and light under it.
    pair(0.56, up + 0.46, 0, [0.07, 0.3, 1.1], WATER, { glow: 0.5, turn: [0, 0, 0.2] });
    put(0, up + 0.46, 0.62, [1.1, 0.24, 0.07], WATER, { glow: 0.5 });
    t.shine(0, 0.1, 0.9, 3.4, second, 0.5);
    t.lights([0.62, up + 0.17, 2.08], [0.34, 0.14]);
  },
  /** It runs because it wants to. */
  cat(t: Tools) {
    const { put, pair, paint, second, time } = t;
    const run = time * 11;
    const up = 0.44 + Math.abs(Math.sin(run)) * 0.05;
    put(0, up, 0.2, [1.44, 0.68, 2.8], paint, { round: 0.24, soft: true });
    for (const k of [0, 1, 2, 3]) {
      put(0, up + 0.15, -0.5 + k * 0.52, [1.47, 0.55, 0.18], second, { round: 0.2, soft: true });
    }
    put(0, up + 0.1, -1.62, [1.3, 0.72, 0.9], paint, { round: 0.22, soft: true });
    pair(0.44, up + 0.76, -1.6, [0.34, 0.24, 0.16], paint, { narrow: [0.25, 1] });
    pair(0.44, up + 0.76, -1.51, [0.18, 0.15, 0.03], PINK, { narrow: [0.3, 1] });
    pair(0.3, up + 0.42, -2.08, [0.2, 0.2, 0.06], GREEN, { glow: 0.8 });
    put(0, up + 0.3, -2.1, [0.14, 0.1, 0.08], PINK);
    put(0, up + 0.12, -1.12, [1.2, 0.12, 0.2], RED);
    for (const [z, shift] of [
      [-0.9, 0],
      [1.2, 1.6],
    ] as const) {
      for (const side of [-1, 1]) {
        const at = run + shift + (side > 0 ? Math.PI : 0);
        const lift = Math.max(0, Math.sin(at)) * 0.16;
        const step = Math.cos(at) * 0.28;
        put(side * 0.52, lift, z + step, [0.38, 0.6, 0.42], paint, { round: 0.1 });
        put(side * 0.52, lift, z + step - 0.08, [0.4, 0.16, 0.5], WHITE, { round: 0.06 });
      }
    }
    // Its tail, piece by piece, straight up: it is happy.
    for (let k = 0; k < 7; k++) {
      const sway = Math.sin(time * 5 - k * 0.5) * 0.045 * k;
      const colour = k === 6 ? WHITE : k % 2 ? second : paint;
      put(sway, up + 0.26 + k * 0.09, 1.68 + k * 0.05, [0.17, 0.17, 0.17], colour);
    }
    t.lights([0.74, up + 0.1, 1.62], [0.24, 0.16]);
  },
  /** It has one speed. */
  rocket(t: Tools) {
    const { put, pair, paint, second, glass, time } = t;
    put(0, 0.36, -0.15, [1.24, 0.86, 2.9], paint, { round: 0.36, soft: true });
    put(0, 0.44, -1.7, [0.98, 0.7, 0.5], second, { round: 0.28, soft: true, narrow: [0.9, 0.9] });
    put(0, 0.56, -2.02, [0.56, 0.44, 0.34], second, { round: 0.16, soft: true });
    put(0, 0.35, 0.55, [1.27, 0.89, 0.24], second, { round: 0.36, soft: true });
    put(0, 1.2, -0.7, [0.46, 0.05, 0.6], glass, { round: 0.02 });
    pair(0.6, 0.66, -0.6, [0.06, 0.32, 0.32], glass, { round: 0.02 });
    pair(0.8, 0.44, 1.05, [0.5, 0.11, 1.0], second, { turn: [0.35, 0, 0.12] });
    put(0, 1.12, 1.0, [0.12, 0.36, 0.9], second, { narrow: [1, 0.5], turn: [0, 0.12, 0] });
    put(0, 0.46, 1.45, [0.9, 0.68, 0.36], DARK, { round: 0.2, soft: true });
    const flick = 0.85 + Math.sin(time * 47) * 0.1 + Math.sin(time * 71) * 0.08;
    put(0, 0.54, 1.8, [0.7, 0.52, 0.5 * flick], ORANGE, { glow: 1.8, round: 0.1 });
    put(0, 0.62, 2.0, [0.44, 0.36, 0.8 * flick], YELLOW, { glow: 2.2, round: 0.1 });
    put(0, 0.7, 2.25, [0.2, 0.2, 0.9 * flick], WHITE, { glow: 2.4, round: 0.05 });
    t.shine(0, 0.8, 2.3, 2.6 * flick, ORANGE, 0.8);
    t.wheels(0.26, [-1.1, 1.0]);
    t.lights([0.98, 0.46, 1.58], [0.2, 0.14]);
  },
};
