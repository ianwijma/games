import type { RealtimeGameModule } from "@games/react";
import { GENERATOR_VERSION } from "../map/index";
import { Board } from "./Board";
import type { LiveCity } from "./city";
import type { Config } from "./config";
import {
  type Action,
  type Gone,
  game,
  type Head,
  lobbyOf,
  MOST_PLAYERS,
  type Scratch,
} from "./game";
import { COLOURS } from "./page";
import { RoomSettings, Settings } from "./Settings";
import type { Controls, Snapshot, TownEvent } from "./wire";
import { WorldMap } from "./worldmap";

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

/** The colours of `designer.css`, for what the shell draws over this game. */
const LOOK = {
  ink: "#f3ecf7",
  soft: "#b9aac6",
  panel: "#1d1629",
  raised: "#2b2139",
  line: "#43355a",
  amber: "#f0ad4a",
};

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
  description: "Rob a pixel city and bank the quota before nightfall. 1 to 8 players, co-op.",
  Board,
  Settings,
  RoomSettings,
  WorldMap,
  lobby: { seats: MOST_PLAYERS, minPlayers: () => 1 },
  savedLobby: lobbyOf,
  generatorVersion: GENERATOR_VERSION,
  seatColours: COLOURS.map((c) => `rgb(${c.join(" ")})`),
  chatTheme: {
    panel: LOOK.panel,
    text: LOOK.ink,
    muted: LOOK.soft,
    border: LOOK.line,
    input: LOOK.raised,
    inputText: LOOK.ink,
    accent: LOOK.amber,
    button: LOOK.raised,
  },
  // The slips over the game: the owner is away, somebody wants to come in.
  ownerTheme: {
    panel: LOOK.panel,
    text: LOOK.ink,
    muted: LOOK.soft,
    border: LOOK.line,
    button: LOOK.raised,
    buttonText: LOOK.ink,
    accent: LOOK.amber,
    screen: "#0c0a14",
  },
  // Cheats and debug tools: a test build only. The literal check folds to false in a release.
  testTools:
    process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
      ? () => import("../tools/page").then((m) => m.pageTools)
      : undefined,
  createWorker: () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
};
