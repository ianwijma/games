/**
 * Every job for the whole group: the list of them, which ones a day has, what each pays, and how close a crew is to enough of it. Who runs
 * one: `rules.ts`. No screen.
 */
import { hash, hashText } from "../../map/num";
import { SLOW_MONEY } from "./rules-cashvan";
import { COMPACT_CARS } from "./rules-compact";
import type { JobDef } from "./rules-def";
import { REALITY_CHECK } from "./rules-filming";
import { SHIP_HAPPENS } from "./rules-hijack";
import { SNOW_DAY } from "./rules-snowday";
import { SWING_SHIFT } from "./rules-swing";
import type { JobBoard, JobId, JobNow, JobStep } from "./types";

/** The compiler says here which job has a name and no line: as a name that is missing in `{}`. */
const together = <List extends readonly JobDef[]>(
  list: List,
  _missing: Record<Exclude<JobId, List[number]["id"]>, never>,
): List => list;
/**
 * Every job, a line for each. **A new one goes at the end:** its place travels, and which cards a day has is a throw over this order. How to
 * make one is at the top of `rules-def.ts`.
 *
 * Not a light list with the cards and another one with who begins them, as the casino games have: whoever shows a card loads the town, and
 * so all of this, anyway.
 */
const LIST = together(
  [
    SLOW_MONEY,
    SNOW_DAY,
    REALITY_CHECK,
    COMPACT_CARS,
    SHIP_HAPPENS,
    SWING_SHIFT,
  ] as const satisfies readonly (JobDef & { id: JobId })[],
  {},
);
export const JOB_IDS: readonly JobId[] = LIST.map((def) => def.id);
/** One thing of each of them, by its name. */
const eachOf = <T>(what: (def: JobDef) => T) =>
  Object.fromEntries(LIST.map((def) => [def.id, what(def)])) as Readonly<Record<JobId, T>>;
/** All of it. Only this file and the tests take that. */
export const DEFS = eachOf((def) => def);
export const JOBS = eachOf((def) => def.card);
/** Who has it: where they stand is in `rules-givers.ts`. */
export const WHO = eachOf((def) => def.giver);

export interface Todo {
  step: JobStep;
  is: "done" | "now" | "next";
}
/** Everything there is to do in a job, one after the other, and how far they are. `step`: theirs now, or null before it begins. */
export function listOf(id: JobId, step: JobStep | null): Todo[] {
  const { card, aside = {} } = DEFS[id];
  const all = (Object.keys(card.says) as JobStep[]).filter((s) => aside[s] === undefined);
  const now = step === null ? -1 : all.indexOf(aside[step] ?? step);
  return all.map((s, k) => ({ step: s, is: k < now ? "done" : k === now ? "now" : "next" }));
}
/** What the screen says at a step of it, to a crew of so many. */
export function stepSays(id: JobId, step: JobStep, crew: number): string {
  const { card, alone = {} } = DEFS[id];
  const own = crew === 1 ? (alone[step] ?? step) : step;
  return card.says[own] ?? card.name;
}
/**
 * How close they are to the goal (feedback 269). - goes: not there yet. has: they have enough, and it still has to be brought.
 * passed: enough of it is there. fails: so much is lost that it can never be enough.
 */
export type Close = "goes" | "has" | "passed" | "fails";
type Counted = Pick<JobNow, "enough" | "total" | "brought" | "got" | "lost">;
export function goalOf({ enough, total, brought, got, lost }: Counted): Close {
  if (brought >= enough) return "passed";
  if (total - lost < enough) return "fails";
  return brought + got >= enough ? "has" : "goes";
}
/** So many a day in a game with a quota, and what is left of the pay from the second one on. */
export const [A_DAY, AGAIN_PAYS] = [2, 0.6] as const;
/** So many cards are on the phone in a game with days. Other ones every morning. */
const CARDS = 3;
/**
 * Which jobs there are today: the same on every device. `world`: the code of the city. `day`: null for who roams free, who can
 * always do all of them. `police`: there are any.
 */
export function cardsOf(world: string, day: number | null, police: boolean): JobId[] {
  const all = JOB_IDS.filter((id) => police || JOBS[id].needs !== "police");
  if (day === null || all.length <= CARDS) return all;
  const seed = hashText(world);
  const order = new Map(all.map((id, k) => [id, hash(seed, day, k, 617)] as const));
  const mixed = [...all].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  const [bigger] = mixed.filter((id) => JOBS[id].size !== "quick");
  const list = mixed.slice(0, CARDS);
  if (bigger && !list.includes(bigger)) list[CARDS - 1] = bigger;
  // Always in the same order, so nobody looks for one.
  return all.filter((id) => list.includes(id));
}
/** This part of everything counts as enough. */
const ENOUGH = 4 / 7;

/**
 * What there is to bring for so many, how much is enough, and what both pay for all of them together. `base`: what the day asks
 * for. `again`: it is not the first job of the day. What one of them gets for one piece is always a round amount.
 */
export function dealOf(id: JobId, base: number, again: boolean, crew: number) {
  const { pays, loot } = JOBS[id];
  const total = loot(crew);
  const enough = Math.ceil(total * ENOUGH);
  const all = base * pays * (again ? AGAIN_PAYS : 1);
  const share = Math.max(5, Math.round(all / total / crew / 5) * 5);
  return { total, enough, safe: share * crew * enough, pay: share * crew * total };
}
/** Why nobody can begin this one now: no more today, not this one again, or not yet. `days`: there is a quota. */
export function shutOf(
  id: JobId,
  { done, rests }: Pick<JobBoard, "done" | "rests">,
  days: boolean,
): "today" | "done" | "rests" | null {
  if (!days) return rests === id ? "rests" : null;
  if (done.length >= A_DAY) return "today";
  return done.includes(id) ? "done" : null;
}
/** The jobs of a day, and which of those can still begin: the same on every device. */
export function jobsOf(
  code: string,
  day: number | null,
  police: boolean,
  board: Pick<JobBoard, "done" | "rests">,
): { jobs: JobId[]; open: JobId[] } {
  const jobs = cardsOf(code, day, police);
  // Who roams free finds the same person again in a moment, so there they stay.
  const open = jobs.filter((id) => day === null || shutOf(id, board, true) === null);
  return { jobs, open };
}
