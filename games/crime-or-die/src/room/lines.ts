/**
 * The lines at the top of the screen in a room: what a group does together, such as a boat race. **Written by hand, in the order in which
 * they are on the page.** Nothing adds itself when its file loads. `RoomLines` in `roomlines.tsx` walks it, by day and not at night. What a
 * line is and what it gets: `linepart.ts`.
 *
 * These are no parts of `designer/hudparts.ts`: they stand beside `.cod-play` and not in it, and the page of the map maker has none.
 */
// Its own row: in the folder of the jobs it comes first too.

import { JOBS } from "../features/jobs/hud";

// The others.

import { RACES } from "../features/races/hud";
import { HitLine } from "./hitlist";
import type { LinePart } from "./linepart";

export const LINES: readonly LinePart[] = [JOBS, RACES, { id: "hit list", Line: HitLine }];
