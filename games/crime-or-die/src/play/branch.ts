/**
 * What one line of the list of kinds of police is: a branch, such as their cars, their boats or the helicopter. Only types, and it knows
 * none of the lines: the list of them is in `branches.ts`. A unit is one car with its officers. A branch is all of one kind.
 *
 * - **A branch is a class that gets the police once,** when a town is made. Then it only keeps them, and reads nothing of them yet.
 * - **It has only what it needs of this,** as methods of its class and not as fields. What it leaves out nobody asks.
 * - **Only the device that runs the town has them think.** A page has them too, and nobody calls them there.
 * - **All chance comes from `police.dice()`.** They share one row of dice, so one throw more or less, or in another order, and all police of
 *   that evening do something else.
 * - **A new one goes in the `rules.ts` of its feature,** and then it is that file and one line. Of the police themselves: a file in
 *   `features/police/` and its name in `KINDS` there. It knows them as `Headquarters`, see `headquarters.ts`.
 * - Whom they want, who calls, and which car is sent stays in `features/police/`. What a branch does with that is its own.
 */
import type { Steering } from "../drive/car";
import type { Guest } from "./guest";
import type { Force } from "./law";
import type { Loose } from "./loose";
import type { Eye, File } from "./policefile";

/** A car or a boat of theirs, with who came in it. */
export interface OwnCar {
  /** What the hands at the wheel do until the next look. */
  wish: Steering;
  /** They are on their way to something. */
  readonly siren: boolean;
  /** Who plays and hit or shot at it last. */
  foe: Guest | null;
}
/** One where a bullet can hit who sits in it. */
export interface OpenCar extends OwnCar {
  /** Number so much of those who still sit in there is shot. */
  shotAt(seat: number): void;
}

export interface Branch {
  /** In every look, ten times a second, after everybody was sent. `files`: of everybody who plays, also of who did nothing. */
  tick?(files: readonly File[], force: Force): void;
  /** In every step of the town, after all cars moved. For what has to move softly. */
  fly?(files: readonly File[], dt: number): void;
  /** The police go off. Everybody goes home, and only touches what is their own: in which order they are asked says nothing. */
  rest?(): void;
  /** This car or boat is one of theirs, also while nobody is in it. */
  unitOf?(car: Loose): OwnCar | OpenCar | null;
  /** Somebody of them sits in it now, so nobody else moves it or gets in. That is not the same as `unitOf`. */
  has?(car: Loose): boolean;
  /** Who of them can see something, and how far. */
  eyes?(): Eye[];
  /** They see somebody in a way of their own, that no eye has. */
  sees?(who: Guest): boolean;
  /** They have somebody in their hands now: how many seconds they need for them. Then nobody drives them to a station. Null: they do not. */
  grips?(who: Guest): number | null;
}
