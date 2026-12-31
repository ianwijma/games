/** What the jobs share and `jobs.ts` does not have to be loaded for. It takes no values from other files, so it is in no circle. */
import type { JobSight } from "./jobsight";

/** From so many in the crew a show has two stars. */
export const TWO_STARS = 4;
/** What most jobs have nothing to say about. */
export const NO_SIGHT = {
  ...{ lies: [], piles: [], looks: "canvas", part: 0, work: null, can: "none", into: null },
  ...{ carries: false, loaded: 0, step: null, cone: null, ship: null, raids: [] },
  ...{ clues: [], said: null },
} as const satisfies Omit<JobSight, "marks">;
/** Seconds between two looks at a job, as the police do. */
export const TICK = 0.1;
