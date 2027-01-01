/**
 * What others may know of the jobs for the whole group: their names, how the one that goes on stands, what everybody in the crew sees of it
 * and can do there, and who has one. What is on the card of a job is in `types-card.ts`, and the jobs themselves in `rules-list.ts`.
 */
import type { Rgb } from "../../drive/vehicles";
import type { Head, Item, Look } from "../../people/look";

/** What the screen says to do now: see `room/jobcards.tsx`. */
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

/**
 * The name of every job. Written out, and not taken from `LIST`: many only want the name, and that list loads all of them. The compiler holds
 * the two against each other.
 */
export type JobId =
  | "slow-money"
  | "snow-day"
  | "reality-check"
  | "compact-cars"
  | "ship-happens"
  | "swing-shift";

/** What everybody in the room may know about the job that goes on. */
export interface JobNow {
  id: JobId;
  /** By whom, the one who began it first. */
  crew: string[];
  /** - asks: somebody wants to, and waits for the others. on: it goes on. over: that was it. */
  phase: "asks" | "on" | "over";
  /** The clock of the town when this phase ends by itself. */
  until: number;
  step: JobStep;
  /** Of what there is to bring: all of it, how much is enough, what is there already, and what is lost. */
  total: number;
  enough: number;
  brought: number;
  lost: number;
  /** What they have already, and did not bring yet. */
  got: number;
  /** Dollars for enough and for all of it, for the crew together, and what everybody has of it. */
  safe: number;
  pay: number;
  each: number;
}
/**
 * What the phone shows of it: how one stands, which were done today, which of those they passed, and which one is not back yet for
 * who roams free.
 */
export interface JobBoard {
  now: JobNow | null;
  done: JobId[];
  /** A save does not know this. Then it only says that they did it. */
  won: JobId[];
  rests: JobId | null;
}
export const NO_JOBS: JobBoard = { now: null, done: [], won: [], rests: null };
/** What somebody wants with a job. - go: not wait for the rest. alone: begin without anybody else, only to try it. */
export const ASKED = ["join", "leave", "go", "alone"] as const;
export type Asked = (typeof ASKED)[number];

export type Wants = (id: JobId, what: Asked) => void;

/**
 * What can be said of the one on top of a pile. - colour: its number in `BOX_PAINT`. pile: how many there are on top of each
 * other, with this one. part: which quarter of the yard, 0 to 3: north-west, north-east, south-west, south-east. beside: the
 * colour of the closest other one.
 */
export const CLUES = ["colour", "pile", "part", "beside"] as const;
export type Clue = readonly [what: (typeof CLUES)[number], value: number];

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

export interface Giver extends Who {
  id: JobId;
  x: number;
  y: number;
  /** Which way they look: away from the wall. */
  dx: number;
  dy: number;
  look: Look;
}

/** What they need to know about the city and the day. */
export interface Today {
  /** Which day it is. Null: they roam free. */
  day: number | null;
  /** Where the team began it. */
  home: { x: number; y: number };
  jobs: readonly JobId[];
}
