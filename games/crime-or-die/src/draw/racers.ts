/** The boats that race (row 470): a tunnel boat, a go-fast, a jet sprint and a jet ski. Used by `boats.ts`. */
import { seatsOf } from "../drive/boatseats";
import type { Shape } from "./boatshape";
import { type Colour, PATTERN, type Solids } from "./solids";

const [IRON, WHITE, GLASS, CHROME, SEAT]: [Colour, Colour, Colour, Colour, Colour] = [
  [62, 62, 74],
  [236, 236, 240],
  [84, 122, 154],
  [186, 186, 198],
  [40, 38, 48],
];
const darker = (c: Colour, part: number): Colour => [c[0] * part, c[1] * part, c[2] * part];
/** What stands out on this paint. */
const against = (c: Colour): Colour => (c[0] + c[1] + c[2] > 520 ? [186, 50, 54] : WHITE);

/** A hull with a long sharp bow, that begins to get narrower at `from`: a part of half its length. */
function dart(o: Solids, long: number, wide: number, high: number, c: Colour, from: number) {
  const [l, w] = [long / 2, wide / 2];
  const steps = Math.ceil(long / 1.1);
  const start = l * from;
  const parts = Math.ceil((l + start) / 2.6);
  for (let k = 0; k < parts; k++) {
    const [a0, a1] = [-l + ((l + start) * k) / parts, -l + ((l + start) * (k + 1)) / parts];
    o.box([a0, a1], [-w, w], [0, high], c);
  }
  for (let k = 0; k < steps; k++) {
    const [t0, t1] = [k / steps, (k + 1) / steps];
    const half = w * (1 - ((t0 + t1) / 2) ** 1.9);
    const [a0, a1] = [start + (l - start) * t0, start + (l - start) * t1];
    o.box([a0, a1], [-half, half], [0, high * (1 - 0.12 * t1)], c);
  }
}
/** One engine that hangs behind the boat, and turns with the wheel. */
function hangs(o: Solids, a: number, b: number, steer: number, size: number, c: Colour) {
  const [x, y] = [a - 0.9 * size * Math.cos(steer), b + 0.9 * size * Math.sin(steer)];
  const z = 0.7 + size * 0.3;
  o.beam([a, b, z], [x, y, z], 0.44 * size, c, PATTERN.plain, 0.5);
}

/** The paint of who pays for it, over the nose and along the engine: every racer has another one. */
const SPONSORS: readonly Colour[] = [
  [236, 236, 240],
  [250, 206, 60],
  [40, 38, 48],
  [226, 60, 54],
  [70, 196, 214],
  [246, 130, 52],
];
/** One that stands out on the paint of the hull. */
function sponsor(c: Colour, dice = 0): Colour {
  const from = Math.floor(((dice * 7919 * 3) % 1) * SPONSORS.length);
  for (let k = 0; k < SPONSORS.length; k++) {
    const s = SPONSORS[(from + k) % SPONSORS.length] as Colour;
    if (Math.abs(s[0] - c[0]) + Math.abs(s[1] - c[1]) + Math.abs(s[2] - c[2]) > 170) return s;
  }
  return WHITE;
}

export const RACER_SHAPES: Record<string, Shape> = {
  // Two narrow hulls with air between them. Its floor is a wing, and that is what makes it go over.
  "tunnel-vision"(o, v, c, steer, { dice }) {
    const [l, w] = [v.long / 2, v.wide / 2];
    const paint = sponsor(c, dice);
    for (const s of [-1, 1]) {
      const side = (inner: number, outer = w): readonly [number, number] =>
        s > 0 ? [inner, outer] : [-outer, -inner];
      o.box([-l + 0.1, 1.2], side(0.56), [0, 0.52], c);
      // Those points in front of it are the pickles.
      o.box([1.2, 1.9], side(0.66, w - 0.03), [0, 0.5], c);
      o.box([1.9, 2.4], side(0.74, w - 0.08), [0, 0.46], c);
      o.box([2.4, l], side(0.82, w - 0.12), [0, 0.4], paint);
      o.box([-1.9, -0.5], side(0.62, w - 0.06), [0.52, 0.54], paint);
      o.round(0.75, s * 0.8, 0.21, [0.52, 0.55], against(c));
    }
    o.box([-l + 0.2, 0.9], [-0.56, 0.56], [0.24, 0.5], darker(c, 0.72));
    o.box([-0.75, 0.95], [-0.44, 0.44], [0.5, 0.7], WHITE);
    o.box([-0.6, 0.5], [-0.33, 0.33], [0.7, 0.71], SEAT);
    o.box([0.45, 0.95], [-0.4, 0.4], [0.7, 1.02], GLASS, PATTERN.plain, 0.72);
    o.box([-2.1, -0.75], [-0.34, 0.34], [0.5, 1.02], c);
    o.box([-2.1, -0.75], [-0.08, 0.08], [1.02, 1.05], paint);
    hangs(o, -l + 0.1, 0, steer, 1.1, IRON);
  },
  // As long as a bus and hardly wider than a car: nearly all of it is bow.
  "sea-ya"(o, v, c, steer, { dice }) {
    const l = v.long / 2;
    const high = 0.98;
    dart(o, v.long, v.wide, high, c, -0.05);
    const stripe = sponsor(c, dice);
    for (const b of [-0.34, 0.34]) {
      o.box([0.5, 3.9], [b - 0.11, b + 0.11], [high, high + 0.03], stripe);
    }
    o.box([4.1, 4.9], [-0.2, 0.2], [high - 0.08, high], stripe);
    o.box([-3.2, -0.2], [-0.98, 0.98], [high, high + 0.03], SEAT);
    o.box([-0.25, 0.35], [-0.96, 0.96], [high, high + 0.5], GLASS, PATTERN.plain, high + 0.08);
    for (const [a, b] of seatsOf(v).at) {
      o.box([a - 0.34, a + 0.28], [b - 0.33, b + 0.33], [high + 0.03, high + 0.24], WHITE);
      o.box([a - 0.44, a - 0.3], [b - 0.33, b + 0.33], [high + 0.03, high + 0.62], WHITE);
    }
    // The lid over what makes the noise, with a wing above it.
    o.box([-l + 0.5, -3.4], [-1, 1], [high, high + 0.16], darker(c, 0.7));
    const lid = [high + 0.16, high + 0.2] as const;
    for (const a of [-5, -4.4, -3.8]) o.box([a, a + 0.3], [-0.7, 0.7], lid, IRON);
    for (const b of [-1.05, 1.05]) o.box([-3.9, -3.6], [b - 0.06, b + 0.06], [high, 1.75], c);
    o.box([-4.1, -3.4], [-1.16, 1.16], [1.75, 1.83], c);
    for (const b of [-0.72, 0, 0.72]) hangs(o, -l, b, steer, 1.05, WHITE);
  },
  // A tub with a V8 behind two seats, and a cage for when it leaves the water.
  "shallow-grave"(o, v, c, steer, { dice }) {
    const l = v.long / 2;
    dart(o, v.long, v.wide, 0.56, c, 0.3);
    const stripe = sponsor(c, dice);
    for (const b of [-0.6, 0.6]) o.box([-1.9, 0.8], [b - 0.1, b + 0.1], [0.56, 0.59], stripe);
    o.box([-0.45, 0.75], [-0.68, 0.68], [0.56, 0.58], SEAT);
    for (const [a, b] of seatsOf(v).at) {
      o.box([a - 0.24, a + 0.24], [b - 0.27, b + 0.27], [0.58, 0.74], IRON);
      o.box([a - 0.36, a - 0.24], [b - 0.27, b + 0.27], [0.58, 1.15], IRON);
    }
    o.box([1, 1.5], [-0.3, 0.3], [0.52, 0.55], against(c));
    o.box([-1.6, -0.55], [-0.36, 0.36], [0.56, 0.98], IRON);
    for (const b of [-0.3, 0.3]) o.box([-1.5, -0.65], [b - 0.1, b + 0.1], [0.98, 1.1], CHROME);
    for (const b of [-0.56, 0.56]) o.beam([-0.7, b, 0.86], [-2, b, 1], 0.12, CHROME);
    const cage: Colour = darker(c, 0.85);
    for (const b of [-0.7, 0.7]) {
      o.beam([-0.5, b, 0.56], [-0.42, b * 0.86, 1.58], 0.09, cage);
      o.beam([0.85, b, 0.56], [0.4, b * 0.86, 1.56], 0.09, cage);
      o.beam([-0.42, b * 0.86, 1.56], [0.4, b * 0.86, 1.56], 0.09, cage);
    }
    for (const a of [-0.42, 0.4]) o.box([a - 0.05, a + 0.05], [-0.6, 0.6], [1.52, 1.61], cage);
    const [x, y] = [Math.cos(steer), Math.sin(steer)];
    o.beam([-l, 0, 0.3], [-l - 0.3 * x, 0.3 * y, 0.3], 0.26, IRON);
  },
  "jet-lag"(o, v, c, steer, { dice }) {
    const l = v.long / 2;
    dart(o, v.long, v.wide, 0.4, c, 0.02);
    dart(o, v.long + 0.05, v.wide + 0.06, 0.24, sponsor(c, dice), 0.02);
    // Where their feet stand.
    for (const b of [-0.4, 0.4]) o.box([-1.4, 0.35], [b - 0.11, b + 0.11], [0.4, 0.42], SEAT);
    o.box([-1.35, 0.15], [-0.23, 0.23], [0.4, 0.84], SEAT);
    o.box([-1.35, -1.2], [-0.21, 0.21], [0.84, 0.94], against(c));
    o.box([0.15, 1.05], [-0.32, 0.32], [0.4, 0.98], c, PATTERN.plain, 0.56);
    o.box([0.3, 0.95], [-0.08, 0.08], [0.72, 0.8], against(c), PATTERN.plain, 0.68);
    const [x, y] = [Math.cos(steer * 0.8), Math.sin(steer * 0.8)];
    o.beam([0.2 + y * 0.42, 0.42 * x, 1.02], [0.2 - y * 0.42, -0.42 * x, 1.02], 0.08, CHROME);
    o.box([-l - 0.12, -l], [-0.14, 0.14], [0.12, 0.34], IRON);
  },
};
