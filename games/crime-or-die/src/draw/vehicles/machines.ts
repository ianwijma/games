/** What works on a building site, in the harbour, at the airport and on a farm. And the containers. */
import { boxPaint } from "../../drive/vehicles";
import { beacon } from "../livery";
import { type Colour, PATTERN, type Solids } from "../solids";
import { AMBER, CHROME, type Draw, dark, FRAME, GLASS, pale, SCREEN, TYRE, WHITE } from "./dress";
import { box, cab, frame, lamps, tyres } from "./parts";

const steelbox = (s: Solids, k: number, c: Colour) => {
  s.box([-6, 6], [-1.22, 1.22], [k * 2.6, k * 2.6 + 2.55], c, PATTERN.ribs);
};
const pile = (s: Solids, levels: number, dice: number) => {
  for (let k = 0; k < levels; k++) steelbox(s, k, boxPaint(dice, k + 1) as Colour);
};
export const MACHINES: Record<string, Draw> = {
  earthmaw: (s, v, d, c) => {
    const l = v.long / 2;
    frame(s, v, d, l - 1, [l * 0.68, l * 0.34, -l * 0.42, -l * 0.66]);
    cab(s, v, d, c, l - 1.9, 2.7);
    s.box([-l, l - 2.1], [-1.22, 1.22], [1, 2.3], dark(c, 0.85));
    s.box([-l + 0.2, l - 2.3], [-1.05, 1.05], [2.3, 2.34], [84, 66, 50]);
    const load: Colour = d.dice < 0.5 ? [186, 156, 104] : [120, 112, 116];
    if (d.dice < 0.85) for (const a of [-2.6, -0.4]) s.heap(a, 0, 1, 0.8, load);
  },
  "slurry-sue": (s, v, d, c) => {
    const l = v.long / 2;
    frame(s, v, d, l - 1, [l * 0.7, l * 0.4, -l * 0.44, -l * 0.68]);
    cab(s, v, d, c, l - 1.9, 2.7);
    const turn = ((d.clock ?? d.dice * 9) * 0.5) % 1;
    [0.75, 1.1, 1.25, 1.1, 0.7].forEach((r, k) => {
      const a = l - 2.5 - k * 1.25;
      s.box([a - 1.25, a], [-r, r], [2.4 - r, 2.4 + r * 0.8], WHITE);
      const b = ((k * 0.25 + turn) % 1) * 2 - 1;
      s.box(
        [a - 1.25, a],
        [b * r * 0.8 - 0.14, b * r * 0.8 + 0.14],
        [2.4 + r * 0.8, 2.46 + r * 0.8],
        c,
      );
    });
    s.box([-l, -l + 0.9], [-0.4, 0.4], [1.2, 2.6], FRAME);
  },
  longreach: (s, v, d, c) => {
    const [l, w] = [v.long / 2, v.wide / 2];
    tyres(s, v, d, [l * 0.72, l * 0.44, -l * 0.3, -l * 0.6], 0.6, 0.4);
    s.box([-l, l], [-w + 0.1, w - 0.1], [0.7, 1.5], c);
    s.box([l - 1.7, l], [-w + 0.1, 0], [1.5, 2.6], c);
    s.box([l - 0.7, l + 0.02], [-w + 0.2, -0.1], [1.8, 2.5], GLASS);
    s.box([-3.6, -0.8], [-1.15, 1.15], [1.5, 2.9], c);
    s.beam([-2.6, 0.55, 3.1], [l + 0.9, 0.55, 2.9], 0.75, c);
    s.beam([1, 0.55, 3.15], [l + 1.4, 0.55, 2.95], 0.5, TYRE);
    beacon(s, d, -2.2, 0.8, 2.9, AMBER, AMBER);
    lamps(s, v, d, 0.9);
  },
  scrabbler: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.42, -l * 0.35], 0.62, 0.45);
    s.box([-1.8, 1.8], [-0.7, 0.7], [0.6, 1.6], c);
    s.box([-1.2, 0.3], [-0.75, 0.75], [1.6, v.high], GLASS);
    s.box([-1.1, 0.2], [-0.8, 0.8], [v.high, v.high + 0.1], c);
    for (const b of [-0.75, 0.75]) s.beam([0.3, b, 1.7], [l - 0.4, b, 0.6], 0.16, c);
    s.box([l - 0.5, l + 0.2], [-1.12, 1.12], [0.1, 0.9], FRAME);
    s.beam([-1.6, 0, 1.4], [-2.9, 0, 3], 0.3, c);
    s.beam([-2.9, 0, 3], [-3.5, 0, 1.2], 0.24, c);
  },
  quayhopper: (s, v, d, c) => {
    const l = v.long / 2;
    frame(s, v, d, l - 0.6, [l * 0.6, -l * 0.6]);
    s.box([l - 1.8, l], [-1.2, 0.1], [0.5, v.high], c);
    s.box([l - 0.5, l + 0.02], [-1.1, 0], [1.6, 2.8], GLASS);
    s.box([l - 1.4, l], [0.1, 1.2], [0.5, 1.4], c);
    s.round(-1.6, 0, 0.5, [0.85, 1], TYRE);
  },
  boxgrabber: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.5, -l * 0.6], 0.9, 0.7);
    s.box([-l, l * 0.6], [-1.4, 1.4], [0.9, 2], c);
    s.box([-1.6, 0.2], [-0.7, 0.7], [2, v.high], GLASS);
    s.beam([-l + 0.4, 0, 3.4], [l + 1.2, 0, 4.4], 0.9, c);
    s.box([l + 0.8, l + 1.6], [-3.1, 3.1], [3.3, 3.7], AMBER);
  },
  prongs: (s, v, d, c) => {
    tyres(s, v, d, [0.8, -1.1], 0.3, 0.26);
    s.box([-1.8, 0.8], [-0.58, 0.58], [0.25, 1], c);
    s.box([-0.9, 0.6], [-0.52, 0.52], [2.05, 2.15], FRAME, PATTERN.lattice);
    for (const b of [-0.3, 0.3]) s.box([0.9, 1.95], [b - 0.07, b + 0.07], [0.1, 0.2], CHROME);
    s.box([0.8, 0.95], [-0.5, 0.5], [0.1, v.high], FRAME);
  },
  /** A digger, whose house and arm turn on the tracks. */
  moleclaw: (s, _v, d, c) => {
    const turn = d.arm ?? 0;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const p = (a: number, b: number, z: number) =>
      [a * cos - b * sin, a * sin + b * cos, z] as const;
    for (const b of [-1.2, 1.2]) {
      s.box([-2, 1.9], [b - 0.35, b + 0.35], [0, 0.9], TYRE, PATTERN.ribs);
    }
    s.beam(p(-2.1, 0, 1.55), p(1.4, 0, 1.55), 2.6, c, PATTERN.plain, 1.3);
    s.beam(p(-0.2, 0.65, 2.65), p(1.3, 0.65, 2.65), 1.15, GLASS, PATTERN.plain, 0.9);
    s.beam(p(1.1, 0.65, 2.75), p(1.34, 0.65, 2.75), 1, SCREEN, PATTERN.plain, 0.8);
    s.beam(p(-2, 0, 2.3), p(-1, 0, 2.3), 2.2, TYRE, PATTERN.ribs, 0.3);
    s.beam(p(1.2, -0.5, 2), p(3.2, -0.5, 3.6), 0.5, c);
    s.beam(p(3.2, -0.5, 3.6), p(4.8, -0.5, 1.2), 0.4, c);
    s.beam(p(4.4, -0.5, 0.8), p(5.4, -0.5, 0.8), 1.2, [96, 92, 108]);
  },
  // A single box has the colour of its place in the pile it came from.
  steelbox1: (s, _v, _d, c) => steelbox(s, 0, c),
  steelbox2: (s, _v, d) => pile(s, 2, d.dice),
  steelbox3: (s, _v, d) => pile(s, 3, d.dice),
  snaketrain: (s, v, d, c) => {
    tyres(s, v, d, [1, -1], 0.3);
    s.box([-1.6, 1.6], [-0.7, 0.7], [0.3, 0.9], c);
    s.box([-0.7, 0.1], [-0.6, 0.6], [0.9, 1.1], TYRE);
  },
  wingfeeder: (s, v, d, c) => {
    const l = v.long / 2;
    box(s, v, d, c);
    for (const [w, z] of [
      [1.15, 0],
      [0.8, 0.28],
    ] as const)
      s.box([-l, l - 2.2], [-w, w], [1, 2.6 + z], WHITE);
    s.round(-l + 0.7, 0, 0.35, [2.88, 3.2], FRAME);
  },
  slosher: (s, v, d, c) => {
    // A shiny round tank with hatches on top, a cab in its own colour, and orange signs that say what is in it.
    const l = v.long / 2;
    box(s, v, d, c);
    const steel: Colour = [196, 198, 206];
    for (const [w, z0, z1] of [
      [1.02, 0.9, 1.5],
      [1.2, 1.3, 2.4],
      [0.92, 2.4, 2.8],
      [0.5, 2.8, 2.96],
    ] as const)
      s.box([-l, l - 2.3], [-w, w], [z0, z1], z0 > 2.7 ? pale(steel, 0.25) : steel);
    s.box([-l + 0.02, l - 2.32], [-1.22, 1.22], [1.75, 2.05], c);
    if (d.plain) return;
    for (const a of [-3, -1.3, 0.4]) s.round(a, 0, 0.36, [2.9, 3.12], FRAME);
    for (const b of [-1, 1])
      s.box([-l + 0.3, l - 2.6], [b * 0.8 - 0.05, b * 0.8 + 0.05], [2.8, 3], FRAME);
    s.box([-l - 0.04, -l + 0.04], [0.35, 0.95], [1.2, 1.6], [255, 132, 30], PATTERN.light);
  },
  clodhopper: (s, v, d, c) => {
    const l = v.long / 2;
    for (const b of [-0.95, 0.95]) {
      s.box([-1.9, -0.1], [b - 0.32, b + 0.32], [0, 1.85], TYRE);
      s.box([1.15, 2.2], [b * 0.88 - 0.2, b * 0.88 + 0.2], [0, 1.05], TYRE);
    }
    s.box([0.2, l], [-0.42, 0.42], [0.7, 1.75], c);
    s.box([-1.55, 0.25], [-0.62, 0.62], [0.9, v.high - 0.1], GLASS);
    s.box([-1.6, 0.3], [-0.7, 0.7], [v.high - 0.1, v.high], c);
    if (!d.plain) s.round(0.7, 0.3, 0.09, [1.75, 2.7], CHROME);
    beacon(s, d, -1.4, 0.2, v.high, AMBER, AMBER);
  },
  chaffinch: (s, v, d, c) => {
    for (const b of [-1.45, 1.45]) {
      s.box([0.6, 2.5], [b - 0.4, b + 0.4], [0, 1.9], TYRE);
      s.box([-3.4, -2.3], [b * 0.8 - 0.25, b * 0.8 + 0.25], [0, 1.1], TYRE);
    }
    s.box([-4.2, 1.6], [-1.4, 1.4], [1, 3.3], c);
    s.box([-2.6, 0.6], [-1.1, 1.1], [3.3, 3.7], [208, 172, 84]);
    s.box([1.6, 3], [-0.85, 0.85], [1.4, v.high], GLASS);
    s.box([3.2, 4.3], [-3, 3], [0.2, 1.1], dark(c));
    const turn = ((d.clock ?? 0) * 1.5) % 1;
    for (let k = 0; k < 4; k++)
      s.box(
        [3.4 + ((k / 4 + turn) % 1) * 0.9, 3.5 + ((k / 4 + turn) % 1) * 0.9],
        [-2.9, 2.9],
        [1.1, 1.3],
        AMBER,
      );
    s.beam([-0.5, 1.5, 3.5], [-4.6, 1.7, 3.6], 0.35, c);
  },
};
