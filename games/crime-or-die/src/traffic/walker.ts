/** Somebody on the street: where they are, what they do now, and who they are angry at. `people.ts` moves them. */
import type { BlockAt } from "../map/finder";
import type { Kind, Look } from "../people/look";
import type { Crossing, Mover } from "./junctions";
import type { Line } from "./line";

export type State =
  | "walk"
  | "stand"
  | "wait"
  | "cross"
  | "dodge"
  | "flee"
  | "fly"
  | "lie"
  | "back"
  /** Somebody hurt them, and they go after who did it. */
  | "fight"
  /** On duty: somebody else moves them. */
  | "work"
  /** Stands still and calls the police. Who keeps count of that is `features/police/rules-calls.ts`. */
  | "call";

/** Whoever somebody on the street is angry at. */
export interface Foe {
  readonly hero: { x: number; y: number; h: number };
  /** On their feet and in reach: nobody hits who lies there, or sits in a car or in a shop. */
  readonly fair: boolean;
  /** What they have in their hands: 0 fists, 1 something to hit with, 2 a gun or worse. */
  readonly threat: number;
  /** The car they sit in. Somebody who is angry enough goes for that (feedback 205). */
  readonly sitsIn?: Ride | null;
}
export interface Spot {
  readonly x: number;
  readonly y: number;
}
/** A car, as far as somebody has to know who wants to hit it. */
export interface Ride {
  x: number;
  y: number;
  dir: number;
  long: number;
  wide: number;
  vx: number;
  vy: number;
}
/** Metres from somebody to the side of a car, and the spot on it that is closest to them. */
export function sideOf(w: Spot, b: Ride): Spot & { far: number } {
  const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
  const [dx, dy] = [w.x - b.x, w.y - b.y];
  const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v));
  const [a, o] = [clamp(dx * c + dy * s, b.long / 2), clamp(dy * c - dx * s, b.wide / 2)];
  const [x, y] = [b.x + c * a - s * o, b.y + s * a + c * o];
  return { x, y, far: Math.hypot(w.x - x, w.y - y) };
}

export interface Zebra {
  /** From one kerb straight to the other. */
  line: Line;
  /** Where that is on the ring of this block. */
  at: number;
  to: BlockAt;
}

export interface Ring {
  line: Line;
  zebras: Zebra[];
}

/** The floor of a shop: see `play/floor.ts`. */
export interface Indoors {
  readonly id: number;
  /** Which floor of the building it is: 0 is the one at the street. */
  readonly level: number;
  /** Whether nothing is in the way between two spots. */
  passes(from: { x: number; y: number }, to: { x: number; y: number }): boolean;
  /** How high above the street the floor is under who stands there. Not given: it is level with the street. */
  lands?(at: { x: number; y: number; low: number }): number;
}
export class Walker implements Mover {
  /** Where on the ring, or on the zebra. */
  s = 0;
  v = 0;
  readonly long = 0.8;
  x = 0;
  y = 0;
  /** Where it was one step ago, to draw what lies in between. */
  px = 0;
  py = 0;
  z = 0;
  pz = 0;
  dx = 1;
  dy = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  state: State = "walk";
  /** Seconds until this state ends. */
  left = 0;
  /** Metres walked, for the legs. */
  steps = 0;
  /** 1 along the ring, -1 the other way. */
  way: 1 | -1 = 1;
  /** Runs away along the ring, round its corners too, and not only straight on. */
  round = false;
  crossing: Crossing | null = null;
  zebra: Zebra | null = null;
  /** After a hit nobody pays for the same person for a while. */
  paid = 0;
  /** How many blows they took, up to 100, and when the last one was. `dazed`: one landed just now. */
  bruises = 0;
  struck = Number.NEGATIVE_INFINITY;
  /** When fists knocked them out the last time: a second time in a row is worse. */
  floored = Number.NEGATIVE_INFINITY;
  dazed = false;
  /** Who hurt them, for as long as they care, and seconds before they let it be. */
  foe: Foe | null = null;
  rage = 0;
  /** How often they hit back, seconds until the next one, and when the last one was. */
  swings = 0;
  rests = 0;
  swungAt = Number.NEGATIVE_INFINITY;
  /** Does not get up without help, and since when they lie there. */
  hurt = false;
  since = 0;
  /** What threw them was only a push, so they get up again whatever they run into. */
  soft = false;
  /** How far below the street they are, as less than zero: in a storm drain. */
  low = 0;
  phoning = false;
  /** An officer at work: nothing makes them run off, and when they get up they go on. */
  duty = false;
  /** The shop an officer went into: then the walls of that room count, and not those of the building. */
  indoors: Indoors | null = null;
  /** The same for a guard of somebody else: not one of the police. */
  hired = false;
  /** On their way into a shop: where its door is, how far along the pavement, and what happens when they are in. */
  errand: { x: number; y: number; s: number; arrives: () => void } | null = null;
  /** Hangs about in an alley, or works somewhere. */
  hangs = false;
  /** Where they belong and look, and the spot close by they walk to now. `roams`: they walk about there. */
  home: {
    x: number;
    y: number;
    dx: number;
    dy: number;
    tx: number;
    ty: number;
    roams: boolean;
  } | null = null;
  ring: Ring;
  constructor(
    readonly id: number,
    readonly look: Look,
    public block: BlockAt,
    readonly lane: number,
    /** Who they walk with: the leader, and which place beside or behind them. */
    public leader: Walker | null,
    readonly spot: number,
    ring: Ring,
  ) {
    this.ring = ring;
  }
  get kind(): Kind {
    return this.look.kind;
  }
}
