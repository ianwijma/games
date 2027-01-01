/** What the police, the army, the ambulance, the fire engine and the cars of the city look like. */
import { beacon, isBlack, letters } from "../livery";
import { type Colour, PATTERN } from "../solids";
import { AMBER, CHROME, type Draw, dark, FRAME, GLASS, pale, TYRE } from "./dress";
import { box, cab, frame, lamps, saloon, tyres } from "./parts";

export const SERVICES: Record<string, Draw> = {
  patrol: (s, v, d, c) => {
    saloon(s, v, d, [36, 36, 48], { cabin: [0.85, -1.5], slope: [0.8, 0.6], roof: c });
    if (d.plain) return;
    s.box([-0.75, 0.75], [-v.wide / 2 - 0.01, v.wide / 2 + 0.01], [0.3, 0.8], c);
    beacon(s, d, -0.35, 0.62, v.high);
  },
  // Black from nose to tail, and a short bar of lights right behind the front window.
  "patrol-fbi": (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [1.05, -2.2], slope: [0.7, 0.3], roof: c, belt: 0.95 });
    if (d.plain) return;
    letters(s, -0.95, v.high, 0.72);
    beacon(s, d, 0.42, 0.5, v.high);
  },
  "patrol-van": (s, v, d, c) => {
    box(s, v, d, c);
    s.box([-3.2, 1.35], [-1.12, 1.12], [0.7, v.high], c);
    if (!d.plain && isBlack(c)) letters(s, -0.9, v.high, 1.35);
    else if (!d.plain) s.box([-1.4, -0.4], [-0.45, 0.45], [v.high, v.high + 0.1], dark(c, 0.6));
    beacon(s, d, 2, 0.8, 2.5);
  },
  "patrol-riot": (s, v, d, c) => {
    box(s, v, d, c);
    s.box([-4, 2.1], [-1.22, 1.22], [0.7, v.high], c);
    if (!d.plain) letters(s, -2.1, v.high, 1.35);
    s.round(0.9, 0, 0.45, [v.high, v.high + 0.4], FRAME);
    s.beam([0.9, 0, v.high + 0.3], [2.9, 0, v.high + 0.5], 0.2, CHROME);
    s.box([4, 4.35], [-1.3, 1.3], [0.2, 1.2], FRAME, PATTERN.stripes);
    beacon(s, d, 2.8, 0.8, 2.5);
  },
  // Eight wheels, a pointed nose, hatches on the roof and a small gun that nobody uses.
  "army-carrier": (s, v, d, c) => {
    const [l, w] = [v.long / 2, v.wide / 2];
    tyres(s, v, d, [l * 0.72, l * 0.26, -l * 0.2, -l * 0.66], 0.55, 0.4);
    s.box([-l, l - 0.9], [-w + 0.12, w - 0.12], [0.6, v.high - 0.5], c);
    s.box([l - 1, l], [-w + 0.55, w - 0.55], [0.7, 1.6], dark(c, 0.85));
    s.box([-l + 0.25, l - 1.6], [-w + 0.4, w - 0.4], [v.high - 0.5, v.high - 0.15], pale(c, 0.08));
    if (d.plain) return;
    // Two small windows for who drives.
    for (const b of [-0.55, 0.55]) {
      s.box([l - 1.7, l - 1.25], [b - 0.32, b + 0.32], [v.high - 0.5, v.high - 0.36], GLASS);
    }
    for (const b of [-0.62, 0.62]) {
      s.box([-l + 0.6, -l + 2], [b - 0.5, b + 0.5], [v.high - 0.15, v.high - 0.08], dark(c, 0.78));
      s.box([-l + 1.25, -l + 1.36], [b - 0.16, b + 0.16], [v.high - 0.08, v.high - 0.02], FRAME);
    }
    s.round(0.35, 0, 0.62, [v.high - 0.15, v.high + 0.05], dark(c, 0.82));
    s.beam([0.4, 0, v.high + 0.12], [2.3, 0, v.high + 0.16], 0.13, FRAME);
    // Patches of another green, and a white star so nobody shoots at it from the air.
    s.box([-1.2, -0.3], [0.5, w - 0.42], [v.high - 0.15, v.high - 0.13], [70, 80, 46]);
    s.box([0.9, 1.7], [-w + 0.42, -0.45], [v.high - 0.15, v.high - 0.13], [122, 120, 76]);
    s.box([-l + 0.3, -l + 0.5], [-0.9, 0.9], [v.high - 0.15, v.high - 0.1], [226, 224, 208]);
    lamps(s, v, d, 0.85);
  },
  // A track on each side, a low hull, and a turret with a long barrel that turns on its own.
  "army-tank": (s, v, d, c) => {
    const [l, w] = [v.long / 2, v.wide / 2];
    const turn = d.arm ?? 0;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    /** A spot that turns with the turret. */
    const p = (a: number, b: number, z: number) =>
      [a * cos - b * sin, a * sin + b * cos, z] as const;
    for (const side of [-1, 1]) {
      const [b0, b1] = side < 0 ? [-w, -w + 0.7] : [w - 0.7, w];
      s.box([-l, l - 0.2], [b0, b1], [0, 1], [52, 48, 54], PATTERN.ribs);
      // A narrow plate over it, so you see the track on the outside.
      const [c0, c1] = side < 0 ? [b0 + 0.36, b1] : [b0, b1 - 0.36];
      s.box([-l + 0.35, l - 0.75], [c0, c1], [0.98, 1.14], dark(c, 0.84));
    }
    s.box([-l + 0.1, l - 1], [-w + 0.66, w - 0.66], [0.4, 1.3], c);
    // The nose goes down in two steps.
    s.box([l - 1.05, l - 0.45], [-w + 0.66, w - 0.66], [0.4, 1.12], dark(c, 0.94));
    s.box([l - 0.5, l], [-w + 0.66, w - 0.66], [0.5, 0.86], dark(c, 0.8));
    if (!d.plain) {
      // The engine behind, and patches of another green.
      s.box([-l + 0.3, -l + 1.55], [-0.72, 0.72], [1.3, 1.38], dark(c, 0.55), PATTERN.ribs);
      s.box([1.3, 2.3], [-0.85, -0.2], [1.3, 1.32], [70, 80, 46]);
      s.box([-1.9, -1.5], [0.3, 0.9], [1.3, 1.32], [122, 120, 76]);
      lamps(s, v, d, 0.7);
      // What the turret stands on.
      s.round(0, 0, 1.22, [1.3, 1.36], dark(c, 0.42));
    }
    s.beam(p(-1.5, 0, 1.7), p(0.95, 0, 1.7), 2.05, pale(c, 0.1), PATTERN.plain, 0.8);
    s.beam(p(0.9, 0, 1.66), p(1.55, 0, 1.66), 1.25, dark(c, 0.92), PATTERN.plain, 0.7);
    s.beam(p(1.5, 0, 1.78), p(4.6, 0, 1.82), 0.26, dark(c, 0.68));
    s.beam(p(4.5, 0, 1.82), p(5, 0, 1.82), 0.42, FRAME);
    if (d.plain) return;
    // Two hatches, boxes at the back of it, and a white star.
    for (const [a, b, r] of [
      [-0.45, 0.5, 0.36],
      [0.15, -0.5, 0.28],
    ] as const) {
      const [x, y] = p(a, b, 0);
      s.round(x, y, r, [2.1, 2.22], dark(c, 0.76));
      s.round(x, y, r * 0.45, [2.22, 2.26], FRAME);
    }
    s.beam(p(-2, 0, 1.75), p(-1.5, 0, 1.75), 1.7, dark(c, 0.74), PATTERN.ribs, 0.5);
    const star: Colour = [226, 224, 208];
    s.beam(p(-1.25, -0.42, 2.12), p(-0.65, -0.42, 2.12), 0.16, star, PATTERN.plain, 0.04);
    s.beam(p(-0.95, -0.72, 2.12), p(-0.95, -0.12, 2.12), 0.16, star, PATTERN.plain, 0.04);
  },
  ambulance: (s, v, d, c) => {
    box(s, v, d, c);
    s.box([-3.3, 1.4], [-1.18, 1.18], [0.6, v.high], c);
    if (!d.plain) {
      s.box([-3.31, 1.41], [-1.19, 1.19], [1.1, 1.45], [230, 112, 48]);
      s.box([-1.7, -0.3], [-0.2, 0.2], [v.high, v.high + 0.03], [206, 44, 48]);
      s.box([-1.2, -0.8], [-0.7, 0.7], [v.high, v.high + 0.03], [206, 44, 48]);
    }
    beacon(s, d, 1.1, 0.9, v.high);
    beacon(s, d, -3, 0.9, v.high, [70, 110, 255], [255, 50, 60]);
  },
  "fire-engine": (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.6, -l * 0.5], 0.5, 0.32);
    s.box([-l, l], [-1.2, 1.2], [0.45, 2.7], c);
    s.box([l - 0.6, l + 0.03], [-1.08, 1.08], [1.5, 2.4], GLASS);
    s.box([-l + 0.02, l - 2.6], [-1.22, 1.22], [1.1, 1.5], CHROME);
    for (const b of [-0.42, 0.42])
      s.box([-l - 0.4, l - 1.4], [b - 0.07, b + 0.07], [2.95, 3.12], CHROME);
    if (!d.plain)
      for (let a = -l; a < l - 1.6; a += 0.7)
        s.box([a, a + 0.1], [-0.42, 0.42], [2.97, 3.08], CHROME);
    beacon(s, d, l - 0.9, 0.95, 2.7);
    lamps(s, v, d, 0.7);
  },
  gulper: (s, v, d, c) => {
    const l = v.long / 2;
    frame(s, v, d, l - 1, [l * 0.68, -l * 0.35, -l * 0.6]);
    cab(s, v, d, c, l - 1.8, 2.7);
    s.box([-l + 1.5, l - 1.9], [-1.22, 1.22], [0.95, v.high], c, PATTERN.ribs);
    s.box([-l, -l + 1.5], [-1.2, 1.2], [0.8, 2.6], dark(c), 0, v.high);
    s.box([-l - 0.02, -l + 0.5], [-0.95, 0.95], [1, 1.9], TYRE);
    if (!d.plain)
      for (let a = -l + 1.9; a < l - 2.2; a += 0.9)
        s.box([a, a + 0.14], [-1.2, 1.2], [v.high, v.high + 0.08], dark(c, 0.85));
    beacon(s, d, l - 0.9, 0.7, 2.75, AMBER, AMBER);
  },
  whiskers: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.5, -l * 0.6], 0.34);
    s.box([-l, 0.3], [-0.78, 0.78], [0.4, 1.7], c);
    s.box([0.2, l - 0.4], [-0.74, 0.74], [0.5, v.high], GLASS);
    s.box([0.35, l - 0.7], [-0.66, 0.66], [v.high, v.high + 0.08], c);
    const turn = (d.clock ?? 0) * 7;
    for (const b of [-0.85, 0.85]) {
      s.round(l + 0.05, b, 0.42, [0.05, 0.3], [84, 84, 96]);
      s.beam(
        [l + 0.05 - Math.cos(turn) * 0.5, b - Math.sin(turn) * 0.5, 0.25],
        [l + 0.05 + Math.cos(turn) * 0.5, b + Math.sin(turn) * 0.5, 0.25],
        0.12,
        AMBER,
      );
    }
    beacon(s, d, 0.6, 0.3, v.high + 0.05, AMBER, AMBER);
  },
  roadcrew: (s, v, d, c) => {
    const l = v.long / 2;
    box(s, v, d, c);
    s.box([-l, l - 2], [-1.1, 1.1], [0.9, 1.2], FRAME);
    for (let k = 0; k < 5; k++)
      s.box(
        [-2.2 + k * 0.55, -1.85 + k * 0.55],
        [-0.8, -0.45],
        [1.2, 1.8],
        [240, 116, 44],
        PATTERN.stripes,
      );
    s.box([-l, -l + 0.2], [-1.05, 1.05], [1.2, 2.8], TYRE);
    const on = d.clock !== undefined && d.clock % 1.2 < 0.8;
    for (let k = -3; k <= 3; k++)
      s.box(
        [-l - 0.06, -l + 0.24],
        [k * 0.27 - 0.08, k * 0.27 + 0.08],
        [2 - Math.abs(k) * 0.12, 2.2 - Math.abs(k) * 0.12],
        AMBER,
        on ? PATTERN.light : 0,
      );
    beacon(s, d, l - 1, 0.8, 2.6, AMBER, AMBER);
  },
  vaultline: (s, v, d, c) => {
    box(s, v, d, c);
    s.box([-3.1, 1.3], [-1.08, 1.08], [0.6, v.high], c);
    if (!d.plain) {
      s.box([-2.7, 0.9], [-0.9, 0.9], [v.high, v.high + 0.06], dark(c, 0.85));
      for (const a of [-2.5, -0.9, 0.7])
        for (const b of [-0.75, 0.75])
          s.box([a - 0.07, a + 0.07], [b - 0.07, b + 0.07], [v.high + 0.06, v.high + 0.14], FRAME);
      s.box([-1.5, -0.3], [-0.22, 0.22], [v.high + 0.06, v.high + 0.09], [92, 156, 96]);
    }
  },
};
