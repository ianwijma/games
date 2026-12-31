/** No Brakes, for who does not play it. How it is played: `brakes.ts` one folder up. */
import type { BrakesView } from "../brakesview";
import type { GameDef } from "../gamedef";
import { row } from "../stools";

export const BRAKES: GameDef<BrakesView> = {
  label: "No Brakes",
  at: {
    arcadegame: { stools: row([0], -0.76), stands: true },
    racer: { stools: row([0], -0.6) },
    racers: { stools: row([-1.5, -0.5, 0.5, 1.5], -0.55) },
    moto: { stools: row([0], -0.5) },
  },
  takings: (t) => ({ round: t.round, won: t.paid, bet: t.price }),
};
