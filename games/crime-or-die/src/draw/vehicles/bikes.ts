/** What you sit on or in without a door: bikes, and the golf cart. */
import { astride } from "../folk/low";
import { type Colour, PATTERN, type Solids } from "../solids";
import { BRAKE, CHROME, type Draw, type Dress, GLASS, LAMP, pale, TAIL, TYRE } from "./dress";

/** The handlebars of a bike, in metres ahead of its middle. */
const BARS = 0.42;

/** Whoever sits on a bike, `a` metres ahead of its middle. In the traffic they wear `c` and a dark helmet. */
function rider(s: Solids, d: Dress, a: number, c: Colour) {
  const behind = a - 0.42;
  if (typeof d.pillion === "object") {
    astride(s, d.pillion.look, behind, d.pillion.shoots ? null : 0.36);
  } else if (d.pillion) {
    // Close behind them, a bit higher, in lighter clothes.
    s.box([behind - 0.18, behind + 0.14], [-0.34, 0.34], [0.95, 1.45], [214, 206, 190]);
    s.box([behind - 0.12, behind + 0.2], [-0.17, 0.17], [1.45, 1.8], [186, 50, 54]);
  }
  if (typeof d.rider === "object") {
    astride(s, d.rider.look, a, d.rider.shoots ? null : BARS - a);
    return;
  }
  if (d.rider === false || d.clock === undefined) return;
  s.box([a - 0.2, a + 0.16], [-0.36, 0.36], [0.85, 1.35], c);
  s.box([a, a + 0.5], [-0.42, -0.28], [0.95, 1.1], c);
  s.box([a, a + 0.5], [0.28, 0.42], [0.95, 1.1], c);
  s.box([a - 0.12, a + 0.22], [-0.17, 0.17], [1.35, 1.7], [44, 44, 58]);
  s.box([a + 0.12, a + 0.23], [-0.13, 0.13], [1.4, 1.58], GLASS);
}
export const BIKES: Record<string, Draw> = {
  "fairway-robbery": (s, v, d, c) => {
    const [l, w] = [v.long / 2, v.wide / 2];
    for (const a of [-0.8, 0.8]) {
      for (const b of [-w + 0.12, w - 0.12]) {
        s.box([a - 0.24, a + 0.24], [b - 0.11, b + 0.11], [0, 0.46], TYRE);
      }
    }
    s.box([-l, l], [-w + 0.08, w - 0.08], [0.26, 0.52], c);
    s.box([0.62, l], [-w + 0.12, w - 0.12], [0.52, 0.86], c);
    // A bench for two, and behind it the bags with the clubs.
    s.box([-0.42, 0.1], [-w + 0.14, w - 0.14], [0.52, 0.8], [206, 188, 152]);
    s.box([-0.54, -0.4], [-w + 0.14, w - 0.14], [0.8, 1.2], [206, 188, 152]);
    if (!d.plain) {
      for (const [b, bag] of [
        [-0.28, [176, 64, 58]],
        [0.28, [58, 92, 132]],
      ] as const) {
        s.round(-0.92, b, 0.17, [0.52, 1.25], [...bag]);
        s.box([-0.98, -0.86], [b - 0.05, b + 0.05], [1.25, 1.5], CHROME);
      }
    }
    for (const a of [-0.62, 0.66]) {
      for (const b of [-w + 0.12, w - 0.12]) {
        s.box([a - 0.03, a + 0.03], [b - 0.03, b + 0.03], [0.6, v.high - 0.1], CHROME);
      }
    }
    s.box([-0.86, 0.84], [-w + 0.02, w - 0.02], [v.high - 0.1, v.high], pale(c, 0.4));
  },
  zizzer: (s, _v, d, c) => {
    s.box([-0.95, -0.35], [-0.11, 0.11], [0, 0.5], TYRE);
    s.box([0.45, 0.95], [-0.1, 0.1], [0, 0.5], TYRE);
    s.box([-0.85, 0], [-0.2, 0.2], [0.4, 0.8], c);
    s.box([0, 0.5], [-0.18, 0.18], [0.25, 0.4], c);
    s.box([0.45, 0.65], [-0.24, 0.24], [0.3, 1], c);
    s.box([0.4, 0.5], [-0.38, 0.38], [0.98, 1.06], TYRE);
    rider(s, d, -0.35, pale(c, 0.3));
    if (d.dice < 0.4) s.box([-1.1, -0.65], [-0.26, 0.26], [0.8, 1.25], [206, 60, 52]);
    lampBike(s, d, 0.95);
  },
  gravelgrin: (s, _v, d, c) => {
    s.box([-1.05, -0.4], [-0.1, 0.1], [0, 0.65], TYRE);
    s.box([0.45, 1.05], [-0.08, 0.08], [0, 0.65], TYRE);
    s.box([-0.7, 0.55], [-0.17, 0.17], [0.45, 0.85], c);
    s.box([-0.75, -0.1], [-0.15, 0.15], [0.85, 0.95], TYRE);
    s.box([0.4, 0.5], [-0.42, 0.42], [1, 1.08], CHROME);
    rider(s, d, -0.3, [52, 48, 60]);
    lampBike(s, d, 1.05);
  },
};

function lampBike(s: Solids, d: Dress, a: number) {
  s.box([a - 0.1, a + 0.05], [-0.1, 0.1], [0.7, 0.9], LAMP, PATTERN.light);
  s.box(
    [-a - 0.05, -a + 0.1],
    [-0.1, 0.1],
    [0.6, 0.75],
    d.braking ? BRAKE : TAIL,
    d.braking ? PATTERN.light : 0,
  );
}
