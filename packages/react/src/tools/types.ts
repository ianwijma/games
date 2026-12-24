import type { PlayerId } from "@games/game";
import type { ActionAnswer } from "@games/realtime";
import type { ReactNode } from "react";
import type { PerfSource } from "./perf";

/** One input of a tool's small form. Its value goes into the call's `args` under `name`. */
export type ToolParam =
  | {
      kind: "number";
      name: string;
      label: string;
      min: number;
      max: number;
      value: number;
      /** Quick values shown as chips next to the stepper. */
      presets?: number[];
    }
  | {
      kind: "choice";
      name: string;
      label: string;
      /** `icon` is drawn by the game (an item picture, say); the panel only gives it a slot. */
      options: { value: string; label: string; icon?: ReactNode }[];
    };

/**
 * One entry of a game's cheat list. A host tool (the default) is sent to the host as
 * `session.tool(id, args)`; a page tool (`page: true`) changes only this page and sends nothing.
 *
 * Args by kind: `button` sends the form values; `toggle` sends `{ on: boolean }`; `tile` sends the
 * form values plus `{ x, y }` of the next map tap.
 */
export interface PageTool<World> {
  /** The host tool uses the same id. */
  id: string;
  /** A group id from `PageTools.groups`. */
  group: string;
  label: string;
  kind?: "button" | "toggle" | "tile";
  /** A small form; the values go into `args`. */
  params?: ToolParam[];
  /** Page only: nothing is sent or announced. Its toggle state is read with `flag(id)`. */
  page?: true;
  /** What a toggle currently shows (host state in the world). Default: `flag(id)`. */
  value?(world: World, me: PlayerId): boolean | number | string | null;
}

/** An overlay the game adds (the built-ins are FPS, Relay ping and Tick). */
export interface PageOverlay<World> {
  id: string;
  label: string;
  /** One short line of text from the page's copy of the world. */
  read(world: World): string;
}

export interface PageTools<World> {
  groups: { id: string; label: string }[];
  tools: PageTool<World>[];
  overlays?: PageOverlay<World>[];
  /** The counters the performance recorder logs each frame (see `perf.ts`). Optional. */
  perf?: PerfSource<World>;
}

/** Types a game's page tool list; returns it unchanged. */
export function definePageTools<W>(t: PageTools<W>): PageTools<W> {
  return t;
}

/** What `useTestTools()` returns while test tools are on. */
export interface TestToolsApi {
  /** What the game's menu entry says. */
  label: "Cheats";
  /** Opens the panel. */
  open(): void;
  /**
   * Sends a host tool call, as a button of the panel does, for a game with cheats in a menu of its own. A
   * refusal shows as a toast.
   */
  run(id: string, args?: unknown): void;
  /** The state of a page-only toggle or overlay (`overlay:<id>`). */
  flag(id: string): boolean;
  /** The tile tool waiting for a map tap, or null. */
  tile: { id: string } | null;
  /** Sends the tile tool the tapped tile. True when a tile tool took the tap (do not act on it). */
  tapTile(x: number, y: number): boolean;
  cancelTile(): void;
}

/** What the panel needs from the session; absent members are tolerated. */
export interface ToolSession {
  /**
   * Sends a host tool call. Never rejects for a refusal: that is the answer's `outcome: "refused"`
   * with the reason in `message`.
   */
  tool?(id: string, args: unknown): Promise<ActionAnswer>;
  /** The relay round trip in ms, or null before the first pong. */
  rtt?(): number | null;
}
