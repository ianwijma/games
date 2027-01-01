/** What pickups, vans and lorries look like. */
import { beacon } from "../livery";
import { PATTERN } from "../solids";
import { AMBER, CHROME, type Draw, dark, FRAME, GLASS, pale, TYRE, WHITE, WOOD } from "./dress";
import { box, cab, frame, lamps, pickup, saloon, supplies, tyres } from "./parts";

export const TRUCKS: Record<string, Draw> = {
  // `play/height.ts` knows how the ramp runs.
  ramptruck: (s, v, d, c) => {
    s.box([-8.25, 5.25], [-1.6, 1.6], [0.05, 0.3], [104, 104, 120], PATTERN.ribs, 2.9);
    // Arrows that say: this way up.
    for (const a of [-6, -2.6, 0.8]) {
      const z = 0.36 + ((a + 8.25) / 13.5) * 2.9;
      for (const b of [-1, 1])
        s.beam([a, b, z], [a + 1.1, 0, z + 0.24], 0.3, [236, 190, 60], PATTERN.plain, 0.05);
    }
    for (const b of [-1.66, 1.66])
      s.box([-8.25, 5.25], [b - 0.1, b + 0.1], [0.1, 0.5], [236, 190, 60], PATTERN.plain, 3.1);
    s.box([-3, 5.6], [-0.45, 0.45], [0.5, 0.85], FRAME);
    if (!d.plain) {
      for (const a of [0.4, 4]) s.box([a - 0.2, a + 0.2], [-1.3, 1.3], [0.5, 1.4], TYRE);
      tyres(s, v, d, [6.6, -0.6, 1], 0.48, 0.34);
    }
    cab(s, v, d, c, 5.7, 2.6);
  },
  tinker: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.95, 0.1], slope: [0.6, 0], belt: 0.95 });
    s.box([-v.long / 2, 0.3], [-0.86, 0.86], [0.3, v.high], c);
    if (d.plain) return;
    if (d.dice < 0.6) {
      for (const b of [-0.3, 0.1])
        s.box([-2.1, 0.3], [b - 0.04, b + 0.04], [v.high + 0.05, v.high + 0.13], CHROME);
      for (let k = 0; k < 6; k++)
        s.box([-2 + k * 0.4, -1.93 + k * 0.4], [-0.3, 0.1], [v.high + 0.05, v.high + 0.11], CHROME);
    }
  },
  packhorse: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.62, -l * 0.62], 0.36);
    s.box([-l, l - 1.3], [-0.98, 0.98], [0.3, v.high], c);
    s.box([l - 1.5, l], [-0.96, 0.96], [0.3, 1.25], c);
    s.box([l - 1.45, l - 0.5], [-0.88, 0.88], [1.25, 2.1], GLASS);
    s.box([l - 1.5, l - 1.0], [-0.84, 0.84], [2.1, v.high - 0.1], c);
    if (!d.plain)
      for (let a = -l + 0.4; a < l - 1.6; a += 0.7)
        s.box([a, a + 0.1], [-0.8, 0.8], [v.high, v.high + 0.04], dark(c, 0.86));
    lamps(s, v, d, 0.6);
  },
  breadbox: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.66, -l * 0.6], 0.4);
    s.box([-l, l - 0.8], [-1.12, 1.12], [0.4, v.high], c);
    s.box([l - 0.85, l], [-1.05, 1.05], [0.4, 1.4], c);
    s.box([l - 0.85, l - 0.35], [-1, 1], [1.4, 2.5], GLASS);
    if (!d.plain) {
      s.box([-0.6, 0.6], [-0.5, 0.5], [v.high, v.high + 0.08], pale(c, 0.6));
      s.box([-l + 0.1, l - 1], [-0.95, -0.75], [v.high, v.high + 0.02], [240, 196, 80]);
    }
    lamps(s, v, d, 0.7);
  },
  mulligan: (s, v, d, c) => {
    pickup(s, v, d, c);
    if (d.plain) return;
    if (d.load) supplies(s, d.load, 1, [-2.1, 0, 0.75], [0.95, 0]);
    else if (d.dice < 0.25)
      for (let k = 0; k < 3; k++)
        s.box([-2.2 + k * 0.6, -1.75 + k * 0.6], [-0.5, 0.1], [0.75, 1.2], WOOD);
    else if (d.dice < 0.45) s.heap(-1.5, 0, 0.75, 0.6, [150, 128, 94]);
    else if (d.dice < 0.6) s.box([-2.3, -0.8], [-0.7, 0.7], [0.75, 1.05], [70, 90, 110]);
  },
  mudlark: (s, v, d, c) => {
    pickup(s, v, d, c);
    if (d.plain) return;
    s.box([0.05, 0.75], [0.86, 0.96], [0.4, 1.0], [178, 170, 150]);
    if (d.load) supplies(s, d.load, 1, [-2, 0, 0.75], [0.95, 0]);
    else if (d.dice < 0.6)
      for (const b of [-0.4, 0.4])
        s.box([-2.2, -1], [b - 0.34, b + 0.34], [0.75, 1.35], [214, 182, 96]);
    else {
      s.box([-1.7, -1.1], [-0.16, 0.16], [0.75, 1.15], [120, 84, 54]);
      s.box([-1.15, -0.85], [-0.12, 0.12], [1.05, 1.35], [120, 84, 54]);
    }
  },
  hookjaw: (s, v, d, c) => {
    const l = v.long / 2;
    box(s, v, d, c);
    s.box([-l, l - 2], [-1.05, 1.05], [0.85, 1.15], dark(c));
    for (const b of [-0.5, 0.5]) s.beam([l - 2.2, b, 1.3], [-l - 0.5, b * 0.2, 2.4], 0.18, FRAME);
    beacon(s, d, l - 1.2, 0.7, 2.6, AMBER, AMBER);
  },
  cratewell: (s, v, d, c) => {
    const l = v.long / 2;
    box(s, v, d, c);
    s.box([-l, l - 2.1], [-1.14, 1.14], [0.9, v.high], WHITE);
    if (!d.plain) s.box([-l + 0.4, l - 2.5], [-0.35, 0.35], [v.high, v.high + 0.02], c);
  },
  flatbed: (s, v, d, c) => {
    const l = v.long / 2;
    box(s, v, d, c);
    s.box([-l, l - 2.1], [-1.14, 1.14], [0.9, 1.1], WOOD, PATTERN.planks);
    if (d.plain) return;
    if (d.load) supplies(s, d.load, 2, [-l + 0.7, -0.56, 1.1], [1.25, 1.12]);
    else if (d.dice < 0.4)
      for (let k = 0; k < 5; k++)
        s.box([-l + 0.2, l - 2.3], [-0.9 + k * 0.4, -0.6 + k * 0.4], [1.1, 1.4], [128, 134, 150]);
    else if (d.dice < 0.75)
      for (const a of [-2.8, -1.3, 0.2])
        s.box([a, a + 1.1], [-0.7, 0.7], [1.1, 1.9], a < -2 ? [168, 92, 62] : WOOD);
  },
  goliard: (s, v, d, c) => {
    const l = v.long / 2;
    frame(s, v, d, l - 1, [l * 0.62, -l * 0.5, -l * 0.86]);
    cab(s, v, d, c, l - 2.5, v.high - 0.5);
    if (d.plain) return;
    s.box([l - 2.5, l - 1.5], [-0.95, 0.95], [v.high - 0.5, v.high], c, 0, v.high - 0.45);
    for (const b of [-0.95, 0.95]) s.round(l - 2.75, b, 0.12, [1, v.high + 0.1], CHROME);
    s.round(-2.1, 0, 0.5, [0.85, 1], TYRE);
  },
  drippys: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.6, -l * 0.6]);
    s.box([-l, l - 1.1], [-0.94, 0.94], [0.3, 2.1], [240, 226, 200]);
    s.box([-l + 0.02, l - 1.12], [-0.96, 0.96], [0.9, 1.2], c);
    s.box([l - 1.2, l], [-0.9, 0.9], [0.3, 1.1], c);
    s.box([l - 1.15, l - 0.4], [-0.84, 0.84], [1.1, 1.9], GLASS);
    s.box([l - 1.7, l - 1.1], [-0.94, 0.94], [2.1, 2.2], c, PATTERN.stripes);
    s.round(-0.8, 0, 0.36, [2.1, 2.5], [204, 156, 92]);
    s.round(-0.8, 0, 0.5, [2.5, 2.85], [250, 240, 226]);
    s.round(-0.8, 0, 0.3, [2.85, 3.15], c);
    s.round(-0.8, 0, 0.12, [3.15, 3.3], [206, 40, 60]);
    lamps(s, v, d, 0.6);
  },
};
