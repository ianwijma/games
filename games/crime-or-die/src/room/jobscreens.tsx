/**
 * What each job for the group has of its own on the screen: its picture, and what only that one says. The sister of `LIST` in
 * `play/joblist.ts`, apart from it because the rules know no React. The compiler says when a job is not in here. All that is the same for
 * every job is in `jobcards.tsx` and `jobhud.tsx`.
 */
import type { ReactElement } from "react";
import type { Clue } from "../play/boxyards";
import type { JobId, JobNow } from "../play/jobsight";
import { Clues, heard } from "./containerclues";
import { oddJobsIcon } from "./jobicons";

export interface JobScreen {
  /** Another one than the app has. */
  picture: ReactElement;
  /** What they hear when they knock on something: `said` of what they see. Without it they hear nothing. */
  heard?: (said: number) => string;
  /** What only they know, below the goal. Without it nobody knows more than the others. */
  Clues?: (is: { now: JobNow; clues: readonly Clue[] }) => ReactElement;
}
export const SCREENS: Readonly<Record<JobId, JobScreen>> = {
  "slow-money": { picture: oddJobsIcon },
  "snow-day": {
    picture: (
      <path d="M10.900 1.500h2.200v4l2.300-1.900 1.300 1.700-3.600 2.900v2l1.700-1 .8-4.500 2.100.4-.5 2.900 3.500-2 1.100 1.900-3.500 2 2.800 1-.8 2-4.300-1.600-1.700 1 1.700 1 4.300-1.600.8 2-2.800 1 3.500 2-1.100 1.900-3.500-2 .5 2.900-2.100.4-.8-4.500-1.700-1v2l3.600 2.900-1.300 1.700-2.300-1.900v4h-2.200v-4l-2.300 1.900-1.300-1.700 3.600-2.900v-2l-1.700 1-.8 4.500-2.100-.4.5-2.900-3.500 2-1.100-1.900 3.500-2-2.800-1 .8-2 4.300 1.600 1.700-1-1.700-1-4.300 1.600-.8-2 2.800-1-3.500-2 1.100-1.900 3.500 2-.5-2.900 2.100-.4.8 4.500 1.700 1v-2L7.300 5.300l1.300-1.700 2.300 1.900z" />
    ),
  },
  "reality-check": {
    picture: (
      <path
        fillRule="evenodd"
        d="M2 7.500h13a1.500 1.500 0 0 1 1.500 1.500v1.800L22 7.500v11l-5.500-3.300V17a1.500 1.500 0 0 1-1.500 1.500H2zM5 2.500a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400zm6.500 0a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400zM6 10.500a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"
      />
    ),
  },
  "compact-cars": {
    picture: (
      <path d="M2 2h20v4H2zM2 18h20v4H2zM5 11.500l1.500-3h11l1.500 3V16h-2.500v-1.500h-9V16H5zM10.900 6h2.200v1.500h-2.200z" />
    ),
  },
  "ship-happens": {
    picture: (
      <path d="M1.500 13.500h21l-3 6.500H5zM3 5h4v7H3zM8.500 8h4v4h-4zM13.500 8h4v4h-4zM11 3h4v4h-4z" />
    ),
  },
  "swing-shift": {
    // A container on a hook.
    picture: (
      <path
        fillRule="evenodd"
        d="M10.900 1h2.200v4.200l7.400 4.300h1.500v12H2v-12h1.500l7.400-4.300zM12 7.200 8 9.500h8zM5 12v7h2v-7zm4 0v7h2v-7zm4 0v7h2v-7zm4 0v7h2v-7z"
      />
    ),
    ...{ heard, Clues },
  },
};
