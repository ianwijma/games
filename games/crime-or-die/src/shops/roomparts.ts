/** What only some rooms have: those of a hotel, a bank, a warehouse, a safehouse and a public building. */
import type { Look } from "../people/folk";
import type { BankStyle } from "./bankplans";
import type { DenStyle } from "./buildingsites";
import type { Hours, Round } from "./duty";
import type { JobName } from "./jobs";
import type { Rgb } from "./kind";
import type { Point, Rect, Stand } from "./spots";
import type { Unit } from "./unit";

/** A door of a room. `open`: nobody locked it. */
export interface Lock extends Rect {
  number: number;
  open: boolean;
  /** The spot before it in the corridor, looking at the door. */
  before: Stand;
}

/** What is drawn in a way of its own: see `draw/bankthings.ts`. */
export interface BankParts {
  style: BankStyle;
  /** `glass`: up to the ceiling. */
  counters: (Rect & { glass: boolean })[];
  vault: Rect[];
  /** Its door, and which way that looks: into the bank. */
  doors: (Rect & Stand)[];
  /** Doors for who works here, and steel ones for the van with the cash. Nobody kicks these in. */
  staff: Rect[];
  windows: Rect[];
  /** Windows without a teller. "Back in 5." */
  closed: Stand[];
}

/** What only a warehouse has: see `draw/depot.ts`. */
export interface Depot {
  /** The big door, and where you stand to open it. */
  gate: Rect;
  chain: Stand;
  /** Free floor from the big door inwards, and where a van stands to be loaded. */
  lane: Rect;
  bay: Rect;
  office: Rect;
}

/** What is drawn in a way of its own: see `draw/den.ts`. */
export interface Den {
  style: DenStyle;
  /** What hangs on the wall of mission control. */
  screens: Rect;
}

/** Somebody who works or waits there. */
export interface Crew {
  who: JobName;
  works: boolean;
  round: Round;
  when: readonly Hours[] | undefined;
  /** Where they come in when their hours begin, and go to when those end. */
  from: Point;
  /** What they look like. Who comes and goes is somebody else every time. */
  look: (turn: number) => Look;
  /** The room where they stare at whoever walks in on them. */
  stares: string | null;
}
/**
 * A bed for a player: where they lie, with their head that way, and every spot beside it where they can stand when they get
 * up. There is at least one.
 */
export interface Bed extends Stand {
  outs: readonly [Point, ...Point[]];
  /** You wake up in it after somebody brought you in, and whether you can be patched up in it. */
  wakes: boolean;
  mends: boolean;
}
/** What a hospital has for who is hurt, and a station for who was caught: then those are the beds in its cells. */
export interface Care {
  beds: Bed[];
  /** Where you can ask for a bed. */
  desks: Rect[];
}
/** Something you can take from. */
export interface Rack {
  rect: Rect;
  unit: Unit;
}
/** What is drawn in a way of its own: see `draw/civicparts.ts`. */
export interface CivicParts {
  bars: Rect[];
  /** And which way the bright side looks. Behind the other one somebody watches. */
  mirrors: (Rect & { da: number; db: number })[];
  windows: Rect[];
  /** `flat`: in a wall along the front. */
  doors: (Rect & { what: "public" | "staff" | "lock"; flat: boolean })[];
  gates: Rect[];
  counters: Rect[];
  /** Windows in the counter: somebody helps you there, or "Back in 5". */
  open: Point[];
  shut: Point[];
  /** Lines on the floor. */
  paint: (Rect & { colour: Rgb })[];
}
