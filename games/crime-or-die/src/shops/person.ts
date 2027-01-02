/** Somebody in a shop: where they are, what they do there, and what they are afraid of. */
import type { Look } from "../people/look";
import type { Tool } from "../people/temper";
import type { Pose } from "./duty";
import type { Crew } from "./roomparts";
import type { Point, Stand } from "./spots";

/**
 * Seconds on the floor after a punch. After something worse they stay there (feedback 136): no ambulance comes in here,
 * so after five minutes they are gone, and somebody else comes in through the door.
 */
export const [DAZED, HURT] = [5, 300];

export interface Person extends Point {
  da: number;
  db: number;
  /** Metres per second, and metres walked. */
  v: number;
  steps: number;
  look: Look;
  staff: boolean;
  /** For who works here: where they belong when nothing is wrong. */
  post: Stand | null;
  /** They lie there for good: see `HURT`. */
  hurt: boolean;
  /** Where they go now, and how long they still stand still. */
  path: Point[];
  goal: Stand;
  wait: number;
  /** Seconds they still lie on the floor, and how fast they slide over it. */
  down: number;
  va: number;
  vb: number;
  /** Seconds they still run, and seconds they still burn. */
  rush: number;
  burns: number;
  /** Seconds they still have both hands in the air, because somebody points a gun at them. */
  up?: number;
  /** Only in a building where people work: their round, and what they do now. */
  duty?: Duty;
  pose?: Pose | "cower";
  /** For a customer: which of the places for one is theirs. */
  place?: Place;
  /** They are not in here now: they come later, or went outside. Then their spot says nothing. */
  gone?: boolean;
  /** The door they are on their way out of, and how. */
  exit?: { door: number; haste: Haste } | undefined;
  /** Seconds they still hide, from when they are where they hide. */
  hides?: number | undefined;
  /** Something scared them just now, and seconds until they run. */
  scare?: Fright | undefined;
  /** When who works here comes back in, or who wants to leave tries that again. */
  back?: number | undefined;
  /** Something bad happened, and they do something else than run: see `nerves.ts`. */
  nerve?: Nerve | undefined;
  /** Who hit them, for when they are on their feet again. */
  grudge?: Foe | null | undefined;
  /** They guard this place. */
  guard?: "casino" | "bank";
  /** They cannot leave their place: behind a table, or at the stove. */
  stays?: boolean;
}
/** Whether they have a round of their own. */
export const hasDuty = (p: Person): p is Person & { duty: Duty } => p.duty !== undefined;

export interface Duty {
  crew: Crew;
  /** Their own clock. It stops while somebody is in the way. */
  clock: number;
  /** They are there now, or on their way home. */
  here: boolean;
  leaves: boolean;
  /** Not on their round: they walk back to it. */
  away: boolean;
  /** Seconds they still stand still, and seconds they have been standing in front of somebody. */
  hold: number;
  stuck: number;
  /** Seconds they still go after whoever plays (row 322), and until they look for another way there. */
  hunts: number;
  again: number;
  /** Seconds they already aim a gun at who they go after, and until their next shot. */
  aims: number;
  shot: number;
  /** They shot past somebody already. The first one is a warning. */
  warned: boolean;
  /** Seconds since they swung their stick, and somebody called for them outside of their hours. */
  swung: number;
  called: boolean;
  /** They have seen who walked in on them. */
  met: boolean;
  /** Which time round it is, for who looks different every time. */
  turn: number;
  /** Seconds that they stay away after they ran out. */
  shy: number;
}

/** `calls`: they run, and one of them tells the police. `runs`: they run, but somebody in there calls already. */
export type Haste = "walks" | "runs" | "calls";

/** A place for one customer. */
export interface Place {
  slot: number;
  /** The seat at a table that belongs to it. */
  sits: Stand | null;
  /** Which visit they are on now, and which was over before its time. */
  trip: number;
  over: number;
}
/** What somebody runs from, and seconds until they do. */
export interface Fright {
  at: Point | null;
  fire: boolean;
  haste: Haste;
  left: number;
}

/** Who did it: somebody who plays, on this page or on another one. */
export interface Foe {
  /** Where they are in this shop. Null: they are not in here any more, or lie on the ground. */
  spot(): Point | null;
  /** What they have in their hands: see `threatOf`. */
  readonly threat: number;
  /** They play on this page, so what they get counts here. */
  readonly mine: boolean;
}
export interface Nerve {
  /** - looks: at it, for a moment. freezes: they do not dare to move. comes: they walk there and see what it was. */
  does: "looks" | "freezes" | "comes" | "fights";
  /** Seconds they still do that. */
  left: number;
  at: Point | null;
  foe: Foe | null;
  /** Who fights: with what, seconds until the next blow and since the last one, and until they look for another way. */
  tool: Tool;
  rests: number;
  swung: number;
  again: number;
  /** The hand of the last blow. */
  side: 1 | -1;
}
