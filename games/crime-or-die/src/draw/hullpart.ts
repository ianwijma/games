/**
 * What draws one kind of boat of its own, such as a container ship. Only types, and it knows none of them: the list is in `hulls.ts`.
 *
 * It is for a boat that a hub meets in the middle of its own work: `loose.ts` between all loose cars, and `rounds.ts` between all that go
 * round. Those lay it in the water, and ask only for what it looks like. So it is no `Drawer`: that one has a place of its own in a picture.
 */
import type { Rgb } from "../drive/vehicles";
import type { Loose } from "../play/loose";
import type { Town } from "../play/town";
import type { Layers } from "./layers";
import type { Solids } from "./solids";

/** A loose one in this picture. */
export interface Adrift {
  life: Layers;
  /** Where what lies in the water is drawn. */
  layer: Solids;
  car: Loose;
  town: Town;
  colour: Rgb;
  /** How many of its containers a job took off it. */
  gone: number;
  clock: number;
}
export interface HullPart {
  /** One on its round, far away: without the small things. `o` stands in the middle of it, on the water. */
  plain(o: Solids, dice: number): void;
  /** One that broke, or is not there as a whole any more. True: it drew what is left, and nothing else of it comes in the picture. */
  lost(at: Adrift): boolean;
  /** A whole one. `o` lies as it lies in the water. */
  afloat(o: Solids, at: Adrift): void;
}
