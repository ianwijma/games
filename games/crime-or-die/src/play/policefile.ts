/** What the police know about one player, and who of them can see something. Only types, so every kind of police can have them. */
import type { Walker } from "../traffic/walker";
import type { Guest } from "./guest";
import type { Crime, Sight } from "./law";
import type { Loose } from "./loose";
import type { Premises } from "./premises";

type Spot = { x: number; y: number };
/** A piece of the way somebody went, and its number. */
export interface Crumb extends Spot {
  n: number;
}
/** Who drives into somebody now. */
interface Rammer {
  file: File | null;
  gone: boolean;
  car: Loose | null;
}
/** What the police know about one player. */
export interface File {
  readonly who: Guest;
  heat: number;
  /** What else they did that is as bad as the heat they have. */
  more: number;
  /** How many of their cars and officers it cost since this heat, and seconds they last at heat 5. */
  angry: number;
  lasts: number;
  seen: boolean;
  /** Seconds that nobody saw them. */
  hidden: number;
  /** What they gained by being out of the circle, as a part of the time that they have to hide: from 0 to 1. */
  slips: number;
  /** Where they were seen last, and how fast they went there. */
  last: Spot & { h: number; vx: number; vy: number };
  /** The shop or the station they were in a moment ago, as a number, and the one that the police saw them go into. */
  shop: number;
  inside: Premises | null;
  /** They saw them go into the one they are in now, and are not on their way there yet. */
  went: boolean;
  /** They shot out of the shop they are in: until then who is on the street sees them through the window (feedback 344). */
  bare: number;
  /** They sit in a big bin. `found`: somebody of the police saw them climb in, so that hides nothing (decision 565). */
  bin: "out" | "hides" | "found";
  circle: (Spot & { r: number }) | null;
  grip: number;
  crumbs: Crumb[];
  made: number;
  /** The car they were seen in last, and whether they were seen on foot, so they know how they look. */
  car: Loose | null;
  looks: boolean;
  /** When the next patrol car can leave for them. */
  next: number;
  /** How many tanks came for them in this war, and when the next one can. */
  tanks: number;
  tank: number;
  /** When spikes can lie on their way again, when they can be rammed again, and who is about to do that. */
  strip: number;
  ram: number;
  rammer: Rammer | null;
  /** Who aims at them, on foot or out of a car, and until when that counts. */
  guns: Map<Walker | Loose, number>;
  /** When they did each thing last, and until when nobody calls for them again. */
  did: Map<Crime, number>;
  quiet: number;
}
/** Somebody of the police who can see something. */
export interface Eye extends Spot {
  h: number;
  dir: number;
  sight: Sight;
}
