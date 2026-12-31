/** Three dice under a dome, for who does not play it. How it is played: `dome.ts` one folder up, and the three ways of `dome*.ts`. */
import type { LiarView } from "../domeliarview";
import type { OpenView } from "../domeopenview";
import type { StreakView } from "../domestreakview";
import type { GameDef } from "../gamedef";
import { row } from "../stools";

export const DICE: GameDef<LiarView | StreakView | OpenView> = {
  label: "Three dice",
  at: { sicbo: { stools: row([-0.9, -0.3, 0.3, 0.9], -0.95), stands: true, dealer: 0.35 } },
  // Money that only grows under the dome is not theirs yet. It counts every time that they got some.
  takings: (t) => ({ round: t.round, won: t.won, bet: t.bet }),
};
