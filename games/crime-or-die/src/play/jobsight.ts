/** What everybody in the crew sees of a job, and what they can do there. The jobs are in `jobs.ts`. */
import type { Clue } from "./boxyards";

/** What the screen says to do now: see `room/oddjobs.tsx`. */
export type JobStep =
  | ("find" | "stop" | "open" | "load" | "bring" | "fetch" | "drive" | "gate")
  | ("camera" | "film" | "act" | "solo" | "studio" | "yard" | "press")
  | ("boat" | "sea" | "climb" | "deck" | "bridge" | "wheel" | "steer" | "watch" | "park" | "jump")
  | ("seek" | "lift" | "stack" | "haul");
/** What a page can do where they stand. - work: hold on, such as a door. take, load, put: with something they carry. */
export const DOES = ["none", "work", "take", "load", "put"] as const;
export type Does = (typeof DOES)[number];
/**
 * What is on the maps. - goal: what they are after. place: where that is. door: where to get at it. prize: one of what stands
 * there. drop: where it has to go. loot: some of it. ship: that is where they have to get on. foe: rivals who come for it.
 */
export const SPOTS = ["goal", "door", "drop", "loot", "place", "prize", "ship", "foe"] as const;
/** What somebody in the crew sees of it, where they are. */
export interface JobSight {
  marks: [what: (typeof SPOTS)[number], x: number, y: number][];
  /** What lies on the ground close by, and what stands there in piles of so many. */
  lies: [x: number, y: number][];
  piles: (readonly [x: number, y: number, many: number])[];
  looks: "canvas" | "powder";
  /** How far the thing is that they work on, from 0 to 1, and what the button says after "Hold to". */
  part: number;
  work: string | null;
  can: Does;
  /** The name of the car that it would go into. */
  into: string | null;
  /** They carry something on their back. They can still run and fight. */
  carries: boolean;
  /** So much is in the car they sit in or stand beside. */
  loaded: number;
  /** Their own step, when that is another one than that of the rest. */
  step: JobStep | null;
  /** What a camera sees: from where, which way, and whether somebody who counts is in the picture. */
  cone: readonly [x: number, y: number, dir: number, on: boolean] | null;
  /** The ship it is about, by its number, and how many of its containers are gone: lost, or on the quay already. */
  ship: readonly [id: number, gone: number] | null;
  /** The boats of rivals that are on their way there, and how many sit in each. */
  raids: (readonly [id: number, many: number])[];
  /** What only they know of the container that all of them look for. */
  clues: readonly Clue[];
  /** What they heard when they knocked on one a moment ago: 0 is the right one, and from 1 on it is something else. */
  said: number | null;
}
