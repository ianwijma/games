/**
 * What is written on a job for the group: its card, and who has it. Only types.
 *
 * A new job:
 * 1. A file of its own in `play/`, such as `cashvan.ts`: a class that is `Running`, and at the end of the file its definition, a `JobDef`.
 *    With `as const` behind its `id`: without that the compiler is red in `joblist.ts`, and does not say why. Its `to` begins with "to the ", and
 *    `says` has words for two steps at least, without those in `aside`: `quickjobs.test.ts` wants both.
 *    **Every step that its class can be at needs words in `says`.** Without them the screen shows the name of the job, and nobody tells you.
 * 2. Its name in `JobId` of `jobsight.ts`, and a line at the end of `LIST` in `joblist.ts`. The compiler asks for the one when you have the
 *    other. **Nobody tells you when you forget both:** the job is just not in the game.
 * 3. Its picture in `room/jobscreens.tsx`, and what only this one shows. The compiler asks for it.
 * 4. Does it have a step with a new name? Then that word goes in `JobStep` of `jobsight.ts`.
 * 5. Until the jobs have a folder of their own (part X03): its file in `typeCircles` of `structure.json`, below `play/jobs.ts`. Every job knows
 *    the town, and the town has the list.
 *
 * A new one gives other cards on every day. So store the days in `jobcards.json` again, and only those, and add its name to
 * `room/lists.json`.
 */
import type { Rgb } from "../drive/vehicles";
import type { Head, Item } from "../people/look";
import type { JobStep } from "./jobsight";

export interface JobCard {
  name: string;
  /** Every day has at least one that is bigger than quick. */
  size: "quick" | "medium" | "big";
  /** Without the police there is nothing to it. */
  needs?: "police";
  /** What it is about, more than one of them. */
  things: string;
  /** Where all of it has to go: enough of it there, and they passed. */
  to: string;
  /** What it is, in one or two lines. */
  about: string;
  minutes: readonly [from: number, to: number];
  /** Seconds that it lasts at most, when that is longer than for the others. */
  lasts?: number;
  /** Who comes for the noise. */
  loud: string;
  /** What all of it pays, as a part of the quota of today. */
  pays: number;
  /** How much there is to bring for so many. */
  loot: (crew: number) => number;
  /** What to do in every step of it, and never more than eight words. `{star}`: the first one who said yes. */
  says: Partial<Record<JobStep, string>>;
}

/** Where somebody likes to stand. */
export type Haunt = "bank" | "police" | "hospital" | "chop" | "gate";
/** Somebody in the city who has a job. */
export interface Who {
  name: string;
  /** What they say when you come to them: at most two short sentences. */
  says: string;
  at: Haunt;
  /** What it says in the app, before how far it is. */
  where: string;
  top: Rgb;
  head: Head;
  item: Item;
}
