/**
 * What an app on the phone gets that needs a room. Only types: what an app is stands in `designer/apppart.ts`, and the list of these is in
 * `apps.tsx`.
 */
import type { PlayerId } from "@games/game";
import type { FeedbackApi } from "@games/react";
import type { RealtimeBoardProps } from "@games/realtime";
import type { AppPart, Hands } from "../designer/apppart";
import type { Wants } from "../features/jobs/types";
import type { Run } from "../play/run";
import type { Buzz } from "./buzz";
import type { Config } from "./config";
import type { Action, Gone, Head } from "./head";
import type { JobCall } from "./jobcall";
import type { useUnread } from "./news";
import type { RoomPage } from "./page";
import type { Controls, Snapshot, TownEvent } from "./wire";

export type Props = RealtimeBoardProps<Head, Controls, Action, Config, Snapshot, TownEvent, Gone>;

/** Everything is as it is at this moment. `Board.tsx` draws the phone again when something of it changes. */
export interface RoomNow {
  /** What everybody in the room knows of the game. Null before it is there. */
  head: Head | null;
  /** The days and the quota. Null: they roam free. */
  run: Run | null;
  me: PlayerId | null;
  /** Everybody in the room as it knows them, in the order of their seats, and who of them is connected. */
  seats: readonly PlayerId[];
  players: Props["players"];
  here: readonly PlayerId[];
  /** What a player is called: "You" for whoever plays here. */
  name: (id: PlayerId) => string;
  /** The page of whoever plays here, with their player on it. Null before the first picture. */
  page: RoomPage | null;
  /** Whoever owns the room. */
  isOwner: boolean;
  /** Says something to the game. When it is refused nothing happens: then the screen stays as it was. */
  act: (action: Action) => void;
  /** Back to the lobby with everybody. Only the owner can. */
  backToLobby: () => Promise<void>;
  /** In or out of a job for the whole group. */
  wants: Wants;
  /** Where a job sends them next. */
  call: JobCall;
  /** What the app about the day has to say. */
  buzz: Pick<Buzz, "news" | "read">;
  /** Undefined: this room has none. */
  chat: Props["chat"];
  /** How much of it they did not read yet. */
  unread: ReturnType<typeof useUnread>;
  /** Null: no report can be sent now. */
  feedback: FeedbackApi | null;
  /** Whether this device shows flashes. */
  flashes: boolean;
  setFlashes: (on: boolean) => void;
}
export type RoomApp = AppPart<RoomNow>;
/** What its screen gets. */
export type RoomScreen = RoomNow & Hands;
