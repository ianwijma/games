/**
 * The job of the group in a round: what everybody hears of it, what a save keeps, and what somebody can ask about it. How a job goes is up
 * to the town: `play/jobs.ts`.
 */
import { GameError } from "@games/game";
import type { City } from "../../map/types";
import type { Strength } from "../../play/law";
import type { Acts } from "../../room/act";
import { isBag } from "../../room/checks";
import { homesOf, type Spot } from "../../room/homes";
import type { RoundPart } from "../../room/roundpart";
import { isDay, type Run } from "../../room/run";
import { JOB_IDS, jobsOf } from "./rules-list";
import { ASKED, type JobBoard, type JobId, NO_JOBS } from "./types";

/** What decides about the jobs of today: see `Head`. */
interface Now {
  run: Pick<Run, "day" | "place"> | null;
  jobs: Pick<JobBoard, "done" | "rests">;
  police: Strength;
}
/** The jobs of today, and where the people who have one like to be around: the same on every device. */
export function todayOf(city: City, { run, jobs, police }: Now) {
  const homes = homesOf(city);
  const home = homes[run?.place ?? 0] ?? (homes[0] as Spot);
  const day = run?.day ?? null;
  return { day, home, ...jobsOf(city.code, day, police !== "off", jobs) };
}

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
    town.systems.jobs.cards = todayOf(town.flow.city, head);
  },

  opens({ done }, { town }) {
    town.systems.jobs.done = [...done];
  },
  /** It says so whenever anything about it changed. Its clock is that of the city: the pages know no other. */
  steps(head, ctx) {
    const { town, time } = ctx.world;
    const { jobs } = town.systems;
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

/** Somebody wants to do one with the rest, to leave it, or to begin. */
export const JOB_ACTS = {
  job: {
    parses(raw) {
      const id = JOB_IDS.find((o) => o === raw.id);
      const what = ASKED.find((o) => o === raw.what);
      return id && what ? { id, what } : null;
    },
    does(head, asks, { id, what }, { world: city }) {
      const { jobs } = city.town.systems;
      const who = city.guests.get(asks);
      if (!who || !isDay(head.run)) throw new GameError("Not now");
      if (what === "leave") return jobs.leave(who);
      const joins = what === "join" || what === "alone";
      // Whoever begins one has to be where it begins. The others can say yes from anywhere (row 402).
      const goes = jobs.now?.id === id && jobs.now.phase !== "over";
      if (joins && !goes && !city.mayAsk(asks, id)) throw new GameError("Go there first");
      const did = joins ? jobs.join(who, id) : jobs.go(who);
      if (!did) throw new GameError("Not now");
      // Whoever is the only one in the city is everybody, and still waits: see `join`.
      if (what === "alone") jobs.go(who, true);
    },
  },
} satisfies Partial<Acts>;
