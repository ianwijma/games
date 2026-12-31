/**
 * A part of somebody who plays: one thing that they do, with its own state, in a file of its own. `Fight` and `Hideout` are parts.
 * Somebody is a `World` on top of `Indoors`, and only their own page has one. The host knows them as a `Guest`.
 *
 * - **Who makes it:** `World` or `Indoors`, once, in a field: `readonly hideout = new Hideout(this)`. Those fields are the list,
 *   written by hand. A new one goes at the end.
 * - **When it does something:** when `World` or another part calls it by its name. The body of `World.move` is the order of a step,
 *   and every part has its own place there, behind its own condition. So a part has a `step` only when it needs one, with what it
 *   needs. One that can hold them where they are gives back whether it did: then they do not walk.
 * - **What it asks and tells:** whatever is not `private` or `protected` in `me`, and in `me.town`. On a page that town is a `Mirror`,
 *   which sends a report instead. So call `me.town.smash()`, never a loose function behind it.
 * - **When it is made** there is nothing but `me` itself: no `hero` yet, and none of the parts after it. So a constructor and the first
 *   value of a field do not look at `me`.
 * - **Whoever calls it from outside** goes on calling `World`: a name that others use stays there, as one line that hands it on.
 * - **Without state of its own it is no part,** but functions that get `me` first.
 *
 * **What a new part costs:** two lines in `world.ts`, the field and the call at its place in `move`, and one more for every name that
 * others use. There is no list that a loop walks: the steps stand between conditions, and of a whole row of them only the first that
 * holds them has its turn.
 */
import type { Indoors } from "./indoors";
import type { World } from "./world";

/** `Me`: what it needs them to be. A part that `Indoors` makes is a `Part<Indoors>`: it knows nothing of the street. */
export abstract class Part<Me extends Indoors = World> {
  constructor(protected readonly me: Me) {}
}
