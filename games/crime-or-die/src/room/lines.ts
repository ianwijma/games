/**
 * The lines at the top of the screen in a room: what a group does together, such as a boat race. **Written by hand, in the order in which
 * they are on the page.** Nothing adds itself when its file loads.
 *
 * What is not in here yet, `RoomLines` in `roomlines.tsx` still calls by name. It walks this list behind the job of the group, and before
 * the jobs of a player's own, by day and not at night. What a line is and what it gets: `linepart.ts`.
 *
 * These are no parts of `designer/hudparts.ts`: they stand beside `.cod-play` and not in it, and the page of the map maker has none.
 */
import { RACES } from "../features/races/hud";
import type { LinePart } from "./linepart";

export const LINES: readonly LinePart[] = [RACES];
