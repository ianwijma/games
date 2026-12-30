/**
 * The ferry for cars and people (rows 493 to 496): two narrow hulls below one wide deck, the same at both ends. What you can walk on and
 * what stops you is its plan in `play/decks.ts`, and this follows that.
 */
import { LANES } from "../play/decks";
import { CRAFT, RAMP } from "../traffic/ferries";
import { drawRailing } from "./rails";
import { type Colour, PATTERN, type Solids } from "./solids";

const WHITE: Colour = [236, 238, 242];
const ASPHALT: Colour = [74, 78, 92];
const TEAL: Colour = [30, 150, 150];
const [PINK, GLASS, STEEL]: [Colour, Colour, Colour] = [
  [236, 92, 150],
  [44, 58, 82],
  [150, 154, 166],
];
const [WOOD, YELLOW, DARK]: [Colour, Colour, Colour] = [
  [176, 130, 84],
  [240, 196, 64],
  [48, 50, 62],
];

/** `down`: how far the ramp at each end is down, from 0 to 1, that of the first landing first. `o` stands in its middle, on the water. */
export function drawFerry(o: Solids, down: readonly [number, number], clock: number) {
  const { long, wide, deck } = CRAFT;
  const [l, w] = [long / 2, wide / 2];
  // The hulls. Between them you see the water.
  for (const s of [-1, 1]) {
    const [b0, b1] = [s * w, s * (w - 4)].sort((p, q) => p - q) as [number, number];
    o.box([-l + 3, l - 3], [b0, b1], [-0.2, deck - 0.25], WHITE);
    for (const end of [-1, 1]) {
      const [a0, a1] = [end * (l - 3), end * l].sort((p, q) => p - q) as [number, number];
      o.box([a0, a1], [b0 + 0.9, b1 - 0.9], [-0.1, deck - 0.25], WHITE);
    }
    // A stripe along its side.
    o.box([-l + 3, l - 3], [s * w - 0.06, s * w + 0.06], [0.35, 0.7], TEAL);
  }
  // The deck: asphalt for the cars, wood for who walks.
  o.box([-l, l], [-w, w], [deck - 0.25, deck - 0.02], STEEL);
  o.box([-l, l], [-LANES.half, LANES.half], [deck - 0.02, deck], ASPHALT);
  for (const s of [-1, 1]) {
    const [b0, b1] = [s * (LANES.half + 0.05), s * w].sort((p, q) => p - q) as [number, number];
    o.box([-l, l], [b0, b1], [deck - 0.02, deck + 0.01], WOOD, PATTERN.planks);
  }
  const edge = LANES.half - 0.25;
  for (const b of [-edge, edge]) {
    o.box([-l, l], [b - 0.07, b + 0.07], [deck, deck + 0.01], YELLOW);
  }
  const between = ((LANES.at[1] ?? 0) + (LANES.at[2] ?? 0)) / 2;
  for (const b of [-between, between]) {
    for (let a = -l + 2; a < l - 2; a += 4) {
      o.box([a, a + 2], [b - 0.07, b + 0.07], [deck, deck + 0.01], WHITE);
    }
  }
  // Benches, back to back with the railing, and a sun roof over some of them.
  for (const [b, all] of [
    [7.6, [-22, -14, 10, 18]],
    [-7.6, [-22, -14, -5, 4, 12, 20]],
  ] as const) {
    for (const a of all) {
      o.box([a, a + 5], [b - 0.3, b + 0.3], [deck + 0.3, deck + 0.45], TEAL);
      const back = b + Math.sign(b) * 0.28;
      o.box([a, a + 5], [back - 0.05, back + 0.05], [deck + 0.45, deck + 0.95], TEAL);
    }
  }
  // The wheelhouse, with a window all round, a mast, and a wand on its roof.
  o.box([-4, 4], [6.7, 8.4], [deck, deck + 2.7], WHITE);
  o.box([-4.05, 4.05], [6.65, 8.45], [deck + 1.3, deck + 2.1], GLASS);
  o.box([-4.3, 4.3], [6.5, 8.6], [deck + 2.7, deck + 2.85], TEAL);
  o.beam([-1.5, 7.55, deck + 3], [2.2, 7.55, deck + 3.5], 0.14, YELLOW);
  const glow = 0.5 + 0.5 * Math.sin(clock * 3);
  o.round(2.4, 7.55, 0.42 + glow * 0.1, [deck + 3.2, deck + 3.8], PINK, PATTERN.light);
  o.round(-3, 7.55, 0.35, [deck + 2.85, deck + 3.6], DARK);
  drawRailing(o, CRAFT.name, WHITE);
  // At both ends a gate that is shut at sea, and a ramp that stands up behind it.
  for (const [k, end] of [-1, 1].entries()) {
    const low = down[k] ?? 0;
    const a = end * (l - 0.3);
    if (low < 0.5) {
      const bar: Colour = PINK;
      o.beam([a, -w + 0.2, deck + 0.95], [a, w - 0.2, deck + 0.95], 0.14, bar);
      for (let b = -w + 0.2; b <= w; b += 2.05) {
        o.box([a - 0.05, a + 0.05], [b - 0.05, b + 0.05], [deck, deck + 0.95], WHITE);
      }
    }
    // It turns on the edge of the deck: straight up at sea, and down on the concrete at a landing.
    const angle = (1 - low) * 1.35;
    const [out, up] = [Math.cos(angle) * RAMP.long, Math.sin(angle) * RAMP.long];
    const parts = 8;
    for (let n = 0; n < parts; n++) {
      const [s0, s1] = [n / parts, (n + 1) / parts];
      const fall = (s: number) => deck + up * s - low * deck * s;
      const [p, q] = [l + out * s0, l + out * s1];
      const [a0, a1] = end > 0 ? [p, q] : [-q, -p];
      // Every part goes on where the one before it ends, or you look through it.
      const [z, top] = [fall(s0), fall(s1)].sort((i, j) => i - j) as [number, number];
      const high = Math.max(0.1, top + 0.08);
      o.box([a0, a1], [-RAMP.half, RAMP.half], [Math.max(0, z - 0.06), high], ASPHALT);
      if (n % 2 === 0) o.box([a0, a1], [-0.9, 0.9], [high, high + 0.01], YELLOW);
    }
  }
}
