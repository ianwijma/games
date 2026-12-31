/**
 * The big ones in a harbour: a motor yacht of 17 metres, and one of 58 with a pool, a helipad and a boat of its own (feedback 301).
 * Used by `boats.ts`.
 */
import type { Shape } from "./boatshape";
import { drawRailing } from "./rails";
import { type Colour, PATTERN, type Solids } from "./solids";

const [WHITE, GLASS, TEAK, CHROME, DARK]: [Colour, Colour, Colour, Colour, Colour] = [
  [238, 238, 242],
  [44, 58, 82],
  [184, 140, 94],
  [186, 186, 198],
  [44, 44, 56],
];
const [POOL, CUSHION, WARM]: [Colour, Colour, Colour] = [
  [96, 206, 232],
  [226, 220, 206],
  [255, 222, 160],
];

/** A long hull with a bow that gets narrow slowly, from `z0` to `z1`. */
function sleek(o: Solids, long: number, wide: number, z: readonly [number, number], c: Colour) {
  const [z0, z1] = z;
  const [l, w] = [long / 2, wide / 2];
  const from = l * 0.12;
  const parts = Math.ceil((l + from) / 3);
  for (let k = 0; k < parts; k++) {
    const [a0, a1] = [-l + ((l + from) * k) / parts, -l + ((l + from) * (k + 1)) / parts];
    o.box([a0, a1], [-w, w], [z0, z1], c);
  }
  const steps = Math.min(10, Math.ceil((l - from) / 1.6));
  for (let k = 0; k < steps; k++) {
    const t = (k + 0.5) / steps;
    const half = w * (1 - t ** 2.1);
    const [a0, a1] = [from + ((l - from) * k) / steps, from + ((l - from) * (k + 1)) / steps];
    o.box([a0, a1], [-half, half], [z0, z1 + t * 0.4], c);
  }
}
/** A deck that is a bit rounded at the front, with a dark window all round it. */
function deck(o: Solids, a0: number, a1: number, half: number, z: number, high: number, c: Colour) {
  o.box([a0, a1], [-half, half], [z, z + high], c);
  o.box([a1, a1 + 1.1], [-half * 0.72, half * 0.72], [z, z + high * 0.92], c);
  const pane: [number, number] = [z + high * 0.38, z + high * 0.78];
  o.box([a0 + 0.4, a1 + 0.25], [-half - 0.03, half + 0.03], pane, GLASS);
  o.box([a1 + 0.9, a1 + 1.16], [-half * 0.62, half * 0.62], pane, GLASS);
  // The windscreen leans back, so from above you see it, and which end is the front.
  const slopes: [number, number] = [z + high * 0.92, z + high * 0.95];
  o.box([a1 + 0.25, a1 + 1], [-half * 0.64, half * 0.64], slopes, GLASS);
}
/** So many beds side by side for in the sun, over a width of twice `half` round `at`. */
const beds = (o: Solids, a: number, half: number, z: number, many: number, at = 0) => {
  for (let k = 0; k < many; k++) {
    const b = at - half + ((k + 0.5) * half * 2) / many;
    o.box([a - 0.95, a + 0.95], [b - 0.36, b + 0.36], [z, z + 0.24], CUSHION);
    o.box([a + 0.62, a + 0.95], [b - 0.36, b + 0.36], [z + 0.24, z + 0.42], CUSHION);
  }
};

export const YACHT_SHAPES: Record<string, Shape> = {
  // For who has a lot, and not yet too much.
  "liquid-asset"(o, v, c, _steer, { dice = 0, clock }) {
    const half = v.wide / 2;
    const second: Colour = c[0] + c[1] + c[2] > 560 ? [44, 58, 96] : WHITE;
    sleek(o, v.long, v.wide, [0, 1.5], c);
    sleek(o, v.long + 0.06, v.wide + 0.06, [0.9, 1.12], second);
    const stern = -v.long / 2;
    o.box([stern - 0.7, stern], [-half * 0.86, half * 0.86], [0.2, 0.5], TEAK, PATTERN.planks);
    o.box([-8.2, 0.6], [-half + 0.3, half - 0.3], [1.5, 1.55], TEAK, PATTERN.planks);
    deck(o, -3.4, 2.6, half - 0.5, 1.55, 1.5, WHITE);
    beds(o, 5.2, 0.9, 1.75, 2);
    // The wheel is up here, under a roof on four thin legs.
    o.box([-3.4, 2.2], [-half + 0.7, half - 0.7], [3.05, 3.1], TEAK, PATTERN.planks);
    o.box([1.2, 1.5], [-1.1, 1.1], [3.1, 3.8], GLASS);
    for (const b of [-1.2, 1.2]) o.box([-2.4, -2.2], [b - 0.06, b + 0.06], [3.1, 4.7], CHROME);
    o.box([-3.4, -0.9], [-1.4, 1.4], [4.7, 4.8], dice < 0.5 ? WHITE : second);
    o.box([-7.6, -6.4], [-1.5, 1.5], [1.55, 1.9], CUSHION);
    if (clock === undefined) return;
    for (const [b, light] of [
      [-0.8, [255, 70, 60]],
      [0.8, [70, 230, 120]],
    ] as [number, Colour][]) {
      o.box([3.6, 3.9], [b - 0.12, b + 0.12], [3, 3.2], light, PATTERN.light);
    }
  },
  // Four decks. Seen from above you see what somebody has who has everything.
  "tax-haven"(o, v, c, _steer, { dice = 0 }) {
    const half = v.wide / 2;
    const dark = c[0] + c[1] + c[2] < 330;
    sleek(o, v.long, v.wide, [0, 3.6], c);
    sleek(o, v.long + 0.1, v.wide + 0.1, [1.6, 2], dark ? WHITE : [44, 58, 96]);
    // A step at the stern, close to the water: here you get on, and here people swim.
    o.box([-31.4, -29], [-half * 0.8, half * 0.8], [0.3, 0.9], TEAK, PATTERN.planks);
    o.box([-29, 10], [-half + 0.3, half - 0.3], [3.6, 3.66], TEAK, PATTERN.planks);
    // The pool, with beds round it.
    o.box([-26.4, -20.6], [-2.4, 2.4], [3.66, 3.9], WHITE);
    o.box([-26, -21], [-2, 2], [3.9, 3.94], POOL, PATTERN.light);
    beds(o, -27.9, 3.6, 3.7, 4);
    for (const b of [-3.6, 3.6]) for (const a of [-25, -22.4]) beds(o, a, 0.4, 3.7, 1, b);
    deck(o, -18.6, 9, half - 1, 3.66, 2.9, WHITE);
    o.box([-18.6, 6], [-half + 1.3, half - 1.3], [6.56, 6.62], TEAK, PATTERN.planks);
    // The deck above, with a table under a roof of cloth, and a boat of its own in a cradle.
    deck(o, -9.6, 6.4, half - 2, 6.6, 2.7, WHITE);
    o.round(-14.6, 0, 1.3, [6.62, 7.4], TEAK);
    for (let k = 0; k < 6; k++) {
      const way = (k / 6) * Math.PI * 2;
      o.round(-14.6 + Math.cos(way) * 2, Math.sin(way) * 2, 0.38, [6.62, 7.2], CUSHION);
    }
    const cloth: Colour = dice < 0.5 ? [44, 58, 96] : WHITE;
    o.box([-16.8, -12.4], [-2.5, 2.5], [8.9, 9], cloth, PATTERN.stripes);
    for (const a of [-16.6, -12.6]) {
      for (const b of [-2.3, 2.3]) {
        o.box([a - 0.07, a + 0.07], [b - 0.07, b + 0.07], [6.62, 8.9], CHROME);
      }
    }
    // The bridge, and the mast with what turns on it.
    o.box([-9.6, 4], [-half + 2.3, half - 2.3], [9.3, 9.36], TEAK, PATTERN.planks);
    deck(o, -3, 3.2, half - 3, 9.3, 2.3, WHITE);
    o.box([-4.4, -3.4], [-1.6, 1.6], [9.3, 13.4], WHITE);
    o.box([-4.2, -3.6], [-2.4, 2.4], [13.4, 13.7], DARK);
    for (const b of [-1.6, 1.6]) o.round(-6.4, b, 0.7, [9.36, 10.9], WHITE);
    beds(o, -8.2, 2, 9.36, 3);
    // Room for a helicopter on the bow.
    o.round(17.6, 0, 3.7, [4, 4.1], [98, 104, 120]);
    o.round(17.6, 0, 3.3, [4.1, 4.14], [70, 76, 92]);
    for (const b of [-0.95, 0.95]) o.box([16.2, 19], [b - 0.2, b + 0.2], [4.14, 4.18], WHITE);
    o.box([17.3, 17.9], [-0.95, 0.95], [4.14, 4.18], WHITE);
    // Lamps along the sides, day and night.
    for (let a = -24; a <= 8; a += 4) {
      for (const b of [-half + 0.5, half - 0.5]) {
        o.box([a - 0.1, a + 0.1], [b - 0.1, b + 0.1], [3.66, 3.9], WARM, PATTERN.light);
      }
    }
    drawRailing(o, "tax-haven", CHROME);
  },
};
