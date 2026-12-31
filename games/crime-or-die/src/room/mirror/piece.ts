/**
 * What the pieces of a page take from it. A piece is what a page holds of one feature, between two messages of the owner's device: in this
 * folder, and in the folder of its feature once that has one. `Mirror` calls it, and the order of all of them is in there.
 *
 * **A piece never takes `Mirror`,** also not as a type: that would be a circle. It takes `ThisPage`, that says by name what it needs of it.
 * With `PageHost` alone it is as free as a feature. Whatever is added to that here still ties it to the cars or to the clock of `Mirror`.
 */
import type { Stats } from "../../play/lives";
import type { Loose } from "../../play/loose";
import type { PageHost } from "../part";
import type { TownEvent } from "../wire/events";

export type ThisPage = PageHost & {
  /** Every loose car that this page knows of, with its number in the town: 0 as long as that did not hear of it. */
  readonly cars: ReadonlyMap<Loose, { readonly id: number }>;
  readonly byId: ReadonlyMap<number, Loose>;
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
