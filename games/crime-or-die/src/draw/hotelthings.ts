/** What stands in a hotel, from above: beds somebody sleeps in, a shower, a cart full of towels. */
import type { Ask } from "./gamethings";
import { type Colour, PATTERN } from "./solids";

type Drawing = (ask: Ask) => void;
const WHITE: Colour = [240, 240, 244];
const WOOD: Colour = [120, 80, 54];
const DARK: Colour = [36, 34, 42];
const STEEL: Colour = [176, 180, 192];
const SKIN: Colour[] = [
  [236, 196, 162],
  [198, 144, 102],
  [120, 78, 54],
];
const HAIR: Colour[] = [
  [40, 30, 28],
  [120, 78, 40],
  [214, 180, 100],
  [170, 170, 176],
];
const pick = <T>(list: readonly T[], k: number): T =>
  list[Math.floor(Math.abs(k)) % list.length] as T;

export const HOTEL = {
  doublebed({ o, l, d, dice, tone }) {
    // The head is at the back, the foot at the front.
    o.box([-l + 0.05, l - 0.05], [-d + 0.05, d - 0.02], [0, 0.35], WOOD);
    o.box([-l + 0.02, l - 0.02], [d - 0.1, d], [0, 0.95], WOOD);
    o.box([-l + 0.1, l - 0.1], [-d + 0.1, d - 0.12], [0.35, 0.5], WHITE);
    const made = dice < 0.55;
    o.box([-l + 0.08, l - 0.08], [-d + 0.08, made ? 0.3 : 0.12], [0.5, 0.6], tone(dice * 9));
    for (const s of [-1, 1]) {
      const a = s * l * 0.48;
      o.box([a - 0.33, a + 0.33], [d - 0.55, d - 0.16], [0.5, 0.62], WHITE);
      // Somebody is asleep in it, sometimes two.
      if (dice > (s > 0 ? 0.72 : 0.88)) {
        o.box([a - 0.13, a + 0.13], [d - 0.5, d - 0.22], [0.62, 0.8], pick(SKIN, dice * 97 + s));
        o.box([a - 0.15, a + 0.15], [d - 0.36, d - 0.18], [0.66, 0.84], pick(HAIR, dice * 61 + s));
        o.box([a - 0.24, a + 0.24], [-d + 0.4, 0.14], [0.6, 0.76], tone(dice * 9));
      }
    }
  },
  shower({ o, l, d }) {
    o.box([-l + 0.04, l - 0.04], [-d + 0.04, d - 0.04], [0, 0.1], WHITE);
    o.box(
      [-l + 0.04, l - 0.04],
      [-d + 0.04, -d + 0.09],
      [0.1, 1.9],
      [170, 214, 224],
      PATTERN.lattice,
    );
    o.round(0, 0.1, 0.07, [0.1, 0.13], DARK);
    o.beam([0, d - 0.08, 1.9], [0, 0.1, 1.9], 0.06, STEEL);
  },
  tvbench({ o, l, d, dice, clock }) {
    o.box([-l, l], [-d + 0.05, d], [0, 0.5], WOOD);
    o.box([-0.5, 0.5], [0, 0.1], [0.55, 1.15], DARK);
    const on = dice > 0.4;
    const lit: Colour = Math.floor(clock * 0.7 + dice * 9) % 2 ? [120, 180, 255] : [255, 200, 150];
    o.box([-0.46, 0.46], [-0.05, 0], [0.6, 1.1], on ? lit : [20, 20, 26], on ? PATTERN.light : 0);
  },
  suitcases({ o, dice, tone }) {
    o.box([-0.4, 0.1], [-0.18, 0.12], [0, 0.6], tone(dice * 7));
    o.box([-0.2, -0.1], [-0.05, 0], [0.6, 0.72], DARK);
    if (dice > 0.4) o.box([0.14, 0.42], [-0.12, 0.16], [0, 0.4], tone(dice * 7 + 1));
  },
  cleancart({ o, dice }) {
    o.box([-0.65, 0.65], [-0.3, 0.3], [0.15, 0.85], [90, 110, 130]);
    for (let k = 0; k < 4; k++) {
      const a = -0.5 + k * 0.24;
      o.box([a - 0.1, a + 0.1], [-0.22, 0.1], [0.85, 0.95 + ((k * 0.37 + dice) % 0.2)], WHITE);
    }
    o.round(0.52, 0, 0.17, [0.4, 1], [240, 200, 60]);
    o.beam([0.52, 0.2, 1], [0.52, 0.42, 1.5], 0.05, [240, 200, 60]);
  },
  pod({ o, l, d, dice, clock }) {
    // Lies along its length, with the opening at one end.
    o.box([-l + 0.02, l - 0.02], [-d + 0.02, d - 0.02], [0, 1.8], WHITE);
    o.box([-l + 0.14, l - 0.14], [-d + 0.3, d - 0.2], [1.8, 1.83], [206, 212, 224]);
    const home = dice > 0.35;
    const glow: Colour = home ? [255, 210, 130] : [120, 130, 150];
    o.box(
      [-l + 0.12, l - 0.12],
      [-d - 0.03, -d + 0.14],
      [1.2, 1.84],
      glow,
      home ? PATTERN.light : 0,
    );
    // Two feet stick out, and now and then they move.
    if (dice > 0.7) {
      const t = Math.sin(clock * 1.3 + dice * 40) > 0.8 ? 0.06 : 0;
      for (const s of [-1, 1]) {
        o.box(
          [s * 0.12 - 0.06, s * 0.12 + 0.06],
          [-d - 0.22 - t, -d],
          [0.9, 1.1],
          pick(SKIN, dice * 31),
        );
      }
    }
  },
} satisfies Record<string, Drawing>;
