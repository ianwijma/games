/** A container ship, as `play/vessel.ts` has its plan: somebody can walk between all of this. */
import { type Colour, PATTERN, type Solids } from "../../draw/solids";
import { BOX_PAINT, type Rgb } from "../../drive/vehicles";
import { BOX, HELM, HOUSE, halfAt, LADDER, RAILS, SHIP, stacksOf } from "../../play/vessel";

const [DECK, HATCH, RAIL, PAPER, GLASS, DARK]: Colour[] = [
  [96, 88, 96],
  [122, 72, 58],
  [206, 206, 196],
  [176, 172, 166],
  [38, 52, 78],
  [44, 42, 52],
];
const [YELLOW, WARM, ORANGE, KEEL]: Colour[] = [
  [236, 190, 60],
  [255, 226, 160],
  [214, 104, 44],
  [120, 48, 44],
];

export interface ShipDress {
  colour: Rgb;
  dice: number;
  /** From far away: no railing and no small things. */
  plain?: boolean;
  /** Containers that are not there any more, by their number in `stacksOf`: how many levels are left. */
  left?: ReadonlyMap<number, number>;
  /** It burns, so its railing is gone. */
  open?: boolean;
  /** One end of it comes up out of the water, so you see what is below that. */
  keel?: boolean;
}

type Pen = Pick<Solids, "box" | "beam" | "round">;
type Ends = readonly [number, number];
/** Where it breaks, in metres along the ship: between two rows of containers. */
const CUT = -1.4;
/** What each half of it is, and its middle: 0 is the stern. */
export const HALVES = [
  { from: -SHIP.long / 2, to: CUT, middle: (CUT - SHIP.long / 2) / 2 },
  { from: CUT, to: SHIP.long / 2, middle: (CUT + SHIP.long / 2) / 2 },
] as const;
/** Draws only what lies on one half, and counts from the middle of that. */
function only(o: Solids, { from, to, middle }: (typeof HALVES)[number]): Pen {
  const [lo, hi] = [from - 0.5, to + (to === CUT ? 0 : 0.5)];
  return {
    box([a0, a1], b, z, colour, pattern, far) {
      const [p, q] = [Math.max(lo, a0), Math.min(hi, a1)];
      if (q > p) o.box([p - middle, q - middle], b, z, colour, pattern, far);
    },
    beam([a0, b0, z0], [a1, b1, z1], thick, colour, pattern, high) {
      const long = a1 - a0;
      const at = (a: number) => (long === 0 ? 0 : Math.min(1, Math.max(0, (a - a0) / long)));
      const [s, t] = long === 0 ? [0, 1] : [at(lo), at(hi)];
      if (long === 0 ? a0 < lo || a0 > hi : t <= s) return;
      const on = (k: number): [number, number, number] => [
        a0 + long * k - middle,
        b0 + (b1 - b0) * k,
        z0 + (z1 - z0) * k,
      ];
      o.beam(on(s), on(t), thick, colour, pattern, high);
    },
    round(a, b, r, z, colour) {
      if (a > lo && a < hi) o.round(a - middle, b, r, z, colour);
    },
  };
}
/** One half of it. `o` stands in the middle of that half. */
export function drawHalf(o: Solids, n: 0 | 1, dress: ShipDress) {
  const half = HALVES[n];
  hull(only(o, half), { ...dress, open: true, keel: true });
  // Where it broke: decks and beams that stick out, and it is dark in there.
  const way = n === 0 ? 1 : -1;
  const end = CUT - half.middle;
  const out = (from: number, to: number): Ends =>
    way > 0 ? [end + from, end + to] : [end - to, end - from];
  o.box(out(0, 0.12), [-10.7, 10.7], [0.2, SHIP.deck - 0.2], DARK as Colour);
  for (const [k, z] of [0.4, 2.3, 4.2, SHIP.deck - 0.35].entries()) {
    for (let i = 0; i < 9; i++) {
      const roll = (Math.sin(i * 12.9 + k * 78.2 + n * 37.7 + dress.dice * 9) * 43758.5) % 1;
      const long = 0.4 + Math.abs(roll) * 2.2;
      const b = -10.8 + i * 2.4;
      const steel = (k === 3 ? DECK : dress.colour) as Colour;
      o.box(out(0, long), [b, b + 2.4], [z, z + 0.3], steel);
    }
  }
}

/** `o` stands in the middle of the ship, on the water. */
export const drawShip = (o: Solids, dress: ShipDress) => hull(o, dress);
function hull(o: Pen, dress: ShipDress) {
  const { colour, dice, plain = false, left, open = false, keel = false } = dress;
  const c = colour as Colour;
  if (keel) {
    for (let a = -SHIP.long / 2; a < SHIP.long / 2 - 1; a += 5.5) {
      const half = Math.min(SHIP.wide / 2 - 0.4, halfAt(a + 3));
      o.box([a, a + 5.5], [-half, half], [-3.4, 0], KEEL as Colour);
    }
  }
  const z = SHIP.deck;
  // Exactly below its deck: where that is still wide a hull as of a small boat is narrow already (feedback 314).
  const back = -SHIP.long / 2;
  for (let a = back; a < SHIP.bow; a += 11.125) {
    const to = Math.min(SHIP.bow, a + 11.125);
    o.box([a, to], [-SHIP.wide / 2, SHIP.wide / 2], [0, z], c);
  }
  const step = (SHIP.long / 2 - SHIP.bow) / 14;
  for (let k = 0; k < 14; k++) {
    const a = SHIP.bow + k * step;
    const half = halfAt(a);
    o.box([a, a + step], [-half, half], [0, z], c);
  }
  // The deck, a bit smaller than the hull, so its edge shows as a line of paint.
  for (let a = -52.4; a < SHIP.bow; a += 11.05) {
    o.box([a, Math.min(SHIP.bow, a + 11.05)], [-10.6, 10.6], [z, z + 0.03], DECK as Colour);
  }
  for (let k = 0; k < 6; k++) {
    const [p, q] = [36 + k * 2.75, 36 + (k + 1) * 2.75];
    const half = halfAt(q) - 0.5;
    if (half > 0.4) o.box([p, q], [-half, half], [z, z + 0.03], DECK as Colour);
  }
  o.box([28.5, 34.5], [-5, 5], [z, z + 0.5], HATCH as Colour, PATTERN.ribs);

  stacksOf(dice).forEach(({ a, b, high, dice: own }, k) => {
    const levels = left?.get(k) ?? high;
    const [l, w] = [BOX.long / 2, BOX.wide / 2];
    for (let n = 0; n < levels; n++) {
      const from = z + n * BOX.high;
      const paint = BOX_PAINT[Math.floor(((own + n * 0.37) % 1) * BOX_PAINT.length)] as Colour;
      o.box([a - l, a + l], [b - w, b + w], [from, from + BOX.high - 0.06], paint, PATTERN.ribs);
    }
  });

  // The tower: cabins below, and the bridge with a window all round on top of it.
  const { a0, a1, b0, b1, high } = HOUSE;
  const top = z + high;
  o.box([a0, a1], [b0, b1], [z, top], PAPER as Colour, PATTERN.windows);
  // Not over the path along the railing, or it would hide who walks there.
  o.box([a0 + 4.6, a1 - 0.4], [b0 + 0.3, b1 - 0.3], [top, top + 0.3], PAPER as Colour);
  o.box([a0 + 5, a1 - 0.8], [-6.4, 6.4], [top + 0.3, top + 1.9], GLASS as Colour);
  o.box([a0 + 4.8, a1 - 0.6], [-6.8, 6.8], [top + 1.9, top + 2.1], PAPER as Colour);
  o.box([a0 + 0.8, a0 + 3.4], [-2, 2], [top, top + 2.8], c);
  o.box([a0 + 1.1, a0 + 3.1], [-1.7, 1.7], [top + 2.8, top + 2.95], DARK as Colour);
  // On its roof: a radar, two lifeboats and what every roof has.
  o.box([a1 - 3.2, a1 - 2.8], [-1.6, 1.6], [top + 2.5, top + 2.8], c);
  o.box([a1 - 3.2, a1 - 2.8], [-0.2, 0.2], [top + 2.1, top + 2.5], DARK as Colour);
  for (const side of [-1, 1]) {
    const mid = side * 6;
    o.box([a0 + 0.7, a0 + 4.2], [mid - 0.8, mid + 0.8], [top, top + 0.9], ORANGE as Colour);
    o.box([a0 + 1.2, a0 + 3.6], [mid - 0.45, mid + 0.45], [top + 0.9, top + 1.1], RAIL as Colour);
  }
  // Its door, and a mat before it: there somebody can take the wheel.
  o.box([a1, a1 + 0.08], [-0.75, 0.75], [z, z + 2.2], WARM as Colour, PATTERN.light);
  const mat = [HELM.a - 0.9, HELM.a + 0.9] as [number, number];
  o.box(mat, [-1.1, 1.1], [z + 0.03, z + 0.06], YELLOW as Colour, PATTERN.stripes);

  // Ladders on both sides, down to the water.
  for (const side of [-1, 1]) {
    const b = side * (SHIP.wide / 2 + 0.12);
    for (const a of [LADDER.a - 0.5, LADDER.a + 0.5]) {
      o.box([a - 0.08, a + 0.08], [b - 0.12, b + 0.12], [0, z + 1], YELLOW as Colour);
    }
    for (let k = 0; k < 9; k++) {
      const from = 0.4 + k * 0.66;
      o.box(
        [LADDER.a - 0.5, LADDER.a + 0.5],
        [b - 0.1, b + 0.1],
        [from, from + 0.1],
        YELLOW as Colour,
      );
    }
  }
  if (plain) return;
  for (const { a, b, long, wide, turn } of open ? [] : RAILS) {
    const [c0, s0] = [Math.cos(turn), Math.sin(turn)];
    // The two across the ship are wide and not long.
    const [ex, ey] = long >= wide ? [(c0 * long) / 2, (s0 * long) / 2] : [0, wide / 2];
    for (const up of [0.5, 1.05]) {
      o.beam([a - ex, b - ey, z + up], [a + ex, b + ey, z + up], 0.1, RAIL as Colour);
    }
    const posts = Math.max(1, Math.round(Math.max(long, wide) / 6));
    for (let k = 0; k <= posts; k++) {
      const t = (k / posts) * 2 - 1;
      const [pa, pb] = [a + ex * t, b + ey * t];
      o.box([pa - 0.06, pa + 0.06], [pb - 0.06, pb + 0.06], [z, z + 1.1], RAIL as Colour);
    }
  }
  // Winches and a mast on the bow.
  o.box([40.7, 41.3], [-0.3, 0.3], [z, z + 9], RAIL as Colour);
  o.box([40.6, 41.4], [-2, 2], [z + 7.4, z + 7.7], RAIL as Colour);
  for (const b of [-2.6, 2.6]) {
    o.box([43.6, 45.6], [b - 0.9, b + 0.9], [z, z + 1], DARK as Colour);
    o.round(44.6, b, 0.5, [z + 1, z + 1.25], YELLOW as Colour);
  }
  for (const b of [-6, 6]) o.round(-50.6, b, 0.45, [z, z + 0.9], DARK as Colour);
}

/** Where the lamps on its deck are, in metres of the ship. */
export const LAMPS = [
  [-49, 0, 13],
  [-32, 0, 15],
  [-15.8, 0, 13],
  [-1.4, 0, 13],
  [13, 0, 13],
  [30, 0, 14],
  [43, 0, 12],
] as const;
