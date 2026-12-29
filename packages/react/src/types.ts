import type { GameDefinition, PlayerId, SessionPlayer } from "@games/game";
import type { Json } from "@games/protocol";
import type { AnyHostTools, RealtimeBoardProps, RealtimeGameDefinition } from "@games/realtime";
import type { ComponentType } from "react";
import type { OwnerTheme } from "./owner";
import type { PageTools } from "./tools/types";

/** The props every game's main component receives. */
export interface GameProps<A, V, C> {
  view: V;
  me: PlayerId | null;
  players: SessionPlayer[];
  config: C;
  phase: "playing" | "ended";
  isOwner: boolean;
  /** Rejects with GameError; the shell shows the message, so callers may ignore the rejection. */
  act(action: A): Promise<void>;
  backToLobby(): Promise<void>;
  serverNow(): number;
  /** Leaves the room at once: ask first. Only for a `fullScreen` game, the shell has a button for others. */
  leave(): void;
}

/** Lobby settings editor; `disabled` for everyone but the owner. */
export type SettingsComponent<C> = ComponentType<{
  config: C;
  onChange(config: C): void;
  disabled: boolean;
  /**
   * 2B, a game with `savedLobby`: the room's seats (with the device each joined with), so the
   * lobby can show who plays which saved character.
   */
  seats?: readonly LobbySeat[];
  /**
   * 2B, a Continue room's lobby: what the game's `savedLobby` made of the loaded save's data
   * (the owner's page only). Absent in a new world. Each game types its own.
   */
  // biome-ignore lint/suspicious/noExplicitAny: the shape is whatever the game's `savedLobby` returns
  saved?: any;
  /**
   * 2C, the room's published meta (host-set, for example `{ saveBytes, name }` of the world), or null
   * when the room has none. Absent only where the shell has no room.
   */
  roomMeta?: { saveBytes?: number | null; name?: string; moved?: boolean } | null;
  /**
   * 2C, the editor reports that its draft cannot start a game (a typed value it refused, say):
   * a reason line while it holds, null once it is fine again. The shell disables Start meanwhile.
   * Report null when the editor unmounts, or Start stays disabled.
   */
  onBlock?(reason: string | null): void;
}>;

/** A seated player, as the lobby's slots see it. */
export interface LobbySeat {
  id: PlayerId;
  name: string;
  /** The device the player joined with, when the shell knows it. */
  device?: string | undefined;
  /** Set on the owner's seat. */
  isOwner?: boolean;
  /** Set on this device's seat. */
  isYou?: boolean;
}

/** What a game's lobby slot gets (`LobbyHooks.seatSlot` and `panelExtra`). */
export interface LobbySlotProps<C> {
  config: C;
  /** Writes the room's settings; only for the owner (`disabled` false). */
  onChange(config: C): void;
  /** True for everyone but the owner. */
  disabled: boolean;
  /** Every seated player, in seat order. */
  seats: readonly LobbySeat[];
  /** As `Settings`' `saved`: the loaded save of a Continue room, on the owner's page only. */
  // biome-ignore lint/suspicious/noExplicitAny: the shape is whatever the game's `savedLobby` returns
  saved?: any;
}

/**
 * Optional lobby hooks, driven by the room's settings. A game that fills empty seats itself (with
 * bots, say) can lower the minimum and label what an open seat will become. A game can also draw
 * one thing on each seat card and one in the players panel.
 */
export interface LobbyHooks<C> {
  /** How many seats the lobby counts, never more than `maxPlayers`. Default: `maxPlayers`. */
  seats?: number;
  /** Drawn at the bottom of each seated player's card. Not for open seats. */
  seatSlot?: ComponentType<LobbySlotProps<C> & { seat: LobbySeat }>;
  /** Drawn once in the players panel: beside its title, under the cards on a phone. */
  panelExtra?: ComponentType<LobbySlotProps<C>>;
  /** Players Start needs for this config; defaults to `definition.minPlayers`. */
  minPlayers?(config: C): number;
  /** What an open seat will become (drawn as a filled-in placeholder), or null for "+ Open". */
  openSeat?(config: C): { label: string; hint?: string } | null;
}

/**
 * A game's skin for the shell's chat: CSS colours (any CSS colour or, for `panel` and `button`,
 * a background such as a gradient). Each is optional; what is left out keeps the cream default.
 */
export interface ChatTheme {
  /** The panel's background. */
  panel?: string;
  /** Text, the close mark and the Send label. */
  text?: string;
  /** Hints: the empty-chat line and the field's placeholder. */
  muted?: string;
  /** Rules between messages, the field's border, the buttons' lower edge. */
  border?: string;
  /** The message field's background. */
  input?: string;
  /** The text typed in the message field. */
  inputText?: string;
  /** The keyboard focus ring. */
  accent?: string;
  /** The background of the round chat button and of Send. */
  button?: string;
}

/** Everything the site needs to list and mount a turn-based game. */
export interface GameModule<S, A extends { type: string }, V, C> {
  /** Absent or "turn". */
  kind?: "turn";
  definition: GameDefinition<S, A, V, C>;
  title: string;
  description: string;
  Board: ComponentType<GameProps<A, V, C>>;
  /**
   * The board fills the whole screen, without the table of the site around it, as a real-time game
   * does. Then it has to offer a way out (`GameProps.leave`), feedback (`useFeedback`) and the sound
   * itself. The shell still shows errors and the chat.
   */
  fullScreen?: boolean;
  /** Optional settings editor shown in the lobby; `disabled` for everyone but the owner. */
  Settings?: SettingsComponent<C>;
  /**
   * Optional per-device options (colour-blind aids, sound), shown to every player in the lobby.
   * They are the player's own: the component stores them itself and nothing is sent to the room.
   */
  Preferences?: ComponentType;
  lobby?: LobbyHooks<C>;
  /** Colours for the shell's chat, so it matches the game. Absent: the cream notepad. */
  chatTheme?: ChatTheme;
  /** A new message shows as a small bubble by the closed chat button for ~4 s. Absent: off. */
  chatPeek?: boolean;
  /**
   * The default of "Close after sending". Set, the open chat shows that checkbox (the player's
   * choice is kept per device); sending then closes the chat and, with `chatPeek`, shows the
   * sender's own message in the peek. Absent: no checkbox, nothing changes.
   */
  chatAutoClose?: boolean;
  /**
   * Enter opens the chat with its field focused, and after sending or Escape the keyboard is the
   * game's again. It leaves Enter alone on a control or field, under a dialog, with a modifier and
   * while the chat is hidden. Absent: off.
   */
  chatEnterKey?: boolean;
  /** Colours for the owner slips of a fixed-owner game (`definition.owner`). Absent: cream paper. */
  ownerTheme?: OwnerTheme;
  /** Cheat and debug tools for testing; see `TestToolsOption`. Absent: none. */
  testTools?: TestToolsOption;
  /** With `definition.saves`: the version of a seeded generator, put on the saves of a new world. */
  generatorVersion?: number;
}

/**
 * The game's page tools, loaded lazily. Set it as
 * `process.env.NEXT_PUBLIC_TEST_TOOLS === "1" ? () => import("./tools/page") : undefined` (the
 * literal check, so a release build drops the tools).
 */
// biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
export type TestToolsOption = () => Promise<PageTools<any>>;

/**
 * Colours of the seats in the chat: an array by seat index (wrapping), or a function from the
 * sender (`player` id and its `seat`, the index in the room's player list) to a CSS colour, so a
 * game can colour by something else, e.g. its character. A function that returns `undefined` falls
 * back to the shell's colour for that seat.
 */
export type SeatColours =
  | readonly string[]
  | ((player: PlayerId, seat: number) => string | undefined);

/** Everything the site needs to list and mount a real-time game. */
export interface RealtimeGameModule<
  State,
  Controls,
  Action extends { type: string },
  C,
  Snapshot = unknown,
  Event = unknown,
  Scratch = unknown,
  World = unknown,
  Cache = unknown,
> {
  kind: "realtime";
  definition: RealtimeGameDefinition<
    State,
    Controls,
    Action,
    C,
    Snapshot,
    Event,
    Scratch,
    World,
    Cache
  >;
  title: string;
  description: string;
  /**
   * Edge to edge; gets a handle for controls, actions and frames, never `act()` or a view. A
   * `world` game's board also gets `areaCache` and `areaVersion`.
   */
  Board: ComponentType<RealtimeBoardProps<State, Controls, Action, C, Snapshot, Event, Cache>>;
  /**
   * Starts the game's simulation worker (an entry file calling `runRealtimeWorker`), e.g.
   * `() => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })`.
   */
  createWorker: () => Worker;
  Settings?: SettingsComponent<C>;
  Preferences?: ComponentType;
  lobby?: LobbyHooks<C>;
  /**
   * The board's colour for each seat of a round (CSS colours, by seat index, or a `SeatColours`
   * function of the player and seat). The chat uses them during a round, so a player is the same
   * colour there as on the board.
   */
  seatColours?: SeatColours;
  /**
   * A CSS length. In a round the closed chat button then sits at the bottom right, this far above
   * the bottom safe-area inset, instead of at the top right. For games that use the bottom corner.
   */
  chatLift?: string;
  /** Colours for the shell's chat, so it matches the game. Absent: the cream notepad. */
  chatTheme?: ChatTheme;
  /** A new message shows as a small bubble by the closed chat button for ~4 s. Absent: off. */
  chatPeek?: boolean;
  /**
   * The default of "Close after sending". Set, the open chat shows that checkbox (the player's
   * choice is kept per device); sending then closes the chat and, with `chatPeek`, shows the
   * sender's own message in the peek. Absent: no checkbox, nothing changes.
   */
  chatAutoClose?: boolean;
  /**
   * Enter opens the chat with its field focused, and after sending or Escape the keyboard is the
   * game's again. It leaves Enter alone on a control or field, under a dialog, with a modifier and
   * while the chat is hidden. Absent: off.
   */
  chatEnterKey?: boolean;
  /** Colours for the owner slips of a fixed-owner game (`definition.owner`). Absent: cream paper. */
  ownerTheme?: OwnerTheme;
  /** Cheat and debug tools for testing; see `TestToolsOption`. Absent: none. */
  testTools?: TestToolsOption;
  /**
   * The game's host tool code, for local (single-device) play, where the simulation runs in the
   * page. Set it behind the same literal check as `testTools`:
   * `process.env.NEXT_PUBLIC_TEST_TOOLS === "1" ? () => import("./tools/host") : undefined`.
   * Online, the worker loads the tools itself (`runRealtimeWorker(game, { tools })`).
   */
  hostTools?: () => Promise<AnyHostTools>;
  /**
   * With `definition.saves`, `Settings` is about the world: it goes in the World part of the lobby, and
   * a saved world keeps what was picked there. What belongs to the room and may change for every round,
   * such as friendly fire, goes here.
   */
  RoomSettings?: SettingsComponent<C>;
  /**
   * With `definition.saves`: a small map of the world, beside its settings in the lobby. For everybody;
   * `disabled` for all but the owner. The game may open its own map maker from it.
   */
  WorldMap?: SettingsComponent<C>;
  /** With `definition.saves`: the version of a seeded generator, put on the saves of a new world. */
  generatorVersion?: number;
  /**
   * With `definition.saves`: what the lobby of a Continue room shows about the loaded world. Called
   * with the save's `data` (migrated to this build's version); the result goes to `Settings` as its
   * `saved` prop, on the owner's page.
   */
  savedLobby?(data: Json): unknown;
}

/** Either kind of game; `kind` tells them apart. */
export type AnyGameModule =
  // biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
  | GameModule<any, any, any, any>
  // biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
  | RealtimeGameModule<any, any, any, any, any, any, any, any, any>;

export function isRealtimeModule(
  game: AnyGameModule,
  // biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
): game is RealtimeGameModule<any, any, any, any, any, any, any, any, any> {
  return game.kind === "realtime";
}
