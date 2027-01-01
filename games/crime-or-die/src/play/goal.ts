/** Where somebody goes: a place on the maps, or what their job is about. */
import type { SPOTS } from "../features/jobs/types";

export interface Spot {
  x: number;
  y: number;
  /** Who is there, when it is a friend: then it moves. */
  friend?: string;
  /** The number of a bag with cash that lies there: somebody else can take it. */
  bag?: number;
}

export type What = (typeof SPOTS)[number];
export interface JobPlace {
  what: What;
  x: number;
  y: number;
}

export interface Goal extends Spot {
  name: string;
  /** They have to go there by boat, so no street leads there. */
  sea?: boolean;
  /** It is what the job they are in is about now. It moves along with that, and is over when the job goes on. */
  job?: JobPlace["what"];
}
/** What it says after the last step. "taken": it was a bag, and somebody else has it now. */
export type News = { name: string; why: "there" | "gone" | "taken" };
