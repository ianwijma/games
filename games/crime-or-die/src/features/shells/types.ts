/** Something that flies, for who draws it and who hears it. */
import type { Flying } from "../../play/flying";
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import type { Muzzle } from "../../play/muzzle";
import type { Nearby } from "../../play/nearby";

export interface Shell extends Muzzle {
  /** `bomb`: out of a grenade launcher. `party`: fireworks. `shell`: out of a tank. */
  what: Flying;
  /** Seconds a grenade or a bear has been lying there. */
  lies: number;
  by: Guest | null;
  /** Metres it goes, and has gone. */
  far: number;
  gone: number;
  /** What stands round who shot it. */
  near: Nearby;
  /** Seconds since it came down. */
  rests: number;
  /** The shop it flies through, or 0. There `far` is already where it stops: only that page knows the room. */
  shop: number;
  /** The car it came out of, which it does not hit, and how much faster it goes because of that car. */
  out: Loose | null;
  rush: number;
}
