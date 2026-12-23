/**
 * Famous buildings in boxes and beams, about as big as the real ones. Where they stand and what a car
 * bumps into is in `map/landmarks.ts`; the two have to fit each other.
 */
import type { LandmarkName } from "../map/index";
import { BEACON, DARK, PAPER, type Prop, WARM } from "./palette";
import { type Colour, PATTERN, type Solids } from "./solids";

const IRON: Colour = [138, 104, 78];
const ORANGE: Colour = [226, 84, 46];
const STONE: Colour = [168, 150, 124];
const SAND: Colour = [164, 134, 90];
const MARBLE: Colour = [166, 162, 168];
const COPPER: Colour = [116, 176, 156];
const GREY: Colour = [142, 140, 144];
const VERMILION: Colour = [214, 66, 40];
const TILES: Colour = [72, 78, 90];
const ROOF_LIGHT: Colour = [104, 112, 126];
const SILVER: Colour = [142, 154, 172];

const shade = (c: Colour, by: number): Colour => [c[0] * by, c[1] * by, c[2] * by];

/** One level of a tower of steel: four corner posts that lean inwards, with open steelwork between. */
function frame(
  s: Solids,
  [r0, r1]: [number, number],
  [z0, z1]: [number, number],
  thick: number,
  c: Colour,
) {
  const sides = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  sides.forEach(([a, b], i) => {
    s.beam([a * r0, b * r0, z0], [a * r1, b * r1, z1], thick, c, PATTERN.plain, thick);
    const [p, q] = sides[(i + 1) % 4] as (typeof sides)[number];
    // Two crosses per side: from every foot to the top of the next post.
    s.beam([a * r0, b * r0, z0], [p * r1, q * r1, z1], thick * 0.45, shade(c, 0.86));
    s.beam([p * r0, q * r0, z0], [a * r1, b * r1, z1], thick * 0.45, shade(c, 0.86));
    s.beam([a * r1, b * r1, z1], [p * r1, q * r1, z1], thick * 0.7, c);
  });
}

/** Square layers, each a bit smaller than the one below. */
function steps(s: Solids, r: number, high: number, count: number, c: Colour, tip = 0) {
  for (let k = 0; k < count; k++) {
    const half = r + (tip - r) * (k / count);
    const z = [(high * k) / count, (high * (k + 1)) / count] as const;
    s.box([-half, half], [-half, half], z, shade(c, 0.86 + (k % 2) * 0.12), PATTERN.planks);
  }
}

/** A roof with eaves that stick out, like on a pagoda or a castle. */
function eaves(s: Solids, a: number, b: number, z: number, high: number, c: Colour) {
  for (let k = 0; k < 4; k++) {
    const in_ = k * 0.17;
    const up = [z + (high * k) / 4, z + (high * (k + 1)) / 4] as const;
    s.box(
      [-a * (1 - in_), a * (1 - in_)],
      [-b * (1 - in_), b * (1 - in_)],
      up,
      shade(c, 0.8 + k * 0.1),
    );
  }
}

/** One gate across the road that runs in direction a: two posts and two beams on top. */
function gate(s: Solids, a: number, half: number, high: number, thick: number) {
  for (const b of [-half, half]) {
    s.round(a, b, thick * 0.6, [0, high], VERMILION);
    s.round(a, b, thick * 0.75, [0, high * 0.07], DARK);
  }
  const t = thick * 0.45;
  s.box([a - t, a + t], [-half * 1.12, half * 1.12], [high * 0.72, high * 0.79], VERMILION);
  s.box([a - t * 1.5, a + t * 1.5], [-half * 1.38, half * 1.38], [high * 0.94, high], VERMILION);
  s.box([a - t * 1.9, a + t * 1.9], [-half * 1.45, half * 1.45], [high, high * 1.06], DARK);
}

const big = (solids: Prop["solids"], glow?: Prop["glow"]): Prop => ({ big: true, solids, glow });
const LIT: Prop["glow"] = [255, 190, 110, 150, 150, 0];

export const LANDMARK_PROPS: Record<LandmarkName, Prop> = {
  eiffel: big((s) => {
    // Four feet of stone, legs that bend inwards, three floors and the mast.
    for (const a of [-50, 50]) {
      for (const b of [-50, 50]) {
        s.box([a - 13, a + 13], [b - 13, b + 13], [0, 4], STONE);
        for (const p of [-9, 9]) {
          for (const q of [-9, 9]) {
            const top = [Math.sign(a) * 30 + p * 0.6, Math.sign(b) * 30 + q * 0.6, 57] as const;
            s.beam([a + p, b + q, 4], top, 3.4, IRON, PATTERN.plain, 3.4);
          }
        }
        const [x, y] = [Math.sign(a), Math.sign(b)];
        for (const [p, q] of [
          [-9, 9],
          [9, -9],
        ] as const) {
          s.beam([a + p, b + q, 4], [x * 34, y * 34, 40], 1.8, shade(IRON, 0.8));
        }
      }
    }
    // The arches between the legs.
    for (const turned of [false, true]) {
      for (const side of [-1, 1]) {
        let last: [number, number, number] | null = null;
        for (let k = 0; k <= 6; k++) {
          const t = (k / 6) * 2 - 1;
          const [along, out] = [t * 36, side * 43];
          const z = 16 + (1 - t * t) * 25;
          const at: [number, number, number] = turned ? [out, along, z] : [along, out, z];
          if (last) s.beam(last, at, 2.6, shade(IRON, 1.12));
          last = at;
        }
      }
    }
    s.box([-37, 37], [-37, 37], [57, 62], shade(IRON, 1.12), PATTERN.lattice);
    frame(s, [29, 17], [62, 115], 4, IRON);
    s.box([-20, 20], [-20, 20], [115, 119], shade(IRON, 1.15), PATTERN.lattice);
    frame(s, [14, 9], [119, 180], 3.4, IRON);
    frame(s, [9, 5.4], [180, 276], 3, IRON);
    s.box([-8, 8], [-8, 8], [276, 281], shade(IRON, 1.2));
    s.box([-4, 4], [-4, 4], [281, 292], shade(IRON, 0.9), PATTERN.windows);
    s.box([-0.8, 0.8], [-0.8, 0.8], [292, 324], DARK);
    s.box([-1.4, 1.4], [-1.4, 1.4], [324, 327], [255, 226, 150], PATTERN.light);
  }, LIT),

  arch: big((s) => {
    for (const a of [-15, 15]) s.box([a - 7, a + 7], [-11, 11], [0, 30], STONE, PATTERN.planks);
    // The low passages on the short sides are left out; the high one is there.
    s.box([-22, 22], [-11, 11], [29, 44], STONE, PATTERN.planks);
    s.box([-23.5, 23.5], [-12.5, 12.5], [44, 46.5], shade(STONE, 1.1));
    s.box([-19, 19], [-8, 8], [46.5, 50], shade(STONE, 0.9));
  }, LIT),

  liberty: big((s) => {
    // The star of the old fort, the stone foot, and the lady with her torch.
    s.box([-24, 24], [-24, 24], [0, 9], GREY, PATTERN.planks);
    s.beam([-30, -30, 4], [30, 30, 4], 30, shade(GREY, 0.92), PATTERN.plain, 8);
    s.beam([-30, 30, 4], [30, -30, 4], 30, shade(GREY, 0.92), PATTERN.plain, 8);
    s.box([-13, 13], [-13, 13], [9, 20], STONE);
    s.box([-9, 9], [-9, 9], [20, 42], STONE, PATTERN.planks);
    s.box([-10.5, 10.5], [-10.5, 10.5], [42, 46], shade(STONE, 1.1));
    for (let k = 0; k < 6; k++) {
      s.round(0, 0, 7.4 - k * 0.55, [46 + k * 4, 50 + k * 4], shade(COPPER, 0.84 + k * 0.03));
    }
    // The cloak over her left arm, with the book.
    s.beam([1, 4, 62], [3.5, 8, 60], 3.2, COPPER);
    s.box([2, 5.5], [6.4, 9.6], [58, 65], shade(COPPER, 0.8));
    s.round(0, 0, 4.4, [70, 76], COPPER);
    s.round(0.4, 0, 2.7, [76, 82], shade(COPPER, 1.12));
    s.round(0, 0, 3.6, [80.5, 82.4], shade(COPPER, 0.8));
    for (let k = 0; k < 7; k++) {
      const angle = ((k - 3) / 3) * 1.25;
      const [c, d] = [Math.cos(angle), Math.sin(angle)];
      s.beam([c * 3, d * 3, 82], [c * 8.4, d * 8.4, 85], 0.9, shade(COPPER, 1.2));
    }
    s.beam([0.5, -3.6, 73], [2.4, -7.6, 90], 2.8, COPPER, PATTERN.plain, 2.8);
    s.round(2.4, -7.6, 2.8, [90, 91.6], shade(COPPER, 0.86));
    s.round(2.4, -7.6, 1.7, [91.6, 96], [255, 206, 96], PATTERN.light);
  }, LIT),

  bigben: big((s) => {
    s.box([-7, 7], [-7, 7], [0, 60], SAND, PATTERN.windows);
    for (const a of [-6.6, 6.6]) {
      for (const b of [-6.6, 6.6])
        s.box([a - 1.1, a + 1.1], [b - 1.1, b + 1.1], [0, 66], shade(SAND, 0.86));
    }
    s.box([-8.2, 8.2], [-8.2, 8.2], [55, 66], shade(SAND, 1.06));
    // A clock on every side.
    for (const side of [-1, 1]) {
      const at = [side * 8.2 - 0.25, side * 8.2 + 0.25] as const;
      s.box(at, [-4, 4], [56.5, 64.5], [255, 244, 206], PATTERN.light);
      s.box([-4, 4], at, [56.5, 64.5], [255, 244, 206], PATTERN.light);
    }
    s.box([-7, 7], [-7, 7], [66, 70], TILES);
    s.box([-5.4, 5.4], [-5.4, 5.4], [70, 76], TILES);
    s.box([-4.4, 4.4], [-4.4, 4.4], [76, 81], [226, 184, 92], PATTERN.windows);
    s.box([-3.6, 3.6], [-3.6, 3.6], [81, 86], TILES);
    s.box([-1.8, 1.8], [-1.8, 1.8], [86, 92], TILES);
    s.box([-0.5, 0.5], [-0.5, 0.5], [92, 97], [226, 184, 92]);
  }, LIT),

  colosseum: big((s) => {
    // Rings of arches, one side a floor higher than the other, and the sand inside.
    const parts = 28;
    const at = (k: number, r: number): [number, number] => {
      const angle = (k / parts) * Math.PI * 2;
      return [Math.cos(angle) * 94 * r, Math.sin(angle) * 78 * r];
    };
    const wall = (k: number, r: number, thick: number, high: number, c: Colour, p: number) => {
      const [a, b] = [at(k, r), at(k + 1, r)];
      s.beam([a[0], a[1], high / 2], [b[0], b[1], high / 2], thick, c, p, high);
    };
    for (let k = 0; k < parts; k++) {
      const whole = k > 13 && k < 27;
      if (whole) wall(k, 0.97, 5, 48, STONE, PATTERN.windows);
      wall(k, 0.9, 7, whole ? 34 : 30, shade(STONE, 0.94), PATTERN.windows);
      wall(k, 0.79, 10, 21, shade(STONE, 0.84), PATTERN.planks);
      wall(k, 0.67, 10, 13, shade(STONE, 0.76), PATTERN.planks);
      wall(k, 0.56, 8, 6, shade(STONE, 0.7), PATTERN.planks);
    }
    for (let a = -36; a <= 36; a += 9)
      s.box([a - 1, a + 1], [-26, 26], [0, 2.6], shade(STONE, 0.6));
  }, LIT),

  pisa: big((s) => {
    // Four degrees out of true, a bit more here so you see it.
    const lean = 0.11;
    const ring = (z0: number, z1: number, r: number, c: Colour, p: number = PATTERN.plain) =>
      s.round(((z0 + z1) / 2) * lean, 0, r, [z0, z1], c, p);
    ring(0, 11, 8, MARBLE, PATTERN.windows);
    for (let k = 0; k < 6; k++) {
      ring(11 + k * 6, 12 + k * 6, 8.2, MARBLE);
      ring(12 + k * 6, 17 + k * 6, 7.2, shade(MARBLE, 0.9), PATTERN.windows);
    }
    ring(47, 48.4, 8, MARBLE);
    ring(48.4, 55, 5.4, shade(MARBLE, 0.94), PATTERN.windows);
    ring(55, 56, 5.8, MARBLE);
  }, LIT),

  stonehenge: big((s) => {
    const parts = 18;
    for (let k = 0; k < parts; k++) {
      const angle = (k / parts) * Math.PI * 2;
      const next = ((k + 1) / parts) * Math.PI * 2;
      const [x, y] = [Math.cos(angle) * 15.5, Math.sin(angle) * 15.5];
      // Some of it fell over in five thousand years.
      if (k % 7 === 5) {
        s.beam([x * 0.9, y * 0.9, 0.6], [x * 1.25, y * 1.2, 0.6], 2.2, GREY);
        continue;
      }
      s.box([x - 1.1, x + 1.1], [y - 1.1, y + 1.1], [0, 4.6], shade(GREY, 0.84 + (k % 3) * 0.08));
      if (k % 7 === 4 || k > 11) continue;
      const to = [Math.cos(next) * 15.5, Math.sin(next) * 15.5, 5] as const;
      s.beam([x, y, 5], to, 1.6, GREY, PATTERN.plain, 0.9);
    }
    for (const angle of [0.4, 1.5, 2.6, 3.8, 5]) {
      const [c, d] = [Math.cos(angle), Math.sin(angle)];
      const [x, y] = [c * 7.4, d * 7.4];
      for (const k of [-1, 1]) {
        const [p, q] = [x - d * 1.9 * k, y + c * 1.9 * k];
        s.box([p - 1, p + 1], [q - 1, q + 1], [0, 6.6], shade(GREY, 0.92));
      }
      s.beam([x - d * 3, y + c * 3, 7.1], [x + d * 3, y - c * 3, 7.1], 1.8, GREY, 0, 1);
    }
  }),

  christ: big((s) => {
    s.box([-5, 5], [-5, 5], [0, 5], GREY, PATTERN.planks);
    s.box([-3.4, 3.4], [-3.4, 3.4], [5, 9], shade(GREY, 0.8));
    const white: Colour = [176, 174, 166];
    s.round(0, 0, 3.3, [9, 20], white);
    s.round(0, 0, 3.6, [20, 29], white);
    // Arms wide open over the city.
    s.beam([0, -15, 28.4], [0, 15, 28.4], 3.2, white, PATTERN.plain, 3.4);
    for (const b of [-15.6, 15.6])
      s.box([-1, 1], [b - 1.2, b + 1.2], [27.4, 29], shade(white, 1.1));
    s.round(0, 0, 1.4, [30, 32], white);
    s.round(0.3, 0, 2, [32, 36.4], shade(white, 1.05));
  }, LIT),

  opera: big((s) => {
    s.box([-90, 90], [-56, 56], [0, 6], [190, 150, 128], PATTERN.planks);
    s.box([-74, 78], [-44, 44], [6, 12], [200, 160, 136], PATTERN.planks);
    // Shells: a high pointed mouth, and behind it a back that curves down to the ground like a sail.
    const shell = (a: number, b: number, long: number, half: number, high: number, way: number) => {
      const slices = 12;
      for (let k = 0; k < slices; k++) {
        const t = k / slices;
        const round = Math.sqrt(1 - t * t);
        const at = a + way * long * (t - 0.5);
        const ends = [at, at + way * (long / slices) * 1.2].sort((p, q) => p - q) as [
          number,
          number,
        ];
        const wide = half * (0.35 + 0.65 * round);
        const c = shade(MARBLE, k === 0 ? 0.72 : 0.94 + (k % 2) * 0.05);
        s.gable(ends, [b - wide, b + wide], [12, 12 + high * round], c);
      }
    };
    for (const [b, size] of [
      [-25, 1],
      [22, 0.84],
    ] as const) {
      shell(38 * size, b, 44 * size, 17 * size, 34 * size, -1);
      shell(8 * size, b, 50 * size, 20 * size, 54 * size, -1);
      shell(-24 * size, b, 40 * size, 15 * size, 36 * size, -1);
      shell(-54 * size, b, 30 * size, 13 * size, 26 * size, 1);
    }
    shell(66, 0, 18, 8, 13, -1);
  }, LIT),

  moai: big((s) => {
    s.box([-40, 40], [-5, 5], [0, 1.8], [120, 104, 88], PATTERN.planks);
    for (let k = 0; k < 15; k++) {
      const a = -37 + k * 5.3;
      const high = 5 + ((k * 7) % 5) * 0.8;
      const c = shade([146, 126, 104], 0.88 + ((k * 3) % 4) * 0.06);
      s.box([a - 1.5, a + 1.5], [-1.1, 1.1], [1.8, 1.8 + high * 0.55], c);
      s.box([a - 1.1, a + 1.1], [-1, 1.2], [1.8 + high * 0.55, 1.8 + high], shade(c, 1.1));
      s.box([a - 0.4, a + 0.4], [1.2, 1.8], [2.4 + high * 0.62, 2 + high * 0.9], c);
      if (k === 1 || k === 9) s.round(a, 0, 1.3, [1.8 + high, 3.4 + high], [150, 66, 48]);
    }
  }),

  pyramid: big((s) => steps(s, 115, 139, 26, SAND)),
  pyramidsmall: big((s) => steps(s, 53, 62, 14, SAND)),

  sphinx: big((s) => {
    s.box([-34, 12], [-8, 8], [0, 11], SAND, PATTERN.planks);
    s.box([-34, -18], [-9.5, 9.5], [0, 12.5], shade(SAND, 0.94), PATTERN.planks);
    for (const b of [-6, 6]) s.box([10, 34], [b - 2.2, b + 2.2], [0, 4], shade(SAND, 0.9));
    s.box([4, 13], [-6, 6], [11, 14], shade(SAND, 0.9));
    s.box([4, 12], [-5.2, 5.2], [12, 20], shade(SAND, 0.86), PATTERN.planks);
    s.box([10, 13.2], [-2.8, 2.8], [13.4, 19.4], shade(SAND, 1.08));
  }),

  taj: big((s) => {
    s.box([-48, 48], [-48, 48], [0, 6], [140, 104, 88], PATTERN.planks);
    s.box([-34, 34], [-34, 34], [6, 6.4], shade(MARBLE, 0.7));
    s.box([-29, 29], [-29, 29], [6, 32], shade(MARBLE, 0.8));
    // The high niche in the middle of every side.
    for (const side of [-1, 1]) {
      const out = [side * 29.4 - 0.6, side * 29.4 + 0.6] as const;
      s.box(out, [-10, 10], [6, 37], shade(MARBLE, 1.06));
      s.box([-10, 10], out, [6, 37], shade(MARBLE, 1.06));
      const deep = [side * 30.1 - 0.15, side * 30.1 + 0.15] as const;
      s.box(deep, [-6, 6], [6, 30], shade(MARBLE, 0.6));
      s.box([-6, 6], deep, [6, 30], shade(MARBLE, 0.6));
    }
    const dome = (a: number, b: number, r: number, z: number, foot: number) => {
      s.round(a, b, r * 0.86, [z, z + foot], shade(MARBLE, 0.9));
      const layers = [1, 1.06, 1, 0.86, 0.62, 0.32];
      layers.forEach((part, k) => {
        const up = z + foot + k * r * 0.3;
        s.round(a, b, r * part, [up, up + r * 0.3], shade(MARBLE, 0.86 + k * 0.05));
      });
      const top = z + foot + r * 1.8;
      s.box([a - 0.4, a + 0.4], [b - 0.4, b + 0.4], [top, top + r * 0.5], [226, 184, 92]);
    };
    dome(0, 0, 13, 32, 8);
    for (const a of [-18, 18]) for (const b of [-18, 18]) dome(a, b, 4.6, 32, 5);
    for (const a of [-45, 45]) {
      for (const b of [-45, 45]) {
        s.round(a, b, 3, [6, 40], MARBLE, PATTERN.planks);
        s.round(a, b, 3.8, [22, 23], MARBLE);
        s.round(a, b, 3.8, [40, 41], MARBLE);
        s.round(a, b, 2.4, [41, 47], shade(MARBLE, 0.94));
      }
    }
  }, LIT),

  tokyotower: big((s) => {
    for (const a of [-34, 34])
      for (const b of [-34, 34]) s.box([a - 7, a + 7], [b - 7, b + 7], [0, 3], GREY);
    s.box([-16, 16], [-16, 16], [0, 16], [196, 190, 188], PATTERN.windows);
    frame(s, [36, 24], [3, 44], 4.4, ORANGE);
    frame(s, [24, 14], [44, 100], 3.8, ORANGE);
    frame(s, [14, 10.5], [100, 144], 3.2, ORANGE);
    // The big lookout.
    s.box([-15, 15], [-15, 15], [144, 156], MARBLE, PATTERN.windows);
    s.box([-13, 13], [-13, 13], [156, 158], ORANGE);
    frame(s, [9, 5.6], [158, 220], 2.8, [236, 232, 226]);
    s.box([-6.4, 6.4], [-6.4, 6.4], [220, 228], MARBLE, PATTERN.windows);
    frame(s, [4, 2], [228, 280], 2, ORANGE);
    s.box([-0.9, 0.9], [-0.9, 0.9], [280, 304], [236, 232, 226]);
    s.box([-0.9, 0.9], [-0.9, 0.9], [304, 328], ORANGE);
    s.box([-1.5, 1.5], [-1.5, 1.5], [328, 331], BEACON, PATTERN.light);
  }, LIT),

  skytree: big(
    (s) => {
      s.box([-30, 30], [-30, 30], [0, 14], [150, 160, 172], PATTERN.windows);
      // Three sides at the foot, round further up.
      for (let k = 0; k < 3; k++) {
        const angle = (k / 3) * Math.PI * 2;
        const [c, d] = [Math.cos(angle), Math.sin(angle)];
        s.beam([c * 30, d * 30, 14], [c * 11, d * 11, 300], 5, SILVER, PATTERN.plain, 5);
        const next = ((k + 1) / 3) * Math.PI * 2;
        const [e, f] = [Math.cos(next), Math.sin(next)];
        for (let j = 0; j < 6; j++) {
          const at = (n: number) => 30 - (19 * n) / 6;
          const z = (n: number) => 14 + (286 * n) / 6;
          const a = [c * at(j), d * at(j), z(j)] as const;
          s.beam(a, [e * at(j + 1), f * at(j + 1), z(j + 1)], 2, shade(SILVER, 0.84));
          s.beam([e * at(j), f * at(j), z(j)], [c * at(j + 1), d * at(j + 1), z(j + 1)], 2, SILVER);
        }
      }
      s.round(0, 0, 9, [14, 340], shade(SILVER, 0.76), PATTERN.lattice);
      for (const [r, z] of [
        [17, 340],
        [20, 346],
        [22, 352],
      ] as const) {
        s.round(0, 0, r, [z, z + 6], shade(SILVER, 0.9), PATTERN.windows);
      }
      s.round(0, 0, 8, [358, 440], SILVER, PATTERN.lattice);
      s.round(0, 0, 13, [440, 448], shade(SILVER, 0.9), PATTERN.windows);
      s.round(0, 0, 14.4, [448, 452], SILVER);
      s.round(0, 0, 4.6, [452, 500], SILVER);
      s.round(0, 0, 2, [500, 620], shade(SILVER, 1.08));
      s.box([-1.8, 1.8], [-1.8, 1.8], [620, 634], [170, 214, 255], PATTERN.light);
    },
    [130, 170, 255, 150, 150, 0],
  ),

  torii: big((s) => {
    gate(s, 0, 11, 16, 3.6);
    // Every post has two small ones that hold it up in the sea.
    for (const b of [-11, 11]) {
      for (const a of [-5, 5]) {
        s.round(a, b, 1, [0, 8], VERMILION);
        s.box([Math.min(0, a), Math.max(0, a)], [b - 0.5, b + 0.5], [5.4, 6.4], VERMILION);
      }
    }
    s.box([-0.5, 0.5], [-1.4, 1.4], [12.6, 15], [226, 184, 92]);
  }, LIT),

  toriirow: big(
    (s) => {
      // Wide enough to drive through.
      for (let a = -58; a <= 58; a += 5.8) gate(s, a, 5.2, 6.4, 0.9);
    },
    [255, 150, 90, 120, 60, 0],
  ),

  castle: big((s) => {
    const white: Colour = [236, 232, 226];
    // Sloping walls of big stones, and four floors that get smaller.
    for (let k = 0; k < 5; k++) {
      const off = k * 1.4;
      const c = shade(GREY, 0.72 + k * 0.05);
      s.box([-34 + off, 34 - off], [-28 + off, 28 - off], [k * 3, k * 3 + 3], c, PATTERN.planks);
    }
    let z = 15;
    for (const [a, b, high, peak] of [
      [24, 19, 9, 9],
      [18, 14, 7.5, 7],
      [12.5, 10, 6.5, 0],
      [8, 6.4, 6, 0],
    ] as const) {
      s.box([-a, a], [-b, b], [z, z + high], white, PATTERN.windows);
      // A white edge under every roof, so you see the floors from above.
      s.box([-a - 3.9, a + 3.9], [-b - 3.9, b + 3.9], [z + high - 0.5, z + high], white);
      eaves(s, a + 3.4, b + 3.4, z + high, 3.4, TILES);
      if (peak > 0) {
        // The pointed gables that make it a castle, on all four sides.
        for (const side of [-1, 1]) {
          const [near, far] = [a * 0.45, a + 3.6];
          const along = side > 0 ? ([near, far] as const) : ([-far, -near] as const);
          s.gable(along, [-peak * 0.8, peak * 0.8], [z + high + 0.6, z + high + peak], ROOF_LIGHT);
          s.box(
            [side * far - 0.3, side * far + 0.3],
            [-peak * 0.5, peak * 0.5],
            [z + high, z + high + peak * 0.5],
            white,
          );
        }
        s.quarter(() => {
          for (const side of [-1, 1]) {
            const [near, far] = [b * 0.45, b + 3.6];
            const along = side > 0 ? ([near, far] as const) : ([-far, -near] as const);
            s.gable(
              along,
              [-peak * 0.7, peak * 0.7],
              [z + high + 0.6, z + high + peak],
              ROOF_LIGHT,
            );
            s.box(
              [side * far - 0.3, side * far + 0.3],
              [-peak * 0.45, peak * 0.45],
              [z + high, z + high + peak * 0.5],
              white,
            );
          }
        });
      }
      z += high + 2;
    }
    s.gable([-10.5, 10.5], [-7.5, 7.5], [z + 1, z + 7], ROOF_LIGHT, PATTERN.planks);
    s.box([-10.8, 10.8], [-0.5, 0.5], [z + 6.8, z + 7.6], white);
    // The golden fish on the ridge.
    for (const a of [-10, 10])
      s.box([a - 1.2, a + 1.2], [-0.7, 0.7], [z + 7, z + 10], [240, 196, 90]);
    // The small tower next to it.
    s.box([-32, -20], [10, 22], [15, 24], white, PATTERN.windows);
  }, LIT),

  pagoda: big((s) => {
    s.box([-10, 10], [-10, 10], [0, 1.6], GREY, PATTERN.planks);
    let z = 1.6;
    for (let k = 0; k < 5; k++) {
      const r = 6.4 - k * 0.55;
      s.box([-r, r], [-r, r], [z, z + 4.6], [156, 58, 44], PATTERN.windows);
      s.box([-r - 1, r + 1], [-r - 1, r + 1], [z + 0.2, z + 0.8], [188, 78, 52], PATTERN.planks);
      eaves(s, r + 4.4, r + 4.4, z + 4.6, 2.6, TILES);
      z += 6.8;
    }
    s.box([-0.45, 0.45], [-0.45, 0.45], [z, z + 12], [210, 168, 84]);
    for (let k = 0; k < 6; k++)
      s.round(0, 0, 1.5 - k * 0.12, [z + 2 + k * 1.4, z + 2.5 + k * 1.4], [226, 184, 92]);
  }, LIT),

  buddha: big((s) => {
    const bronze: Colour = [104, 146, 130];
    s.box([-10, 10], [-11, 11], [0, 2.4], PAPER, PATTERN.planks);
    // Crossed legs, the body, the hands in the lap and the head.
    s.round(0, 0, 8.6, [2.4, 4.4], shade(bronze, 0.8));
    s.round(0.6, 0, 7.4, [4.4, 6], shade(bronze, 0.88));
    s.round(-1.4, 0, 5, [6, 9], bronze);
    s.round(-1.6, 0, 4.4, [9, 11.4], shade(bronze, 1.05));
    for (const b of [-4.4, 4.4]) s.beam([-1, b, 10], [3, b * 0.45, 6.4], 2, shade(bronze, 0.94));
    s.box([2.4, 4.6], [-1.8, 1.8], [6, 7], shade(bronze, 1.15));
    s.round(-1, 0, 2, [11.4, 14.8], shade(bronze, 1.1));
    s.round(-1.2, 0, 1.6, [14.8, 15.8], shade(bronze, 0.8));
    s.round(4, 0, 0.7, [2.4, 3.4], WARM, PATTERN.light);
  }, LIT),
};
