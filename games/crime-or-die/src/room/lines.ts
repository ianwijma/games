/**
 * The lines at the top of the screen in a room: what a group does together, such as a boat race. **Written by hand, in the order in which
 * they are on the page.** Nothing adds itself when its file loads.
 *
 * It begins empty. What is not in here yet, `RoomLines` in `roomlines.tsx` still calls by name. It walks this list right behind the line
 * of the boat race, by day and not at night. That one is the first to move in, and there it keeps its place: behind the job, and before
 * the jobs of a player's own. `RaceLine` asks for a whole `RoomPage` today and only reads its `world`, so whoever moves it lets it ask
 * for `LineNow`. Otherwise it does not fit in here.
 *
 * These are no parts of `designer/hudparts.ts`: they stand beside `.cod-play` and not in it, and the page of the map maker has none.
 */
import type { PlayerId } from "@games/game";
import type { ComponentType } from "react";
import type { World } from "../play/world";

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

export const LINES: readonly LinePart[] = [];
