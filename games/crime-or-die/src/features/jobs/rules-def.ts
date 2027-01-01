/**
 * What a job for the group is to the town, and what it may ask of `Jobs`: a contract. Only types, and it knows no list, so the file of a job
 * does not lean on the list that has it.
 *
 * A new job:
 * 1. A file of its own in this folder, such as `rules-cashvan.ts`: a class that is `Running`, and at the end of the file its definition, a
 *    `JobDef`. With `as const` behind its `id`: without that the compiler is red in `rules-list.ts`, and does not say why. Its `to` begins with
 *    "to the ", and `says` has words for two steps at least, without those in `aside`: `quick.test.ts` wants both.
 *    **Every step that its class can be at needs words in `says`.** Without them the screen shows the name of the job, and nobody tells you.
 * 2. Its name in `JobId` of `types.ts`, and a line at the end of `LIST` in `rules-list.ts`. The compiler asks for the one when you have the
 *    other. **Nobody tells you when you forget both:** the job is just not in the game.
 * 3. Its picture in `app-screens.tsx`, and what only this one shows. The compiler asks for it.
 * 4. Does it have a step with a new name? Then that word goes in `JobStep` of `types.ts`.
 *
 * A new one gives other cards on every day. So store the days in `cards.json` again, and only those, and add its name to `room/lists.json`.
 */
import type { Steering } from "../../drive/car";
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import type { Town } from "../../play/town";
import type { Does, JobSight, JobStep, Who } from "./types";
import type { JobCard } from "./types-card";

/** What a job asks of `Jobs`, that runs it. Does one need more? Then it goes in here, and never does a job take `Jobs` itself. */
export interface JobCrew {
  /** Those who are in it and still here. */
  readonly members: readonly Guest[];
  /** From 0 to 1, and another one every time. */
  dice(): number;
  /** Somebody of the crew brought one more: everybody gets the same part of it. */
  pays(): void;
}

/** One job as it goes on. */
export interface Running {
  readonly step: JobStep;
  readonly brought: number;
  readonly lost: number;
  /** What they have and did not bring yet. */
  readonly got: number;
  /** Nothing is left to do. */
  readonly done: boolean;
  tick(): void;
  sight(who: Guest): JobSight;
  /** They want to do this. `on`: only for work, whether they still hold on. */
  does(who: Guest, what: Does, on: boolean): void;
  /** Whether nobody else can have this car. And what the hands at its wheel do. */
  has(car: Loose): boolean;
  drives(car: Loose): Steering;
  /** Whether it is a part of the job: locked, or full of loot. */
  keeps(car: Loose): boolean;
  /** The car that nobody can get into, by its number. */
  readonly locked: number;
  /** Somebody is not in the crew any more. */
  loses(who: Guest): void;
  /** Everybody goes home. */
  end(): void;
}

/** One job. It stands at the end of the file that says how the job goes, and has a line in `LIST` of `rules-list.ts`. */
export interface JobDef {
  id: string;
  card: JobCard;
  giver: Who;
  /**
   * What somebody does while the others are at another step: the star makes trouble (`act`) while the rest films (`film`). So the list in the
   * app has no line for it, and shows it at the line of the others.
   */
  aside?: Partial<Record<JobStep, JobStep>>;
  /** What it says in the place of a step when nobody else is in it: alone nobody films you, so you do that yourself. */
  alone?: Partial<Record<JobStep, JobStep>>;
  /** They begin: there is so much to bring, and so much of it is enough. */
  start: (town: Town, jobs: JobCrew, total: number, enough: number) => Running;
}
