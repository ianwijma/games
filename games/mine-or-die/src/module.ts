import type { RealtimeGameModule } from "@games/react";
import { Board } from "./Board";
import { chatSeatColours } from "./client/chat-colours";
import { CHAT_THEME } from "./client/chat-theme";
import { LobbySeatSlot, LobbyUnplayed } from "./client/LobbyCharacters";
import { CHAT_LIFT } from "./client/layout";
import { OWNER_THEME } from "./client/owner-theme";
import { RoomSettings, Settings } from "./client/Settings";
import { WorldMap } from "./client/WorldMap";
import { type AreaCache, game } from "./game";
import { GENERATOR_VERSION } from "./gen";
import { lobbyOfSave } from "./saves";
import { TUNING } from "./tuning";
import type { Action, Config, Controls, Event, Head, Scratch, Snapshot, World } from "./types";

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

/**
 * What the site mounts. The worker file is named here, next to the game, so the bundler finds it
 * with `new Worker(new URL(...))`; the shell starts it and ends it with the session.
 */
export const mineOrDie: RealtimeGameModule<
  Head,
  Controls,
  Action,
  Config,
  Snapshot,
  Event,
  Scratch,
  World,
  AreaCache
> = {
  kind: "realtime",
  definition: game,
  title: "Mine or Die",
  description: "Mine, build and feed the pit to meet the daily quota. 1 to 20 players, co-op.",
  Board,
  Settings,
  RoomSettings,
  WorldMap,
  lobby: {
    seats: TUNING.maxSeats,
    minPlayers: () => 1,
    // Who plays which saved character, on the seat cards.
    seatSlot: LobbySeatSlot,
    panelExtra: LobbyUnplayed,
  },
  // 2B: the generator version goes on the saves of a new world; a Continue lobby lists the
  // characters and what the loaded save was made with (`Settings` gets them as `saved`).
  generatorVersion: GENERATOR_VERSION,
  savedLobby: (data) => lobbyOfSave(data),
  // A player's chat colour is its character's (d165), noted by the board on every render.
  seatColours: chatSeatColours,
  // The chat's closed button sits above the inventory button, clear of the hotbar (d166).
  chatLift: CHAT_LIFT,
  // The chat wears the game's dark skin instead of the cream notepad (d177).
  chatTheme: CHAT_THEME,
  // A new message from another player peeks out above the chat button (D1 play test).
  chatPeek: true,
  // "Close after sending" is on by default; the peek then confirms your own message (d185).
  chatAutoClose: true,
  // Enter opens the chat and the keyboard comes back to walk with (d321).
  chatEnterKey: true,
  // The owner slips and the let-in banner wear the game's dark skin too (2A, d227).
  ownerTheme: OWNER_THEME,
  // Cheats and debug tools: a test build only. The literal check folds to false in a release.
  testTools:
    process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
      ? () => import("./tools/page").then((m) => m.pageTools)
      : undefined,
  // The same host tools as the worker, for local play (no worker there).
  hostTools:
    process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
      ? () => import("./tools/host").then((m) => m.tools)
      : undefined,
  createWorker: () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
};
