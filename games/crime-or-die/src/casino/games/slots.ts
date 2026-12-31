/** The slot machine, for who does not play it. How it is played: `slots.ts` one folder up. */
import type { GameDef } from "../gamedef";
import type { SlotsView } from "../slots";
import { BEFORE, round } from "../stools";

export const SLOTS: GameDef<SlotsView> = {
  label: "Slot machine",
  at: {
    bandit: { stools: BEFORE },
    slot: { stools: BEFORE },
    slotring: { stools: round(6, 1.68) },
  },
  // Many small things pay for one card, and it shows each of them itself: see `designer/slots`.
  takings: (t) => ({ round: t.paid, won: t.won, bet: t.bought?.price ?? 0 }),
  spills: (house) => house.gives(house.spill),
};
