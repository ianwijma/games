/**
 * What a part of the screen of a room is, such as the report of a day, and what it gets. Only types: the lists of them are in
 * `boardparts.ts`.
 *
 * - **A part says itself when it is there.** When it has nothing to say it gives null. It is in its list all the time, so it keeps what
 *   it remembers.
 * - **It is drawn again when something of the room changes,** and not when something in the city does. One that shows a clock looks by
 *   itself, with `useBeat`.
 * - **A line about something that just happened** needs no `Show`, only `says`: the words for an event. The day shows it at its own place,
 *   the last one that there was.
 */
import type { PlayerId } from "@games/game";
import type { ComponentType } from "react";
import type { JobId, Wants } from "../features/jobs/types";
import type { Run } from "../play/run";
import type { World } from "../play/world";
import type { Props } from "./apppart";
import type { Buzz } from "./buzz";
import type { Action, Head } from "./head";
import type { JobCall } from "./jobcall";
import type { RoomPage } from "./page";
import type { TownEvent } from "./wire/events";

export interface BoardNow {
  /** The page of whoever plays here. Null before the first picture. */
  page: RoomPage | null;
  /** Their player, in a city that is there. Null as long as something of it is still being made. */
  world: World | null;
  /** They walked around in this city, also when the next one is being made. */
  inside: boolean;
  /** What everybody in the room knows of the game. Null before it is there. */
  head: Head | null;
  /** The days and the quota. Null: they roam free. */
  run: Run | null;
  me: PlayerId | null;
  isOwner: boolean;
  /** Who is connected now. */
  here: readonly { id: PlayerId; name: string }[];
  /** What a player is called, and the same with "You" for whoever plays here. */
  nameOf: (id: PlayerId) => string;
  name: (id: PlayerId) => string;
  colour: (id: PlayerId) => string;
  chat: Props["chat"];

  /** Says something to the game. When it is refused nothing happens. */
  act: (action: Action) => void;
  /** In or out of a job for the whole group. */
  wants: Wants;
  /** Back to the lobby with everybody. Only the owner can. */
  again: () => void;

  /** The message about the day, and where a job sends them next. The phone says both too. */
  buzz: Buzz;
  call: JobCall;

  /** What the room itself knows of what lies over the game now. A new part says so with `covers`, and needs nothing here. */
  over: {
    /** It is night in a city without a safehouse, or it is over: everybody looks at the report. */
    asleep: boolean;
    /** They read how the last day went. */
    reading: boolean;
    /** They look at the city from above and say where to begin. */
    picks: boolean;
    /** The job that somebody tells them about, or the table in a safehouse with all of them. */
    asking: JobId | "board" | null;
  };
  /** They are done with that. */
  stopsReading: () => void;
  stopsAsking: () => void;
  /** What all parts together say of an event. */
  says: Says;
  /** Who roams free comes in at this safehouse. */
  begins: (place: number) => void;
  /** How much of the city of tomorrow is there, from 0 to 1. Null: all of it, or it is the same one. */
  making: number | null;
  /** They wake up in another city tomorrow. By day nobody knows that yet, and then it is false. */
  elsewhere: boolean;
}

/** A line that comes up on the screen by itself, and goes again after a few seconds. The next one takes its place. */
export interface Notice {
  /** Another one is another line, so it comes up again. The same one stays as it is. */
  key: string;
  title: string;
  about: string;
}
/** What there is to know when something happened. */
export interface NewsNow {
  /** Their page: how late it is there, and who they are. */
  page: RoomPage;
  /** The days and the quota, as they are now. Null: they roam free. */
  run: Run | null;
  /** What a player is called, and "You" for whoever plays here. */
  name: (id: PlayerId) => string;
}
/**
 * What a part says of an event when it happens, by the name of that event. Null: nothing this time. It is asked of every event, also of one
 * that is about somebody else: `news.to` or `news.by` says of whom. No two parts say something of the same event.
 */
export type Says = {
  readonly [K in TownEvent["k"]]?: (
    news: Extract<TownEvent, { k: K }>,
    now: NewsNow,
  ) => Notice | null;
};

export interface BoardPart {
  /** Its name in the list, for React. */
  id: string;
  /**
   * Only in `OVER`: it lies over the game now, so the game itself is not on the screen. It only looks, and is asked when the board is
   * drawn. What only the page of a player knows has to be in `BoardNow` for it.
   */
  covers?: (now: BoardNow) => boolean;
  /** What it shows. A part that only says something has none. */
  Show?: ComponentType<BoardNow>;
  says?: Says;
}
