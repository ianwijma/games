import type { RealtimeGameModule } from "@games/react";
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
  description: "Drop in, loot up and be the last token standing. 2 to 20 players.",
  Board,
  Settings,
  Preferences: TipsPreference,
  createWorker: () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
};
