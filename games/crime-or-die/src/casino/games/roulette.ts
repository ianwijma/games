/** Roulette, for who does not play it. How it is played: `board.ts` one folder up. */
import type { BoardView } from "../boardview";
import type { GameDef } from "../gamedef";
import { round, row } from "../stools";
import { nothing } from "../takings";

export const ROULETTE: GameDef<BoardView> = {
  label: "Roulette",
  at: {
    roulette: { stools: row([-1.05, -0.5, 0.05, 0.6], -0.78), dealer: 0.35 },
    robotroulette: { stools: round(8, 1.32, 0.2) },
  },
  // Only a win when everybody has seen the ball lie still.
  takings: (t) =>
    t.phase === "paid" ? { round: t.round, won: t.won, bet: t.decided } : nothing(t.round),
};
