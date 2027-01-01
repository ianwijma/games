/** What is written on the card of a job for the group. Only this folder asks that. How to make a new job is at the top of `rules-def.ts`. */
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
