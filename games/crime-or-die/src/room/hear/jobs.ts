/** Somebody does something for the job of the group: they take, load or put down a sack, or hold on to something such as a door. */
import { DOES } from "../../play/jobsight";
import type { Handlers } from "../handler";

export const JOBS = {
  job(host, v, r) {
    const what = DOES[r[1]];
    if (what) host.town.systems.jobs.does(v, what, r[2]);
  },
} satisfies Partial<Handlers>;
