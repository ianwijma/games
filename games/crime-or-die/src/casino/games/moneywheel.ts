/** The money wheel, for who does not play it. How it is played: `wheel.ts` one folder up, and `wheelcolours.ts` and `wheelstay.ts`. */
import type { GameDef } from "../gamedef";
import { row } from "../stools";
import type { ColoursView } from "../wheelcoloursview";
import type { StayView } from "../wheelstayview";

export const MONEYWHEEL: GameDef<ColoursView | StayView> = {
  label: "Money wheel",
  at: { moneywheel: { stools: row([-0.75, -0.25, 0.25, 0.75], -1.05), stands: true } },
  // Money that only grows on the wheel is not theirs yet. It counts every time that they got some.
  takings: (t) => ({ round: t.round, won: t.won, bet: t.bet }),
};
