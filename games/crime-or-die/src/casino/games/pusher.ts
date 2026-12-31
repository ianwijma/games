/** The coin pusher, for who does not play it. How it is played: `pusher.ts` one folder up. */
import type { GameDef } from "../gamedef";
import type { PusherView } from "../pusherview";
import { round, row } from "../stools";
import { nothing } from "../takings";

export const PUSHER: GameDef<PusherView> = {
  label: "Coin pusher",
  at: {
    pusher: { stools: row([0], -0.72), stands: true },
    roundpusher: { stools: round(6, 1.28), stands: true },
    pennycarousel: { stools: round(12, 2.18), stands: true },
  },
  // Its coins fall where they fall: see `designer/pusher`.
  takings: (t) => nothing(t.round),
};
