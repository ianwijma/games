/** Tin Crooks, for who does not play it. How it is played: `crooks.ts` one folder up. */
import type { CrooksView } from "../crooksview";
import type { GameDef } from "../gamedef";
import { row } from "../stools";
import { nothing } from "../takings";

export const RACE: GameDef<CrooksView> = {
  label: "Tin Crooks",
  at: {
    horserace: { stools: row([-2, -1.2, -0.4, 0.4, 1.2, 2], -1) },
    derby: { stools: row([-0.5, 0.5], -0.76), stands: true },
  },
  // Also while the others still run: whoever takes their money has it.
  takings: (t) => (t.over ? { round: t.round, won: t.won, bet: t.put } : nothing(t.round)),
};
