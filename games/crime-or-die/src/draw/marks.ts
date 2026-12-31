/** What says where somebody who plays is: an arrow, a ring, a cross when they are down, and their head out of a bin. */
import type { Look } from "../people/folk";
import { type Colour, PATTERN, type Solids } from "./solids";

/** A ring of their own colour under them, so you find each other in a crowd. */
export function ringOf(o: Solids, colour: Colour, z: number) {
  for (let k = 0; k < 8; k++) {
    const way = (k / 8) * Math.PI * 2;
    const [a, b] = [Math.cos(way) * 0.72, Math.sin(way) * 0.72];
    o.box([a - 0.14, a + 0.14], [b - 0.14, b + 0.14], [z + 0.04, z + 0.08], colour, PATTERN.light);
  }
}
const HELP: Colour = [255, 70, 66];
/** A red cross in the air over somebody who needs help. It lies flat: you look at it from above. */
export function cross(o: Solids, z: number) {
  for (const [a, b] of [
    [0.62, 0.21],
    [0.21, 0.62],
  ] as const) {
    o.box([-a - 0.13, a + 0.13], [-b - 0.13, b + 0.13], [z, z + 0.05], [255, 244, 240]);
    o.box([-a, a], [-b, b], [z + 0.05, z + 0.1], HELP, PATTERN.light);
  }
}
/**
 * Somebody who hides in a big bin (feedback 356): their head and their hands, in the half that the lid leaves open. What lay in
 * there hangs over their hair, so you find yourself back. The bin itself is in `props.ts`, with the same measures.
 */
export function peeks(o: Solids, { skin, hair, head, top }: Look, clock: number) {
  // Now and then they duck a bit.
  const up = Math.max(0, Math.min(1, 1.6 + 1.9 * Math.sin(clock * 0.9)));
  const z = 1.14 + 0.32 * up;
  const cover: Colour = head === "bald" ? [...skin] : [...hair];
  o.box([-0.26, 0.26], [-0.62, -0.14], [z, z + 0.2], [...skin]);
  o.box([-0.28, 0.28], [-0.46, -0.1], [z + 0.14, z + 0.3], cover);
  // Both hands on the edge.
  for (const a of [-0.56, 0.56]) {
    o.box([a - 0.12, a + 0.12], [-0.82, -0.6], [1.2, 1.36], [...top]);
    o.box([a - 0.1, a + 0.1], [-0.7, -0.52], [1.3, 1.42], [...skin]);
  }
  // Eyes that look round, wide open.
  const look = Math.sin(clock * 1.7) * 0.05;
  for (const a of [-0.13, 0.13]) {
    const wide = up > 0.35 ? 0.11 : 0.03;
    o.box([a - 0.11, a + 0.11], [-0.6, -0.6 + wide * 1.7], [z + 0.2, z + 0.24], [250, 250, 244]);
    if (up <= 0.35) continue;
    const [p0, p1] = [a - 0.05 + look, a + 0.05 + look];
    o.box([p0, p1], [-0.58, -0.47], [z + 0.24, z + 0.27], [24, 20, 30]);
  }
  // The skin of a banana.
  const peel: Colour = [250, 214, 70];
  o.box([-0.07, 0.07], [-0.36, -0.22], [z + 0.3, z + 0.38], peel);
  for (const [a0, a1, b0, b1] of [
    [-0.32, -0.05, -0.34, -0.25],
    [0.05, 0.32, -0.33, -0.24],
    [-0.05, 0.05, -0.26, -0.04],
  ] as const) {
    o.box([a0, a1], [b0, b1], [z + 0.29, z + 0.34], peel);
  }
}
export function arrow(o: Solids, z: number, colour: Colour) {
  for (const b of [-1, 1]) {
    o.beam([-0.9, b * 0.9, z], [0.8, 0, z], 0.36, colour, PATTERN.light, 0.12);
  }
}
