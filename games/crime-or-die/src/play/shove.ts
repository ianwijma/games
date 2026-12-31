/** How somebody is hit: by what drives, by a bang or by a shot of the police. */
import type { Shooter } from "./army";
import type { Floor } from "./floor";
import type { Loose } from "./loose";
import type { Premises } from "./premises";

/** From this speed on, in metres per second, something that drives throws you away. */
export const HIT = 2.5;
/** Which way and how hard something hits somebody, whether they stay down for long, and whether they burn. */
export interface Shove {
  vx: number;
  vy: number;
  hurts: boolean;
  burns: boolean;
}
/** A shot of the police: see `Town.shootsAt`. */
export interface Shot {
  own?: Loose | null;
  floor?: Premises | null;
  /** The shop that whom they shoot at is in, while they are on the street themselves. */
  into?: Floor | null;
  gun?: Shooter;
}
export const BODY = 0.35;
