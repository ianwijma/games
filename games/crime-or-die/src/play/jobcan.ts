/** What the job they are in wants them to do where they stand. In a car that is nothing. For `Look.once`: more than one line asks it. */
import { carOf } from "./guest";
import type { JobSight } from "./jobsight";
import type { World } from "./world";

export const jobCan = (me: World): JobSight["can"] =>
  carOf(me.hero) ? "none" : (me.job?.can ?? "none");
