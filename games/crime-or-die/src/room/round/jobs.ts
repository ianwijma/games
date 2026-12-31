/**
 * The job of the group in a round: what everybody hears of it, and what a save keeps. How a job goes is up to the town: `play/jobs.ts`.
 */
import { JOB_IDS, type JobId, NO_JOBS } from "../../play/jobs";
import { isBag } from "../checks";
import { todayOf } from "../homes";
import type { RoundPart } from "../roundpart";
import { isDay } from "../run";

export const JOBS = {
  name: "jobs",
  begins: () => NO_JOBS,
  // Whatever is not there or has the wrong shape counts as nothing done: this one refuses no save. A job that went on is over, and they
  // can do it again: it does not count as one of today (row 405).
  reads(raw) {
    const { done: were = [], now: went = null } = isBag(raw) ? raw : {};
    const broke = isBag(went) && went.phase === "on" ? went.id : null;
    const is = (id: JobId) => Array.isArray(were) && were.includes(id) && id !== broke;
    return { ...NO_JOBS, done: JOB_IDS.filter(is) };
  },
  hears: (_own, { jobs }) => jobs,
  /** Which jobs there are today, and where those who have one like to be. */
  tells(town, _own, head) {
    town.today = todayOf(town.flow.city, head);
  },

  opens({ done }, { town }) {
    town.jobs.done = [...done];
  },
  /** It says so whenever anything about it changed. Its clock is that of the city: the pages know no other. */
  steps(head, ctx) {
    const { town, time } = ctx.world;
    const { jobs } = town;
    if (!isDay(head.run)) jobs.stop();
    const { now, done, won, rests } = jobs;
    if (!jobs.fresh && rests === head.jobs.rests) return;
    jobs.fresh = false;
    const until = now ? time + now.until - town.now : 0;
    head.jobs = {
      now: now && { ...now, crew: [...now.crew], until },
      ...{ done: [...done], won, rests },
    };
    ctx.emit({ k: "jobs", jobs: head.jobs });
  },
} satisfies RoundPart<"jobs">;
