import type { GameDefinition, PlayerId, SessionPlayer } from "@games/game";
import type { RealtimeBoardProps, RealtimeGameDefinition } from "@games/realtime";
import type { ComponentType } from "react";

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
}

/** Lobby settings editor; `disabled` for everyone but the owner. */
export type SettingsComponent<C> = ComponentType<{
  config: C;
  onChange(config: C): void;
  disabled: boolean;
}>;

/** Everything the site needs to list and mount a turn-based game. */
export interface GameModule<S, A extends { type: string }, V, C> {
  /** Absent or "turn". */
  kind?: "turn";
  definition: GameDefinition<S, A, V, C>;
  title: string;
  description: string;
  Board: ComponentType<GameProps<A, V, C>>;
  /** Optional settings editor shown in the lobby; `disabled` for everyone but the owner. */
  Settings?: SettingsComponent<C>;
  /**
   * Optional per-device options (colour-blind aids, sound), shown to every player in the lobby.
   * They are the player's own: the component stores them itself and nothing is sent to the room.
   */
  Preferences?: ComponentType;
  /**
   * Optional how-to-play screen. The lobby shows a "How to play" button, opens it by itself the
   * first time on a device, and closes it when the round starts. Call `onClose` to leave it.
   */
  Tutorial?: ComponentType<{ onClose(): void }>;
}

/** Everything the site needs to list and mount a real-time game. */
export interface RealtimeGameModule<
  State,
  Controls,
  Action extends { type: string },
  C,
  Snapshot = unknown,
  Event = unknown,
  Scratch = unknown,
> {
  kind: "realtime";
  definition: RealtimeGameDefinition<State, Controls, Action, C, Snapshot, Event, Scratch>;
  title: string;
  description: string;
  /** Edge to edge; gets a handle for controls, actions and frames, never `act()` or a view. */
  Board: ComponentType<RealtimeBoardProps<State, Controls, Action, C, Snapshot, Event>>;
  /**
   * Starts the game's simulation worker (an entry file calling `runRealtimeWorker`), e.g.
   * `() => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })`.
   */
  createWorker: () => Worker;
  Settings?: SettingsComponent<C>;
  Preferences?: ComponentType;
  /** Same as `GameModule.Tutorial`. */
  Tutorial?: ComponentType<{ onClose(): void }>;
}

/** Either kind of game; `kind` tells them apart. */
export type AnyGameModule =
  // biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
  | GameModule<any, any, any, any>
  // biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
  | RealtimeGameModule<any, any, any, any, any, any, any>;

export function isRealtimeModule(
  game: AnyGameModule,
  // biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
): game is RealtimeGameModule<any, any, any, any, any, any, any> {
  return game.kind === "realtime";
}
