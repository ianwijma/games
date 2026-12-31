/** Two dice, for who does not play it. How it is played: `dice.ts` one folder up. */
import type { DiceTableView } from "../dice";
import type { GameDef } from "../gamedef";
import { row } from "../stools";
import { nothing } from "../takings";

export const CRAPS: GameDef<DiceTableView> = {
  label: "Two dice",
  at: {
    craps: { stools: row([-1.5, -0.9, -0.3, 0.3, 0.9, 1.5], -1.1), stands: true, dealer: 0.35 },
  },
  takings: (t) => {
    // Every throw is a result of its own, and so is every time that they took their money: those are counted down.
    if (t.took > 0) return { round: -t.jumps, won: t.took, bet: t.put };
    // A bet that only grows is not theirs yet.
    return t.phase === "told" && t.way === "number"
      ? { round: t.thrown, won: Math.max(0, t.bet + t.gain), bet: t.bet }
      : nothing(t.thrown);
  },
};
