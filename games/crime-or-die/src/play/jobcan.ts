/** What the job they are in wants them to do where they stand. In a car that is nothing. For `Look.once`: more than one line asks it. */
import type { JobSight } from "../features/jobs/types";
import { carOf } from "./guest";
import type { World } from "./world";

export const jobCan = (me: World): JobSight["can"] =>
  carOf(me.hero) ? "none" : (me.job?.can ?? "none");
