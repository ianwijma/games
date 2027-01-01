/** What a line at the top of the screen in a room is, and what it gets. Only types: the list of them is in `lines.ts`. */
import type { PlayerId } from "@games/game";
import type { ComponentType } from "react";
import type { JobBoard } from "../play/jobsight";
import type { Wants } from "./oddjobs";
import type { RoomPage } from "./page";

export interface LineNow {
  /** Whoever plays here. Ask it again every time: in another city it is somebody new, and before that there is nobody. */
  page: RoomPage;
  me: PlayerId | null;
  /** What a player is called. Whoever plays here has their own name too, and not "You". */
  name: (id: PlayerId) => string;
  /** How many are in the city. */
  here: number;
  /** The jobs for the whole group, and how to get in or out of one. */
  jobs: JobBoard;
  wants: Wants;
}

/** It is only drawn again when something of the room changes. One that shows a clock looks by itself, with `useBeat`. */
export interface LinePart {
  /** Its name in the list, for React. */
  id: string;
  Line: ComponentType<LineNow>;
}
