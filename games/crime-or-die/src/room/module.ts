import type { RealtimeGameModule } from "@games/react";
import { GENERATOR_VERSION } from "../map/index";
import { Board } from "./Board";
import type { LiveCity } from "./city";
import type { Config } from "./config";
import { type Action, type Gone, game, type Head, MOST_PLAYERS, type Scratch } from "./game";
import { COLOURS } from "./page";
import { Settings } from "./Settings";
import type { Controls, Snapshot, TownEvent } from "./wire";

/** What the site mounts, in PR previews and `next dev` only: see `apps/web/app/crime-or-die`. */
export const crimeOrDie: RealtimeGameModule<
  Head,
  Controls,
  Action,
  Config,
  Snapshot,
  TownEvent,
  Scratch,
  LiveCity,
  Gone
> = {
  kind: "realtime",
  definition: game,
  title: "Crime or Die",
  description: "One city, up to 8 friends, and every car is yours. 1 to 8 players.",
  Board,
  Settings,
  lobby: { seats: MOST_PLAYERS, minPlayers: () => 1 },
  generatorVersion: GENERATOR_VERSION,
  seatColours: COLOURS.map((c) => `rgb(${c.join(" ")})`),
  createWorker: () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
};
