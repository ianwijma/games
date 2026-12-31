/**
 * What somebody can ask of a round, such as a job for the group: only the types of it. The table with all of them is `acts.ts`.
 *
 * An action is for what everybody has to agree on, or what only the owner may do. The game says yes or no to it, and whoever asked hears
 * that. What a player does in the city is none: that is a `Report`, see `handler.ts`.
 *
 * - **An act has the name of its action,** in one object for each file, such as `JOB_ACTS`. It says `satisfies Partial<Acts>`: then the
 *   compiler knows what is in its action, and refuses a name that is none. The shape of the action is a line in `Action` of `head.ts`.
 * - **`parses` gets anything,** because it comes from another device. `does` gets only what `parses` let through.
 * - **It looks at everything before its first change.** An error after a change leaves that change where it is. To say no is to throw a
 *   `GameError`: its text goes to whoever asked.
 */
import type { Bag } from "./checks";
import type { Action, Head } from "./head";
import type { Tick } from "./roundpart";

/** What an action of this type looks like. Types that share a shape are one, such as "friendly" and "ready". */
export type ActionOf<T extends Action["type"], A extends Action = Action> = A extends Action
  ? T & A["type"] extends never
    ? never
    : A & { type: T }
  : never;

/** What an act may change of what only the owner's device has: a piece of `Scratch` in `game.ts`. */
export interface HostSide {
  /** The owner does not want to wait for who is not ready. */
  forced: boolean;
}
export interface Act<T extends Action["type"]> {
  /** Only the owner of the room may ask for it. */
  readonly owner?: true;
  /** What else is in it, without its type. Null: that is no such action. */
  parses(raw: Bag): Omit<ActionOf<T>, "type"> | null;
  /** `who`: who asks for it. Everybody hears what comes of it by `ctx.emit`. */
  does(head: Head, who: string, action: ActionOf<T>, ctx: Tick, side: HostSide): void;
}
export type Acts = { readonly [T in Action["type"]]: Act<T> };
