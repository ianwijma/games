import { type Dice, type Game, hasJackpot, jokerHelps, type Machine } from "@games/wheels/slots";

/** The bundler replaces this. True in `next dev` and in the preview of a pull request, never in a release. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

/**
 * A jackpot comes about once in 11 cards, and nobody plays that long to see whether it looks good. So a preview has
 * a button for it. `scripts/check-test-tools.mjs` proves that a release has none of this.
 */
export const TESTING = process.env.NEXT_PUBLIC_TEST_TOOLS === "1";

/** What the next pull brings: the jackpot, or a square that is only ready because of a joker. */
export type Rigged = "jackpot" | "joker";

/** The same game after a pull that brings it, of all the drums. As it was when that cannot be. */
export function rig(m: Machine, before: Game, what: Rigged, dice: Dice): Game {
  const game = { ...before, held: before.held.map(() => false) };
  if (what === "jackpot") {
    const signs = m.jackpot?.shows;
    if (!signs) return before;
    const at = m.strips.map((strip, i) => Math.max(0, strip.indexOf(signs[i] ?? 0)));
    return { ...game, at, hit: 0 };
  }
  const middle = Math.floor(m.strips.length / 2);
  for (let n = 0; n < 5000; n++) {
    const at = m.strips.map((strip, i) =>
      i === middle && m.joker !== null ? strip.indexOf(m.joker) : Math.floor(dice() * strip.length),
    );
    const next = { ...game, at };
    if (jokerHelps(m, next)?.drum === middle && !hasJackpot(m, next)) return next;
  }
  return before;
}
