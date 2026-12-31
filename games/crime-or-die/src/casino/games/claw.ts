/** The claw machine, for who does not play it. How it is played: `claw.ts` one folder up. In an arcade everybody stands. */
import type { ClawView } from "../claw";
import type { GameDef } from "../gamedef";
import { prizeOf } from "../prizes";
import { row } from "../stools";

export const CLAW: GameDef<ClawView> = {
  label: "Claw machine",
  at: {
    claw: { stools: row([0], -0.76), stands: true },
    claws: { stools: row([-0.5, 0.5], -0.76), stands: true },
    evidence: { label: "Evidence locker", stools: row([0], -0.76), stands: true },
    giantclaw: { label: "Giant claw", stools: row([0], -1.52), stands: true },
  },
  takings: (t) => {
    // What came out is worth something, also when they keep it. Two things in one play are two wins, and each of them counts as
    // soon as it is known what became of it.
    const known = t.got.filter(([, sold]) => sold !== null);
    return {
      ...{ round: t.out - (t.got.length - known.length), bet: t.price },
      won: known.reduce((sum, [prize]) => sum + prizeOf(prize).pays, 0),
    };
  },
};
