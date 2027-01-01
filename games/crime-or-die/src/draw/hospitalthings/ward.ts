/** What stands where the patients lie: beds, carts, a machine beside the bed. */
import { type Colour, PATTERN } from "../solids";
import type { Ask, Drawing } from "../thing";
import {
  BLUE,
  by,
  CAPS,
  DARK,
  DULL,
  GREEN,
  IRON,
  LINEN,
  LIT,
  pick,
  RED,
  roll,
  SCREENS,
  STEEL,
  WHITE,
  wheels,
  YELLOW,
} from "./parts";

/** A bed on wheels, its head at the back. */
function bed({ o, l, d, tone }: Ask) {
  wheels(o, l, d);
  o.box([-l + 0.04, l - 0.04], [-d + 0.04, d - 0.04], [0.34, 0.46], STEEL);
  o.box([-l + 0.06, l - 0.06], [-d + 0.08, d - 0.08], [0.46, 0.64], WHITE);
  // The board at both ends, and rails that stand up beside the head.
  for (const b of [-d, d - 0.07]) o.box([-l, l], [b, b + 0.07], [0.3, 0.94], [206, 178, 140]);
  for (const a of [-l, l - 0.04])
    o.box([a, a + 0.04], [d * 0.1, d - 0.12], [0.76, 0.84], [150, 200, 220]);
  o.box([-l + 0.14, l - 0.14], [d - 0.5, d - 0.12], [0.64, 0.76], LINEN);
  // The blanket, turned back at the top.
  o.box([-l + 0.05, l - 0.05], [-d + 0.09, d - 0.72], [0.64, 0.7], tone(0));
  o.box([-l + 0.05, l - 0.05], [d - 0.9, d - 0.7], [0.7, 0.73], WHITE);
}
function stretcher({ o, l, d }: Ask) {
  wheels(o, l, d);
  o.box([-l + 0.06, l - 0.06], [-d + 0.04, d - 0.04], [0.5, 0.58], DULL);
  o.box([-l + 0.1, l - 0.1], [-d + 0.08, d - 0.08], [0.58, 0.68], WHITE);
  for (const a of [-l + 0.02, l - 0.06])
    o.box([a, a + 0.04], [-d + 0.3, d - 0.3], [0.74, 0.8], STEEL);
  o.box([-l + 0.16, l - 0.16], [d - 0.46, d - 0.14], [0.68, 0.76], LINEN);
  for (const b of [-d * 0.45, d * 0.12])
    o.box([-l + 0.06, l - 0.06], [b, b + 0.08], [0.68, 0.7], [240, 130, 40]);
}
/** White, on wheels, with drawers at the front and all sorts on top. */
function cart({ o, l, d, dice }: Ask, body: Colour, drawer: Colour) {
  const [w, h] = [l - 0.08, d - 0.2];
  wheels(o, w, h);
  o.box([-w, w], [-h, h], [0.14, 0.9], body);
  for (const z of [0.3, 0.52, 0.74])
    o.box([-w + 0.05, w - 0.05], [-h - 0.05, -h], [z, z + 0.12], drawer);
  o.box([-w, w], [-h - 0.05, -h + 0.1], [0.88, 0.92], drawer);
  for (let k = 0; k < 6; k++) {
    const [a, b] = [-w + 0.1 + (k % 3) * (w * 0.82), k < 3 ? 0.02 : h - 0.12];
    o.round(a, b, 0.045, [0.9, 1 + roll(dice, k) * 0.1], pick(CAPS, roll(dice, k + 7) * 6));
  }
}
/** A grey tower with two screens that lean back, and a light that says how it goes. */
function machine({ o, l, d, dice, clock }: Ask) {
  const [w, h] = [l - 0.1, d - 0.08];
  wheels(o, w, h);
  o.box([-w, w], [-h, h], [0.14, 0.86], [206, 212, 222]);
  o.box([-w, w], [-0.02, h], [0.86, 1.32], [186, 192, 206]);
  for (const [k, a] of [-w + 0.04, 0.03].entries()) {
    o.box([a, a + w - 0.08], [-0.14, 0.02], [1.2, 1.25], DARK);
    const lit = pick(SCREENS, dice * 7 + k);
    o.box([a + 0.02, a + w - 0.1], [-0.12, 0], [1.25, 1.27], by(lit, 0.45), PATTERN.light);
    // A line that beats.
    const t = (clock * 0.7 + dice + k * 0.4) % 1;
    const p = a + 0.04 + t * (w - 0.2);
    o.box([p, p + 0.05], [-0.1, -0.02], [1.27, 1.29], lit, PATTERN.light);
  }
  o.box([-w + 0.06, w - 0.06], [-h, -0.16], [0.86, 0.9], WHITE);
  for (let k = 0; k < 3; k++)
    o.round(-w + 0.16 + k * 0.2, -h + 0.14, 0.05, [0.9, 0.95], pick(CAPS, dice * 5 + k));
  const slow = Math.floor(clock * 0.9 + dice * 3) % 2 === 0;
  o.box([w - 0.14, w - 0.04], [h - 0.14, h - 0.04], [1.32, 1.4], slow ? LIT : GREEN, PATTERN.light);
}

export const WARD = {
  hospitalbed: bed,
  stretcher,
  /** A bag on a pole, and a green line that keeps on beating. */
  dripstand({ o, dice, clock }) {
    o.box([-0.2, 0.2], [0.04, 0.44], [0, 0.06], IRON);
    o.beam([0, 0.24, 0.06], [0, 0.24, 1.8], 0.05, STEEL);
    o.box([-0.24, 0.24], [0.21, 0.27], [1.76, 1.8], STEEL);
    o.box([-0.26, -0.08], [0.16, 0.32], [1.46, 1.78], [206, 236, 246]);
    o.box([0.1, 0.24], [0.18, 0.3], [1.5, 1.78], dice > 0.6 ? [196, 40, 50] : [250, 236, 190]);
    o.box([-0.26, 0.26], [-0.14, 0.1], [1.16, 1.24], DARK);
    o.box([-0.23, 0.23], [-0.11, 0.07], [1.24, 1.26], [16, 60, 44], PATTERN.light);
    const t = (clock * 0.55 + dice) % 1;
    const p = -0.2 + t * 0.36;
    const up = Math.abs(t - 0.5) < 0.07 ? 0.06 : 0;
    o.box([p, p + 0.05], [-0.04 + up, up], [1.26, 1.28], LIT, PATTERN.light);
  },
  medcart(ask) {
    cart(ask, WHITE, BLUE);
  },
  /** Red, with a white cross: nobody may put their coffee on this one. */
  crashcart(ask) {
    cart(ask, RED, [236, 236, 240]);
    const { o, clock } = ask;
    o.box([-0.24, 0.24], [-0.06, 0.06], [1.12, 1.14], WHITE);
    o.box([-0.06, 0.06], [-0.24, 0.24], [1.12, 1.14], WHITE);
    const on = Math.floor(clock * 1.5) % 2 === 0;
    o.box([0.24, 0.32], [0.2, 0.28], [1.12, 1.18], on ? [255, 120, 80] : RED, PATTERN.light);
  },
  wardmachine: machine,
  /** A rail with cloth in folds, open at one end. */
  baycurtain({ o, l, dice }) {
    o.box([-l, l], [-0.02, 0.02], [2, 2.05], STEEL);
    const count = Math.max(4, Math.round(l * 7));
    const open = Math.floor(count * (0.1 + roll(dice, 3) * 0.3));
    for (let k = open; k < count; k++) {
      const a = -l + (k * 2 * l) / count;
      const c: Colour = k % 2 ? [92, 156, 206] : [122, 184, 226];
      o.beam([a, 0.09, 1.05], [a + (2 * l) / count, -0.09, 1.05], 0.05, c, PATTERN.plain, 1.8);
    }
  },
  /** White below and the colour of the hospital on top. */
  wardcounter({ o, l, d, tone, dice }) {
    o.box([-l - 0.04, l + 0.04], [-d - 0.04, d + 0.04], [0, 0.98], WHITE);
    o.box([-l - 0.05, l + 0.05], [-d - 0.05, d + 0.05], [0.98, 1.05], tone(0));
    o.box([-l + 0.08, l - 0.08], [-d + 0.12, d - 0.12], [1.05, 1.07], by(tone(0), 1.3));
    if (l < 1) return;
    o.box([l * 0.4, l * 0.4 + 0.22], [-0.15, 0.13], [1.07, 1.09], [250, 246, 226]);
    o.round(-l * 0.55, 0.05, 0.09, [1.07, 1.24], dice > 0.5 ? [240, 96, 130] : YELLOW);
    o.round(-l * 0.55, 0.05, 0.05, [1.24, 1.28], [250, 240, 200]);
  },
  wheelchair({ o }) {
    for (const a of [-0.3, 0.3]) o.box([a - 0.04, a + 0.04], [-0.3, 0.3], [0, 0.6], DARK);
    o.box([-0.24, 0.24], [-0.24, 0.24], [0.42, 0.5], [60, 90, 150]);
    o.box([-0.26, 0.26], [0.22, 0.3], [0.5, 0.95], [48, 72, 124]);
    o.box([-0.2, 0.2], [-0.46, -0.34], [0.1, 0.16], STEEL);
  },
  /** For one person, with gold on all four posts. The other wards have ten beds for ten. */
  goldbed({ o, l, d, clock }) {
    const gold: Colour = [232, 184, 70];
    o.box([-l + 0.04, l - 0.04], [-d + 0.04, d - 0.04], [0, 0.4], [96, 44, 52]);
    o.box([-l + 0.1, l - 0.1], [-d + 0.1, d - 0.1], [0.4, 0.6], [250, 246, 240]);
    o.box([-l + 0.08, l - 0.08], [-d + 0.08, d * 0.28], [0.6, 0.7], [130, 40, 70]);
    o.box([-l + 0.08, l - 0.08], [d * 0.2, d * 0.32], [0.7, 0.74], gold);
    for (const s of [-1, 1]) {
      o.box([s * l * 0.5 - 0.34, s * l * 0.5 + 0.34], [d - 0.5, d - 0.14], [0.6, 0.74], WHITE);
      for (const t of [-1, 1]) {
        o.box([s * l - 0.07, s * l + 0.07], [t * d - 0.07, t * d + 0.07], [0, 1.2], gold);
        o.round(s * l, t * d, 0.1, [1.2, 1.34], by(gold, 1.1));
      }
    }
    o.box([-l, l], [d - 0.08, d], [0.4, 1.2], gold);
    // It purrs a bit: it gives a massage.
    const t = Math.sin(clock * 24) * 0.01;
    o.box([l - 0.4, l - 0.26], [-d + 0.2 + t, -d + 0.3 + t], [0.7, 0.72], LIT, PATTERN.light);
  },
} satisfies Record<string, Drawing>;
