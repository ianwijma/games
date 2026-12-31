/** A boat race on the maps. */
import type { MarkPart } from "../markpart";
import { raceMarks, startMark } from "../races";

/** The line where a race begins, for the big map and for who sails close by. */
export const start = {
  id: "race start",
  spots: startMark,
  small: { shows: "near", free: true },
  big: { shows: "still" },
} satisfies MarkPart;

/** The race they are in: who they race against, and the next buoy. Or one that asks who comes along. */
export const race = {
  id: "race",
  spots: raceMarks,
  small: { shows: "all" },
  big: { shows: "all" },
} satisfies MarkPart;
