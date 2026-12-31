/**
 * What takes part in a step of the town, in the order of the game. Written by hand: nothing adds itself when its file loads, and the
 * order is a part of the rules. Cars get their number, people their place and some dice their turn in the order of these lists.
 *
 * `Town` walks them. What stands between conditions, or what a page calls too, it still calls by its name: see `Town.step`.
 */
import type { Steering } from "../drive/car";
import type { Loose } from "./loose";
import type { Town } from "./town";

/**
 * One part of the rules with a state of its own, such as the boat races. It has only those of these that it needs.
 *
 * The device of the owner runs all of it. The page of a player has every system too, but there only `begin` runs. So what somebody does
 * goes through a method of `Town`, which a page replaces by a report: call `town.crush()`, and never a function behind it.
 */
export interface System {
  /** Before anybody moves, in every step: where everything is now. On every page too. */
  begin?(): void;
  /** One step of `dt` seconds, before or after the cars. */
  step?(dt: number): void;
  /** Ten times a second, at the end of a step of the traffic. */
  tick?(): void;
  /** Whether it steers this car or boat now, so nobody else does. It only looks. */
  has?(car: Loose): boolean;
  /** What the hands at its wheel do. Once a step, and only when it has the car: some go on along their way when they are asked. */
  wishOf?(car: Loose): Steering;
}

/** One line of a list: what it does in this town. A function that gets a town is one already. */
export type Step = (town: Town) => void;
/** Where in a town somebody is who can have a car. */
type Owner = (town: Town) => Pick<Required<System>, "has">;
/** The same for who steers it. */
type Driver = (town: Town) => Pick<Required<System>, "has" | "wishOf">;

/** Before anybody moves, between the waves and the ramps. */
export const BEGINS: readonly Step[] = [];

/** Ten times a second, at the end of a step of the traffic. Not on a page. */
export const TICKS: readonly Step[] = [];

/** A step before the cars move. */
export const BEFORE: readonly Step[] = [];

/** Who steers a car when nobody who plays does. The first one that has it. */
export const STEERS: readonly Driver[] = [];

/** Out of whose cars nobody gets by themselves, also not when they burn. */
export const STAYS: readonly Owner[] = [];

/** Who knows how to sail: what their boats run into costs them less. */
export const SAILORS: readonly Owner[] = [];

/** A step after the cars moved. */
export const AFTER: readonly Step[] = [];
