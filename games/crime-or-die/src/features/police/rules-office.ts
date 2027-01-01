/**
 * What the pieces of the police know of the police: all that anybody may ask (`Headquarters`), and what only the files in here ask and write
 * down. Only types. The class `Police` is held against it, and a piece never takes the class itself: that would be a circle.
 *
 * - **A piece has no state.** What they remember is a field of the class, because a fingerprint has those.
 * - **What somebody outside calls is a line of the class,** and a piece calls it there too: `police.accuse(…)`. A test may put something in the
 *   place of such a line. What only pieces call is a function that they take from each other.
 */
import type { Spot } from "../../play/between";
import type { Branch, OpenCar, OwnCar } from "../../play/branch";
import type { Floor } from "../../play/floor";
import type { Guest } from "../../play/guest";
import type { Headquarters } from "../../play/headquarters";
import type { Beat, Force } from "../../play/law";
import type { Loose } from "../../play/loose";
import type { Place } from "../../play/patrol";
import type { Eye, File } from "../../play/policefile";
import type { Premises } from "../../play/premises";
import type { StationFloor } from "../../play/stationfloor";
import type { Walker } from "../../traffic/walker";

/** Somebody on the street who wants to call. */
export interface Call extends Place {
  w: Walker;
  about: Guest;
  heavy: boolean;
  since: number;
  /** Seconds they are on the phone already, and how long it takes. */
  t: number;
  long: number;
  /** They ran out of a shop: as soon as they stop running they call, also when they are not on the pavement yet. */
  ran?: true;
}
/** Where a call was about, and how many cars still have to go there. */
export interface Job {
  place: Place;
  left: number;
  next: number;
}
/** Who held up a shop, and where. They were told what that one looks like, or will be at `at`. */
export interface Sought extends Place {
  at: number;
  told: boolean;
  until: number;
}

export interface Office extends Headquarters {
  /** How strong they are now. Null: there are none. */
  readonly force: Force | null;
  /** How the police are there: see `Beat`. */
  beat(at: Spot): Beat;
  /** What they know about somebody. Whoever they know nothing about yet gets a page. */
  fileOf(who: Guest): File;
  /** All kinds of police, one after the other in the order of the list. And what the first of them says that has an answer. */
  each(does: (branch: Branch) => void): void;
  first<Answer>(asks: (branch: Branch) => Answer | null | undefined): Answer | null;
  /** Something the police, the FBI or the army drive. And who of them drives this one, or came in it. */
  isTheirs(vehicle: string | undefined): boolean;
  unitOf(car: Loose): OwnCar | OpenCar | null;

  // --- What they remember: each of these is said in the class ---

  readonly files: Map<Guest, File>;
  readonly calls: Call[];
  readonly jobs: Job[];
  readonly known: Map<Loose, number>;
  readonly faces: Map<Guest, number>;
  readonly sought: Map<Guest, Sought>;
  readonly raids: Map<Guest, { door: Spot; at: number } | null>;
  readonly stops: Map<number, StationFloor>;
  readonly floors: Map<number, Floor>;
  denIds: ReadonlySet<number> | null;
  dug: number;
  thrown: number;

  // --- Lines of the class that another piece calls ---

  accuse(who: Guest, heat: number): void;
  forgives(who: Guest): void;
  reported(place: Place, heavy: boolean): void;
  sees(e: Eye, at: Spot, h: number, loud?: boolean, more?: number, into?: Floor | null): boolean;
  floorOf(who: Guest): Premises | null;
  watches(floor: Premises, w: Walker, who: Guest): boolean;
}
