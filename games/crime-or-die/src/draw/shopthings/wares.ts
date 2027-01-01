/** What is sold in one piece: a tent, a piano, a whole kitchen to look at. */
import type { ThingName } from "../../shops/kind";
import { type Colour, PATTERN } from "../solids";
import type { Ask, Drawing } from "../thing";
import {
  BLACK,
  by,
  chair,
  DARK,
  GOLD,
  GREEN,
  IRON,
  roll,
  SKIN,
  STEEL,
  table,
  WHITE,
  WOOD,
} from "./parts";

export const WARES = {
  flowers({ o, dice, tone }) {
    for (let k = 0; k < 4; k++) {
      const [a, b] = [k % 2 ? 0.23 : -0.23, k < 2 ? -0.22 : 0.22];
      o.round(a, b, 0.18, [0, 0.42], [120, 126, 134]);
      o.round(a, b, 0.2, [0.42, 0.62], [70, 130, 70]);
      for (let j = 0; j < 4; j++) {
        const t = (dice * 7 + k * 0.3 + j * 0.25) * Math.PI * 2;
        const [p, q] = [a + Math.cos(t) * 0.12, b + Math.sin(t) * 0.12];
        o.box(
          [p - 0.06, p + 0.06],
          [q - 0.06, q + 0.06],
          [0.62, 0.76],
          tone(k + Math.floor(dice * 5)),
        );
      }
    }
  },
  guitars({ o, l, d, dice, tone }) {
    o.box([-l, l], [d - 0.08, d], [0, 1.9], WOOD);
    for (let k = 0; k < 4; k++) {
      const a = -l + 0.28 + k * ((2 * l - 0.56) / 3);
      const c = tone(k + Math.floor(dice * 9));
      o.round(a, -0.04, 0.19, [0.7, 1.1], c);
      o.box([a - 0.04, a + 0.04], [-0.1, 0.02], [1.1, 1.8], DARK);
      o.box([a - 0.07, a + 0.07], [-0.12, 0.04], [1.8, 1.9], c);
    }
  },
  mower({ o, dice, tone }) {
    const c = dice < 0.5 ? tone(Math.floor(dice * 40)) : ([198, 44, 36] as Colour);
    for (const a of [-0.45, 0.42])
      for (const b of [-0.36, 0.36])
        o.box([a - 0.17, a + 0.17], [b - 0.09, b + 0.09], [0, 0.36], BLACK);
    o.box([-0.68, 0.1], [-0.28, 0.28], [0.25, 0.55], c);
    o.box([0.1, 0.7], [-0.24, 0.24], [0.3, 0.72], c);
    o.box([-0.42, -0.06], [-0.2, 0.2], [0.55, 0.68], BLACK);
    o.box([-0.5, -0.42], [-0.2, 0.2], [0.6, 0.95], BLACK);
    o.round(0.1, 0, 0.13, [0.86, 0.9], IRON);
    for (const b of [-0.16, 0.16])
      o.box([0.68, 0.72], [b - 0.05, b + 0.05], [0.5, 0.6], GOLD, PATTERN.light);
  },
  barbecue({ o, l }) {
    o.box([-0.45, 0.45], [-0.28, 0.32], [0, 0.85], IRON);
    o.box([-0.42, 0.42], [-0.26, 0.24], [0.85, 0.9], BLACK);
    for (let k = 0; k < 5; k++)
      o.box([-0.38 + k * 0.17, -0.31 + k * 0.17], [-0.24, 0.22], [0.9, 0.92], STEEL);
    // The lid stands open at the back.
    o.box([-0.45, 0.45], [0.24, 0.4], [0.85, 1.2], [150, 40, 36]);
    for (const side of [-1, 1])
      o.box([side < 0 ? -l : 0.45, side < 0 ? -0.45 : l], [-0.22, 0.26], [0.78, 0.84], STEEL);
    o.round(-0.18, -0.05, 0.08, [0.92, 0.96], [150, 84, 50]);
    o.round(0.12, 0.04, 0.08, [0.92, 0.96], [150, 84, 50]);
  },
  bear({ o }) {
    const c: Colour = [164, 106, 62];
    o.round(0, 0.1, 0.72, [0, 1.2], c);
    o.round(0, -0.12, 0.44, [1.2, 1.9], by(c, 1.1));
    for (const a of [-0.34, 0.34]) o.round(a, 0.06, 0.16, [1.7, 2.06], by(c, 0.85));
    o.round(0, -0.42, 0.18, [1.3, 1.6], [226, 190, 146]);
    for (const a of [-0.62, 0.62]) o.round(a, -0.42, 0.24, [0, 0.5], by(c, 0.9));
    o.box([-0.26, 0.26], [-0.62, -0.5], [1.05, 1.25], [214, 50, 60]);
  },
  tent({ o, l, d }) {
    o.gable([-l + 0.1, l - 0.1], [-d + 0.1, d - 0.1], [0.05, 1.7], [98, 112, 66]);
    for (let k = 0; k < 9; k++) {
      const [a, b] = [-l + 0.5 + (k % 5) * 0.62, ((k * 37) % 17) * 0.11 - 0.9];
      o.box(
        [a - 0.2, a + 0.2],
        [b - 0.14, b + 0.14],
        [1.62 - Math.abs(b), 1.72 - Math.abs(b)],
        k % 2 ? [70, 82, 50] : [140, 128, 84],
      );
    }
  },
  train({ o, l, d, clock }) {
    table(o, l, d, 0.7, [96, 156, 84]);
    // The rails, and a train that goes round.
    const [r, q] = [l - 0.25, d - 0.22];
    for (const b of [-q, q]) o.box([-r, r], [b - 0.05, b + 0.05], [0.7, 0.73], DARK);
    for (const a of [-r, r]) o.box([a - 0.05, a + 0.05], [-q, q], [0.7, 0.73], DARK);
    const around = 4 * (r + q);
    for (let k = 0; k < 3; k++) {
      let t = (clock * 0.7 + around - k * 0.26) % around;
      let [a, b] = [-r, -q];
      if (t < 2 * r) a = -r + t;
      else if (t < 2 * r + 2 * q) [a, b] = [r, -q + t - 2 * r];
      else {
        t -= 2 * r + 2 * q;
        if (t < 2 * r) [a, b] = [r - t, q];
        else [a, b] = [-r, q - (t - 2 * r)];
      }
      o.box(
        [a - 0.1, a + 0.1],
        [b - 0.1, b + 0.1],
        [0.73, 0.9],
        k === 0 ? [214, 48, 44] : [60, 110, 190],
      );
    }
    o.box([-0.3, 0.1], [-0.2, 0.2], [0.7, 0.95], [226, 190, 120]);
  },
  kayak({ o, d }) {
    o.box([-0.34, 0.34], [-d + 0.9, d - 0.9], [0.2, 0.62], [240, 120, 44]);
    for (const s of [-1, 1]) {
      o.box(
        [-0.24, 0.24],
        [s * (d - 0.68) - 0.24, s * (d - 0.68) + 0.24],
        [0.24, 0.6],
        [240, 120, 44],
      );
      o.box(
        [-0.12, 0.12],
        [s * (d - 0.25) - 0.22, s * (d - 0.25) + 0.22],
        [0.3, 0.58],
        [226, 100, 36],
      );
    }
    o.round(0, 0, 0.26, [0.62, 0.64], BLACK);
    o.beam([-0.44, -1, 0.7], [0.44, 1.1, 0.7], 0.06, WHITE);
  },
  piano({ o }) {
    o.box([-0.75, 0.75], [-0.25, 0.7], [0.6, 0.95], BLACK);
    o.box([-0.75, 0.1], [0.7, 0.95], [0.6, 0.95], BLACK);
    o.box([-0.7, 0.7], [-0.5, -0.25], [0.6, 0.72], [244, 240, 232]);
    for (let k = 0; k < 9; k++)
      o.box([-0.62 + k * 0.145, -0.56 + k * 0.145], [-0.42, -0.25], [0.72, 0.75], BLACK);
    o.box([-0.35, 0.35], [-0.98, -0.7], [0, 0.5], DARK);
    for (const a of [-0.6, 0.6]) o.box([a - 0.05, a + 0.05], [0, 0.1], [0, 0.6], BLACK);
  },
  bedroom({ o, l, d, dice, tone }) {
    room({ o, l, d, dice, tone });
    const c = by(tone(Math.floor(dice * 97)), 1);
    o.box([-0.9, 0.9], [-0.7, 1.7], [0, 0.4], WOOD);
    o.box([-0.86, 0.86], [-0.66, 0.9], [0.4, 0.58], c);
    for (const a of [-0.45, 0.45]) o.box([a - 0.34, a + 0.34], [1.05, 1.5], [0.4, 0.62], WHITE);
    for (const a of [-1.3, 1.3]) {
      o.box([a - 0.24, a + 0.24], [1.2, 1.66], [0, 0.5], WOOD);
      o.box([a - 0.1, a + 0.1], [1.35, 1.55], [0.5, 0.84], [255, 226, 160], PATTERN.light);
    }
    o.box([-1.5, 1.5], [-1.5, -0.9], [0, 0.03], by(tone(Math.floor(dice * 53) + 1), 0.9));
  },
  kitchen({ o, l, d, dice, tone }) {
    room({ o, l, d, dice, tone });
    const c = by(tone(Math.floor(dice * 97)), 1);
    o.box([-l + 0.2, l - 0.2], [d - 0.75, d - 0.15], [0, 0.9], c);
    o.box([-l + 0.2, l - 0.2], [d - 0.77, d - 0.15], [0.9, 0.94], [232, 228, 222]);
    for (const a of [-1.1, -0.75]) o.round(a, d - 0.45, 0.13, [0.94, 0.96], BLACK);
    o.box([0.4, 0.95], [d - 0.65, d - 0.3], [0.94, 0.95], STEEL);
    o.box([-0.7, 0.7], [-0.75, 0.05], [0.68, 0.74], WOOD);
    for (const a of [-0.4, 0.4]) chair(o, a, -1.02, -1, c);
  },
  living({ o, l, d, dice, tone }) {
    room({ o, l, d, dice, tone });
    const c = by(tone(Math.floor(dice * 97)), 0.95);
    o.box([-1.3, 1.3], [-0.9, 0.5], [0, 0.03], by(tone(Math.floor(dice * 53) + 2), 0.8));
    o.box([-1.1, 1.1], [0.55, 1.4], [0, 0.42], c);
    o.box([-1.1, 1.1], [1.2, 1.5], [0.42, 0.82], by(c, 0.8));
    o.box([-0.5, 0.5], [-0.35, 0.15], [0.32, 0.38], WOOD);
    o.box([-0.08, 0.08], [-0.12, 0.04], [0.38, 0.56], GREEN);
    o.box([-0.8, 0.8], [-1.45, -1.3], [0.4, 0.98], BLACK);
  },
  lamps({ o, dice }) {
    for (let k = 0; k < 6; k++) {
      const [a, b] = [-0.65 + (k % 3) * 0.65, k < 3 ? -0.45 : 0.45];
      const z = 0.9 + 0.8 * roll(dice, k);
      o.box([a - 0.03, a + 0.03], [b - 0.03, b + 0.03], [0, z], BLACK);
      const c: Colour = roll(dice, k + 6) < 0.3 ? [255, 170, 190] : [255, 226, 150];
      o.box([a - 0.2, a + 0.2], [b - 0.2, b + 0.2], [z, z + 0.26], c, PATTERN.light);
    }
  },
  rugs({ o, dice, tone }) {
    for (let k = 0; k < 5; k++) {
      const t = 0.03 * k;
      o.box(
        [-0.95 + t, 0.95 - t],
        [-0.68 + t, 0.68 - t],
        [k * 0.12, k * 0.12 + 0.11],
        by(tone(Math.floor(roll(dice, k) * 97)), 0.9),
      );
    }
    o.box([-0.5, 0.5], [-0.32, 0.32], [0.59, 0.61], by(tone(Math.floor(dice * 97) + 1), 1.1));
  },
  bikes({ o, l, dice }) {
    for (let a = -l + 0.3; a < l; a += 0.6) {
      const c: Colour = [
        80 + 170 * roll(dice, a),
        80 + 130 * roll(dice, a + 3),
        90 + 150 * roll(dice, a + 6),
      ];
      for (const b of [-0.45, 0.45])
        o.box([a - 0.03, a + 0.03], [b - 0.3, b + 0.3], [0, 0.62], BLACK);
      o.beam([a, -0.4, 0.7], [a, 0.4, 0.8], 0.08, c);
      o.box([a - 0.24, a + 0.24], [-0.45, -0.39], [0.95, 1], STEEL);
      o.box([a - 0.06, a + 0.06], [0.22, 0.48], [0.86, 0.94], BLACK);
    }
  },
  jukebox({ o, clock }) {
    o.box([-0.42, 0.42], [-0.3, 0.42], [0, 1.5], [110, 50, 40]);
    const t = (clock * 0.6) % 1;
    o.box([-0.46, -0.36], [-0.36, 0.3], [0.2, 1.56], [255, 90 + 120 * t, 170], PATTERN.light);
    o.box([0.36, 0.46], [-0.36, 0.3], [0.2, 1.56], [90, 220, 255 - 120 * t], PATTERN.light);
    o.box([-0.3, 0.3], [-0.24, 0.2], [1.5, 1.53], [255, 220, 130], PATTERN.light);
  },
  trainer({ o }) {
    o.box([-0.95, 0.95], [-0.4, 0.4], [0, 0.26], WHITE);
    o.box([-0.92, 0.3], [-0.36, 0.36], [0.26, 0.8], [230, 72, 52]);
    o.box([-0.92, -0.2], [-0.32, 0.32], [0.8, 1.3], [230, 72, 52]);
    o.box([0.3, 0.92], [-0.34, 0.34], [0.26, 0.55], WHITE);
    for (let k = 0; k < 4; k++)
      o.box([-0.12 + k * 0.13, -0.05 + k * 0.13], [-0.2, 0.2], [0.82, 0.87], WHITE);
    o.box([-0.75, -0.35], [-0.18, 0.18], [1.3, 1.31], BLACK);
  },
  tuba({ o }) {
    o.round(0, 0, 0.42, [0.9, 1.3], GOLD);
    o.round(0, 0, 0.28, [1.3, 1.31], [90, 66, 30]);
    o.round(0, 0.1, 0.24, [0, 0.9], by(GOLD, 0.85));
    o.beam([0.2, -0.2, 0.4], [0.4, -0.42, 1.1], 0.08, GOLD);
  },
  owl({ o }) {
    o.round(0, 0, 0.3, [0, 0.5], DARK);
    o.round(0, 0, 0.27, [0.5, 1.1], [150, 112, 74]);
    o.round(0, -0.04, 0.22, [1.1, 1.42], [178, 140, 98]);
    for (const a of [-0.1, 0.1])
      o.box([a - 0.05, a + 0.05], [-0.24, -0.1], [1.36, 1.46], [255, 214, 70], PATTERN.light);
  },
  gnomes({ o, dice }) {
    for (let k = 0; k < 5; k++) {
      const [a, b] = [-0.55 + k * 0.27, k % 2 ? 0.2 : -0.2];
      o.round(a, b, 0.12, [0, 0.36], roll(dice, k) < 0.5 ? [60, 100, 170] : [70, 140, 80]);
      o.round(a, b, 0.09, [0.36, 0.48], SKIN);
      o.round(a, b, 0.07, [0.48, 0.68], [214, 50, 44]);
    }
  },
} satisfies Partial<Record<ThingName, Drawing>>;

/** Three thin walls and a floor: a room to look at in the furniture shop. */
function room({ o, l, d, dice, tone }: Omit<Ask, "clock">) {
  const c = by(tone(Math.floor(dice * 31) + 3), 0.95);
  o.box(
    [-l, l],
    [-d, d],
    [0, 0.015],
    dice > 0.5 ? [184, 142, 98] : [206, 200, 196],
    dice > 0.5 ? PATTERN.planks : PATTERN.plain,
  );
  o.box([-l, l], [d - 0.1, d], [0, 1.5], c);
  for (const a of [-l, l - 0.1]) o.box([a, a + 0.1], [-d + 0.8, d], [0, 1.5], c);
}
