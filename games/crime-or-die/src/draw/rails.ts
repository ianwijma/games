/** The railing round a deck that somebody can walk on: see `play/decks.ts`. */
import { vehicleOf } from "../drive/vehicles";
import { planOf } from "../play/decks";
import type { Colour, Solids } from "./solids";

/** Metres between two posts, and how high the bar on top of them is. */
const [POSTS, HIGH] = [3.4, 0.95] as const;

/** `o` stands in the middle of the boat, on the water. */
export function drawRailing(o: Solids, name: string, c: Colour) {
  const plan = planOf(vehicleOf(name));
  if (!plan) return;
  const z = plan.deck;
  for (const { a, b, long, wide, turn } of plan.rails) {
    // Those across the boat are wide and not long.
    const across = wide > long;
    const half = (across ? wide : long) / 2;
    const [ex, ey] = across ? [0, half] : [Math.cos(turn) * half, Math.sin(turn) * half];
    o.beam([a - ex, b - ey, z + HIGH], [a + ex, b + ey, z + HIGH], 0.1, c);
    const many = Math.max(1, Math.round((half * 2) / POSTS));
    for (let k = 0; k <= many; k++) {
      const t = (k / many) * 2 - 1;
      const [pa, pb] = [a + ex * t, b + ey * t];
      o.box([pa - 0.05, pa + 0.05], [pb - 0.05, pb + 0.05], [z, z + HIGH], c);
    }
  }
}
