/** What a line at the top of the screen in a room is, and what it gets. Only types: the list of them is in `lines.ts`. */
import type { PlayerId } from "@games/game";
import type { ComponentType } from "react";
import type { World } from "../play/world";

/**
 * **It has what the race needs, and grows with the next line.** `RoomLines` still gives more to the two that it calls by name: `jobs`, `me`,
 * `here` and `wants` to that of the jobs, and a whole `RoomPage` to the hit list. Who moves one of those adds what it needs here.
 */
export interface LineNow {
  /** Whoever plays here. Ask it again every time: in another city it is somebody new, and before that there is nobody. */
  page: { readonly world: World | null };
  /** What a player is called. */
  name: (id: PlayerId) => string;
}

/** It is only drawn again when something of the room changes. One that shows a clock looks by itself, with `useBeat`. */
export interface LinePart {
  /** Its name in the list, for React. */
  id: string;
  Line: ComponentType<LineNow>;
}
