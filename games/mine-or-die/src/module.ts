import type { RealtimeGameModule } from "@games/react";
import { Board } from "./Board";
import { CHAT_LIFT } from "./client/layout";
import { game } from "./game";
import { PALETTE } from "./palette";
import type { Action, Config, Controls, Event, Scratch, Snapshot, State } from "./types";

/**
 * What the site mounts. The worker file is named here, next to the game, so the bundler finds it
 * with `new Worker(new URL(...))`; the shell starts it and ends it with the session.
 */
export const mineOrDie: RealtimeGameModule<
  State,
  Controls,
  Action,
  Config,
  Snapshot,
  Event,
  Scratch
> = {
  kind: "realtime",
  definition: game,
  title: "Mine or Die",
  // Draft line; the designer writes the final one at D1 (d157).
  description: "Dig, chop and craft together on a map you have never seen. 1 to 4 players.",
  Board,
  lobby: {
    seats: 4,
    minPlayers: () => 1,
  },
  seatColours: PALETTE,
  // The chat's closed button sits above the inventory button, clear of the hotbar (d166).
  chatLift: CHAT_LIFT,
  createWorker: () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
};
