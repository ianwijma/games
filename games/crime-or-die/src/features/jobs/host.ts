/** Somebody does something for the job of the group: they take, load or put down a sack, or hold on to something such as a door. */
import type { Handlers } from "../../room/handler";
import { DOES } from "./types";

export const JOBS = {
  job(host, v, r) {
    const what = DOES[r[1]];
    if (what) host.town.systems.jobs.does(v, what, r[2]);
  },
} satisfies Partial<Handlers>;
