/** The claw machines, as they stand in a room. */
import { BLUE, by, pick, PINK, STEEL, TOYS, wave, WHITE } from "../gameparts";
import { type Colour, PATTERN } from "../solids";
import type { Things } from "../thing";

export const CLAW = {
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
  evidence(k) {
    CLAW.claw(k);
    for (const s of [-1, 1])
      k.o.beam([s * 0.44, -0.46, 0.5], [-s * 0.44, -0.46, 0.7], 0.07, [250, 214, 40]);
    k.o.box([-0.46, 0.46], [-0.02, 0.06], [1.9, 1.94], [250, 214, 40]);
  },
} satisfies Things;
