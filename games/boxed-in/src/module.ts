import type { RealtimeGameModule } from "@games/react";
import { PLAYER_STYLES } from "./art/sprites";
import { Board } from "./Board";
import { TipsPreference } from "./client/Preferences";
import { game } from "./game";
import type { Action, Config, Controls, Event, Scratch, Snapshot, State } from "./rules/types";
import { Settings } from "./Settings";

/**
 * What the site mounts. The worker file is named here, next to the game, so the bundler finds it
 * with `new Worker(new URL(...))`; the shell starts it and ends it with the session.
 */
export const boxedIn: RealtimeGameModule<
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
  title: "Boxed In",
  description:
    "Drop in, loot up and be the last token standing. 1 to 20 players, bots fill the empty seats.",
  Board,
  Settings,
  lobby: {
    seats: 20,
    minPlayers: (config) => (config.bots === true ? 1 : 2),
    openSeat: (config) =>
      config.bots === true ? { label: "Bot", hint: "Empty seats will be bots" } : null,
  },
  Preferences: TipsPreference,
  seatColours: PLAYER_STYLES.map((style) => style.colour),
  createWorker: () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
};
