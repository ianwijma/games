/**
 * What the pieces of a page take from it. A piece is what a page holds of one feature, between two messages of the owner's device. `Mirror`
 * calls it, and the order of all of them is in there. Once its feature has a folder it is a class there, that a page has of its system: see
 * `pagesystems.ts`. That one takes `PageTown`, and never `ThisPage`.
 *
 * **A piece never takes `Mirror`,** also not as a type: that would be a circle. It takes `ThisPage`, that says by name what it needs of it.
 * With `PageHost` alone it is as free as a feature. Whatever is added to that here still ties it to the cars or to the clock of `Mirror`.
 *
 * **With something to remember it is a `Piece`,** and a field of `Mirror` that is made once. Without that it is functions, that get the page
 * first. What replaces a method of the town is not in here: that is still in `Mirror`, and looks at the piece.
 */
import type { Stats } from "../../play/lives";
import type { Loose } from "../../play/loose";
import type { PageHost } from "../part";
import type { TownEvent } from "../wire/events";
import type { MirrorFlow, Puppet } from "./flow";

/** What a page knows of a loose car. */
interface Known {
  /** Its number in the town, or 0 as long as only this page knows of it. */
  readonly id: number;
  /** On somebody's hook or forks, or in the hands of a buyer. */
  held: boolean;
  /** Until this moment it moves by itself. */
  own: number;
}

/** What any code of the page itself may take. Its cars come on top: for a piece in `ThisPage`, for the cars themselves in `cars.ts`. */
export type AnyPage = PageHost & {
  /** Its own traffic, with who stands in it. */
  readonly flow: MirrorFlow;
  readonly traffic: { outOf(was: number): Puppet | null };
  /** The moment of the last picture, on the clock of the city. `NaN`: there was none yet. */
  readonly shownAt: number;
  /** From now on that car moves by itself for so many seconds. */
  hand(car: Known, seconds: number): void;
  /** The car they drove after the last step. */
  wheel: Loose | null;
  /** Another player rammed them. */
  felt(e: Extract<TownEvent, { k: "ram" }>): void;

  /** What is gone here, and in which epoch that was heard as news. */
  readonly epoch: number;
  readonly names: Map<string, { x: number; y: number; epoch: number }>;
  /** What they did in all their lives, as it was when they asked last. */
  stats: Stats | null;
};
export type ThisPage = AnyPage & {
  /** Every loose car that this page knows of. */
  readonly cars: ReadonlyMap<Loose, Known>;
  readonly byId: ReadonlyMap<number, Loose>;
};

/** One with a state of its own. When it is made the page is not ready yet, so the first value of a field does not look at it. */
export abstract class Piece {
  constructor(protected readonly page: ThisPage) {}
}
