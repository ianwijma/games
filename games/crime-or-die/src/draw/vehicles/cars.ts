/** What cars look like, from a city car to a supercar. */
import type { Vehicle } from "../../drive/vehicles";
import { type Colour, PATTERN, type Solids } from "../solids";
import {
  AMBER,
  CHROME,
  type Draw,
  type Dress,
  dark,
  FRAME,
  GLASS,
  pale,
  SCREEN,
  SKIN,
  TYRE,
  WHITE,
  WOOD,
} from "./dress";
import { lamps, saloon, tyres } from "./parts";

/**
 * A supercar: a flat wedge that is narrow at the nose and wide over the rear wheels, with the cabin far
 * forward and the engine behind it. `nose` is how much narrower the front is.
 */
function wedge(
  s: Solids,
  v: Vehicle,
  d: Dress,
  c: Colour,
  o: { cabin: [number, number]; nose: number; roof?: "none" | undefined },
) {
  const [l, w] = [v.long / 2, v.wide / 2];
  const paint = (d.damage ?? 0) >= 100 ? ([40, 34, 36] as Colour) : c;
  const [front, back] = o.cabin;
  const n = w - o.nose;
  tyres(s, v, d, [l * 0.58, -l * 0.58], 0.35, 0.32);
  // The nose slopes down, and gets narrower in steps.
  s.box([-l, back + 0.5], [-w + 0.02, w - 0.02], [0.2, 0.82], paint);
  s.box([back + 0.5, front + 0.3], [-w + 0.1, w - 0.1], [0.2, 0.76], paint);
  s.beam([front + 0.3, 0, 0.72], [l - 0.35, 0, 0.48], (w - 0.08) * 2, paint, PATTERN.plain, 0.5);
  s.box([l - 0.36, l], [-n, n], [0.16, 0.46], paint);
  // The windscreen runs far onto the nose.
  s.box([back, front], [-w + 0.3, w - 0.3], [0.76, v.high - 0.08], GLASS);
  if (o.roof === "none") {
    s.box(
      [back + 0.2, front - 0.6],
      [-w + 0.36, w - 0.36],
      [v.high - 0.1, v.high - 0.06],
      [70, 42, 36],
    );
    for (const b of [-0.34, 0.34])
      s.box(
        [back + 0.25, back + 0.75],
        [b - 0.22, b + 0.22],
        [v.high - 0.1, v.high + 0.06],
        [196, 150, 104],
      );
    if (d.clock !== undefined)
      s.box([back + 0.6, back + 0.9], [-0.48, -0.2], [v.high - 0.05, v.high + 0.22], SKIN);
  } else s.box([back + 0.35, front - 0.75], [-w + 0.42, w - 0.42], [v.high - 0.1, v.high], paint);
  s.box(
    [front - 0.62, front - 0.04],
    [-w + 0.36, w - 0.36],
    [v.high - 0.08, v.high - 0.05],
    SCREEN,
  );
  lamps(s, v, d, 0.5);
}

export const CARS: Record<string, Draw> = {
  rossante: (s, v, d, c) => {
    wedge(s, v, d, c, { cabin: [0.95, -0.75], nose: 0.3 });
    if (d.plain) return;
    // The engine under glass, round tail lamps, and a small yellow shield on the nose.
    s.box([-1.75, -0.85], [-0.5, 0.5], [0.82, 0.92], GLASS);
    for (const a of [-1.55, -1.3, -1.05]) s.box([a, a + 0.08], [-0.42, 0.42], [0.92, 0.95], CHROME);
    s.box([-0.7, 0.2], [-1.0, -0.86], [0.76, 0.8], dark(c, 0.5));
    s.box([-0.7, 0.2], [0.86, 1.0], [0.76, 0.8], dark(c, 0.5));
    s.box([1.75, 1.92], [-0.08, 0.08], [0.6, 0.68], [250, 210, 60]);
    s.box([-2.3, -2.1], [-0.8, 0.8], [0.82, 0.92], dark(c, 0.75));
  },
  furioso: (s, v, d, c) => {
    wedge(s, v, d, c, { cabin: [1.15, -0.6], nose: 0.16 });
    if (d.plain) return;
    // Slats over the engine, scoops at the shoulders, and a wing that stands high.
    for (let k = 0; k < 5; k++)
      s.box(
        [-0.85 - k * 0.24, -0.72 - k * 0.24],
        [-0.62 + k * 0.05, 0.62 - k * 0.05],
        [0.82, 0.96 - k * 0.02],
        TYRE,
      );
    for (const b of [-0.88, 0.88]) s.box([-1.1, -0.45], [b - 0.13, b + 0.13], [0.82, 0.92], TYRE);
    for (const b of [-0.6, 0.6]) s.box([-2.2, -2], [b - 0.05, b + 0.05], [0.82, 1.2], TYRE);
    s.box([-2.4, -1.95], [-1.02, 1.02], [1.2, 1.26], TYRE);
    for (const b of [-0.42, 0.42])
      s.beam([1.3, b, 0.74], [2.2, b * 0.55, 0.56], 0.07, dark(c, 0.55));
  },
  fulmine: (s, v, d, c) => {
    wedge(s, v, d, c, { cabin: [1, -1.1], nose: 0.42 });
    if (d.plain) return;
    // Two broad stripes from nose to tail, and a fin down the middle of the back.
    for (const b of [-0.26, 0.26]) {
      s.box([-2.3, -1.15], [b - 0.12, b + 0.12], [0.82, 0.85], WHITE);
      s.box([-0.7, 0.2], [b - 0.12, b + 0.12], [v.high, v.high + 0.02], WHITE);
      s.beam([1.3, b, 0.74], [2.25, b * 0.8, 0.5], 0.24, WHITE, PATTERN.plain, 0.04);
    }
    s.box([-2.3, -1.1], [-0.05, 0.05], [0.85, 1.12], dark(c, 0.6));
    s.box([-2.35, -2.2], [-0.85, 0.85], [0.7, 0.84], [255, 70, 60], d.braking ? PATTERN.light : 0);
  },
  vantaggio: (s, v, d, c) => {
    wedge(s, v, d, c, { cabin: [0.95, -0.85], nose: 0.34, roof: "none" });
    if (d.plain) return;
    // Two humps behind the seats.
    for (const b of [-0.36, 0.36])
      s.box([-1.85, -0.85], [b - 0.2, b + 0.2], [0.82, 1.02], pale(c, 0.12));
    s.box([-2.25, -1.95], [-0.7, 0.7], [0.82, 0.88], dark(c, 0.6));
  },
  pipkin: (s, v, d, c) =>
    saloon(s, v, d, c, { cabin: [0.75, -1.65], slope: [0.6, 0.25], belt: 0.85 }),
  nubbin: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.8, -1], slope: [0.5, 0.5], belt: 0.8 });
    if (!d.plain) s.round(-0.15, 0, 0.4, [v.high, v.high + 0.05], GLASS);
  },
  tamsin: (s, v, d, c) => saloon(s, v, d, c, { cabin: [0.85, -1.95], slope: [0.8, 0.3] }),
  merrow: (s, v, d, c) => saloon(s, v, d, c, { cabin: [0.85, -1.4], slope: [0.8, 0.7] }),
  "merrow-long": (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.85, -2.2], slope: [0.8, 0.25] });
    if (d.plain) return;
    for (const b of [-0.6, 0.6])
      s.box([-1.9, 0], [b - 0.03, b + 0.03], [v.high, v.high + 0.1], CHROME);
    if (d.dice < 0.3) s.box([-1.5, -0.4], [-0.5, 0.4], [v.high + 0.05, v.high + 0.42], WOOD);
    else if (d.dice < 0.5)
      s.box([-2.1, 0.6], [-0.3, 0.3], [v.high + 0.08, v.high + 0.16], [240, 214, 120]);
  },
  oxbow: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.75, -2.15], slope: [0.6, 0.2], belt: 1.05 });
    if (d.plain) return;
    s.box([-v.long / 2 - 0.22, -v.long / 2], [-0.36, 0.36], [0.6, 1.3], TYRE);
    for (const b of [-0.66, 0.66])
      s.box([-1.8, -0.1], [b - 0.04, b + 0.04], [v.high, v.high + 0.08], FRAME);
  },
  cab: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.85, -1.5], slope: [0.8, 0.6] });
    if (d.plain) return;
    s.box([-1.9, 1.9], [-v.wide / 2 - 0.01, v.wide / 2 + 0.01], [0.5, 0.64], TYRE);
    s.box([-0.35, -0.1], [-0.4, 0.4], [v.high, v.high + 0.22], [255, 240, 190], PATTERN.light);
    for (let k = 0; k < 4; k++)
      s.box(
        [-0.95 + k * 0.24, -0.84 + k * 0.24],
        [k % 2 ? 0.1 : -0.3, k % 2 ? 0.3 : -0.1],
        [v.high, v.high + 0.02],
        TYRE,
      );
  },
  skarn: (s, v, d, c) =>
    saloon(s, v, d, c, { cabin: [0.35, -1.6], slope: [0.85, 0.75], belt: 0.75 }),
  zephrel: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.9, -1.05], slope: [1, 0.5], belt: 0.7 });
    if (d.plain) return;
    for (let k = 0; k < 4; k++)
      s.box([-1.85 + k * 0.2, -1.75 + k * 0.2], [-0.55, 0.55], [0.72, 0.78], TYRE);
    s.box([-2.25, -1.98], [-0.95, 0.95], [1.0, 1.06], dark(c, 0.5));
  },
  thrumm: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.25, -1.65], slope: [0.8, 0.7], belt: 0.85 });
    if (d.plain) return;
    for (const b of [-0.26, 0.26]) {
      s.box([0.35, 2.3], [b - 0.13, b + 0.13], [0.89, 0.91], WHITE);
      s.box([-1, -0.5], [b - 0.13, b + 0.13], [v.high, v.high + 0.02], WHITE);
      s.box([-2.35, -1.7], [b - 0.13, b + 0.13], [0.88, 0.9], WHITE);
    }
    s.box([1, 1.5], [-0.22, 0.22], [0.9, 1.05], TYRE);
  },
  aldermere: (s, v, d, c) =>
    saloon(s, v, d, c, {
      cabin: [0.95, -1.7],
      slope: [0.85, 0.7],
      roof: d.dice < 0.5 ? "glass" : undefined,
    }),
  stretch: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [2.6, -3.1], slope: [0.8, 0.6] });
    if (!d.plain) s.box([-1.6, -0.6], [-0.45, 0.45], [v.high, v.high + 0.03], GLASS);
  },
  halcyne: (s, v, d, c) => saloon(s, v, d, c, { cabin: [0.75, -1.2], roof: "none", belt: 0.78 }),
  marquessa: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.8, -1.4], slope: [0.75, 0.7], roof: WHITE, belt: 0.85 });
    if (d.plain) return;
    for (const b of [-0.88, 0.88])
      s.box([-2.8, -1.3], [b - 0.07, b + 0.07], [0.85, 1.12], pale(c, 0.15), 0, 0.88);
    for (const a of [2.68, -2.85]) s.box([a, a + 0.17], [-0.95, 0.95], [0.4, 0.62], CHROME);
  },
  tinrod: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, { ...v, wide: v.wide + 0.2 }, d, [l * 0.72, -l * 0.62], 0.4, 0.34);
    s.box([-l, 0.2], [-0.62, 0.62], [0.35, 0.95], c);
    s.box([-1.3, -0.1], [-0.58, 0.58], [0.95, v.high], c);
    s.box([-0.12, 0.02], [-0.5, 0.5], [1, v.high - 0.1], GLASS);
    s.box([0.2, l], [-0.34, 0.34], [0.35, 0.75], c);
    s.box([0.45, 1.25], [-0.24, 0.24], [0.75, 1.1], CHROME);
    if (!d.plain)
      for (const b of [-0.45, 0.45]) s.box([0.3, 1.3], [b - 0.06, b + 0.06], [0.55, 0.68], AMBER);
  },
};
