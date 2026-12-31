/** Baccarat, for who does not play it. How it is played: `baccarat.ts` one folder up. */
import type { BaccaratView } from "../baccaratview";
import type { GameDef } from "../gamedef";
import { row } from "../stools";
import { nothing } from "../takings";

export const BACCARAT: GameDef<BaccaratView> = {
  label: "Baccarat",
  at: { baccarat: { stools: row([-1.4, -0.7, 0, 0.7, 1.4], -0.72), dealer: 0.35 } },
  // Whoever takes their money halfway has it at once, and at the end that is no second win.
  takings: (t) => (t.got > 0 ? { round: t.round, won: t.got, bet: t.put } : nothing(t.round)),
};
